import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createGameServer } from '../server.mjs';
import { Network } from '../public/network.mjs';

const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check,label,timeout=2500){const start=Date.now();while(Date.now()-start<timeout){const result=check();if(result)return result;await pause(10);}throw new Error(`Timed out: ${label}`);}
async function client(url){
  const ws=new WebSocket(url), messages=[];ws.on('message',data=>messages.push(JSON.parse(data.toString())));
  await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
  return {ws,messages,send:data=>ws.send(JSON.stringify(data)),wait:(type,predicate=()=>true)=>until(()=>messages.find(p=>p.type===type&&predicate(p)),type),last:type=>messages.findLast(p=>p.type===type),clear:()=>{messages.length=0;}};
}

test('six real clients share one authority; room isolation, host control, ownership, and reconnect',async t=>{
  const app=await createGameServer({port:0,host:'127.0.0.1',logger:null});const address=await app.listen();
  const url=`ws://127.0.0.1:${address.port}/ws`, peers=[];
  t.after(async()=>{for(const peer of peers)peer.ws.terminate();await app.close();});
  const host=await client(url);peers.push(host);host.send({type:'create',name:'Host',heroId:'rook',difficulty:'standard'});
  const session=await host.wait('session'),code=session.code;assert.match(code,/^[A-Z2-9]{6}$/);
  for(let i=1;i<6;i++){
    const peer=await client(url);peers.push(peer);peer.send({type:'join',code,name:`Player ${i}`,heroId:['rook','vesper','volt','briar','shade','forge'][i]});await peer.wait('session');
  }
  await until(()=>host.last('lobby')?.players.length===6,'six slots occupied');
  const lobby=host.last('lobby');assert.equal(lobby.players.filter(p=>p.team===0).length,3);assert.equal(lobby.players.filter(p=>p.team===1).length,3);
  for(const team of [0,1])assert.equal(new Set(lobby.players.filter(p=>p.team===team).map(p=>p.heroId)).size,3);
  const seventh=await client(url);peers.push(seventh);seventh.send({type:'join',code,name:'Seventh'});assert.equal((await seventh.wait('error')).code,'room_full');
  const other=await client(url);peers.push(other);other.send({type:'create',name:'Other room',heroId:'briar'});const otherSession=await other.wait('session');assert.notEqual(otherSession.code,code);
  peers[1].send({type:'start'});assert.equal((await peers[1].wait('error')).code,'host_only');
  host.send({type:'start'});await Promise.all(peers.slice(0,6).map(p=>p.wait('start')));
  const room=app.rooms.get(code);assert.equal(room.state.heroes.length,6);assert.equal(room.state.heroes.filter(h=>!h.bot).length,6);
  const starts=peers.slice(0,6).map(p=>p.last('start'));assert.equal(new Set(starts.map(p=>p.playerId)).size,6);
  assert.equal(other.messages.some(p=>p.type==='start'||p.type==='snapshot'),false);
  const x=room.state.heroes[0].x, otherHero=room.state.heroes[3],otherX=otherHero.x;
  // Claimed target ids are ignored; the connection owns exactly one hero.
  host.send({type:'input',seq:1,playerId:'h3',input:{mx:1,my:0,ax:1,ay:0,attack:false,cast:[],buy:-1}});
  await until(()=>room.state.heroes[0].x>x+20,'authoritative movement');
  assert.equal(otherHero.x,otherX);
  await Promise.all(peers.slice(0,6).map(p=>p.wait('snapshot')));
  const times=peers.slice(0,6).map(p=>p.last('snapshot').state.time);assert.ok(Math.max(...times)-Math.min(...times)<.25);
  await pause(420);const stopped=room.state.heroes[0].x;await pause(150);assert.equal(room.state.heroes[0].x,stopped,'stale input stops movement');
  const disconnected=peers[1],resume=disconnected.last('session'),slot=Number(resume.playerId.slice(1));disconnected.ws.terminate();
  await until(()=>room.state.heroes[slot].bot,'immediate bot takeover');
  const returning=await client(url);peers.push(returning);returning.send({type:'resume',code,token:resume.token});
  const resumed=await returning.wait('start');assert.equal(resumed.playerId,resume.playerId);assert.equal(room.state.heroes[slot].bot,false);
  assert.equal(returning.last('session').selfId,resume.selfId);
  const health=await fetch(`http://127.0.0.1:${address.port}/health`).then(r=>r.json());assert.equal(health.ok,true);assert.equal(health.rooms,2);assert.equal(health.simulationHz,30);
  const denied=await fetch(`http://127.0.0.1:${address.port}/server.mjs`);assert.equal(denied.status,404);
});

test('lobby selection protects duplicate heroes and full teams; disconnected host migrates',async t=>{
  const app=await createGameServer({port:0,host:'127.0.0.1',logger:null,autoTick:false});const address=await app.listen();const url=`ws://127.0.0.1:${address.port}/ws`,peers=[];
  t.after(async()=>{for(const p of peers)p.ws.terminate();await app.close();});
  const a=await client(url);peers.push(a);a.send({type:'create',heroId:'rook',name:'A'});const session=await a.wait('session');
  const b=await client(url);peers.push(b);b.send({type:'join',code:session.code,heroId:'vesper',team:0,name:'B'});await b.wait('session');
  b.send({type:'select',heroId:'rook'});assert.equal((await b.wait('error')).code,'hero_taken');assert.equal(app.rooms.get(session.code).players[1].heroId,'vesper');
  b.send({type:'select',team:1,heroId:'rook'});await until(()=>b.last('lobby')?.players.find(p=>p.id===b.last('session').selfId)?.team===1,'side change');
  a.ws.terminate();await until(()=>b.last('lobby')?.hostId===b.last('session').selfId,'host migration');
  b.send({type:'start'});await b.wait('start');assert.equal(app.rooms.get(session.code).state.heroes.filter(h=>!h.bot).length,1);
});

test('reconnect credentials expire and leave releases slots without controlling another hero',async t=>{
  let clock=10000;const app=await createGameServer({port:0,host:'127.0.0.1',logger:null,autoTick:false,reconnectMs:60,now:()=>clock});const address=await app.listen();const url=`ws://127.0.0.1:${address.port}/ws`,peers=[];
  t.after(async()=>{for(const p of peers)p.ws.terminate();await app.close();});
  const a=await client(url);peers.push(a);a.send({type:'create',heroId:'volt'});const session=await a.wait('session');a.ws.terminate();
  await until(()=>!app.rooms.get(session.code).players[0].ws,'disconnect registered');clock+=100;app.cleanup();
  const b=await client(url);peers.push(b);b.send({type:'resume',code:session.code,token:session.token});assert.equal((await b.wait('error')).code,'resume_expired');
  b.send({type:'join',code:session.code,name:'Replacement',heroId:'shade'});await b.wait('session');assert.equal(app.rooms.get(session.code).players.length,1);
  b.send({type:'leave'});await b.wait('left');assert.equal(app.rooms.get(session.code).players.length,0);
});

test('browser Network API creates, plays, automatically reconnects, and leaves a live room',async t=>{
  const app=await createGameServer({port:0,host:'127.0.0.1',logger:null});const address=await app.listen();
  const starts=[],states=[],statuses=[],errors=[];let lobby;
  const network=new Network({url:`ws://127.0.0.1:${address.port}/ws`,onLobby:value=>{lobby=value;},onStart:value=>starts.push(value),onSnapshot:value=>states.push(value),onStatus:value=>statuses.push(value),onError:error=>errors.push(error)});
  t.after(async()=>{network.close();await app.close();});
  await network.connect();assert.equal(network.connected,true);network.create({name:'Browser',heroId:'vesper'});
  await until(()=>lobby?.code,'browser lobby');assert.equal(lobby.selfId,lobby.hostId);const code=lobby.code;
  network.start();await until(()=>starts.length===1,'browser start');assert.equal(network.playerId,'h0');
  network.sendInput({mx:1,my:0,ax:1,ay:0});await until(()=>states.length>1,'browser snapshots');
  app.rooms.get(code).players[0].ws.terminate();await until(()=>starts.length===2,'automatic browser reconnect',4000);
  assert.equal(network.code,code);assert.equal(network.connected,true);assert.equal(network.playerId,'h0');assert.ok(statuses.some(s=>s.state==='reconnecting'));
  assert.equal(app.rooms.get(code).state.heroes[0].bot,false);assert.equal(errors.length,0);
  network.leave();await until(()=>app.rooms.get(code).players.length===0,'browser leave');assert.equal(network.code,null);
});

test('UI difficulty aliases, duplicate default hero fallback, and ended-match rematch persist correctly',async t=>{
  const app=await createGameServer({port:0,host:'127.0.0.1',logger:null,autoTick:false});const address=await app.listen();const url=`ws://127.0.0.1:${address.port}/ws`,peers=[];
  t.after(async()=>{for(const p of peers)p.ws.terminate();await app.close();});
  const host=await client(url);peers.push(host);host.send({type:'create',heroId:'rook',difficulty:'veteran'});const {code}=await host.wait('session');
  assert.equal(host.last('lobby').difficulty,'veteran');
  const guest=await client(url);peers.push(guest);guest.send({type:'join',code,heroId:'rook',team:0});await guest.wait('session');
  const assigned=guest.last('lobby').players.find(p=>p.id===guest.last('session').selfId);assert.notEqual(assigned.heroId,'rook');assert.match((await guest.wait('notice')).message,/already on your team/);
  guest.send({type:'select',heroId:'rook'});assert.equal((await guest.wait('error')).code,'hero_taken');
  host.send({type:'start'});await host.wait('start');const first=app.rooms.get(code).state;assert.equal(first.difficulty,'veteran');
  first.phase='ended';first.winner=1;first.heroes[0].gold=999;host.clear();
  host.send({type:'select',heroId:'shade',difficulty:'relaxed'});await host.wait('lobby',l=>l.difficulty==='relaxed');
  host.send({type:'start'});const rematch=await host.wait('start');assert.equal(rematch.state.difficulty,'relaxed');assert.equal(rematch.state.heroes[0].heroId,'shade');assert.equal(rematch.state.heroes[0].gold,150);assert.equal(rematch.state.phase,'playing');assert.notEqual(app.rooms.get(code).state,first);
});

test('rapid create, leave, create ignores delayed room acknowledgments and preserves the new session',async t=>{
  const app=await createGameServer({port:0,host:'127.0.0.1',logger:null});const address=await app.listen(),lobbies=[],errors=[];
  const network=new Network({url:`ws://127.0.0.1:${address.port}/ws`,onLobby:value=>lobbies.push(value),onError:error=>errors.push(error)});
  t.after(async()=>{network.close();await app.close();});
  await network.connect();network.create({name:'Old',heroId:'rook'});network.leave();network.create({name:'New',heroId:'volt'});
  await until(()=>lobbies.length,'new lobby received');await pause(60);
  assert.equal(lobbies.length,1);assert.equal(lobbies[0].players[0].name,'New');assert.equal(network.code,lobbies[0].code);assert.equal(network.playerId,'h0');assert.equal(errors.length,0);
  network.start();await until(()=>app.rooms.get(network.code)?.state,'new room remains usable');
});
