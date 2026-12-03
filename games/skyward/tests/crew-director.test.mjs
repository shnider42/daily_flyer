import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightSimulation } from '../public/sim.mjs';
import { createCrewMission, getCrewMission, CREW_MISSIONS } from '../public/crew-missions.mjs';
import { CREW_DIFFICULTIES } from '../public/crew-config.mjs';
import { crewDutyFor, initializeCrewSortie, updateCrewSortieObjective, requestCrewWithdrawal } from '../public/crew-director.mjs';

function make(aircraft,seat,options={}){
  const sim=new FlightSimulation(createCrewMission(aircraft,'ai',options));
  sim.configureCrew({players:[{id:'host',name:'Crew',seat}],playerId:'host',hostId:'host',pilotMode:'ai'});return sim;
}
function nextStage(sim){
  const state=sim.crew.sortie,definition=sim.mission.crewPlan.stages[state.index];
  sim.time=state.stageStartedAt+definition.duration*CREW_DIFFICULTIES[sim.crew.difficulty].deadline+.1;
  updateCrewSortieObjective(sim,0);return sim.crew.sortie;
}
function reachEgress(sim){for(let i=0;i<5&&sim.crew.sortie.flightMode!=='egress';i++)nextStage(sim);return sim.crew.sortie;}
function arrive(sim){
  const state=sim.crew.sortie;Object.assign(sim.player,{x:state.nav.x,y:state.nav.y,z:state.nav.z,onGround:false});
  sim.time=state.egressStartedAt+26;updateCrewSortieObjective(sim,0);
}

test('all four mission plans contain bounded distinct task phases and a physical return',()=>{
  assert.equal(CREW_MISSIONS.length,4);
  for(const definition of CREW_MISSIONS){
    const mission=createCrewMission(definition.aircraft);
    assert.equal(mission.crewPlan.stages.length,5);
    assert.equal(new Set(mission.crewPlan.stages.map(stage=>stage.id)).size,5);
    assert.equal(mission.crewPlan.stages.at(-1).flightMode,'egress');
    assert.ok(mission.crewPlan.exitDistance>=7000);
    assert.ok(mission.crewPlan.stages.slice(0,-1).reduce((n,stage)=>n+stage.duration,0)>400);
    assert.ok(mission.crewPlan.stages.every(stage=>stage.label&&stage.description&&stage.minDuration>0));
  }
});

test('difficulty changes actual opposition and release tolerance without mutating mission templates',()=>{
  const original=structuredClone(getCrewMission('crew-b17'));
  const easy=createCrewMission('b17','ai',{crewDifficulty:'rookie'}),hard=createCrewMission('b17','ai',{crewDifficulty:'veteran'});
  assert.ok(easy.enemies[0].fireDamage<hard.enemies[0].fireDamage);
  assert.ok(easy.enemies[0].fireInterval>hard.enemies[0].fireInterval);
  assert.ok(easy.targets[0].health<hard.targets[0].health);
  assert.deepEqual(getCrewMission('crew-b17'),original);
  const dropEasy=createCrewMission('c47','ai',{crewDifficulty:'rookie'}),dropHard=createCrewMission('c47','ai',{crewDifficulty:'veteran'});
  assert.ok(dropEasy.goal.dropRadius>dropHard.goal.dropRadius);assert.ok(dropEasy.targets[0].radius>dropHard.targets[0].radius);
  const counts=[];
  for(const difficulty of ['rookie','standard','veteran']){
    const sim=make('b17','b17-tail',{crewDifficulty:difficulty});nextStage(sim);
    counts.push(sim.enemies.filter(enemy=>enemy.id.includes('-raiders-air-')).length);
  }
  assert.deepEqual(counts,[1,2,3]);
});

test('primary duties match occupied stations and never demand an unmanned specialist',()=>{
  assert.equal(crewDutyFor('b17',['b17-tail']).kind,'air');
  assert.equal(crewDutyFor('b17',['b17-observer']).kind,'marks');
  assert.equal(crewDutyFor('b17',['b17-bombardier']).kind,'ground');
  assert.equal(crewDutyFor('b17',['pilot','b17-tail']).kind,'ground');
  assert.equal(crewDutyFor('ac130',['ac130-observer']).kind,'marks');
  assert.equal(crewDutyFor('ac130',['40mm']).kind,'ground');
  assert.equal(crewDutyFor('c47',['c47-navigator']).kind,'zones');
  assert.equal(crewDutyFor('c47',['c47-loadmaster']).kind,'drops');
  assert.equal(crewDutyFor('f14',['f14-rio']).kind,'air');
  assert.ok(crewDutyFor('c47',['c47-loadmaster'],'rookie').goal<crewDutyFor('c47',['c47-loadmaster'],'veteran').goal);
});

test('the old three-minute deadline cannot silently win a sortie; an idle return is failed',()=>{
  const sim=make('b17','b17-observer');sim.time=181;updateCrewSortieObjective(sim,.05);
  assert.equal(sim.status,'flying');assert.equal(sim.crew.taskComplete,false);
  reachEgress(sim);assert.equal(sim.status,'flying');assert.equal(sim.crew.sortie.flightMode,'egress');
  const before=sim.player.x;sim.time+=30;updateCrewSortieObjective(sim,0);
  assert.equal(sim.player.x,before);assert.equal(sim.status,'flying','elapsed time at the start of egress is not recovery');
  arrive(sim);assert.equal(sim.crew.sortie.outcome,'failed');assert.equal(sim.status,'failed');
  assert.match(sim.crew.sortie.summary,/0\/4/);
});

test('the actual recovery gate requires travel, altitude and flight rather than a short timer',()=>{
  const sim=make('f14','f14-rio');sim.enemies[0].health=0;assert.equal(requestCrewWithdrawal(sim),true);
  const state=sim.crew.sortie;assert.ok(state.distanceToExit>=16000);
  sim.time=state.egressStartedAt+30;Object.assign(sim.player,{x:state.nav.x,z:state.nav.z,y:state.nav.y+2000});
  updateCrewSortieObjective(sim,0);assert.equal(sim.status,'flying','passing far above the gate is not extraction');
  sim.player.y=state.nav.y;sim.player.onGround=true;updateCrewSortieObjective(sim,0);assert.equal(sim.status,'flying');
  sim.player.onGround=false;updateCrewSortieObjective(sim,0);assert.equal(sim.status,'success');assert.equal(state.outcome,'partial');
});

test('withdrawal preserves stores and work; full duty can be recorded after a requested recovery',()=>{
  const sim=make('b17','b17-tail');const ammo=sim.crew.stations['b17-tail'].ammo;
  nextStage(sim);for(const enemy of sim.enemies)enemy.health=0;
  updateCrewSortieObjective(sim,0);assert.ok(sim.crew.sortie.taskCount>=sim.crew.sortie.taskGoal);
  assert.equal(requestCrewWithdrawal(sim),true);assert.equal(requestCrewWithdrawal(sim),false);
  assert.equal(sim.crew.stations['b17-tail'].ammo,ammo);arrive(sim);
  assert.equal(sim.crew.sortie.outcome,'full');assert.equal(sim.status,'success');
  const score=sim.score;updateCrewSortieObjective(sim,1);assert.equal(sim.score,score,'finished awards cannot repeat');
  const guest=make('f14','f14-rio');guest.worldAuthority=false;
  assert.equal(requestCrewWithdrawal(guest),false);
});

test('crew roster finalization at launch cannot duplicate waves, scale health twice or replace stores',()=>{
  const sim=make('b17','b17-tail',{crewDifficulty:'veteran'}),health=sim.targets[0].health;
  const eventCount=sim.events.length,initial=sim.enemies.length;
  initializeCrewSortie(sim);assert.equal(sim.events.length,eventCount);assert.equal(sim.enemies.length,initial);assert.equal(sim.targets[0].health,health);
  nextStage(sim);const count=sim.enemies.length;sim.crew.stations['b17-tail'].ammo=83;
  for(let i=0;i<20;i++)updateCrewSortieObjective(sim,0);
  assert.equal(sim.enemies.length,count);assert.equal(sim.crew.stations['b17-tail'].ammo,83);
});

test('later observation work cannot be replaced by collecting easy contacts at the start',()=>{
  const gunship=make('ac130','ac130-observer');gunship.crew.markedTargets=gunship.targets.map(target=>target.id);
  updateCrewSortieObjective(gunship,0);assert.equal(gunship.crew.taskComplete,false);
  nextStage(gunship);nextStage(gunship);assert.ok(gunship.targets.some(target=>target.id==='crew-column-1'));
  gunship.crew.markedTargets.push('crew-column-1');updateCrewSortieObjective(gunship,0);assert.equal(gunship.crew.taskComplete,true);
  const bomber=make('b17','b17-observer');bomber.crew.markedTargets=[...bomber.targets,...bomber.enemies].map(target=>target.id);
  updateCrewSortieObjective(bomber,0);assert.equal(bomber.crew.taskComplete,false);
  nextStage(bomber);nextStage(bomber);bomber.crew.markedTargets.push('fortress-diversion');updateCrewSortieObjective(bomber,0);
  assert.equal(bomber.crew.taskComplete,true);assert.match(bomber.crew.sortie.dutyText,/eastern rail junction/);
});

test('C47 drops credit both real landing zones and cannot spend two sticks in Blue to claim Amber',()=>{
  const sim=make('c47','c47-loadmaster'),state=sim.crew.sortie;
  sim.paratroopers=Array.from({length:24},(_,i)=>({id:'blue-'+i,crewZoneId:'crew-drop-zone',landed:true,safe:true}));
  sim.dropsLanded=24;updateCrewSortieObjective(sim,0);
  assert.equal(state.taskCount,11);assert.equal(state.taskGoal,22);assert.equal(sim.crew.taskComplete,false);
  sim.paratroopers=sim.paratroopers.slice(0,12).concat(Array.from({length:12},(_,i)=>({id:'amber-'+i,crewZoneId:'crew-drop-amber',landed:true,safe:i<11})));
  updateCrewSortieObjective(sim,0);assert.equal(state.taskCount,22);assert.equal(sim.crew.taskComplete,true);
  assert.deepEqual(state.dropZones.map(zone=>zone.landed),[12,11]);
});

test('C47 waits for descending parachutes before moving the active drop zone',()=>{
  const sim=make('c47','c47-loadmaster');nextStage(sim);assert.equal(sim.crew.sortie.stage,'detour');
  sim.paratroopers=[{id:'late-blue',landed:false,safe:false,life:50}];
  const state=sim.crew.sortie;sim.time=state.stageStartedAt+200;updateCrewSortieObjective(sim,0);
  assert.equal(sim.mission.goal.zoneId,'crew-drop-zone');assert.equal(sim.paratroopers[0].crewZoneId,'crew-drop-zone');
  assert.equal(state.stage,'detour');sim.paratroopers[0].landed=true;sim.paratroopers[0].safe=true;updateCrewSortieObjective(sim,0);
  assert.equal(state.stage,'amber');assert.equal(sim.mission.goal.zoneId,'crew-drop-amber');
  assert.equal(sim.paratroopers[0].crewZoneId,'crew-drop-zone','the first stick retains its actual drop location');
});

test('navigator must confirm each drop zone in its own active window',()=>{
  const sim=make('c47','c47-navigator'),state=sim.crew.sortie;
  sim.crew.markedTargets=['crew-drop-zone','crew-drop-amber'];sim.crew.mark={targetId:'crew-drop-zone',at:0};
  updateCrewSortieObjective(sim,0);assert.equal(state.taskCount,1);
  sim.crew.mark={targetId:'crew-drop-amber',at:1};sim.time=1;updateCrewSortieObjective(sim,0);assert.equal(state.taskCount,1);
  nextStage(sim);nextStage(sim);assert.equal(state.zoneId,'crew-drop-amber');
  updateCrewSortieObjective(sim,0);assert.equal(state.taskCount,1,'the earlier Amber observation does not satisfy the later approach');
  sim.crew.mark={targetId:'crew-drop-amber',at:sim.time};updateCrewSortieObjective(sim,0);assert.equal(state.taskCount,2);
});

test('moving supply column uses physical positions, has finite reinforcements, and fits a shared world packet',()=>{
  const sim=make('ac130','25mm',{crewDifficulty:'veteran'});nextStage(sim);nextStage(sim);
  const truck=sim.targets.find(target=>target.id==='crew-column-1'),before={x:truck.x,z:truck.z};
  for(let i=0;i<60;i++){sim.time+=1/60;updateCrewSortieObjective(sim,1/60);}
  assert.ok(Math.hypot(truck.x-before.x,truck.z-before.z)>6.5);assert.ok(Number.isFinite(truck.y));
  reachEgress(sim);assert.ok(sim.enemies.length<=12);assert.ok(sim.targets.length<=24);
  const snapshot=sim.getSnapshot();assert.ok(Buffer.byteLength(JSON.stringify(snapshot))<60*1024);
  assert.ok(JSON.stringify(snapshot.crew.sortie).length<5500,'sortie state does not copy the whole authored mission');
});

test('missing the extraction deadline fails even after completing the task',()=>{
  const sim=make('b17','b17-tail');nextStage(sim);for(const enemy of sim.enemies)enemy.health=0;
  requestCrewWithdrawal(sim);const state=sim.crew.sortie;
  sim.time=state.egressStartedAt+181;updateCrewSortieObjective(sim,0);
  assert.equal(state.outcome,'failed');assert.equal(sim.status,'failed');assert.match(state.summary,/extraction missed/);
});


test('a pilot-only AC130 crew has a real navigation duty instead of an unavailable mark action',()=>{
  assert.equal(crewDutyFor('ac130',['pilot']).kind,'patrol');
  const sim=new FlightSimulation(createCrewMission('ac130','human'));
  sim.configureCrew({players:[{id:'host',seat:'pilot'}],playerId:'host',hostId:'host',pilotMode:'human'});
  const state=sim.crew.sortie;assert.equal(state.taskGoal,8);assert.equal(sim.applyCrewAction('mark','host'),false);
  sim.time=80;updateCrewSortieObjective(sim,0);assert.equal(state.taskCount,0,'time in an orbit does not replace crossing gates');
  for(const gate of sim._crewPatrolGates){
    Object.assign(sim.player,{...gate,onGround:false});updateCrewSortieObjective(sim,0);
  }
  assert.equal(state.taskCount,8);requestCrewWithdrawal(sim);arrive(sim);assert.equal(state.outcome,'full');
});

test('heavy safe turns can advance a nearby route waypoint without loosening physical recovery',()=>{
  const sim=make('b17','b17-bombardier',{pilotStyle:'safe'}),state=sim.crew.sortie;
  const first=state.route[0];Object.assign(sim.player,{x:first.x+1400,z:first.z,y:first.y});sim.crew.ai.turnRadius=1900;
  updateCrewSortieObjective(sim,0);assert.equal(state.routeLeg,1);assert.equal(state.nav.x,state.route[1].x);
  assert.ok(state.nav.radius>1400);assert.ok(state.nav.radius<=3000);
  requestCrewWithdrawal(sim);assert.equal(state.nav.radius,1100,'the wider waypoint radius does not widen extraction');
});

test('Rookie full ground success still includes the mission complication',()=>{
  const bomber=make('b17','b17-bombardier',{crewDifficulty:'rookie'});
  for(const target of bomber.targets)target.health=0;updateCrewSortieObjective(bomber,0);
  assert.equal(bomber.crew.taskComplete,false);nextStage(bomber);nextStage(bomber);
  bomber.targets.find(target=>target.id==='fortress-diversion').health=0;updateCrewSortieObjective(bomber,0);assert.equal(bomber.crew.taskComplete,true);
  const gunship=make('ac130','25mm',{crewDifficulty:'rookie'});
  for(const target of gunship.targets)target.health=0;updateCrewSortieObjective(gunship,0);assert.equal(gunship.crew.taskComplete,false);
  nextStage(gunship);nextStage(gunship);gunship.targets.find(target=>target.id==='crew-column-1').health=0;updateCrewSortieObjective(gunship,0);assert.equal(gunship.crew.taskComplete,true);
});
