import { createServer as createHTTPServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createMatch, step, sanitizeInput } from './public/sim.mjs';
import { HEROES, VERSION } from './public/data.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const MIME = { '.html':'text/html; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.webp':'image/webp', '.json':'application/json; charset=utf-8', '.woff2':'font/woff2', '.ico':'image/x-icon' };
const heroIds = HEROES.map(h => h.id);
const neutral = () => ({ mx:0, my:0, ax:1, ay:0, attack:false, cast:[], dash:false, recall:false, buy:-1 });
const cleanName = value => String(value || 'Player').replace(/[\u0000-\u001f\u007f<>]/g,'').trim().slice(0,20) || 'Player';
const validHero = value => heroIds.includes(value) ? value : heroIds[0];
const validDifficulty = value => ({easy:'relaxed',hard:'veteran',relaxed:'relaxed',standard:'standard',veteran:'veteran'})[value] || 'standard';
const token = () => randomBytes(24).toString('base64url');
const id = () => randomBytes(8).toString('hex');
const roomAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

class Budget {
  constructor(rate,capacity,now){ this.rate=rate; this.capacity=capacity; this.tokens=capacity; this.at=now; }
  take(now){ this.tokens=Math.min(this.capacity,this.tokens+(now-this.at)*this.rate/1000); this.at=now; if(this.tokens<1)return false; this.tokens--;return true; }
}

/** One in-memory authority. Rooms are deliberately ephemeral; no accounts or database. */
export async function createGameServer({
  port=Number(process.env.PORT)||3000, host='0.0.0.0', staticDir=resolve(here,'public'),
  maxRooms=24, maxConnections=160, now=()=>Date.now(), autoTick=true,
  reconnectMs=60000, heartbeatMs=15000, logger=console,
}={}) {
  const rooms=new Map(), sockets=new Set(), upgrades=new Map();
  const staticRoot=await realpath(staticDir);
  let closing=false, tickCount=0, accumulator=0, lastTick=now();
  const send=(ws,packet)=>{
    if(!ws || ws.readyState!==WebSocket.OPEN)return;
    if(ws.bufferedAmount>512*1024){ws.close(1013,'Connection is too slow');return;}
    ws.send(typeof packet==='string'?packet:JSON.stringify(packet));
  };
  const fail=(ws,code,message)=>send(ws,{type:'error',code,message});
  const http=(res,status,body,type='text/plain; charset=utf-8')=>{
    res.writeHead(status,{'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff'});res.end(body);
  };
  const server=createHTTPServer(async(req,res)=>{
    if(!['GET','HEAD'].includes(req.method)){http(res,405,'Use GET or HEAD.');return;}
    let path;try{path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{http(res,400,'Invalid path');return;}
    if(path==='/health'){
      const result={ok:!closing,service:'riftline',version:VERSION,rooms:rooms.size,players:[...rooms.values()].reduce((n,r)=>n+r.players.filter(p=>p.ws).length,0),simulationHz:30,snapshotHz:15};
      http(res,closing?503:200,req.method==='HEAD'?'':JSON.stringify(result),'application/json; charset=utf-8');return;
    }
    if(path==='/ws'){http(res,426,'Use WebSocket.');return;}
    if(path==='/')path='/index.html';
    const candidate=resolve(staticRoot,'.'+path);
    if(path.includes('\0')||path.split('/').some(p=>p.startsWith('.'))||!candidate.startsWith(staticRoot+sep)){http(res,403,'Not available');return;}
    try{
      const file=await realpath(candidate);if(!file.startsWith(staticRoot+sep)){http(res,403,'Not available');return;}
      const details=await stat(file);if(!details.isFile()){http(res,404,'Not found');return;}
      res.writeHead(200,{'content-type':MIME[extname(file)]||'application/octet-stream','content-length':details.size,'cache-control':'no-cache','x-content-type-options':'nosniff','referrer-policy':'same-origin'});
      if(req.method==='HEAD'){res.end();return;}
      const stream=createReadStream(file);stream.on('error',()=>res.destroy());stream.pipe(res);
    }catch(error){if(!res.headersSent)http(res,error.code==='ENOENT'?404:500,error.code==='ENOENT'?'Not found':'Unable to read file');else res.destroy();}
  });
  const wss=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false});
  server.on('upgrade',(req,socket,head)=>{
    const reject=(status,reason)=>socket.end(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    if(closing||sockets.size>=maxConnections){reject(503,'Unavailable');return;}
    if(req.url!=='/ws'){reject(404,'Not Found');return;}
    if(req.headers.origin){
      let origin;try{origin=new URL(req.headers.origin);}catch{reject(403,'Forbidden');return;}
      if(!['http:','https:'].includes(origin.protocol)||origin.host!==req.headers.host){reject(403,'Forbidden');return;}
    }
    const address=req.socket.remoteAddress||'unknown';
    if(!upgrades.has(address)){if(upgrades.size>=1024)upgrades.delete(upgrades.keys().next().value);upgrades.set(address,new Budget(3,30,now()));}
    if(!upgrades.get(address).take(now())){reject(429,'Too Many Requests');return;}
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws));
  });
  const lobbyFor=(room,player)=>({type:'lobby',code:room.code,hostId:room.hostId,selfId:player.id,difficulty:room.difficulty,phase:room.state?.phase||'lobby',players:room.players.map(p=>({id:p.id,slot:p.slot,name:p.name,heroId:p.heroId,team:Math.floor(p.slot/3),connected:!!p.ws}))});
  const broadcastLobby=room=>{for(const p of room.players)if(p.ws)send(p.ws,lobbyFor(room,p));};
  const connected=room=>room.players.filter(p=>p.ws);
  const getPair=ws=>{const room=rooms.get(ws.roomCode);return [room,room?.players.find(p=>p.id===ws.playerId)];};
  const chooseHost=room=>{if(!room.players.some(p=>p.id===room.hostId&&p.ws))room.hostId=connected(room)[0]?.id||room.players[0]?.id||null;};
  const removePlayer=(room,player)=>{
    if(room.state?.heroes[player.slot])room.state.heroes[player.slot].bot=true;
    room.players=room.players.filter(p=>p!==player);chooseHost(room);
  };
  const detach=(ws,permanent=false)=>{
    const [room,player]=getPair(ws);ws.roomCode=null;ws.playerId=null;
    if(!room||!player||player.ws!==ws)return;
    player.ws=null;player.input=neutral();player.disconnectedAt=now();
    if(room.state?.heroes[player.slot])room.state.heroes[player.slot].bot=true;
    if(permanent)removePlayer(room,player);
    chooseHost(room);room.emptyAt=connected(room).length?null:now();broadcastLobby(room);
  };
  const assign=(ws,room,player,requestId)=>{
    player.ws=ws;player.disconnectedAt=null;player.lastInput=now();player.input=neutral();player.seq=-1;
    ws.roomCode=room.code;ws.playerId=player.id;room.emptyAt=null;room.lastActive=now();chooseHost(room);
    clearTimeout(ws.handshake);
    send(ws,{type:'session',code:room.code,token:player.token,playerId:`h${player.slot}`,selfId:player.id,requestId});
    broadcastLobby(room);
  };
  const freeSlot=(room,team)=>{
    const used=new Set(room.players.map(p=>p.slot));
    const teams=Number.isInteger(team)&&team>=0&&team<=1?[team]:[0,1].sort((a,b)=>room.players.filter(p=>Math.floor(p.slot/3)===a).length-room.players.filter(p=>Math.floor(p.slot/3)===b).length);
    for(const t of teams)for(let slot=t*3;slot<t*3+3;slot++)if(!used.has(slot))return slot;
    return -1;
  };
  const heroTaken=(room,heroId,slot,except)=>room.players.some(p=>p!==except&&Math.floor(p.slot/3)===Math.floor(slot/3)&&p.heroId===heroId);
  const safeHero=(room,preferred,slot)=>heroTaken(room,preferred,slot)?heroIds.find(h=>!heroTaken(room,h,slot)):preferred;
  const makePlayer=(data,slot,heroId)=>({id:id(),token:token(),slot,heroId,name:cleanName(data.name),ws:null,input:neutral(),lastInput:now(),seq:-1,disconnectedAt:null});
  const startRoom=(room)=>{
    const roster=Array.from({length:6},(_,slot)=>({heroId:null,name:'',bot:true}));
    for(const player of room.players)roster[player.slot]={heroId:player.heroId,name:player.name,bot:!player.ws};
    for(let team=0;team<2;team++){
      const used=new Set(roster.slice(team*3,team*3+3).map(p=>p.heroId).filter(Boolean));
      for(let slot=team*3;slot<team*3+3;slot++)if(!roster[slot].heroId){
        const heroId=heroIds.find((h,i)=>!used.has(h)&&i>=team*3)||heroIds.find(h=>!used.has(h));
        used.add(heroId);roster[slot]={heroId,name:`${HEROES.find(h=>h.id===heroId).name} · BOT`,bot:true};
      }
    }
    room.state=createMatch({roster,difficulty:room.difficulty});room.lastActive=now();
    for(const player of room.players){player.input=neutral();send(player.ws,{type:'start',code:room.code,playerId:`h${player.slot}`,state:room.state});}
  };
  const handle=(ws,data)=>{
    if(data.type==='ping'){send(ws,{type:'pong',at:data.at});return;}
    let [room,player]=getPair(ws);
    if(data.type==='create'){
      if(room){fail(ws,'already_in_room','Leave your current room first.');return;}
      if(rooms.size>=maxRooms){fail(ws,'server_full','All arenas are occupied. Try again shortly.');return;}
      let code;do{code=Array.from(randomBytes(6),n=>roomAlphabet[n%roomAlphabet.length]).join('');}while(rooms.has(code));
      room={code,players:[],hostId:null,state:null,difficulty:validDifficulty(data.difficulty),lastActive:now(),emptyAt:null};
      player=makePlayer(data,0,validHero(data.heroId));room.players.push(player);room.hostId=player.id;rooms.set(code,room);assign(ws,room,player,data.requestId);return;
    }
    if(data.type==='join'){
      if(room){fail(ws,'already_in_room','Leave your current room first.');return;}
      room=rooms.get(String(data.code||'').trim().toUpperCase());
      if(!room){fail(ws,'room_missing','Room not found. Check the six-character code.');return;}
      if(room.state){fail(ws,'match_started','This match has already started. Only reconnecting players can return.');return;}
      const slot=freeSlot(room,data.team);
      if(slot<0){fail(ws,'room_full',Number.isInteger(data.team)?'That team is full. Choose the other team.':'This room already has six players.');return;}
      const preferred=validHero(data.heroId);
      player=makePlayer(data,slot,safeHero(room,preferred,slot));room.players.push(player);assign(ws,room,player,data.requestId);
      if(player.heroId!==preferred)send(ws,{type:'notice',message:`${HEROES.find(h=>h.id===preferred).name} is already on your team. ${HEROES.find(h=>h.id===player.heroId).name} has been selected; you can change heroes in the lobby.`});return;
    }
    if(data.type==='resume'){
      if(room){fail(ws,'already_in_room','Already connected to a room.');return;}
      room=rooms.get(String(data.code||'').trim().toUpperCase());
      player=room?.players.find(p=>p.token===data.token&&typeof data.token==='string');
      if(!room||!player||(!player.ws&&now()-(player.disconnectedAt??0)>reconnectMs)){fail(ws,'resume_expired','Your reconnect window has expired. Create or join a new room.');return;}
      if(player.ws&&player.ws!==ws){const old=player.ws;old.roomCode=null;old.playerId=null;old.close(4002,'Session opened in another tab');}
      if(room.state?.heroes[player.slot])room.state.heroes[player.slot].bot=false;
      assign(ws,room,player,data.requestId);
      if(room.state)send(ws,{type:'start',code:room.code,playerId:`h${player.slot}`,state:room.state});return;
    }
    if(data.type==='leave'){
      detach(ws,true);send(ws,{type:'left'});
      clearTimeout(ws.handshake);ws.handshake=setTimeout(()=>{if(!ws.roomCode)ws.close(1000,'Idle connection closed');},30000);ws.handshake.unref();return;
    }
    if(!room||!player){fail(ws,'no_room','Create or join a room first.');return;}
    if(data.type==='select'){
      if(room.state&&room.state.phase!=='ended'){fail(ws,'match_started','Hero and team changes are available in the lobby.');return;}
      let slot=player.slot;
      if(Number.isInteger(data.team)&&[0,1].includes(data.team)&&data.team!==Math.floor(slot/3))slot=freeSlot(room,data.team);
      if(slot<0){fail(ws,'team_full','That team has three players already.');return;}
      const heroId=data.heroId===undefined?player.heroId:validHero(data.heroId);
      if(heroTaken(room,heroId,slot,player)){fail(ws,'hero_taken','A teammate already selected that hero. Choose another.');return;}
      player.slot=slot;player.heroId=heroId;
      if(data.name!==undefined)player.name=cleanName(data.name);
      if(data.difficulty!==undefined&&room.hostId===player.id)room.difficulty=validDifficulty(data.difficulty);
      room.lastActive=now();broadcastLobby(room);return;
    }
    if(data.type==='start'){
      if(room.hostId!==player.id){fail(ws,'host_only','Only the room host can start the match.');return;}
      if(room.state&&room.state.phase!=='ended'){fail(ws,'match_started','The match is already running.');return;}
      startRoom(room);return;
    }
    if(data.type==='input'){
      if(!room.state||room.state.phase==='ended')return;
      if(Number.isInteger(data.seq)){if(data.seq<=player.seq)return;player.seq=data.seq;}
      const incoming=sanitizeInput(data.input||{});
      // Preserve one-shot actions received between ticks, but never replay them.
      incoming.cast=[...new Set([...(player.input.cast||[]),...(incoming.cast||[])])].slice(0,4);
      incoming.dash=!!(incoming.dash||player.input.dash);incoming.recall=!!(incoming.recall||player.input.recall);
      if(incoming.buy===-1&&player.input.buy!==-1)incoming.buy=player.input.buy;
      player.input=incoming;player.lastInput=now();room.lastActive=now();return;
    }
    fail(ws,'unknown_action','Unknown room action.');
  };
  wss.on('connection',ws=>{
    sockets.add(ws);ws.alive=true;
    const messages=new Budget(70,120,now()),commands=new Budget(5,15,now());
    ws.handshake=setTimeout(()=>{if(!ws.roomCode)ws.close(4001,'Join a room to keep this connection open');},30000);ws.handshake.unref();
    ws.on('pong',()=>{ws.alive=true;});
    ws.on('message',(raw,binary)=>{
      if(binary){ws.close(1003,'JSON messages required');return;}
      if(!messages.take(now())){ws.close(1008,'Message rate exceeded');return;}
      let data;try{data=JSON.parse(raw.toString());}catch{ws.close(1007,'Invalid JSON');return;}
      if(!data||typeof data!=='object'||Array.isArray(data)||typeof data.type!=='string'){ws.close(1008,'Invalid message');return;}
      if(!['input','ping'].includes(data.type)&&!commands.take(now())){fail(ws,'rate_limit','Too many lobby actions. Wait a moment.');return;}
      try{handle(ws,data);}catch(error){logger?.error?.('Riftline message failed',error);fail(ws,'server_error','The server could not complete that action.');}
    });
    ws.on('close',()=>{clearTimeout(ws.handshake);sockets.delete(ws);detach(ws);});
    ws.on('error',()=>{});
    send(ws,{type:'hello',version:VERSION,simulationHz:30,snapshotHz:15});
  });
  const tick=()=>{
    const time=now();accumulator=Math.min(accumulator+Math.max(0,(time-lastTick)/1000),4/30);lastTick=time;
    while(accumulator>=1/30){
      accumulator-=1/30;tickCount++;
      for(const room of rooms.values())if(room.state&&room.state.phase!=='ended'&&connected(room).length){
        const inputs={};
        for(const player of room.players)if(player.ws){
          inputs[`h${player.slot}`]=time-player.lastInput>300?neutral():{...player.input,cast:[...player.input.cast]};
          player.input.cast=[];player.input.dash=false;player.input.recall=false;player.input.buy=-1;
        }
        step(room.state,1/30,inputs);
        if(tickCount%2===0||room.state.phase==='ended'){
          const packet=JSON.stringify({type:'snapshot',code:room.code,state:room.state});for(const player of room.players)send(player.ws,packet);
        }
      }
    }
  };
  const cleanup=()=>{
    const time=now();
    for(const room of rooms.values()){
      let changed=false;
      for(const player of [...room.players])if(!player.ws&&time-(player.disconnectedAt??time)>reconnectMs){removePlayer(room,player);changed=true;}
      if(changed)broadcastLobby(room);
      if((!connected(room).length&&time-(room.emptyAt??room.lastActive)>Math.max(reconnectMs+1000,90000))||time-room.lastActive>30*60*1000){
        for(const player of room.players){send(player.ws,{type:'error',code:'room_expired',message:'This room expired after inactivity.'});if(player.ws){player.ws.roomCode=null;player.ws.playerId=null;player.ws.close(1000,'Room expired');}}
        rooms.delete(room.code);
      }
    }
    for(const [address,budget] of upgrades)if(time-budget.at>300000)upgrades.delete(address);
  };
  const timer=autoTick?setInterval(tick,1000/60):null;timer?.unref();
  const cleanupTimer=setInterval(cleanup,5000);cleanupTimer.unref();
  const heartbeat=setInterval(()=>{
    for(const ws of sockets){if(!ws.alive){ws.terminate();continue;}ws.alive=false;if(ws.readyState===WebSocket.OPEN)ws.ping();}
  },heartbeatMs);heartbeat.unref();
  const listen=()=>new Promise((resolveListen,reject)=>{
    if(server.listening){resolveListen(server.address());return;}
    server.once('error',reject);server.listen(port,host,()=>{server.off('error',reject);resolveListen(server.address());});
  });
  const close=async()=>{
    closing=true;clearInterval(timer);clearInterval(cleanupTimer);clearInterval(heartbeat);
    for(const ws of sockets){clearTimeout(ws.handshake);send(ws,{type:'error',code:'server_restart',message:'The arena server is restarting. This match will not persist.'});ws.terminate();}
    await new Promise(resolveClose=>wss.close(()=>resolveClose()));
    if(server.listening)await new Promise(resolveClose=>server.close(resolveClose));
    rooms.clear();
  };
  return {server,wss,rooms,listen,close,tick,cleanup};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const args=process.argv.slice(2),option=name=>{const index=args.indexOf(name);return index>=0?args[index+1]:args.find(value=>value.startsWith(name+'='))?.slice(name.length+1);};
  const requestedPort=option('--port'),requestedHost=option('--host'),options={};
  if(requestedPort!==undefined){const value=Number(requestedPort);if(!Number.isInteger(value)||value<0||value>65535)throw new Error('--port must be between 0 and 65535');options.port=value;}
  if(requestedHost)options.host=requestedHost;
  const app=await createGameServer(options);const address=await app.listen();
  console.log(`Riftline ${VERSION} listening on ${address.address}:${address.port}`);
  for(const signal of ['SIGTERM','SIGINT'])process.once(signal,async()=>{await app.close();process.exit(0);});
}
