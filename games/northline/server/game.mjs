import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const publicDirectory = existsSync(resolve(here, '../dist/physics.mjs')) ? resolve(here, '../dist') : resolve(here, '../public');
const load = name => import(pathToFileURL(resolve(publicDirectory, name)).href);
const { CAR_SPECS, createCar, stepCar, resolveObstacles, resolveCarCollision, drivePath } = await load('physics.mjs');
const { createCity, createCircuit, surfaceAt } = await load('world.mjs');
const { makeProgress, updateProgress, rankingProgress, nearestPathIndex, pointBehind } = await load('race-rules.mjs');

export const LIMITS = Object.freeze({ capacity:6, maxRooms:16, reconnectMs:30_000, staleInputMs:350, lobbyIdleMs:30*60_000, raceSeconds:480, finishSeconds:30, cruiseSeconds:2*3600 });
const cars = new Map(CAR_SPECS.map(car => [car.id, car]));
const worlds = new Map();
const worldFor = (mode, track) => {
  const key = mode === 'cruise' ? 'city' : track;
  if (!worlds.has(key)) worlds.set(key, key === 'city' ? createCity() : createCircuit(key));
  return worlds.get(key);
};
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const round = value => Math.round(value * 1000) / 1000;
const safeNumber = (value, fallback=0) => typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const codeChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => [...randomBytes(6)].map(value => codeChars[value % codeChars.length]).join('');
const publicProgress = p => ({target:p.target,passed:p.passed,laps:p.laps,finished:p.finished,lastGate:p.lastGate});
const stateKeys = ['x','y','heading','vx','vy','speed','slip','rpm','gear','damage','steering','yawRate','skidding','braking','reversing','throttle','reverseTimer','collisionCooldown'];
const carState = car => Object.fromEntries(stateKeys.map(key => [key, typeof car[key] === 'number' ? round(car[key]) : Boolean(car[key])]));
const idleInput = () => ({steer:0,throttle:0,brake:0,handbrake:false,automatic:true});
const parkInput = car => ({steer:0,throttle:0,brake:Math.abs(car.speed)>5?1:0,handbrake:true,automatic:true});

export function normalizeInput(input) {
  input = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  return { steer:clamp(safeNumber(input.steer),-1,1), throttle:clamp(safeNumber(input.throttle),0,1), brake:clamp(safeNumber(input.brake),0,1), handbrake:input.handbrake===true, automatic:true, gearUp:false, gearDown:false };
}
function identity(data) {
  const name = typeof data.name === 'string' ? data.name.replace(/[\u0000-\u001f\u007f<>\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,18) : '';
  const car = cars.has(data.car) ? data.car : 'metro';
  return {name:name||'Driver', car, color:typeof data.color==='string'&&/^#[0-9a-f]{6}$/i.test(data.color)?data.color:cars.get(car).color};
}
function normalizedOptions(data, previous={mode:'race',track:'harbor',laps:3}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {...previous};
  return { mode:['race','cruise'].includes(data.mode)?data.mode:previous.mode,
    track:['harbor','ridge','airfield'].includes(data.track)?data.track:previous.track,
    laps:[1,3,5].includes(data.laps)?data.laps:previous.laps };
}
class GameError extends Error {
  constructor(code,message,recoverable=true) { super(message);this.code=code;this.recoverable=recoverable; }
}
const fail = (code,message,recoverable=true) => {throw new GameError(code,message,recoverable);};

export function createGame({clock=Date.now,limits={}}={}) {
  const limitsUsed={...LIMITS,...limits}, rooms=new Map();
  const send=(peer,message)=>{if(peer&&!peer.closed)try{peer.send(message);}catch{ /* Socket close is handled by the transport. */ }};
  const roomView=room=>({code:room.code,hostId:room.hostId,phase:room.phase,options:{...room.options},roundId:room.roundId,players:[...room.players.values()].map(p=>({id:p.id,name:p.name,car:p.car,color:p.color,ready:p.id===room.hostId||p.ready,connected:Boolean(p.peer)}))});
  const broadcast=(room,message)=>{for(const p of room.players.values())send(p.peer,message);};
  const notifyRoom=room=>broadcast(room,{type:'room',room:roomView(room)});
  const playerFor=peer=>{
    const room=rooms.get(peer.roomCode),player=room?.players.get(peer.playerId);
    if(!room||!player||player.peer!==peer)fail('NOT_IN_ROOM','Create or join a room first.',false);
    return {room,player};
  };
  function chooseHost(room) {
    if(room.players.get(room.hostId)?.peer)return;
    const next=[...room.players.values()].find(p=>p.peer);
    if(next){room.hostId=next.id;next.ready=true;}
  }
  function sortedRacers(room) {
    return [...room.racers.values()].sort((a,b)=>{
      if(a.finishedAt!==null&&b.finishedAt!==null)return (a.finishedAt+a.penalty)-(b.finishedAt+b.penalty)||a.finishedAt-b.finishedAt||a.id.localeCompare(b.id);
      if(a.finishedAt!==null)return -1;
      if(b.finishedAt!==null)return 1;
      if(a.retired!==b.retired)return a.retired?1:-1;
      return rankingProgress(b.progress,b.vehicle,room.world.racePath)-rankingProgress(a.progress,a.vehicle,room.world.racePath)||a.grid-b.grid;
    });
  }
  function snapshot(room,now=clock()) {
    const ranked=sortedRacers(room);
    return {type:'snapshot',roundId:room.roundId,serverTime:now,elapsed:round(room.elapsed),countdown:round(Math.max(0,room.countdown)),phase:room.phase,mode:room.options.mode,track:room.options.mode==='cruise'?'city':room.options.track,laps:room.options.laps,
      cars:ranked.map((r,index)=>({id:r.id,car:r.car,color:r.color,name:r.name,connected:Boolean(room.players.get(r.id)?.peer),ack:r.ack,state:carState(r.vehicle),progress:publicProgress(r.progress),position:index+1,finishedAt:r.finishedAt===null?null:round(r.finishedAt),penalty:r.penalty,retired:r.retired})),
      traffic:room.traffic.map(r=>({id:r.id,car:r.car,color:r.color,state:carState(r.vehicle)})),
      finishRemaining:room.firstFinish===null?null:round(Math.max(0,limitsUsed.finishSeconds-(room.elapsed-room.firstFinish)))};
  }
  function attach(room,player,peer) {
    const previous=player.peer;
    if(previous&&previous!==peer){previous.roomCode=null;previous.playerId=null;previous.closed=true;previous.close?.(4001,'Session resumed elsewhere');}
    player.peer=peer;player.disconnectedAt=null;player.input=idleInput();player.inputAt=0;
    const currentRacer=room.racers.get(player.id);if(currentRacer)currentRacer.ack=player.receivedSeq;
    peer.playerId=player.id;peer.roomCode=room.code;peer.closed=false;room.updatedAt=clock();
    send(peer,{type:'welcome',id:player.id,code:room.code,token:player.token});
    chooseHost(room);notifyRoom(room);
    if(room.phase!=='lobby')send(peer,snapshot(room));
    if(room.phase==='results')send(peer,{type:'results',roundId:room.roundId,results:room.results});
  }
  function newPlayer(room,data,peer) {
    const player={id:randomUUID(),token:randomBytes(24).toString('base64url'),...identity(data),ready:false,peer:null,disconnectedAt:null,input:idleInput(),inputAt:0,receivedSeq:0};
    room.players.set(player.id,player);if(!room.hostId){room.hostId=player.id;player.ready=true;}
    if(room.phase==='racing'&&room.options.mode==='cruise')addRacer(room,player,room.racers.size);
    attach(room,player,peer);return player;
  }
  function addRacer(room,player,index) {
    const occupied=new Set([...room.racers.values()].map(r=>r.grid));
    if(occupied.has(index))index=Array.from({length:limitsUsed.capacity},(_,i)=>i).find(i=>!occupied.has(i))??0;
    const route=room.world.racePath;
    const grid=room.options.mode==='cruise'?{x:1100-Math.floor(index/2)*65,y:1980+(index%2?27:-27),heading:0}:pointBehind(route,35+Math.floor(index/2)*60);
    const lane=room.options.mode==='cruise'?0:(index%2?26:-26);
    const vehicle=createCar(player.car,grid.x-Math.sin(grid.heading)*lane,grid.y+Math.cos(grid.heading)*lane,grid.heading);
    vehicle.color=player.color;
    const progress=makeProgress(route);progress._lastX=vehicle.x;progress._lastY=vehicle.y;
    room.racers.set(player.id,{id:player.id,name:player.name,car:player.car,color:player.color,vehicle,progress,grid:index,finishedAt:null,penalty:0,recoverAfter:0,ack:player.receivedSeq,retired:false,reason:''});
  }
  function addTraffic(room) {
    if(room.options.mode!=='cruise')return;
    for(let i=0;i<8;i++){
      const path=room.world.trafficRoutes[i%room.world.trafficRoutes.length],index=Math.floor((i*.233%1)*path.length),p=path[index],next=path[(index+1)%path.length],heading=Math.atan2(next.y-p.y,next.x-p.x),spec=CAR_SPECS[i%3];
      const vehicle=createCar(spec,p.x-Math.sin(heading)*26,p.y+Math.cos(heading)*26,heading);
      vehicle.aiTarget=(index+1)%path.length;
      room.traffic.push({id:`traffic-${i}`,car:spec.id,color:['#b7c5b3','#ad735f','#8da4b7','#bfb488'][i%4],vehicle,path,cruise:105+(i%4)*18});
    }
  }
  function start(room) {
    if(room.phase!=='lobby')fail('ALREADY_STARTED','This room is already driving. Return to the lobby first.');
    const connected=[...room.players.values()].filter(p=>p.peer);
    if(connected.length<(room.options.mode==='race'?2:1))fail('NOT_ENOUGH_PLAYERS','Circuit races need at least two drivers. Invite a friend or choose City cruise.');
    if(connected.some(p=>p.id!==room.hostId&&!p.ready))fail('NOT_READY','Wait for every connected driver to be ready.');
    for(const p of room.players.values())if(!p.peer)room.players.delete(p.id);
    room.world=worldFor(room.options.mode,room.options.track);room.roundId=randomUUID();room.countdown=room.options.mode==='race'?3:0;room.elapsed=0;room.firstFinish=null;room.results=null;room.phase=room.countdown?'countdown':'racing';room.racers.clear();room.traffic=[];
    connected.forEach((p,index)=>{p.input=idleInput();p.inputAt=0;addRacer(room,p,index);});addTraffic(room);
    notifyRoom(room);broadcast(room,snapshot(room));
  }
  function finishRound(room,reason='') {
    if(room.phase==='results')return;
    room.results=sortedRacers(room).map((r,index)=>({id:r.id,name:r.name,car:r.car,position:index+1,finished:r.finishedAt!==null,time:r.finishedAt===null?null:round(r.finishedAt+r.penalty),penalty:r.penalty,reason:r.finishedAt!==null?'Finished':r.reason||reason||'Did not finish'}));
    room.phase='results';room.updatedAt=clock();
    for(const r of room.racers.values()){r.vehicle.vx=0;r.vehicle.vy=0;r.vehicle.speed=0;}
    notifyRoom(room);broadcast(room,snapshot(room));broadcast(room,{type:'results',roundId:room.roundId,results:room.results});
  }
  function leave(peer,explicit=true) {
    const room=rooms.get(peer.roomCode),player=room?.players.get(peer.playerId);
    peer.roomCode=null;peer.playerId=null;
    if(!room||!player||player.peer!==peer)return;
    player.peer=null;player.input=idleInput();player.inputAt=0;player.disconnectedAt=clock();
    if(explicit){room.players.delete(player.id);const r=room.racers.get(player.id);if(r){r.retired=true;r.reason='Left the room';if(room.options.mode==='cruise')room.racers.delete(player.id);}}
    chooseHost(room);room.updatedAt=clock();
    if(!room.players.size){rooms.delete(room.code);return;}
    notifyRoom(room);
  }
  function receive(peer,data) {
    try {
      if(!data||typeof data!=='object'||Array.isArray(data)||typeof data.type!=='string')fail('BAD_MESSAGE','Send a valid game message.');
      if(data.type==='ping'){send(peer,{type:'pong',sent:safeNumber(data.sent)});return;}
      if(data.type==='leave'){leave(peer,true);return;}
      if(['create','join','resume'].includes(data.type)){
        if(peer.roomCode)fail('ALREADY_IN_ROOM','Leave the current room before joining another.');
        if(data.type==='create'){
          if(rooms.size>=limitsUsed.maxRooms)fail('SERVER_FULL','All rooms are busy. Try again in a moment.',false);
          let code;do{code=newCode();}while(rooms.has(code));
          const room={code,hostId:null,players:new Map(),options:normalizedOptions(data.options),phase:'lobby',roundId:null,world:null,racers:new Map(),traffic:[],elapsed:0,countdown:0,firstFinish:null,results:null,updatedAt:clock()};
          rooms.set(code,room);newPlayer(room,data,peer);return;
        }
        const code=typeof data.code==='string'?data.code.trim().toUpperCase():'';
        const room=rooms.get(code);if(!room)fail('ROOM_NOT_FOUND','That room has closed or the server restarted. Ask the host for a new code.',false);
        if(data.type==='resume'){
          const player=typeof data.token==='string'?[...room.players.values()].find(p=>p.token===data.token):null;
          if(!player)fail('INVALID_SESSION','This seat is no longer available. Join the room again.',false);
          if(player.disconnectedAt!==null&&clock()-player.disconnectedAt>limitsUsed.reconnectMs)fail('SESSION_EXPIRED','Your reconnect window expired. Join the room again.',false);
          attach(room,player,peer);return;
        }
        if(room.phase!=='lobby'&&!(room.options.mode==='cruise'&&room.phase==='racing'))fail('RACE_IN_PROGRESS','This race is underway. Ask the host to return to the lobby, then join again.',false);
        if(room.players.size>=limitsUsed.capacity)fail('ROOM_FULL','This room already has six drivers. Ask the host to open another room.',false);
        newPlayer(room,data,peer);return;
      }
      const {room,player}=playerFor(peer),isHost=player.id===room.hostId;
      if(data.type==='input'){
        if(!Number.isSafeInteger(data.seq)||data.seq<0||data.seq>0x7fffffff)fail('BAD_INPUT','Input sequence is invalid.');
        if(data.seq<=player.receivedSeq)return;
        player.receivedSeq=data.seq;player.input=normalizeInput(data.input);player.inputAt=clock();room.updatedAt=clock();return;
      }
      if(data.type==='ready'){
        if(room.phase!=='lobby')fail('NOT_IN_LOBBY','Readiness can change in the lobby.');
        player.ready=isHost||data.ready===true;room.updatedAt=clock();notifyRoom(room);return;
      }
      if(data.type==='car'){
        if(room.phase!=='lobby')fail('NOT_IN_LOBBY','Choose your next car in the lobby.');
        const change=identity({...data,name:player.name});player.car=change.car;player.color=change.color;player.ready=isHost;room.updatedAt=clock();notifyRoom(room);return;
      }
      if(data.type==='configure'){
        if(!isHost)fail('HOST_ONLY','Only the host can change this room.');
        if(room.phase!=='lobby')fail('NOT_IN_LOBBY','Return to the lobby before changing the event.');
        room.options=normalizedOptions(data.options,room.options);for(const p of room.players.values())p.ready=p.id===room.hostId;room.updatedAt=clock();notifyRoom(room);return;
      }
      if(data.type==='start'){
        if(!isHost)fail('HOST_ONLY','Only the host can start the event.');start(room);return;
      }
      if(data.type==='lobby'){
        if(!isHost)fail('HOST_ONLY','Only the host can bring everyone back to the lobby.');
        room.phase='lobby';room.racers.clear();room.traffic=[];room.results=null;room.countdown=0;room.elapsed=0;room.roundId=null;
        for(const p of room.players.values()){p.ready=p.id===room.hostId;p.input=idleInput();p.inputAt=0;}room.updatedAt=clock();notifyRoom(room);return;
      }
      if(data.type==='recover'){
        const r=room.racers.get(player.id);
        if(room.phase!=='racing'||!r||r.finishedAt!==null||r.retired)return;
        if(room.elapsed<r.recoverAfter)fail('RECOVERY_COOLDOWN','Wait a moment before recovering again.');
        const path=room.world.racePath,index=room.options.mode==='cruise'?nearestPathIndex(path,r.vehicle.x,r.vehicle.y):r.progress.lastGate,p=path[index],next=path[(index+1)%path.length];
        Object.assign(r.vehicle,{x:p.x,y:p.y,heading:Math.atan2(next.y-p.y,next.x-p.x),vx:0,vy:0,speed:0,yawRate:0,slip:0,steering:0,reverseTimer:0});
        r.progress._lastX=p.x;r.progress._lastY=p.y;r.recoverAfter=room.elapsed+2;if(room.options.mode==='race')r.penalty+=4;
        player.input=idleInput();player.inputAt=0;r.ack=player.receivedSeq;broadcast(room,snapshot(room));return;
      }
      fail('UNKNOWN_MESSAGE','This action is not supported. Refresh the game if it is out of date.');
    } catch(error) {
      if(!(error instanceof GameError))throw error;
      send(peer,{type:'error',code:error.code,message:error.message,recoverable:error.recoverable});
    }
  }
  function tick(dt=1/30,now=clock()) {
    dt=clamp(safeNumber(dt),0,.1);
    for(const room of rooms.values()){
      for(const p of room.players.values())if(!p.peer&&p.disconnectedAt!==null&&now-p.disconnectedAt>limitsUsed.reconnectMs){
        room.players.delete(p.id);const r=room.racers.get(p.id);if(r){r.retired=true;r.reason='Disconnected';r.vehicle.vx=r.vehicle.vy=r.vehicle.speed=0;if(room.options.mode==='cruise')room.racers.delete(p.id);}
        chooseHost(room);notifyRoom(room);
      }
      if(!room.players.size){rooms.delete(room.code);continue;}
      if((room.phase==='lobby'||room.phase==='results')&&now-room.updatedAt>limitsUsed.lobbyIdleMs){
        broadcast(room,{type:'error',code:'ROOM_EXPIRED',message:'This inactive room has closed. Create a new room to keep driving.',recoverable:false});
        for(const p of room.players.values()){if(p.peer){p.peer.roomCode=null;p.peer.playerId=null;}}rooms.delete(room.code);continue;
      }
      if(room.phase==='countdown'){
        room.countdown=Math.max(0,room.countdown-dt);for(const r of room.racers.values())r.ack=room.players.get(r.id)?.receivedSeq??r.ack;
        if(room.countdown<.0001){room.countdown=0;room.phase='racing';notifyRoom(room);}continue;
      }
      if(room.phase!=='racing')continue;
      room.elapsed+=dt;
      const active=[...room.racers.values()].filter(r=>!r.retired&&r.finishedAt===null);
      for(const r of active){
        const p=room.players.get(r.id),fresh=p?.peer&&now-p.inputAt<=limitsUsed.staleInputMs;
        const input=fresh?p.input:parkInput(r.vehicle);
        if(!fresh&&Math.abs(r.vehicle.speed)<5){r.vehicle.vx=r.vehicle.vy=r.vehicle.speed=0;r.vehicle.reverseTimer=0;}
        stepCar(r.vehicle,input,dt,surfaceAt(room.world,r.vehicle.x,r.vehicle.y));resolveObstacles(r.vehicle,room.world.obstacles,room.world);r.ack=p?.receivedSeq??r.ack;
      }
      for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++)resolveCarCollision(active[i].vehicle,active[j].vehicle);
      for(const traffic of room.traffic){
        let targetSpeed=traffic.cruise;
        for(const other of [...active.map(r=>r.vehicle),...room.traffic.map(r=>r.vehicle)])if(other!==traffic.vehicle){const dx=other.x-traffic.vehicle.x,dy=other.y-traffic.vehicle.y,forward=dx*Math.cos(traffic.vehicle.heading)+dy*Math.sin(traffic.vehicle.heading),side=Math.abs(-dx*Math.sin(traffic.vehicle.heading)+dy*Math.cos(traffic.vehicle.heading));if(forward>0&&forward<90&&side<30)targetSpeed=forward<40?0:Math.min(targetSpeed,65);}
        stepCar(traffic.vehicle,drivePath(traffic.vehicle,traffic.path,{targetSpeed,laneOffset:26}),dt,surfaceAt(room.world,traffic.vehicle.x,traffic.vehicle.y));resolveObstacles(traffic.vehicle,room.world.obstacles,room.world);
        for(const r of active)resolveCarCollision(r.vehicle,traffic.vehicle);
      }
      if(room.options.mode==='race'){
        for(const r of active){updateProgress(r.progress,r.vehicle,room.world.racePath,{radius:room.world.trackWidth*.48,laps:room.options.laps});if(r.progress.finished){r.finishedAt=room.elapsed;r.vehicle.vx=r.vehicle.vy=r.vehicle.speed=0;if(room.firstFinish===null)room.firstFinish=room.elapsed;}}
        if([...room.racers.values()].every(r=>r.finishedAt!==null||r.retired))finishRound(room,'Did not finish');
        else if(room.firstFinish!==null&&room.elapsed-room.firstFinish>=limitsUsed.finishSeconds)finishRound(room,'Finish window expired');
        else if(room.elapsed>=limitsUsed.raceSeconds)finishRound(room,'Race time limit reached');
      }else if(room.elapsed>=limitsUsed.cruiseSeconds)finishRound(room,'Cruise session complete');
    }
  }
  function broadcastSnapshots(now=clock()){for(const room of rooms.values())if(room.phase==='countdown'||room.phase==='racing')broadcast(room,snapshot(room,now));}
  function shutdown(){for(const room of rooms.values())broadcast(room,{type:'error',code:'SERVER_RESTARTING',message:'The server is restarting. Reconnect, then create a new room if this one has closed.',recoverable:true});rooms.clear();}
  return {rooms,limits:limitsUsed,receive,disconnect:peer=>leave(peer,false),tick,snapshot,roomView,broadcastSnapshots,shutdown};
}
