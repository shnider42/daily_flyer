import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { CoopRooms } from '../server/rooms.mjs';
import { createCoopServer } from '../server/index.mjs';
import { PROTOCOL, EMPTY_INPUT } from '../public/coop-protocol.mjs';
import { SnapshotDeltaDecoder } from '../public/snapshot-delta.mjs';
import { CoopStateHydrator } from '../public/coop-client.mjs';
import { isScenarioSpectator } from '../public/spectator-camera.mjs';
import { getScenarioCivilianParticipant } from '../public/scenario-civilian-observer.mjs';

const config = { playMode:'versus', humansPerTeam:2, aiFill:true, seed:66, mapSeed:144,
  mapSize:1800, alliedSquads:0, enemySquads:0, civilians:false, dynamicEvents:false,
  vehicles:false, artillery:false, reinforcements:false, gameType:'sectors', fogOfWar:true,
  timeLimit:600, scoreLimit:300 };
class Peer {
  constructor() { this.messages=[]; this.states=[]; this.decoder=new SnapshotDeltaDecoder(); this.bufferedAmount=0; }
  send(packet) { this.messages.push(structuredClone(packet)); return true; }
  sendRaw(raw) { const packet=this.decoder.decode(JSON.parse(raw)); assert.ok(packet); this.states.push(packet); return true; }
  close(code,reason) { this.closed={code,reason}; }
  get session() { return this.messages.find(p=>p.type==='joined')?.session; }
  get latest() { return this.states.at(-1); }
}
function setup({scenario={},participantRole='civilian',team,...options}={}) {
  let time=100000, sequence=0;
  const rooms=new CoopRooms({now:()=>time,...options}), host=new Peer();
  rooms.handle(host,{type:'create',protocol:PROTOCOL,name:'Host',participantRole,team,scenario:{...config,...scenario}});
  const room=rooms.rooms.get(host.session.code);
  return {rooms,room,host,
    player(peer) { return room.players.find(p=>p.id===peer.session.playerId); },
    actor(peer) { const p=this.player(peer); return p.participantRole==='civilian'?getScenarioCivilianParticipant(room.game,p.id):room.game.squad[p.slot]; },
    command(peer,type,args={}) { rooms.handle(peer,{type,id:`command-${++sequence}`,epoch:room.epoch,...args}); return peer.messages.at(-1); },
    input(peer,input,args={}) { rooms.handle(peer,{type:'input',seq:++sequence,epoch:room.epoch,input,...args}); },
    join(participantRole,team) { const peer=new Peer(); rooms.handle(peer,{type:'join',protocol:PROTOCOL,code:room.code,name:`Person ${room.players.length+1}`,participantRole,team}); return peer; },
    step(count=1) { for(let i=0;i<count;i++){time+=1000/30;rooms.step(1/30);} },
    advance(ms) { time+=ms; rooms.step(1/30); }
  };
}
function clearMap(s) {
  for(const key of ['walls','buildings','streetSolids','structuralSolids','navigationSolids'])s.world[key]=[];
  s.world.geometryRevision++; s.vehicles=[];
  for(const a of [...s.squad,...s.allies])a.nextFireAt=1e6;
}

test('eight participants can be four independent civilians and two combatants on each side',()=>{
  const t=setup(), civilians=[t.host,t.join('civilian'),t.join('civilian'),t.join('civilian')],
    blue=[t.join('combatant','blue'),t.join('combatant','blue')], red=[t.join('combatant','red'),t.join('combatant','red')];
  const peers=[...civilians,...blue,...red]; assert.ok(peers.every(p=>p.session));
  assert.equal(t.room.players.length,8); assert.equal(t.host.latest.room.capacity,8);
  assert.equal(t.join('spectator').messages.at(-1).code,'room-full');
  assert.equal(t.command(t.host,'start').ok,true,'civilian host may deploy the room');
  assert.equal(t.room.game.humanIds.length,4);
  const ids=peers.map(p=>p.latest.actorId); assert.equal(new Set(ids).size,8);
  for(const peer of civilians){
    const publicPlayer=peer.latest.room.players.find(p=>p.id===peer.session.playerId);
    assert.equal(publicPlayer.participantRole,'civilian'); assert.equal(publicPlayer.team,null); assert.equal(publicPlayer.slot,null);
    assert.equal(peer.latest.state.civilianObserverView,true); assert.equal(peer.latest.state.civilianObserver.id,publicPlayer.actorId);
    assert.equal(peer.latest.state.spectatorOmniscient,false); assert.deepEqual(peer.latest.state.humanIds,[]);
    assert.ok(!t.room.game.humanIds.includes(publicPlayer.actorId));
  }
  clearMap(t.room.game);
  const before=civilians.map((peer,i)=>{const a=t.actor(peer);Object.assign(a,{x:350+i*140,y:550});return {x:a.x,y:a.y};});
  civilians.forEach((peer,i)=>t.input(peer,{moveX:i%2?-1:1,moveY:0,sprint:i>1}));
  t.step(6);
  civilians.forEach((peer,i)=>{const a=t.actor(peer);assert.ok(i%2?a.x<before[i].x:a.x>before[i].x,`independent civilian ${i}`);assert.equal(a.y,before[i].y);});
});

test('civilian and spectator commands cannot acquire soldiers, weapons, vehicles, orders or team vision',()=>{
  const t=setup(), watcher=t.join('spectator'), soldier=t.join('combatant','blue');
  t.command(t.host,'start'); clearMap(t.room.game);
  const body=t.actor(t.host); Object.assign(body,{x:500,y:500});
  for(const peer of [t.host,watcher])for(const type of ['order','tactical_ping','field_support','callin','vehicle_action','armor_order','select_soldier','story_choice']){
    const result=t.command(peer,type,{actorId:t.actor(soldier).id,order:'hold',kind:'artillery',point:{x:500,y:500},action:'board',vehicleId:1});
    assert.equal(result.ok,false,`${peer===watcher?'spectator':'civilian'} ${type}`);
  }
  const prior=JSON.stringify(t.room.game.teams);
  t.input(t.host,{moveX:99,moveY:99,sprint:true,fire:true,reload:true,frag:true,flashbang:true,rocket:true,interact:true,nightVision:true,observe:true,aimX:0,aimY:0,actorId:t.actor(soldier).id});
  t.input(watcher,{moveX:1,fire:true,frag:true,actorId:body.id});
  assert.equal(t.player(t.host).input.fire,false); assert.equal(t.player(t.host).input.interact,false);
  assert.deepEqual(t.player(t.host).actions,{reload:false,smoke:false,grenade:false,frag:false,flashbang:false,rocket:false,throwTargets:{}});
  assert.deepEqual(t.player(watcher).input,EMPTY_INPUT);
  assert.equal(JSON.stringify(t.room.game.teams),prior,'commands cannot alter team decisions');
  t.step(); assert.ok(body.x>500&&body.y>500); assert.ok(Math.hypot(body.x-500,body.y-500)<6);
  assert.equal(body.ammo,undefined); assert.equal(body.frags,undefined);
  assert.equal(watcher.latest.actorId,null); assert.equal(watcher.latest.state.spectatorOmniscient,true);
  assert.equal(t.player(t.host).participantRole,'civilian');
});

test('room capacity and combatant caps are independent and lobby changes are atomic',()=>{
  const t=setup({scenario:{humansPerTeam:1}}), blue=t.join('combatant','blue'), red=t.join('combatant','red'), watcher=t.join('spectator');
  const p=t.player(t.host), body=t.actor(t.host), epoch=t.room.epoch;
  assert.equal(t.join('combatant','blue').messages.at(-1).code,'team-full');
  assert.equal(t.command(t.host,'choose_participation',{participantRole:'combatant',team:'blue'}).ok,false);
  assert.equal(p.participantRole,'civilian'); assert.equal(t.actor(t.host),body); assert.equal(t.room.epoch,epoch);
  assert.equal(t.command(blue,'choose_participation',{participantRole:'spectator'}).ok,true);
  assert.equal(t.command(t.host,'choose_participation',{participantRole:'combatant',team:'blue'}).ok,true);
  assert.equal(p.participantRole,'combatant'); assert.equal(t.actor(t.host).faction,'blue'); assert.equal(getScenarioCivilianParticipant(t.room.game,p.id),null);
  assert.equal(t.command(t.host,'choose_participation',{participantRole:'civilian'}).ok,true);
  assert.equal(t.command(t.host,'choose_participation',{participantRole:'spectator'}).ok,true);
  assert.equal(t.command(t.host,'choose_participation',{participantRole:'civilian'}).ok,true,'lobby role changes can choose civilian again');
  const chosen=t.actor(t.host); assert.ok(chosen); assert.equal(p.slot,null);
  assert.equal(t.command(watcher,'choose_participation',{participantRole:'anything'}).ok,false);
  assert.equal(t.command(t.host,'start').ok,true);
  const liveEpoch=t.room.epoch, live=t.actor(t.host);
  for(const peer of [t.host,red,watcher])assert.equal(t.command(peer,'choose_participation',{participantRole:'combatant',team:'blue'}).ok,false);
  assert.equal(t.room.epoch,liveEpoch); assert.equal(t.actor(t.host),live);
  t.input(t.host,{moveX:1},{epoch:epoch}); assert.equal(t.player(t.host).input.moveX,0,'old ownership input is discarded');
});

test('civilian disconnects hold their unique body, promote the host, and resume the same injury',()=>{
  const t=setup(), other=t.join('civilian'); t.command(t.host,'start'); clearMap(t.room.game);
  const p=t.player(t.host), body=t.actor(t.host); Object.assign(body,{x:450,y:450,hp:17});
  t.input(t.host,{moveX:1});t.step();const held={x:body.x,y:body.y};
  t.rooms.disconnect(t.host);t.advance(6000);
  assert.equal(t.room.hostId,other.session.playerId);assert.equal(p.participantRole,'civilian');
  assert.deepEqual({x:body.x,y:body.y},held,'disconnected civilian receives neutral input');
  const late=t.join('civilian');assert.ok(late.session);assert.notEqual(t.actor(late).id,body.id);
  const resumed=new Peer();t.rooms.handle(resumed,{type:'resume',protocol:PROTOCOL,...t.host.session});
  assert.ok(resumed.session);assert.equal(resumed.latest.actorId,body.id);assert.equal(resumed.latest.state.civilianObserver.hp,17);
  assert.equal(resumed.latest.room.players.find(member=>member.id===p.id).participantRole,'civilian');
  assert.deepEqual(t.player(resumed).input,EMPTY_INPUT);assert.equal(t.room.hostId,other.session.playerId);
});

test('leave and grace expiration release civilian reservations without removing people or stalling the battle',()=>{
  const t=setup({graceMs:1000}), other=t.join('civilian');t.command(t.host,'start');
  const p=t.player(other), actor=t.actor(other), remaining=t.actor(t.host);
  t.rooms.disconnect(other);t.advance(1001);
  assert.ok(!t.room.players.includes(p));assert.equal(getScenarioCivilianParticipant(t.room.game,p.id),null);
  assert.ok(t.room.game.civilians.includes(actor));assert.equal(t.actor(t.host),remaining);assert.equal(t.room.game.status,'playing');
  const late=t.join('civilian'), latePlayer=t.player(late);assert.ok(late.session);
  t.rooms.leave(late);assert.equal(getScenarioCivilianParticipant(t.room.game,latePlayer.id),null);
  assert.equal(t.room.players.length,1);assert.equal(t.room.game.status,'playing');
});

test('one civilian death changes only that view, survives reconnect, and resets only on a new deployment',()=>{
  const t=setup(), other=t.join('civilian'), soldier=t.join('combatant','red'), watcher=t.join('spectator');
  t.command(t.host,'start');const body=t.actor(t.host), otherId=t.actor(other).id, soldierId=t.actor(soldier).id, epoch=t.room.epoch;
  Object.assign(body,{alive:false,active:false,downed:false,hp:0,deathTime:t.room.game.time});
  t.rooms.snapshot(t.room,{reset:true});const view=t.host.latest;
  assert.equal(view.actorId,null);assert.equal(view.state.spectatorOmniscient,true);assert.equal(view.state.spectatorView,true);
  assert.equal(view.state.participantRole,'spectator');assert.equal(view.init.participantRole,'civilian');
  const me=view.room.players.find(p=>p.id===t.host.session.playerId);
  assert.equal(me.participantRole,'civilian');assert.equal(me.role,'spectator');assert.equal(me.civilianLost,true);
  const hydrated=new CoopStateHydrator().apply(view,t.host.session.playerId).game;
  assert.equal(hydrated.participantRole,'spectator');assert.equal(isScenarioSpectator(hydrated),true,'civilian death enables the network spectator camera');
  for(const peer of [other,soldier]){
    const unseen=peer.latest.room.players.find(p=>p.id===t.host.session.playerId);
    assert.equal(unseen.participantRole,'civilian');assert.equal(unseen.role,'civilian');assert.equal(unseen.actorId,body.id);
    assert.equal('civilianLost' in unseen,false,'the public roster cannot reveal a hidden civilian death');
    assert.equal(unseen.soldierName,'Civilian');
  }
  assert.equal(watcher.latest.room.players.find(p=>p.id===t.host.session.playerId).civilianLost,true);
  assert.equal(other.latest.state.civilianObserver.id,otherId);assert.equal(soldier.latest.actorId,soldierId);
  assert.equal(t.room.epoch,epoch);assert.equal(t.room.game.status,'playing');t.step();assert.ok(t.room.game.time>0);
  t.input(t.host,{moveX:1,fire:true});assert.deepEqual(t.player(t.host).input,EMPTY_INPUT);
  t.rooms.disconnect(t.host);const resumed=new Peer();t.rooms.handle(resumed,{type:'resume',protocol:PROTOCOL,...t.host.session});
  assert.equal(resumed.latest.actorId,null);assert.equal(resumed.latest.state.spectatorOmniscient,true);
  assert.equal(t.command(resumed,'restart').ok,true);assert.ok(resumed.latest.state.civilianObserver?.alive);
  assert.equal(t.room.players.filter(p=>p.participantRole==='civilian').length,2);assert.ok(other.latest.state.civilianObserver?.alive);
});

test('each civilian gets personal sight and hearing while spectator receives both teams',()=>{
  const t=setup({scenario:{fogOfWar:false}}), other=t.join('civilian'), watcher=t.join('spectator'), soldier=t.join('combatant','blue');
  t.command(t.host,'start');const s=t.room.game;clearMap(s);
  Object.assign(t.actor(t.host),{x:350,y:400});Object.assign(t.actor(other),{x:1050,y:400});
  for(const a of s.squad)Object.assign(a,{x:a.faction==='blue'?950:1100,y:400});
  s.world.walls=[{id:'curtain',x:650,y:0,w:30,h:s.world.height}];s.world.geometryRevision++;
  s.pings=[{id:777,faction:'blue',x:950,y:400,expiresAt:10}];
  s.pendingSupport=[{kind:'artillery',faction:'blue',point:{x:950,y:400},at:5}];
  s.soundEvents=[{id:991,type:'shot',time:0,sourceTime:0,x:951,y:400,faction:'blue',actorId:t.actor(soldier).id,weapon:'rifle'}];
  t.rooms.snapshot(t.room,{reset:true});
  const blind=t.host.latest.state, seeing=other.latest.state;
  assert.equal(blind.squad.length,0);assert.equal(blind.enemies.length,0);
  assert.ok(seeing.squad.length>0);assert.ok(seeing.enemies.length>0);
  for(const view of [blind,seeing]){
    assert.equal(view.scenarioConfig.fogOfWar,true);assert.deepEqual(view.radio,[]);assert.deepEqual(view.pings,[]);
    assert.deepEqual(view.scenarioState.pendingSupport,[]);assert.deepEqual(view.scenarioState.scores,{});
    assert.deepEqual(view.spectatorRoster,[]);assert.ok(!('teams' in view));assert.ok(!('reservedHumanIds' in view));
  }
  assert.equal(blind.soundEvents[0].coarse,true);assert.equal(blind.soundEvents[0].actorId,undefined);
  assert.equal(seeing.soundEvents[0].coarse,undefined);
  assert.ok(watcher.latest.state.squad.length>0&&watcher.latest.state.enemies.length>0);
  assert.equal(watcher.latest.state.spectatorOmniscient,true);
  for(const row of t.host.latest.room.soldiers)assert.equal('alive' in row,false,'neutral roster cannot leak remote health');
  assert.ok(watcher.latest.room.soldiers.every(row=>'alive' in row));
});

test('all-civilian, all-spectator and co-op mixed rooms use eight seats while AI continues',()=>{
  for(const participantRole of ['civilian','spectator']){
    const t=setup({participantRole,scenario:{playMode:'coop',team:'red',humansPerTeam:1}});
    for(let i=1;i<8;i++)assert.ok(t.join(participantRole).session);
    assert.equal(t.host.latest.room.capacity,8);assert.equal(t.command(t.host,'start').ok,true);
    assert.equal(t.room.game.humanIds.length,0);assert.equal(t.room.game.squad.filter(a=>a.alive).length,8);
    const before=t.room.game.time;t.step();assert.ok(t.room.game.time>before);assert.equal(t.room.game.status,'playing');
  }
  const t=setup({scenario:{playMode:'coop',team:'red',humansPerTeam:1}});
  assert.equal(t.join('combatant','blue').session,undefined);assert.ok(t.join('combatant','red').session);
  assert.equal(t.join('combatant','red').messages.at(-1).code,'team-full');assert.ok(t.join('civilian').session);
  const noAI=setup({scenario:{aiFill:false}});assert.equal(noAI.command(noAI.host,'start').ok,false);
  assert.equal(noAI.room.status,'lobby');assert.match(noAI.host.messages.at(-1).reason,/AI fill/);
});

test('eight real sockets receive distinct mixed-role projections and independent civilian motion',async t=>{
  let now=100000;const server=await createCoopServer({port:0,host:'127.0.0.1',autoTick:false,now:()=>now,logger:null}),clients=[];
  t.after(async()=>{for(const client of clients)client.ws.terminate();await server.close();});
  async function connect(){
    const ws=new WebSocket(`ws://127.0.0.1:${server.address.port}/ws`),client={ws,messages:[],snapshots:[],decoder:new SnapshotDeltaDecoder()};clients.push(client);
    ws.on('message',raw=>{const p=JSON.parse(raw);if(p.type==='snapshot'){const state=client.decoder.decode(p);if(state)client.snapshots.push(state);}else client.messages.push(p);});
    await once(ws,'open');return client;
  }
  async function until(fn){for(let n=0;n<500;n++){const result=fn();if(result)return result;await new Promise(resolve=>setTimeout(resolve,4));}assert.fail('Expected socket event did not arrive');}
  const host=await connect();host.ws.send(JSON.stringify({type:'create',protocol:PROTOCOL,scenario:config,participantRole:'civilian',name:'Civilian host'}));
  const joined=await until(()=>host.messages.find(p=>p.type==='joined')),code=joined.session.code;
  for(let i=1;i<8;i++){
    const c=await connect();c.ws.send(JSON.stringify({type:'join',protocol:PROTOCOL,code,participantRole:i<4?'civilian':'combatant',...(i>=4?{team:i<6?'blue':'red'}:{}),name:`Person ${i+1}`}));
    await until(()=>c.messages.find(p=>p.type==='joined'));
  }
  const room=server.rooms.rooms.get(code);host.ws.send(JSON.stringify({type:'start',id:'deploy-mixed',epoch:room.epoch}));
  await until(()=>host.messages.find(p=>p.id==='deploy-mixed'&&p.ok));clearMap(room.game);
  const positions=[];
  for(let i=0;i<clients.length;i++){
    const c=clients[i];await until(()=>c.snapshots.at(-1)?.room.epoch===room.epoch);
    const state=c.snapshots.at(-1),p=room.players.find(p=>p.id===state.selfId);
    if(i<4){const body=getScenarioCivilianParticipant(room.game,p.id);Object.assign(body,{x:350+i*130,y:550});positions.push({id:p.id,x:body.x});assert.equal(state.state.civilianObserverView,true);}
    else assert.equal(state.state.scenarioState.team,i<6?'blue':'red');
    c.ws.send(JSON.stringify({type:'input',seq:1,epoch:room.epoch,input:{moveX:i%2?-1:1,fire:i<4}}));
  }
  await until(()=>room.players.every(p=>p.seq===1));
  for(let i=0;i<6;i++){now+=1000/30;server.rooms.step(1/30);}
  await until(()=>clients.every(c=>c.snapshots.at(-1)?.tick>=6));
  positions.forEach((position,i)=>{const body=getScenarioCivilianParticipant(room.game,position.id);assert.ok(i%2?body.x<position.x:body.x>position.x);assert.equal(body.ammo,undefined);});
  assert.equal(new Set(clients.map(c=>c.snapshots.at(-1).actorId)).size,8);
});
