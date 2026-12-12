import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenarioGame, stepScenario, scenarioView, scenarioCommand, setScenarioHumans, getScenarioInteraction } from '../public/scenario-combat.mjs';
import { armBuildingDemolition, buildingSupports } from '../public/destruction.mjs';
import { CoopStateHydrator, predictMovement } from '../public/coop-client.mjs';

function fixture(extra={}){
  const s=createScenarioGame({config:{seed:6721,mapSeed:6721,mapSize:2200,playMode:'versus',aiFill:true,gameType:'recovery',
    vehicles:true,vehicleCount:1,vehicleType:'tank',alliedSquads:1,enemySquads:1,civilians:true,civilianCount:2,
    dynamicEvents:false,reinforcements:false,artillery:false,airSupport:false,tickets:0,timeLimit:600,fogOfWar:false,...extra}});
  setScenarioHumans(s,s.squad.map(a=>a.id));
  for(const faction of ['blue','red'])s.teams[faction].order={type:'hold',label:'Hold'};
  for(const a of [...s.squad,...s.allies])Object.assign(a,{ammo:0,reserve:0,rockets:0,grenades:0,frags:0,medkits:0,smokes:0,aiThink:1e8,holdPoint:{x:a.x,y:a.y}});
  for(const v of s.vehicles){v.holdPosition=true;v.ammo.cannon=0;v.ammo.mg=0;v.fireCooldown=1e8;}
  return s;
}
function advance(s,seconds){for(let elapsed=0;elapsed<seconds-1e-8;elapsed+=.05)stepScenario(s,{},.05);}
function place(actor,house,offset=0){actor.x=house.x+48+offset;actor.y=house.y+50;actor.holdPoint={x:actor.x,y:actor.y};actor.path=[];actor.pathTimer=100;}

test('scenario collapse kills every faction, downed, independent, civilian and mounted occupant and finalizes each death once',()=>{
  const s=fixture({tickets:3}),house=s.world.buildings[0],source=s.squad[3],blue=s.squad[1],crew=s.squad[2],red=s.squad[4],redDown=s.squad[5],support=s.allies[0],enemySupport=s.allies.find(a=>a.faction==='red'),civilian=s.civilians[0];
  const victims=[blue,crew,red,redDown,support,enemySupport,civilian];victims.forEach((a,i)=>place(a,house,i%3*15));
  blue.downed=true;blue.hp=0;redDown.downed=true;redDown.hp=0;
  const v=s.vehicles.find(v=>v.faction==='blue');Object.assign(v,{x:crew.x,y:crew.y});v.crew.driver=crew.id;crew.vehicleId=v.id;crew.vehicleSeat='driver';
  s.case.carrierId=red.id;s.case.x=10;s.case.y=10;s.teams.blue.score=20;
  const started=armBuildingDemolition(s.world,s.destruction,house.id,{time:0,sourceId:source.id,sourceTeam:'blue'});
  assert.equal(started.pendingCollapses.length,1);advance(s,1.5);assert.ok(victims.every(a=>a.alive));
  advance(s,.15);assert.equal(house.collapsed,true);assert.ok(victims.every(a=>a.alive===false&&a.hp===0));
  assert.equal(s.bodies.filter(b=>victims.some(a=>a.id===b.actorId)).length,victims.length);
  assert.equal(crew.vehicleId,null);assert.equal(v.crew.driver,null);assert.equal(s.case.carrierId,null);
  assert.deepEqual({x:s.case.x,y:s.case.y},{x:red.x,y:red.y});
  assert.equal(s.teams.blue.civilianHarm,1);assert.equal(s.teams.blue.stats.civilianHarm,1);assert.equal(s.teams.blue.score,15);
  assert.equal(s.teams.blue.kills,3,'only three opposing combatant deaths count');
  assert.equal(s.teams.blue.tickets,1);assert.equal(s.teams.red.tickets,1);
  const deaths=s.bodies.length,sounds=s.soundEvents.filter(e=>e.weapon==='collapse').length;
  advance(s,1);assert.equal(s.bodies.length,deaths);assert.equal(s.soundEvents.filter(e=>e.weapon==='collapse').length,sounds);assert.equal(sounds,1);
});

test('a planted charge starts one physical collapse and wins only when the structure actually falls',()=>{
  const s=fixture({gameType:'demolition',vehicles:false,alliedSquads:0,enemySquads:0,civilians:false}),d=s.demolition,house=s.world.buildings.find(b=>b.id===d.buildingId);
  const occupant=s.squad[4];place(occupant,house);
  d.planted=true;d.detonateAt=.1;
  advance(s,.1);assert.equal(s.status,'playing');assert.equal(house.collapsed===true,false);assert.equal(house.structuralDamage.condition,'unstable');
  assert.equal(s.soundEvents.filter(e=>e.weapon==='demolition').length,1);
  advance(s,1.5);assert.equal(s.status,'playing');assert.equal(occupant.alive,true);
  advance(s,.15);assert.equal(house.collapsed,true);assert.equal(occupant.alive,false);assert.equal(s.status,'won');assert.equal(s.winner,'blue');
  assert.equal(s.soundEvents.filter(e=>e.weapon==='demolition').length,1);assert.equal(s.soundEvents.filter(e=>e.weapon==='collapse').length,1);
});

test('a spent demolition charge cannot be defused during its physical collapse warning',()=>{
  const s=fixture({gameType:'demolition',vehicles:false,alliedSquads:0,enemySquads:0,civilians:false}),d=s.demolition;
  d.planted=true;d.detonateAt=.05;stepScenario(s,{},.05);assert.equal(d.detonated,true);
  const defender=s.squad[4];defender.x=d.x;defender.y=d.y;d.defuse=5.98;
  const interaction=getScenarioInteraction(s,defender.id);assert.ok(!interaction||interaction.available===false);
  stepScenario(s,{[defender.id]:{interact:true}},.05);
  assert.ok(!s.radio.some(r=>r.text.includes('defused')),'detonated explosives cannot produce a misleading defusal announcement');
});

test('scenario airstrike support damages the real structure and is consumed once',()=>{
  const s=fixture({airSupport:true,vehicles:false,alliedSquads:0,enemySquads:0,civilians:false}),house=s.world.buildings[0],support=buildingSupports(house)[0];
  const point={x:house.x-1,y:support.y};
  assert.equal(scenarioCommand(s,s.squad[0].id,{type:'callin',kind:'airstrike',point}).ok,true);
  advance(s,4.1);assert.ok(house.structuralDamage.integrity.some(n=>n<100));
  assert.equal(s.pendingSupport.length,0);assert.equal(s.soundEvents.filter(e=>e.weapon==='airstrike').length,1);
  const revision=s.destruction.structural.revision;advance(s,.5);assert.equal(s.destruction.structural.revision,revision);
});

test('scenario structural state hydrates for a late join before prediction and preserves map identity on later snapshots',()=>{
  const s=fixture({vehicles:false,alliedSquads:0,enemySquads:0,civilians:false}),house=s.world.buildings[0],selected=s.squad[0];
  armBuildingDemolition(s.world,s.destruction,house.id,{time:0,sourceId:s.squad[3].id,sourceTeam:'blue'});advance(s,1.7);
  Object.assign(selected,{x:house.x-18,y:house.y+60});
  const {world,grid,gridCols,gridRows,stages,...state}=scenarioView(s,'blue',selected.id);
  const packet={init:{seed:s.seed,scenario:s.scenarioConfig,team:'blue',epoch:1},state,worldProps:s.world.props,actorId:selected.id,selfId:'peer',
    room:{code:'ABCDEF',players:[{id:'peer',actorId:selected.id,role:'leader'}]}};
  const hydrator=new CoopStateHydrator(),first=hydrator.apply(packet,'peer');
  assert.equal(first.changedGeometry,true);assert.deepEqual(first.game.world.walls,s.world.walls);
  assert.deepEqual(first.game.world.structuralSolids,s.world.structuralSolids);
  const oldWorld=first.game.world,next=hydrator.apply(packet,'peer');assert.equal(next.changedGeometry,false);assert.equal(next.game.world,oldWorld);
  const predicted=predictMovement(first.game.squad[0],{moveX:1},.22,oldWorld);assert.ok(predicted.x>house.x);
});
