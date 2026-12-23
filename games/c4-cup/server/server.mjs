import {createServer} from 'node:http';
import {randomBytes,randomInt} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {WebSocketServer,WebSocket} from 'ws';
import {Race} from '../public/sim.js';
import {tracks} from '../public/tracks.js';

const STEP = 1 / 120, EVERY = 8; // Fixed physics, 15 snapshots per second.
const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_ROOMS = 48, MAX_ACTIVE = 20, MAX_CLIENTS = 192;
const PING_INTERVAL = 15000, RECONNECT_MS = 90000;
const IDLE = Object.freeze({gas:0, brake:0, steer:0, handbrake:false});
const COAST = Object.freeze({...IDLE, brake:.27}); // Below the reverse threshold.
const defaults = {track:0, laps:2, ai:0, difficulty:1, damage:true};
const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
const int = (v,lo,hi,fallback) => Number.isInteger(v) ? clamp(v,lo,hi) : fallback;
const flag = (v,fallback) => typeof v === 'boolean' ? v : fallback;
const rnd = n => Math.round(n*1000)/1000;
const nextCode = () => Array.from({length:5},()=>CODE[randomInt(CODE.length)]).join('');
const codeOf = v => typeof v==='string' ? v.trim().toUpperCase() : '';
const id = n => randomBytes(n).toString('base64url');
const active = room => room.phase==='race' || room.phase==='countdown';

function settings(raw={},base=defaults) {
  if (!raw || typeof raw!=='object' || Array.isArray(raw)) raw={};
  return {
    track:int(raw.track,0,tracks.length-1,base.track), laps:int(raw.laps,1,10,base.laps),
    ai:int(raw.ai,0,6,base.ai), difficulty:int(raw.difficulty,0,2,base.difficulty),
    damage:flag(raw.damage,base.damage)
  };
}

function updateDriver(p,raw) {
  const name = typeof raw.name==='string' ? raw.name : p.name;
  p.name = (name || '').replace(/[^\p{L}\p{N} _.-]/gu,'').replace(/\s+/g,' ').trim().slice(0,16) || 'Driver';
  p.manual = flag(raw.manual,p.manual ?? false);
  p.assist = flag(raw.assist,p.assist ?? true);
  let car = int(raw.car,0,7,p.car ?? 0);
  while (p.room.players.some(b=>b!==p && b.car===car)) car=(car+1)%8;
  p.car=car;
}

function send(ws,packet) {
  if (ws?.readyState===WebSocket.OPEN) ws.send(typeof packet==='string'?packet:JSON.stringify(packet));
}
function reject(ws,reason,message) { send(ws,{type:'error',reason,message}); }

function broadcast(room,packet,volatile=false) {
  const frame=JSON.stringify(packet);
  for (const p of room.players) {
    if (!p.ws) continue;
    // Avoid queueing obsolete snapshots behind a slow mobile connection.
    if (p.ws.bufferedAmount>262144) p.ws.terminate();
    else if (!volatile || p.ws.bufferedAmount<16384) send(p.ws,frame);
  }
}

function lobby(room) {
  return {
    type:'room', code:room.code, phase:room.phase, round:room.round, host:room.host,
    settings:room.settings,
    players:room.players.map(p=>({
      id:p.id, name:p.name, car:p.car, manual:p.manual, assist:p.assist, connected:!!p.ws
    })),
    grid:room.grid
  };
}

function carFrame(c) {
  const w=c.wear,r=c.rider;
  return {
    rider:r?{mode:r.mode,electric:r.electric,assist:rnd(r.assist),slipTime:rnd(r.slipTime),
      ...(r.fall?{fall:{...r.fall,age:rnd(r.fall.age),travel:rnd(r.fall.travel),
        originS:rnd(r.fall.originS),originD:rnd(r.fall.originD),height:rnd(r.fall.height),
        vx0:rnd(r.fall.vx0),vz0:rnd(r.fall.vz0),heading:rnd(r.fall.heading),flight:rnd(r.fall.flight)}}:{}),s:rnd(r.s),d:rnd(r.d),speed:rnd(r.speed),side:rnd(r.side),
      angle:rnd(r.angle),lean:rnd(r.lean),steer:rnd(r.steer),cycle:rnd(r.cycle),
      wheel:rnd(r.wheel),sprint:r.sprint,tuck:r.tuck,grade:rnd(r.grade),draft:rnd(r.draft),
      cadence:rnd(r.cadence),energy:rnd(r.energy),spent:r.spent,effort:Math.round(r.effort),
      offroad:r.offroad,distance:rnd(r.distance)}:null,
    id:c.id, s:rnd(c.s), d:rnd(c.d), angle:rnd(c.angle), speed:rnd(c.speed),
    sideSpeed:rnd(c.sideSpeed), yawRate:rnd(c.yawRate), steer:rnd(c.steer),
    braking:c.braking, gear:c.gear, rpm:Math.round(c.rpm), slip:rnd(c.slip),
    damage:rnd(c.damage), drafting:c.drafting, offroad:c.offroad, impact:rnd(c.impact),
    lap:c.lap, completed:c.completed, lapTime:rnd(c.lapTime), lastLap:rnd(c.lastLap),
    bestLap:rnd(c.bestLap), finishTime:rnd(c.finishTime), started:c.started, position:c.position,
    throttle:rnd(c.throttle), ghost:rnd(c.ghost), dnf:!!c.dnf, serviceTime:rnd(c.serviceTime),
    serviceKind:c.serviceKind,
    ...(c.dnf?{roll:rnd(c.roll),pitch:rnd(c.pitch),lift:rnd(c.lift),vy:rnd(c.vy),
      landing:rnd(c.landing),wreckAge:rnd(c.wreckAge)}:{}),
    wear:{
      collapse:w.collapse.map(rnd),entry:w.entry,load:w.load,roof:rnd(w.roof),snag:w.snag,
      hits:w.hits,zone:w.zone,mph:w.mph,shock:rnd(w.shock),failure:w.failure,
      skin:w.skin.map(rnd),bumper:w.bumper.map(rnd),glass:w.glass.map(rnd),frame:w.frame.map(rnd),
      suspension:w.suspension.map(rnd),brakes:w.brakes.map(rnd),springs:w.springs.map(rnd),
      axle:w.axle.map(rnd),hood:rnd(w.hood),rack:rnd(w.rack),oilLeak:rnd(w.oilLeak),oil:rnd(w.oil),
      front:rnd(w.front), rear:rnd(w.rear), left:rnd(w.left), right:rnd(w.right),
      radiator:rnd(w.radiator), engine:rnd(w.engine), temp:rnd(w.temp),
      wheels:w.wheels.map(rnd), fire:!!w.fire
    }
  };
}

function snapshot(room) {
  return {
    type:'state', phase:room.phase, round:room.round, time:rnd(room.race.time),
    countdown:rnd(room.countdown), limit:rnd(room.limit), cars:room.race.cars.map(carFrame)
  };
}

function phase(room,stage) {
  room.phase=stage;
  broadcast(room,lobby(room));
  if (room.race) broadcast(room,snapshot(room));
}

// Give humans the first rows, rotating pole on a rematch. Slot identity stays
// fixed until the finish even if someone leaves and AI takes over that car.
function start(room,now,countdown) {
  const human=room.players.length, config=room.settings;
  const count=Math.min(8,human+config.ai);
  const shift=room.round%human;
  const seats=[...room.players.slice(shift),...room.players.slice(0,shift)];
  room.grid=seats.map(p=>({id:p.id,name:p.name,car:p.car,bot:false}));
  for(let i=0;room.grid.length<count;i++) {
    if (!room.grid.some(p=>p.car===i)) room.grid.push({id:'bot-'+i, name:'AI '+(i+1), car:i, bot:true});
  }
  room.race=new Race(tracks[config.track],{...config,count});
  const startingSlots=room.race.order.map(({s,d})=>({s,d}));
  for(const car of room.race.cars) {
    const {s,d}=startingSlots[car.id];
    Object.assign(car,{s,d,lane:d,goal:d,position:car.id+1});
    const p=seats[car.id];
    if(!p) continue;
    p.slot=car.id;
    p.input=IDLE;
    p.lastInput=now;
    p.away=false;
    p.resetAt=-Infinity;
    car.manual=p.manual;
    car.assist=p.assist;
  }
  room.race.order=room.race.cars.slice();
  room.inputs=Array(count).fill(null);
  room.round++;
  room.countdown=countdown;
  room.limit=180*config.laps+60;
  room.step=0;
  room.accumulator=0;
  room.last=now;
  phase(room,'countdown');
}

function runningStep(room,now) {
  if (room.phase==='countdown') {
    room.countdown=Math.max(0,room.countdown-STEP);
    if (room.countdown<1e-8) {
      room.countdown=0;
      phase(room,'race');
      return true;
    }
    return false;
  }
  const race=room.race;
  room.inputs.fill(null);
  for (const p of room.players) {
    // The menu delegates driving only. A connected player still selects the
    // stop. A disconnected driver's substitute can arrange its own repairs.
    race.cars[p.slot].holdService=!!p.ws && p.away;
    if (!p.ws || p.away) continue;
    room.inputs[p.slot]=now-p.lastInput>1250 ? COAST : p.input;
  }
  race.step(STEP,room.inputs);
  let done=true;
  for (const p of room.players) {
    const c=race.cars[p.slot];
    if (c.finishTime) room.limit=Math.min(room.limit,c.finishTime+60);
    else if (!c.dnf) done=false;
  }
  // Keep publishing the final wreck's flight, landing and run-out even
  // when no other human is left running. Do not delay ordinary finishes.
  if(done && race.time<room.limit && room.players.some(p=>{
    const c=race.cars[p.slot];
    return c.dnf && c.wreckAge<5.35 && Math.max(...c.wear.collapse)>.27
  }))return false;
  if (done || race.time>=room.limit) {
    if (!done) for (const c of race.cars) if (!c.finishTime) c.dnf=true;
    phase(room,'results');
    return true;
  }
  return false;
}

function advance(room,now) {
  if (!active(room)) return;
  room.accumulator+=clamp((now-room.last)/1000,0,.25);
  room.last=now;
  let due=false;
  while(active(room) && room.accumulator>=STEP) {
    room.accumulator-=STEP;
    if (runningStep(room,now)) { due=false;room.step=0; }
    else if (++room.step%EVERY===0) due=true;
  }
  if (active(room) && due) broadcast(room,snapshot(room),true);
}

function validOrigin(origin) {
  // Node clients omit Origin. Production browsers only connect from the game.
  return origin===undefined || origin==='https://dfe-c4-cup.onrender.com' ||
    /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(origin);
}

export function createRaceServer({countdown=7,reconnectMs=RECONNECT_MS,clock=()=>performance.now(),automatic=true}={}) {
  const rooms=new Map();
  const inProgress=()=>[...rooms.values()].filter(active).length;
  const wss=new WebSocketServer({
    noServer:true, maxPayload:2048,
    perMessageDeflate:{serverNoContextTakeover:true,clientNoContextTakeover:true,
      concurrencyLimit:4,threshold:750,zlibDeflateOptions:{level:1}}
  });
  const server=createServer((req,res)=>{
    if (req.url!=='/healthz'|| !['GET','HEAD'].includes(req.method)) {
      res.writeHead(404);res.end();return;
    }
    res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});
    res.end(JSON.stringify({ok:true,rooms:rooms.size,racing:inProgress(),connections:wss.clients.size}));
  });
  server.on('upgrade',(req,socket,head)=>{
    if (req.url!=='/ws'||!validOrigin(req.headers.origin)||wss.clients.size>=MAX_CLIENTS) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return;
    }
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
  });

  function disconnect(p,permanent,now) {
    const room=p.room;
    if (p.ws) {p.ws.driver=null;p.ws.unseated=now;p.ws=null;}
    if (permanent) {
      room.players=room.players.filter(b=>b!==p);
      if (!room.players.length) {rooms.delete(room.code);return}
      const slot=room.grid.find(b=>b.id===p.id);
      if (slot && active(room)) {
        slot.bot=true;
        const car=room.race.cars[p.slot];
        if(car.rider)room.race.driverAction('return',car);
      }
    } else {
      p.expires=now+reconnectMs;
    }
    if (p.id===room.host) room.host=(room.players.find(b=>b.ws)||room.players[0]).id;
    broadcast(room,lobby(room));
  }

  function bind(ws,p,now) {
    const old=p.ws;
    if(old && old!==ws) {
      old.driver=null;
      reject(old,'invalid_session','This seat reconnected on another device.');
      old.close(4001,'Session moved');
    }
    const room=p.room;
    p.ws=ws;ws.driver=p;p.away=false;p.lastInput=now;p.input=IDLE;
    if (!room.players.some(a=>a.id===room.host && a.ws)) room.host=p.id;
    send(ws,{type:'welcome',id:p.id,code:room.code,token:p.token});
    broadcast(room,lobby(room));
    if (room.race) send(ws,snapshot(room));
  }

  function seat(ws,m,now) {
    let room=rooms.get(codeOf(m.code));
    if (m.type==='resume') {
      const p=room?.players.find(player=>player.token===m.token);
      if(!p || (!p.ws && p.expires<=now)) return reject(ws,'invalid_session','Seat expired. Join with the room code again.');
      return bind(ws,p,now);
    }
    if(m.type==='create') {
      if (rooms.size>=MAX_ROOMS) return reject(ws,'busy','Server full. Try again shortly.');
      let code=nextCode();
      while(rooms.has(code)) code=nextCode();
      room={code,phase:'lobby',players:[],round:0,grid:[],settings:settings(m.settings)};
      rooms.set(code,room);
    } else {
      if (!room) return reject(ws,'not_found','Room not found. Check the five-character code.');
      if (room.phase!=='lobby')return reject(ws,'in_progress','That room is racing. Join after the host returns to the lobby.');
      if (room.players.length>=4)return reject(ws,'full','This room has four drivers already.');
    }
    const p={room,id:id(8),token:id(24)};
    updateDriver(p,m);
    room.players.push(p);
    bind(ws,p,now);
  }

  function message(ws,m,now) {
    if (!m || typeof m!=='object' || typeof m.type!=='string')return reject(ws,'bad_message','Invalid message.');
    if (m.type==='ping') {
      if (Number.isFinite(m.t))send(ws,{type:'pong',t:m.t});
      return;
    }
    const p=ws.driver;
    if (m.type==='leave') {
      if (p) disconnect(p,true,now);
      return send(ws,{type:'left'});
    }
    if (['create','join','resume'].includes(m.type)) {
      if (p) return reject(ws,'seated','Leave your current room first.');
      return seat(ws,m,now);
    }
    if(!p)return reject(ws,'not_seated','Join a room first.');
    const room=p.room;
    if (m.type==='input') {
      if (!active(room))return;
      p.away=m.away===true;
      p.lastInput=now;
      p.input={
        gas:Number.isFinite(m.gas)?clamp(m.gas,0,1):0,
        brake:Number.isFinite(m.brake)?clamp(m.brake,0,1):0,
        steer:Number.isFinite(m.steer)?clamp(m.steer,-1,1):0,
        handbrake:m.handbrake===true,tuck:m.tuck===true
      };
      return;
    }
    if (m.type==='action') {
      if (room.phase!=='race' || p.away) return;
      const race=room.race,car=race.cars[p.slot];
      if(['exit','return','bike','ebike','walk','bail','stand'].includes(m.action)){
        if(!race.driverAction(m.action,car))reject(ws,'mode',car.rider?.fall?'Wait for the slide to end.':'Slow down before switching.');
        else p.input=IDLE;
        return
      }
      if (car.rider||car.dnf||car.finishTime||car.serviceTime>0)return;
      if (m.action==='up'||m.action==='down')race.shift(m.action==='up'?1:-1,car);
      else if (m.action==='reset' && race.time-p.resetAt>=2) {
        race.resetCar(car);p.resetAt=race.time;
      } else if((m.action==='service'||m.action==='quick') && !race.service(car,m.action==='quick'?'quick':'full')) {
        reject(ws,'no_service','No repairs needed.');
      }
      return;
    }
    if (m.type==='driver') {
      if (room.phase!=='lobby')return reject(ws,'in_progress','Change your driver in the lobby.');
      updateDriver(p,m);broadcast(room,lobby(room));return;
    }
    if (room.host!==p.id)return reject(ws,'host_only','Only the host can manage this race.');
    if (m.type==='settings'&&room.phase==='lobby') {
      room.settings=settings(m.settings,room.settings);broadcast(room,lobby(room));return;
    }
    if (m.type==='start'&&!active(room)) {
      if (room.players.filter(a=>a.ws).length<2)return reject(ws,'need_drivers','Wait for at least two drivers to connect.');
      if (inProgress()>=MAX_ACTIVE)return reject(ws,'busy','The track server is busy. Try again shortly.');
      start(room,now,countdown);return;
    }
    if(m.type==='lobby' && room.phase==='results') {
      room.race=null;room.grid=[];phase(room,'lobby');return;
    }
    return reject(ws,'in_progress','Finish the current race before changing the room.');
  }

  wss.on('connection',ws=>{
    ws.unseated=clock();
    ws.live=true;
    let credits=180,last=clock();
    ws.on('pong',()=>{ws.live=true});
    ws.on('error',()=>ws.terminate());
    ws.on('close',()=>{if(ws.driver)disconnect(ws.driver,false,clock())});
    ws.on('message',(data,binary)=>{
      if(ws.readyState!==WebSocket.OPEN)return;
      const now=clock();
      credits=Math.min(180,credits+Math.max(0,now-last)*.1);
      last=now;
      if(binary)return ws.close(1003,'Only JSON text is accepted');
      let payload;
      try { payload=JSON.parse(data.toString()) }
      catch {return ws.close(1007,'Invalid JSON')}
      credits-=payload?.type==='input'?1:payload?.type==='action'?3:10;
      if(credits<0)return ws.close(1008,'Too many messages');
      message(ws,payload,now);
    });
  });

  function tick() {
    const now=clock();
    for(const room of rooms.values()){
      for(const p of room.players)if(!p.ws && now>=p.expires)disconnect(p,true,now);
      if (room.players.length)advance(room,now);
    }
  }
  const loop=automatic?setInterval(tick,16):null;
  const ping=setInterval(()=>{
    const now=clock();
    for(const ws of wss.clients) {
      if(!ws.live||(!ws.driver && now-ws.unseated>45000))ws.terminate();
      else if(ws.readyState===WebSocket.OPEN){ws.live=false;ws.ping()}
    }
  },PING_INTERVAL);
  function close() {
    clearInterval(loop);clearInterval(ping);
    for(const ws of wss.clients)ws.terminate();
    wss.close();rooms.clear();
    return new Promise(resolve=>server.close(resolve));
  }
  return {server,rooms,close,tick};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const instance=createRaceServer();
  instance.server.listen(Number(process.env.PORT)||10000,'0.0.0.0',()=>console.log('C4 Cup race server listening'));
  process.once('SIGTERM',()=>instance.close());
}
