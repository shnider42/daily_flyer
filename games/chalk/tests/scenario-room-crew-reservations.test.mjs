import test from 'node:test';
import assert from 'node:assert/strict';
import { CoopRooms } from '../server/rooms.mjs';
import { PROTOCOL } from '../public/coop-protocol.mjs';
import { SnapshotDeltaDecoder } from '../public/snapshot-delta.mjs';
import { createScenarioGame } from '../public/scenario-combat.mjs';
import { syncVehicleCrew } from '../public/vehicle-crew.mjs';

const config = { playMode:'versus', humansPerTeam:2, aiFill:true, seed:66, mapSeed:144,
  mapSize:1800, alliedSquads:0, enemySquads:0, civilians:false, dynamicEvents:false,
  vehicles:true, vehicleCount:1, vehicleType:'tank', vehicleClass:'medium', artillery:false,
  reinforcements:false, gameType:'sectors', fogOfWar:true, timeLimit:600, scoreLimit:300 };

class Peer {
  messages=[]; states=[]; bufferedAmount=0; decoder=new SnapshotDeltaDecoder();
  send(packet) { this.messages.push(structuredClone(packet)); return true; }
  sendRaw(raw) { const packet=this.decoder.decode(JSON.parse(raw)); assert.ok(packet); this.states.push(packet); return true; }
  close() {}
  get session() { return this.messages.find(packet=>packet.type==='joined')?.session; }
  get latest() { return this.states.at(-1); }
}

function setup({scenario={},participantRole='spectator',team,...options}={}) {
  let now=100000,sequence=0;
  const rooms=new CoopRooms({now:()=>now,...options}),host=new Peer();
  rooms.handle(host,{type:'create',protocol:PROTOCOL,name:'Host',participantRole,team,scenario:{...config,...scenario}});
  assert.ok(host.session); const room=rooms.rooms.get(host.session.code);
  return {rooms,room,host,
    player(peer) { return room.players.find(player=>player.id===peer.session.playerId); },
    actor(peer) { return room.game.squad[this.player(peer).slot]; },
    command(peer,type,args={}) { rooms.handle(peer,{type,id:`armor-${++sequence}`,epoch:room.epoch,...args}); return peer.messages.at(-1); },
    join(participantRole,team) { const peer=new Peer(); rooms.handle(peer,{type:'join',protocol:PROTOCOL,code:room.code,participantRole,team,name:`Guest ${room.players.length}`}); assert.ok(peer.session); return peer; },
    resume(session) { const peer=new Peer(); rooms.handle(peer,{type:'resume',protocol:PROTOCOL,...session}); assert.ok(peer.session); return peer; },
    step(count=1) { for(let frame=0;frame<count;frame++){now+=1000/30;rooms.step(1/30);} },
    advance(ms) { now+=ms;rooms.step(1/30); },
  };
}

function hull(state,faction,index=0) {
  const vehicle=state.vehicles.find(vehicle=>vehicle.faction===faction&&vehicle.fleetIndex===index);
  assert.ok(vehicle,`${faction} vehicle ${index} exists`); return vehicle;
}
function assertPickup(state,faction,index=0) {
  const vehicle=hull(state,faction,index);
  assert.equal(vehicle.crew.driver,null,`${faction} pickup driver is empty`);
  assert.equal(vehicle.crew.gunner,null,`${faction} pickup gunner is empty`);
  assert.equal(vehicle.holdPosition,true,`${faction} pickup waits for its human combatants`);
  return vehicle;
}
function assertCrewed(state,faction,index=0) {
  const vehicle=hull(state,faction,index),ids=[];
  assert.equal(vehicle.holdPosition,false,`${faction} computer armor can move`);
  for(const seat of ['driver','gunner']) {
    const id=vehicle.crew[seat],person=state.allies.find(actor=>actor.id===id);
    assert.ok(person,`${faction} ${seat} is a real actor`);
    assert.equal(person.alive,true);assert.ok(person.hp>0);assert.equal(person.dedicatedCrew,true);
    assert.equal(person.faction,faction);assert.equal(person.vehicleId,vehicle.id);assert.equal(person.vehicleSeat,seat);
    assert.equal(state.humanIds.includes(id),false);ids.push(id);
  }
  assert.equal(new Set(ids).size,2,'driver and gunner are separate damageable people');
  return vehicle;
}
const crewIds = state => state.allies.filter(actor=>actor.dedicatedCrew).map(actor=>actor.id).sort((a,b)=>a-b);
function standBeside(t,peer,vehicle) {
  // This fixture isolates room ownership from map placement and navigation.
  for(const key of ['walls','buildings','streetSolids','navigationSolids','structuralSolids'])t.room.game.world[key]=[];
  t.room.game.world.geometryRevision++;
  Object.assign(t.actor(peer),{x:vehicle.x,y:vehicle.y+55});
}

test('civilian-only and spectator-only online rooms crew both factions, including co-op',()=>{
  for(const participantRole of ['civilian','spectator'])for(const playMode of ['versus','coop']) {
    const t=setup({participantRole,scenario:{playMode,team:'red'}});
    assertCrewed(t.room.game,'blue');assertCrewed(t.room.game,'red');
    t.join(participantRole);
    assert.equal(t.command(t.host,'start').ok,true);
    assertCrewed(t.room.game,'blue');assertCrewed(t.room.game,'red');
    assert.equal(crewIds(t.room.game).length,4);assert.deepEqual(t.room.game.humanIds,[]);
    assert.equal(new Set(t.room.game.allies.map(actor=>actor.id)).size,t.room.game.allies.length);
  }
});

test('mixed rooms reserve only represented combat factions and still crew every support hull',()=>{
  for(const represented of ['blue','red']) {
    const t=setup({participantRole:'civilian',scenario:{vehicleCount:2}});
    t.join('combatant',represented);t.join('spectator');t.join('civilian');
    assert.equal(t.command(t.host,'start').ok,true);
    assertPickup(t.room.game,represented);
    assertCrewed(t.room.game,represented==='blue'?'red':'blue');
    assertCrewed(t.room.game,'blue',1);assertCrewed(t.room.game,'red',1);
    assert.equal(crewIds(t.room.game).length,6,'only one of four hulls is held for a human pickup');
  }
});

test('ordinary versus players retain empty pickup vehicles and can board their own driver station',()=>{
  const t=setup({participantRole:'combatant',team:'blue'}),red=t.join('combatant','red');
  assert.equal(t.command(t.host,'start').ok,true);
  const blueHull=assertPickup(t.room.game,'blue'),redHull=assertPickup(t.room.game,'red');
  assert.deepEqual(crewIds(t.room.game),[]);
  for(const [peer,vehicle] of [[t.host,blueHull],[red,redHull]]) {
    standBeside(t,peer,vehicle);
    const actor=t.actor(peer),result=t.command(peer,'vehicle_action',{action:'board',vehicleId:vehicle.id,seat:'driver'});
    assert.equal(result.ok,true,result.reason);assert.equal(vehicle.crew.driver,actor.id);assert.equal(actor.vehicleId,vehicle.id);
  }
});

test('authority crew policy is not a client scenario option and omitted direct-call defaults stay compatible',()=>{
  const t=setup({scenario:{humanCombatantFactions:['blue','red']}});
  assert.equal(t.command(t.host,'start',{humanCombatantFactions:['blue','red']}).ok,true);
  assertCrewed(t.room.game,'blue');assertCrewed(t.room.game,'red');
  assert.equal('humanCombatantFactions' in t.room.scenario,false);
  assert.equal('humanCombatantFactions' in t.room.game,false);
  assert.doesNotMatch(JSON.stringify(t.host.latest),/humanCombatantFactions/);
  const versus=createScenarioGame({config});assertPickup(versus,'blue');assertPickup(versus,'red');
  const solo=createScenarioGame({config:{...config,playMode:'solo',team:'red'}});
  assertPickup(solo,'red');assertCrewed(solo,'blue');
  const spectate=createScenarioGame({config:{...config,playMode:'spectate'}});
  assertCrewed(spectate,'blue');assertCrewed(spectate,'red');
});

test('briefing role changes and subsequent starts recalculate reservations without accumulating crew',()=>{
  const t=setup({participantRole:'civilian'});
  assert.equal(t.command(t.host,'choose_participation',{participantRole:'combatant',team:'red'}).ok,true);
  assert.equal(t.command(t.host,'start').ok,true);
  assertPickup(t.room.game,'red');assertCrewed(t.room.game,'blue');assert.equal(crewIds(t.room.game).length,2);
  assert.equal(t.command(t.host,'restart').ok,true);
  assertPickup(t.room.game,'red');assertCrewed(t.room.game,'blue');assert.equal(crewIds(t.room.game).length,2);
  assert.equal(t.command(t.host,'return_lobby').ok,true);
  assert.equal(t.command(t.host,'choose_participation',{participantRole:'civilian'}).ok,true);
  assert.equal(t.command(t.host,'start').ok,true);
  assertCrewed(t.room.game,'blue');assertCrewed(t.room.game,'red');assert.equal(crewIds(t.room.game).length,4);
});

test('disconnected combatants retain pickup reservations across restart and resume the same occupied actor',()=>{
  const t=setup(),blue=t.join('combatant','blue');
  assert.equal(t.command(t.host,'start').ok,true);
  const session=blue.session;t.rooms.disconnect(blue);
  assert.equal(t.command(t.host,'restart').ok,true);
  const vehicle=assertPickup(t.room.game,'blue');assertCrewed(t.room.game,'red');
  const reservedId=t.room.game.squad[t.player(blue).slot].id;
  assert.ok(t.room.game.reservedHumanIds.includes(reservedId));assert.ok(!t.room.game.humanIds.includes(reservedId));
  const resumed=t.resume(session);assert.equal(t.actor(resumed).id,reservedId);
  standBeside(t,resumed,vehicle);
  assert.equal(t.command(resumed,'vehicle_action',{action:'board',vehicleId:vehicle.id,seat:'driver'}).ok,true);
  const ids=crewIds(t.room.game),actor=t.actor(resumed);Object.assign(actor,{hp:71,ammo:17});
  t.rooms.disconnect(resumed);
  assert.equal(vehicle.crew.driver,actor.id);assert.equal(actor.vehicleId,vehicle.id);
  const returned=t.resume(session);
  assert.equal(t.actor(returned),actor);assert.equal(vehicle.crew.driver,actor.id);
  assert.equal(actor.hp,71);assert.equal(actor.ammo,17);assert.deepEqual(crewIds(t.room.game),ids);
});

test('an expired or departed combatant changes future deployment policy without creating crew mid-battle',()=>{
  for(const release of ['expiry','leave']) {
    const t=setup({graceMs:1000}),blue=t.join('combatant','blue');
    assert.equal(t.command(t.host,'start').ok,true);
    const vehicle=assertPickup(t.room.game,'blue'),ids=crewIds(t.room.game);
    if(release==='expiry'){t.rooms.disconnect(blue);t.advance(1100);}
    else t.rooms.handle(blue,{type:'leave'});
    assert.equal(t.room.players.some(player=>player.id===blue.session.playerId),false);
    assert.equal(vehicle.crew.driver,null);assert.equal(vehicle.crew.gunner,null);
    assert.deepEqual(crewIds(t.room.game),ids,'connection changes cannot synthesize replacement crew');
    assert.equal(t.command(t.host,'restart').ok,true);
    assertCrewed(t.room.game,'blue');assertCrewed(t.room.game,'red');assert.equal(crewIds(t.room.game).length,4);
  }
});

test('joining a computer faction preserves its crew until a real soldier explicitly relieves one',()=>{
  const t=setup();assert.equal(t.command(t.host,'start').ok,true);
  const vehicle=assertCrewed(t.room.game,'blue'),ids=crewIds(t.room.game),driver=t.room.game.allies.find(actor=>actor.id===vehicle.crew.driver);
  Object.assign(driver,{hp:83,ammo:19});const blue=t.join('combatant','blue');
  assert.deepEqual(crewIds(t.room.game),ids);assert.equal(vehicle.crew.driver,driver.id);
  standBeside(t,blue,vehicle);
  const result=t.command(blue,'vehicle_action',{action:'board',vehicleId:vehicle.id,seat:'driver'});
  assert.equal(result.ok,true,result.reason);assert.equal(vehicle.crew.driver,t.actor(blue).id);
  assert.equal(driver.vehicleId,null);assert.equal(driver.alive,true);assert.equal(driver.hp,83);assert.equal(driver.ammo,19);
  assert.deepEqual(crewIds(t.room.game),ids,'the relieved crew actor remains in the world');
});

test('dead finite crew remain dead and empty stations cannot regenerate on joins, steps or reconnects',()=>{
  const t=setup();assert.equal(t.command(t.host,'start').ok,true);
  const state=t.room.game,vehicle=assertCrewed(state,'blue'),ids=crewIds(state);
  const lost=['driver','gunner'].map(seat=>state.allies.find(actor=>actor.id===vehicle.crew[seat]));
  for(const actor of lost)Object.assign(actor,{alive:false,hp:0,deathTime:.01});
  syncVehicleCrew(state);
  const position={x:vehicle.x,y:vehicle.y},ammo={...vehicle.ammo};
  t.join('spectator');const session=t.host.session;t.rooms.disconnect(t.host);t.resume(session);t.step(3);
  assert.equal(vehicle.crew.driver,null);assert.equal(vehicle.crew.gunner,null);
  assert.deepEqual({x:vehicle.x,y:vehicle.y},position);assert.deepEqual(vehicle.ammo,ammo);
  assert.deepEqual(crewIds(state),ids);assert.ok(lost.every(actor=>!actor.alive&&actor.hp===0));
});
