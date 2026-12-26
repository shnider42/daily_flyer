import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../dist/engine.mjs';
import { cabinLayout, enemyHullProfile, isCabinWalkable } from '../dist/fleet.mjs';
import { ensureDamageControl } from '../dist/interior-damage.mjs';
import { breachAttempt } from '../dist/deck-watch.mjs';

function fixture() {
  const game = new Game('osprey-relief', { startMode:'casual', startContext:'solo', casualCrewCount:8 });
  const { ship, crew } = game.state, layout = cabinLayout(ship.classId);
  for(const key of ['enemies','bullets','asteroids','pickups','signals','traffic','bodies'])game.system[key]=[];
  Object.assign(ship,{x:1800,y:1800,vx:0,vy:0,angle:0,angularVelocity:0,shield:0,energy:100});
  const member = role=>crew.find(person=>person.role===role);
  const place=(role,point)=>Object.assign(member(role),{x:point.x,y:point.y});
  const contact=(id,x,y)=>({ id,name:id,...enemyHullProfile('frigate'),x,y,vx:0,vy:0,hp:500,maxHp:500,
    faction:'cinder',active:true,speed:0,damage:0,cooldown:900,targetId:game.playerId,targetVesselId:ship.id });
  const board=()=>{
    game.system.enemies.push(contact('grapple',1700,1800));
    ship.shield=0;
    const result=game.startBoarding('grapple');assert.ok(result.ok,result.reason);
    return game.state.boarding;
  };
  return {game,ship,crew,layout,member,place,contact,board};
}

test('eight-person Osprey can keep helm, battery, engineering, medic and defenders working during the same boarding',()=>{
  const {game,ship,layout,place,crew,contact,board}=fixture();
  assert.equal(crew.length,8);
  const s=layout.stations;
  place('navigator',s.helm);place('gunner',s.security);place('medic',s.navigation);
  const patient=place('scientist',s.navigation);patient.health=22;
  const engine=ensureDamageControl(ship).sections.find(section=>section.id==='engineering');
  engine.fire=28;place('engineer',engine);
  place('security',layout.combatSpawns[0]);
  game.system.enemies.push(contact('second attacker',2200,1800));
  const fight=board();for(const attacker of fight.enemies)attacker.cooldown=30;
  const ally=role=>fight.allies.find(member=>member.role===role);
  const events=[];
  for(let i=0;i<21;i++){game.stepPilot(.1);events.push(...game.drainEvents());}
  assert.equal(fight.phase,'active');
  assert.ok(ship.crewWatch.npcHelm);
  assert.ok(events.some(event=>event.type==='shot'&&event.shooterId?.startsWith('npc:')));
  assert.ok(fight.enemies.some(e=>e.health<e.maxHealth));
  assert.equal(patient.health,32);
  assert.equal(ally('medic').treating,true);
  assert.ok(crew.some(member=>member.damageControlJob?.progress>1.9));
  assert.ok(game.crewDutyStatus().deck.some(line=>line.includes('Treating')));
  for(const actor of fight.allies){
    const original=crew.find(person=>person.id===actor.crewId);
    assert.equal(original.x,actor.x);assert.equal(original.y,actor.y);
  }
  for(let i=0;i<300&&fight.phase==='active';i++)game.stepPilot(.1);
  assert.equal(fight.phase,'won');assert.equal(engine.fire,0);
  assert.equal(game.state.stats.boardingsWon,1);
  assert.equal(game.state.boardingHistory.length,1);
});

test('field care takes walking time, charges once and stops short of full treatment',()=>{
  const {game,ship,layout,place,member}=fixture();
  const medic=place('medic',layout.stations.medical);
  const patient=place('engineer',layout.stations.helm);patient.health=64;
  const casualty=member('security');casualty.health=0;casualty.status='dead';
  const initial={x:medic.x,y:medic.y};const charge=ship.energy;
  game.stepActiveCrewDuty(.1);
  assert.equal(patient.health,64);assert.equal(ship.energy,charge);
  assert.ok(Math.hypot(medic.x-initial.x,medic.y-initial.y)<=5.81);
  for(let i=0;i<500&&!medic.crewDuty.ready;i++){
    game.stepActiveCrewDuty(.1);
    assert.ok(isCabinWalkable(layout,medic.x,medic.y,6));
  }
  assert.ok(Math.hypot(medic.x-patient.x,medic.y-patient.y)<=34);
  assert.equal(patient.health,64);
  const restored=Game.fromSave(game.save());
  const crew=restored.state.crew;
  for(let i=0;i<100;i++)restored.stepActiveCrewDuty(.1);
  assert.equal(crew.find(c=>c.id===patient.id).health,80);
  assert.equal(restored.state.ship.energy,charge-4);
  assert.equal(restored.state.ship.casualCrew.records.find(c=>c.id===casualty.id).health,0);
});

test('two medics never double-claim a patient, chase a visitor ashore or spend the emergency reserve',()=>{
  const {game,ship,layout,place,crew}=fixture();
  const medic=place('medic',layout.stations.helm);crew.push({...medic,id:'second-medic'});
  const patient=place('engineer',layout.stations.helm);patient.health=21;
  const visitor={playerId:'absent',state:{mode:'person',person:{health:1,maxHealth:100,...layout.stations.helm},interior:{kind:'ship',location:{vesselId:'another-hull'}}}};
  game._damageHumans=[game,visitor];ship.energy=3;
  for(let i=0;i<30;i++)game.stepActiveCrewDuty(.1);
  assert.equal(patient.health,21);assert.equal(ship.energy,3);
  ship.energy=9;
  for(let i=0;i<21;i++)game.stepActiveCrewDuty(.1);
  assert.equal(patient.health,31);assert.equal(ship.energy,7);
  assert.equal(visitor.state.person.health,1);
  patient.health=0;for(let i=0;i<30;i++)game.stepActiveCrewDuty(.1);
  assert.equal(patient.health,0);assert.equal(ship.energy,7);
});

test('a relieved watch cannot operate stations or shoot and an external contest never re-enables the helm',()=>{
  const {game,layout,crew,place,board,ship,contact}=fixture();
  place('gunner',layout.stations.security);place('navigator',layout.stations.helm);
  place('security',layout.combatSpawns[0]);const patient=place('engineer',layout.stations.medical);patient.health=16;
  game.system.enemies.push(contact('second attacker',2150,1800));
  const fight=board();game.stepActiveCrewDuty(.1,{externalConflict:true,contested:true});
  assert.equal(ship.crewWatch.npcHelm,false);
  for(const member of crew)member.compromised=true;
  for(const e of fight.enemies)e.cooldown=90;
  for(let i=0;i<35;i++)game.stepPilot(.1);
  assert.equal(ship.crewWatch.npcHelm,false);assert.deepEqual(ship.crewWatch.gunners,[]);
  assert.equal(game.system.bullets.length,0);assert.equal(patient.health,16);
  assert.ok(fight.enemies.every(e=>e.health===e.maxHealth));
  assert.ok(game.crewDutyStatus().deck.every(line=>line.includes('Relieved')||/intruder/i.test(line)));
});

test('a covered breacher must reach a real console and can be interrupted before a single disruption',()=>{
  const {game,ship,layout,board}=fixture(), fight=board(), actor=fight.enemies[0];
  Object.assign(actor,layout.stations.security,{role:'marine'});
  const target={...layout.spawn};const step=()=>breachAttempt(game,actor,[target],layout,.1);
  for(let i=0;i<30;i++)step();
  assert.equal(actor.tampering,true);assert.ok(!ship.gunneryCooldowns?.fore);
  Object.assign(target,layout.stations.security);assert.equal(step(),false);assert.equal(actor.breachTime,0);
  Object.assign(target,layout.spawn);for(let i=0;i<30;i++)step();
  assert.ok(!ship.gunneryCooldowns?.fore);for(let i=0;i<10;i++)step();
  assert.equal(ship.gunneryCooldowns.fore,6);
  ship.gunneryCooldowns.fore=0;for(let i=0;i<60;i++)step();assert.equal(ship.gunneryCooldowns.fore,0);
  assert.equal(game.drainEvents().filter(e=>e.type==='crew-duty'&&e.category==='defense').length,2);
});
