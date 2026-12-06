import test from 'node:test';
import assert from 'node:assert/strict';
import {FlightSimulation} from '../public/sim.mjs';
import {createArenaMission} from '../public/arena.mjs';
import {AIRCRAFT} from '../public/campaign.mjs';
import {NUCLEAR_PAYLOADS} from '../public/payloads.mjs';
import {NuclearFeedback} from '../public/nuclear-feedback.mjs';

function squadron(local='host'){
  const config={mode:'squadron',mapId:'canyon',lives:3};
  const players=['host','guest'].map(id=>({id,name:id,aircraft:'b2',payload:'atomic',startMode:'airborne'}));
  const mission={...createArenaMission(config,'b2'),id:'environmental-blast-integration',kind:'free',payload:'atomic',enemies:[],targets:[],waypoints:[],goal:{}};
  const sim=new FlightSimulation(mission,{playerId:local,autoLevel:false}).configureMultiplayer({
    ...config,config,players,playerId:local,hostId:'host',runId:'environmental-test',lives:3});
  for(const record of sim.participants.values())Object.assign(record.pose,{x:NUCLEAR_PAYLOADS.atomic.blastRadius*.88,y:10000,z:0,onGround:false});
  return sim;
}
function wave(sim,seconds){
  for(let time=0;time<seconds;time+=.05){sim._advanceNuclearBlasts(.05);for(const effect of sim.effects)effect.age+=.05;}
}

test('a scripted hostile blast threatens and damages both squadron pilots without granting either pilot a kill',()=>{
  const sim=squadron(),effect=sim.detonateNuclearAt({x:0,y:10000,z:0,payload:'atomic',burst:'airburst'});
  assert.equal(effect.environmental,true);assert.equal(effect.burst,'airburst');
  assert.deepEqual(effect.nuclearLives,{host:1,guest:1});assert.equal(sim.nuclearThreat.phase,'blast');
  wave(sim,4.2);
  for(const record of sim.participants.values()){
    assert.ok(record.health>0&&record.health<AIRCRAFT.b2.health*.6,`${record.id} feels the hostile wave`);
    assert.equal(record.kills,0);assert.equal(record.lastDamage.weapon,'nuclear');
  }
  const health=[...sim.participants.values()].map(record=>record.health);
  wave(sim,4);assert.deepEqual([...sim.participants.values()].map(record=>record.health),health,'lingering cloud cannot replay wave damage');
});

test('a player-owned nuclear blast still respects peaceful squadron peers after environmental hazards are added',()=>{
  const sim=squadron();
  sim._detonateNuclear({x:0,y:9997,z:0,payload:'atomic',owner:'host',ownerLifeId:1,nuclearLives:{host:1,guest:1}});
  wave(sim,4.2);
  assert.ok(sim.participants.get('host').health<AIRCRAFT.b2.health);
  assert.equal(sim.participants.get('guest').health,AIRCRAFT.b2.health);
});

test('scripted blasts stay host-owned and an aircraft replacement does not inherit an earlier wave',()=>{
  const sim=squadron(),effect=sim.detonateNuclearAt({x:0,y:10000,z:0});
  const guest=sim.participants.get('guest');sim._killParticipant(guest);sim.time=guest.respawnAt;
  assert.equal(sim.requestRespawn('guest'),true);guest.invulnerableUntil=0;
  Object.assign(guest.pose,{x:200,y:10000,z:0,onGround:false});
  wave(sim,4.2);assert.equal(guest.health,AIRCRAFT.b2.health);assert.notEqual(guest.lifeId,effect.nuclearLives.guest);
  const client=squadron('guest');assert.equal(client.applySnapshot(sim.getSnapshot()),true);
  assert.equal(client.worldAuthority,false);const count=client.effects.length,health=client.player.health;
  assert.equal(client.detonateNuclearAt({x:client.player.x,y:client.player.y,z:client.player.z}),false);
  client._advanceNuclearBlasts(1);assert.equal(client.effects.length,count);assert.equal(client.player.health,health);
});

test('a mature seeded cloud survives the snapshot with radiation but no new wave, event or flash',()=>{
  const host=squadron();for(const record of host.participants.values())Object.assign(record.pose,{x:0,y:100,z:0});
  const effect=host.detonateNuclearAt({x:0,y:0,z:0,payload:'hydrogen',age:70});
  assert.equal(effect.age,70);assert.equal(host.nuclearBlasts.length,0);assert.equal(host.nuclearThreat,null);
  assert.equal(host.events.filter(event=>event.kind==='nuclear').length,0);
  assert.ok(host.radiationThreat.intensity>.1);
  const snapshot=host.getSnapshot(),sent=snapshot.effects.find(item=>item.id===effect.id);
  assert.equal(sent.age,70);assert.equal(sent.environmental,true);
  const client=squadron('guest');Object.assign(client.player,{x:0,y:100,z:0});
  assert.equal(client.applySnapshot(snapshot),true);
  const view=new NuclearFeedback().update(client,.1,{settings:{nuclearFlashIntensity:100}});
  assert.equal(view.flash,0);assert.equal(view.afterimage,0);assert.ok(view.geigerLevel>0);
  const health=host.player.health;wave(host,5);assert.equal(host.player.health,health);
});
