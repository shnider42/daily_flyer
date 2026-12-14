import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {CoopRooms} from '../server/rooms.mjs';
import {createCoopServer} from '../server/index.mjs';
import {PROTOCOL} from '../public/coop-protocol.mjs';
import {SnapshotDeltaDecoder} from '../public/snapshot-delta.mjs';
import {CoopStateHydrator} from '../public/coop-client.mjs';
const config={playMode:'versus',humansPerTeam:4,seed:66,mapSeed:144,mapSize:1800,alliedSquads:0,enemySquads:0,civilians:false,dynamicEvents:false,vehicles:false,gameType:'sectors',fogOfWar:true};
class Peer{constructor(){this.messages=[];this.states=[];this.decoder=new SnapshotDeltaDecoder();this.bufferedAmount=0;}send(p){this.messages.push(structuredClone(p));return true;}sendRaw(s){const p=this.decoder.decode(JSON.parse(s));assert.ok(p);this.states.push(p);return true;}close(code,reason){this.closed={code,reason};}get session(){return this.messages.find(p=>p.type==='joined')?.session;}get latest(){return this.states.at(-1);}}
function setup(overrides={}){let time=100000;const rooms=new CoopRooms({now:()=>time}),host=new Peer();rooms.handle(host,{type:'create',protocol:PROTOCOL,name:'Host',team:'blue',scenario:{...config,...overrides}});const room=rooms.rooms.get(host.session.code);let next=0;
  return{rooms,room,host,command:(p,type,args={})=>rooms.handle(p,{type,id:`cmd-${++next}`,epoch:room.epoch,...args}),join(team){const p=new Peer();rooms.handle(p,{type:'join',protocol:PROTOCOL,code:room.code,team,name:`${team} peer`});return p;},step(n=1){for(let i=0;i<n;i++){time+=1000/30;rooms.step(1/30);}},advance(ms){time+=ms;rooms.step(1/30);}};}

test('online rooms normalize local civilian perspective away before assigning a human',()=>{
  const t=setup({playMode:'spectate',observerMode:'civilian'});
  assert.equal(t.room.scenario.playMode,'versus');assert.equal(t.room.scenario.observerMode,'free');
  assert.equal(t.room.game.scenarioConfig.observerMode,'free');
  assert.equal(t.host.latest.state.civilianObserverView,undefined);
  assert.ok(t.host.latest.state.squad.some(a=>a.id===t.host.latest.actorId));
  assert.equal(t.room.game.civilians.some(a=>a.civilianObserver),false);
});

test('eight human seats are four per faction and a ninth client is refused',()=>{
  const t=setup(),peers=[t.host];for(let i=1;i<4;i++)peers.push(t.join('blue'));
  const fullTeam=t.join('blue');assert.equal(fullTeam.session,undefined);assert.equal(fullTeam.messages.at(-1).code,'team-full');
  for(let i=0;i<4;i++)peers.push(t.join('red'));assert.equal(t.room.players.length,8);assert.equal(t.host.latest.room.capacity,8);
  assert.equal(t.join('red').messages.at(-1).code,'room-full');t.command(t.host,'start');assert.equal(t.room.game.humanIds.length,8);
  for(const p of peers){assert.equal(p.latest.state.squad.length,4);const me=p.latest.room.players.find(a=>a.id===p.session.playerId);assert.equal(p.latest.state.scenarioState.team,me.team);assert.ok(p.latest.state.squad.some(a=>a.id===me.actorId));}
});
test('scenario commands cannot cross team ownership or run in the briefing',()=>{
  const t=setup(),red=t.join('red'),opponent=t.room.game.squad.find(a=>a.faction==='red');
  t.command(t.host,'callin',{kind:'artillery',point:t.room.game.squad[0]});assert.equal(t.host.messages.at(-1).ok,false);
  t.command(t.host,'select_soldier',{actorId:opponent.id});assert.equal(t.host.messages.at(-1).ok,false);
  t.command(red,'configure',{scenario:config});assert.equal(red.messages.at(-1).ok,false);
  t.command(t.host,'start');const epoch=t.room.epoch;
  t.command(t.host,'choose_team',{team:'red'});assert.equal(t.host.messages.at(-1).ok,false);assert.equal(t.room.epoch,epoch);
  t.command(red,'order',{order:'hold',actorId:t.room.game.squad[0].id});assert.equal(red.messages.at(-1).ok,true);assert.equal(t.room.game.teams.red.order.type,'hold');assert.notEqual(t.room.game.teams.blue.order.type,'hold');
  t.command(red,'story_choice',{decisionId:'fake',optionId:'fake'});assert.equal(red.messages.at(-1).ok,false);
});
test('selecting an available own soldier advances epoch and rejects stale ownership input',()=>{
  const t=setup();t.join('red');t.command(t.host,'start');const oldEpoch=t.room.epoch,old=t.room.game.squad[0],next=t.room.game.squad[1];
  t.command(t.host,'select_soldier',{actorId:next.id});assert.equal(t.host.messages.at(-1).ok,true);assert.ok(t.room.epoch>oldEpoch);
  t.rooms.handle(t.host,{type:'input',seq:999,epoch:oldEpoch,input:{fire:true,rocket:true,moveX:1}});assert.equal(t.room.players[0].seq,0);assert.equal(t.room.players[0].input.fire,false);assert.equal(old.human,false);assert.equal(next.human,true);
});
test('per-team snapshots omit hidden opponent state, routes, gun origins and live enemy roster health',()=>{
  const t=setup(),red=t.join('red');t.command(t.host,'start');const s=t.room.game,b=s.squad[0],r=s.squad[4];
  for(const a of s.squad){a.x=a.faction==='blue'?100:1600;a.y=300;}
  s.world.walls=[{id:'curtain',x:750,y:0,w:40,h:s.world.height}];s.world.streetSolids=[];s.world.structuralSolids=[];s.world.geometryRevision++;
  r.path=[{x:999,y:444}];r.targetId=b.id;s.soundEvents=[{id:990001,type:'shot',time:0,sourceTime:0,x:800,y:300,faction:'red',actorId:r.id,sourceActorId:r.id,weapon:'rifle'}];
  s.bullets=[{id:990002,x:1600,y:300,px:1599,py:300,originX:1600,originY:300,owner:r.id,faction:'red',ttl:2}];t.rooms.snapshot(t.room,{reset:true});
  assert.equal(t.host.latest.state.enemies.length,0);assert.equal(red.latest.state.enemies.length,0);assert.equal(t.host.latest.state.bullets.length,0);
  const heard=t.host.latest.state.soundEvents[0];assert.equal(heard.coarse,true);assert.equal(heard.actorId,undefined);assert.equal(heard.sourceActorId,undefined);
  assert.ok(!('teams' in t.host.latest.state));assert.ok(!('pendingSupport' in t.host.latest.state));
  for(const soldier of t.host.latest.room.soldiers.filter(a=>a.team==='red'))for(const key of ['alive','downed','vehicleId','vehicleSeat'])assert.equal(key in soldier,false);
  const h=new CoopStateHydrator(),first=h.apply(t.host.latest,t.host.session.playerId);const world=first.game.world;
  assert.equal(first.game.scenario,true);assert.equal(first.game.squad.length,4);assert.equal(first.game.enemies.length,0);
  h.apply(t.host.latest,t.host.session.playerId);assert.equal(h.game.world,world,'normal snapshots retain terrain identity');
});
test('late join with AI fill disabled deploys only an unused slot and reconnect retains damage and faction',()=>{
  const t=setup({aiFill:false}),red=t.join('red');t.command(t.host,'start');assert.equal(t.room.game.squad.filter(a=>a.active).length,2);
  const late=t.join('blue');assert.ok(late.session);const p=t.room.players.find(p=>p.id===late.session.playerId),actor=t.room.game.squad[p.slot];assert.equal(actor.active,true);assert.equal(actor.alive,true);actor.hp=37;
  t.rooms.disconnect(late);const resumed=new Peer();t.rooms.handle(resumed,{type:'resume',protocol:PROTOCOL,...late.session});assert.ok(resumed.session);assert.equal(t.room.game.squad[p.slot].hp,37);assert.equal(resumed.latest.state.scenarioState.team,'blue');
  actor.alive=false;actor.hp=0;t.command(t.host,'select_soldier',{actorId:actor.id});assert.equal(t.host.messages.at(-1).ok,false);
});
test('co-op can assign four humans to the selected Red side while Blue remains computer controlled',()=>{
  const t=setup({playMode:'coop',team:'red'});assert.equal(t.host.latest.state.scenarioState.team,'red');
  for(let i=1;i<4;i++)assert.ok(t.join('red').session);assert.equal(t.room.players.length,4);assert.equal(t.host.latest.room.capacity,8);assert.equal(t.join('blue').session,undefined);
  t.command(t.host,'start');assert.ok(t.room.game.humanIds.every(id=>t.room.game.squad.find(a=>a.id===id).faction==='red'));assert.ok(t.room.game.squad.filter(a=>a.faction==='blue').every(a=>a.alive&&!a.human));
});

test('eight real WebSockets join, deploy, send independent input and receive team projections',async t=>{
  let now=100000;const server=await createCoopServer({port:0,host:'127.0.0.1',autoTick:false,now:()=>now,logger:null});const clients=[];
  t.after(async()=>{for(const c of clients)c.ws.terminate();await server.close();});
  async function connect(){const ws=new WebSocket(`ws://127.0.0.1:${server.address.port}/ws`),client={ws,messages:[],snapshots:[],decoder:new SnapshotDeltaDecoder()};clients.push(client);ws.on('message',raw=>{const p=JSON.parse(raw);if(p.type==='snapshot'){const decoded=client.decoder.decode(p);if(decoded)client.snapshots.push(decoded);}else client.messages.push(p);});await once(ws,'open');return client;}
  async function until(fn){for(let n=0;n<500;n++){const value=fn();if(value)return value;await new Promise(r=>setTimeout(r,4));}assert.fail('Expected socket event did not arrive');}
  const host=await connect();host.ws.send(JSON.stringify({type:'create',protocol:PROTOCOL,scenario:config,team:'blue',name:'Blue 1'}));const joined=await until(()=>host.messages.find(p=>p.type==='joined')),code=joined.session.code;
  for(let i=1;i<8;i++){const c=await connect();c.ws.send(JSON.stringify({type:'join',protocol:PROTOCOL,code,team:i<4?'blue':'red',name:`Player ${i+1}`}));await until(()=>c.messages.find(p=>p.type==='joined'));}
  const room=server.rooms.rooms.get(code);assert.equal(room.players.length,8);host.ws.send(JSON.stringify({type:'start',id:'deploy-eight',epoch:room.epoch}));await until(()=>host.messages.find(p=>p.id==='deploy-eight'&&p.ok));
  for(const c of clients){await until(()=>c.snapshots.at(-1)?.room.epoch===room.epoch);const state=c.snapshots.at(-1),player=state.room.players.find(p=>p.id===state.selfId);assert.equal(state.state.squad.length,4);assert.equal(state.state.scenarioState.team,player.team);c.ws.send(JSON.stringify({type:'input',seq:1,epoch:room.epoch,input:{moveY:player.team==='blue'?-1:1}}));}
  await until(()=>room.players.every(p=>p.seq===1));const positions=room.players.map(p=>({id:room.game.squad[p.slot].id,y:room.game.squad[p.slot].y,team:room.game.squad[p.slot].faction}));
  for(let i=0;i<6;i++){now+=1000/30;server.rooms.step(1/30);}await until(()=>clients.every(c=>c.snapshots.at(-1)?.tick>=6));
  for(const before of positions){const actor=room.game.squad.find(a=>a.id===before.id);assert.ok(before.team==='blue'?actor.y<before.y:actor.y>before.y,`independent movement for ${before.id}`);}
  const health=await fetch(`http://127.0.0.1:${server.address.port}/health`).then(r=>r.json());assert.equal(health.players,8);assert.equal(health.protocol,PROTOCOL);
});
