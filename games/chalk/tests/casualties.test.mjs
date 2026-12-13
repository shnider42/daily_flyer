import test from 'node:test';
import assert from 'node:assert/strict';
import { CASUALTY_RULES, casualtyEquipment, recordCasualtyInjury, bleedFraction, advanceCasualtyBleeding,
  finishCasualtyTreatment, casualtyLimbMissing, canUseDownedSidearm, spendDownedSidearmRound,
  beginCasualtyDrag, moveCasualtyPair, stopCasualtyDrag } from '../public/casualties.mjs';
import { createScenarioGame, setScenarioHumans, stepScenario, scenarioView, getScenarioInteraction } from '../public/scenario-combat.mjs';
import { createGame, setHumanPlayers, stepCoop } from '../public/sim.mjs';
import { recordDeadActors } from '../public/bodies.mjs';
import { drawCasualtyWound } from '../public/casualty-rendering.mjs';

const base={seed:142,mapSeed:221,mapSize:1800,mapType:'rural',playMode:'versus',aiFill:true,alliedSquads:0,enemySquads:0,civilians:false,
  vehicles:false,dynamicEvents:false,reinforcements:false,fogOfWar:false,gameType:'elimination',timeLimit:120,revives:true};
function scenario(config={}){
  const s=createScenarioGame({config:{...base,...config}});setScenarioHumans(s,s.squad.map(a=>a.id));clear(s);return s;
}
function clear(s){
  s.world.buildings=[];s.world.walls=[];s.world.streetSolids=[];s.world.structuralSolids=[];s.world.navigationSolids=[];s.world.geometryRevision++;
  for(const [i,a] of s.squad.entries()){a.x=100+i*170;a.y=1300;}
}
function run(s,seconds,inputs={},step=stepScenario){for(let i=0;i<Math.ceil(seconds*30)&&s.status==='playing';i++)step(s,inputs,1/30);}
const wounded=(extra={})=>({id:1,team:'squad',x:100,y:100,alive:true,downed:true,hp:0,maxHp:120,radius:13,...casualtyEquipment({team:'squad'}),...extra});

test('anatomy changes only for a real incapacitating close heavy blast; outcome is deterministic and bounded to one leg',()=>{
  const options={cause:'blast',weapon:'tank-cannon',damage:175,time:5};
  let critical=null;
  for(let id=1;id<=32;id++){
    const a=wounded({id});recordCasualtyInjury(a,options);
    const b=wounded({id});recordCasualtyInjury(b,options);assert.deepEqual(a.injury,b.injury);
    if(a.injury.amputated){critical=a;assert.equal(casualtyLimbMissing(a,'leftLeg')!==casualtyLimbMissing(a,'rightLeg'),true);}
    for(const impact of [{...options,cause:'bullet'},{...options,damage:30},{...options,weapon:'flashbang'}]){
      const intact=wounded({id});recordCasualtyInjury(intact,impact);assert.equal(intact.injury.amputated,false);
    }
    const standing=wounded({id,hp:40,downed:false});recordCasualtyInjury(standing,options);assert.equal(standing.injury,null);
  }
  assert.ok(critical);assert.equal(critical.bleedDuration,CASUALTY_RULES.criticalBleedDuration);
});

test('bleed danger rises with simulation time; successful aid stops it without restoring a missing leg',()=>{
  const a=wounded({bleedDuration:18,injury:{cause:'blast',region:'leftLeg',amputated:true,severity:'critical',stabilized:false}});
  assert.equal(bleedFraction(a),0);assert.equal(advanceCasualtyBleeding(a,9),false);assert.equal(bleedFraction(a),.5);
  assert.equal(finishCasualtyTreatment(a),true);assert.equal(a.downed,true);assert.equal(casualtyLimbMissing(a,'leftLeg'),true);
  assert.equal(a.injury.stabilized,true);assert.equal(advanceCasualtyBleeding(a,120),false);assert.equal(bleedFraction(a),0);
  const ordinary=wounded();advanceCasualtyBleeding(ordinary,29.9);assert.ok(bleedFraction(ordinary)>.99);
  assert.equal(advanceCasualtyBleeding(ordinary,.2),true);
});

test('downed sidearm has seven nonrenewable rounds and cannot fire for civilians, dragged or unconscious casualties',()=>{
  const a=wounded();for(let i=0;i<7;i++){assert.equal(spendDownedSidearmRound(a),true);assert.equal(spendDownedSidearmRound(a),false);a.sidearmCooldown=0;}
  assert.equal(a.sidearmAmmo,0);assert.equal(spendDownedSidearmRound(a),false);
  const b=wounded({bleed:24});assert.equal(canUseDownedSidearm(b),false);
  b.bleed=0;b.draggedById=99;assert.equal(canUseDownedSidearm(b),false);
  const civilian={...wounded(),team:'civilian',kind:'civilian'};assert.equal(canUseDownedSidearm(civilian),false);
  assert.equal('sidearmAmmo' in casualtyEquipment(civilian),false);
});

test('coupled dragging rejects a casualty collision as well as a helper collision and drops cleanly',()=>{
  const helper=wounded({id:1,x:100,y:100,downed:false,hp:100}),casualty=wounded({id:2,x:60,y:100});
  assert.equal(beginCasualtyDrag(helper,casualty),true);
  const start=casualty.x;
  moveCasualtyPair(helper,casualty,60,0,{free:(p,a)=>a.id!==2||p.x<75});
  assert.ok(casualty.x>start&&casualty.x<75);assert.ok(helper.x<120,'helper cannot pull through a blocked body');
  const before={x:helper.x,y:helper.y,bx:casualty.x,by:casualty.y};
  moveCasualtyPair(helper,casualty,0,80,{free:(p,a)=>a.id!==1||p.y<112});
  assert.ok(helper.y<112);assert.ok(casualty.y<112);assert.ok(helper.x===before.x);
  stopCasualtyDrag(helper,[helper,casualty]);assert.equal(helper.draggingId,null);assert.equal(casualty.draggedById,null);
});

test('generated combat physically drags with Assist+movement, spends no aid while moving, then consumes one real kit on treatment',()=>{
  const s=scenario(),helper=s.squad[2],casualty=s.squad[1];
  Object.assign(helper,{x:300,y:300});Object.assign(casualty,{x:260,y:300,hp:0,downed:true});
  const kit=helper.medkits,hp=casualty.hp;
  run(s,1,{[helper.id]:{interact:true,moveX:1,moveY:0}});
  assert.ok(helper.x>330&&helper.x<380);assert.ok(casualty.x>290);assert.equal(helper.draggingId,casualty.id);
  assert.equal(helper.medkits,kit);assert.equal(casualty.hp,hp);assert.equal(casualty.reviveProgress,0);assert.ok(casualty.bleed>.9);
  run(s,3,{[helper.id]:{interact:true}});
  assert.equal(casualty.downed,false);assert.equal(casualty.draggedById,null);assert.equal(helper.medkits,kit-1);assert.equal(s.teams.blue.revives,5);
});

test('dragging cannot cross a real partition or vehicle hull and release leaves the casualty where it was',()=>{
  for(const obstacle of ['wall','vehicle']){
    const s=scenario(),h=s.squad[2],c=s.squad[1];Object.assign(h,{x:300,y:300});Object.assign(c,{x:260,y:300,hp:0,downed:true});
    if(obstacle==='wall'){s.world.walls=[{id:'partition',x:370,y:220,w:10,h:200}];s.world.geometryRevision++;}
    else s.vehicles.push({id:9999,kind:'tank',faction:'blue',team:'ally',x:420,y:300,angle:0,hullLength:90,hullWidth:60,collidable:true,wreck:true,active:true,crew:{}});
    run(s,4,{[h.id]:{interact:true,moveX:1}});assert.ok(h.x<365);assert.ok(c.x<h.x);
    const position={x:c.x,y:c.y};run(s,.1,{});assert.equal(c.draggedById,null);assert.deepEqual({x:c.x,y:c.y},position);
  }
});

test('empty medical supplies still allow physical dragging but never silently revive',()=>{
  const s=scenario(),h=s.squad[2],c=s.squad[1];Object.assign(h,{x:300,y:300,medkits:0});Object.assign(c,{x:260,y:300,hp:0,downed:true});s.teams.blue.revives=0;
  assert.equal(getScenarioInteraction(s,h.id).available,true);run(s,1,{[h.id]:{interact:true,moveX:1}});assert.ok(c.x>280);
  run(s,5,{[h.id]:{interact:true}});assert.equal(c.downed,true);assert.equal(c.hp,0);assert.equal(h.medkits,0);assert.equal(s.teams.blue.revives,0);
});

test('stabilized permanent incapacitation cannot count as an indefinitely recoverable combatant',()=>{
  const s=scenario();for(const a of s.squad.filter(a=>a.faction==='blue'))Object.assign(a,{downed:true,hp:1,injury:{cause:'blast',region:'leftLeg',amputated:true,severity:'critical',stabilized:true}});
  s.pendingSupport.push({kind:'reinforcement',faction:'blue',at:20,point:s.spawns.blue[0]});s.time=3;stepScenario(s,{},1/30);
  assert.notEqual(s.status,'playing');assert.equal(s.winner,'red');
});

test('generated downed soldier retains ownership, fires real finite pistol rounds and cannot reload or move',()=>{
  const s=scenario(),a=s.squad[0],enemy=s.squad[4];Object.assign(a,{x:300,y:300,hp:0,downed:true});Object.assign(enemy,{x:410,y:300,hp:1000,maxHp:1000});
  const primaryAmmo=a.ammo,reserve=a.reserve;
  run(s,6,{[a.id]:{fire:true,reload:true,moveX:1,aimX:enemy.x,aimY:enemy.y}});
  assert.equal(a.x,300);assert.equal(a.sidearmAmmo,0);assert.equal(a.ammo,primaryAmmo);assert.equal(a.reserve,reserve);assert.ok(enemy.hp<1000);
  const view=scenarioView(s,'blue',a.id);assert.equal(view.playerId,a.id);assert.equal(view.squad.find(b=>b.id===a.id).sidearmAmmo,0);
  const hp=enemy.hp;run(s,2,{[a.id]:{fire:true,reload:true,aimX:enemy.x,aimY:enemy.y}});assert.equal(enemy.hp,hp);
});

test('severe wounds survive copied views and become immutable body records after a real death',()=>{
  const s=scenario(),a=s.squad[1];Object.assign(a,{downed:true,hp:0,bleed:17.99,bleedDuration:18,injury:{cause:'blast',region:'rightLeg',amputated:true,severity:'critical',stabilized:false}});
  const view=scenarioView(s,'blue');const copy=view.squad.find(b=>b.id===a.id);assert.deepEqual(copy.injury,a.injury);copy.injury.region='torso';assert.equal(a.injury.region,'rightLeg');
  stepScenario(s,{},1/30);assert.equal(a.alive,false);const body=s.bodies.find(b=>b.actorId===a.id);assert.equal(body.injury.region,'rightLeg');
  a.injury.region='torso';assert.equal(body.injury.region,'rightLeg');
  const campaign={time:0,squad:[],enemies:[{...a,visible:true}],civilians:[],allies:[],survivors:[],bodies:[],world:{width:1800,height:1800,walls:[],buildings:[]},smokes:[]};
  recordDeadActors(campaign);assert.equal(campaign.bodies[0].injury.amputated,true);
});

test('actual heavy ordnance creates bounded severe injuries and stabilization consumes supplies without returning the casualty to combat',()=>{
  let severe=0;
  for(let index=0;index<8;index++){
    const s=scenario(),a=s.squad[index],source=s.squad.find(b=>b.faction!==a.faction),helper=s.squad.find(b=>b.faction===a.faction&&b!==a);
    Object.assign(a,{x:400,y:300});
    s.bullets.push({id:9900,x:375,y:300,px:375,py:300,vx:1000,vy:0,owner:source.id,faction:source.faction,team:source.team,
      weapon:'tank-cannon',damage:175,blastRadius:120,ttl:1,rangeRemaining:1000});
    stepScenario(s,{},1/30);assert.equal(a.downed,true);assert.equal(a.injury.cause,'blast');
    if(!a.injury.amputated)continue;severe++;
    Object.assign(helper,{x:430,y:300});const kits=helper.medkits,stock=s.teams[a.faction].revives;
    run(s,5,{[helper.id]:{interact:true}});assert.equal(a.alive,true);assert.equal(a.downed,true);assert.equal(a.injury.stabilized,true);
    assert.equal(helper.medkits,kits-1);assert.equal(s.teams[a.faction].revives,stock-1);run(s,19);assert.equal(a.alive,true);
  }
  assert.ok(severe>0&&severe<8);
});

test('blood toggle suppresses wound pigment without mutating the authoritative injury',()=>{
  const ops=[],ctx=new Proxy({}, {get:(_,key)=>typeof key==='string'?((...args)=>ops.push([key,...args])):undefined,set:()=>true});
  const a=wounded({injury:{cause:'blast',region:'leftLeg',amputated:true,stabilized:false}}),before=structuredClone(a);
  drawCasualtyWound(ctx,a,{bloodEffects:false});assert.equal(ops.length,0);assert.deepEqual(a,before);
  drawCasualtyWound(ctx,a,{bloodEffects:true});assert.ok(ops.some(([op])=>op==='ellipse'));assert.deepEqual(a,before);
});

test('authored campaign shares physical dragging and finite downed sidearm without changing normal revive supply rules',()=>{
  const s=createGame({seed:83});clear(s);s.enemies=[];s.allies=[];s.civilians=[];s.vehicles=[];s.spawnTimer=999;
  const h=s.squad[2],c=s.squad[1];setHumanPlayers(s,[h.id,c.id]);Object.assign(h,{x:300,y:300});Object.assign(c,{x:260,y:300,hp:0,downed:true});
  run(s,1,{[h.id]:{interact:true,moveX:1}},stepCoop);assert.ok(c.x>280);assert.equal(c.draggedById,h.id);
  run(s,.1,{},stepCoop);assert.equal(c.draggedById,null);const before=c.sidearmAmmo;
  run(s,.8,{[c.id]:{fire:true,aimX:600,aimY:300}},stepCoop);assert.ok(c.sidearmAmmo<before);assert.equal(c.bleedDuration,85);
});

test('a stabilized injured survivor must physically reach pickup before an authored extraction can finish',()=>{
  const s=createGame({mission:16,seed:17});clear(s);s.maxEnemies=0;s.enemies=[];s.allies=[];s.civilians=[];s.spawnTimer=999;
  s.stageIndex=s.stages.length-1;s.phaseTime=0;const p=s.stages.at(-1),tank=s.vehicles.find(v=>v.crewEnabled&&v.kind==='tank');s.vehicles=[tank];
  Object.assign(tank,{x:p.x,y:p.y+60,holdPosition:true,speed:0,moving:false});
  const h=s.squad[3],body=s.survivors[0];
  for(const actor of s.squad)Object.assign(actor,{x:p.x-110,y:p.y-80});
  Object.assign(s.squad[0],{x:tank.x,y:tank.y,vehicleId:tank.id,vehicleSeat:'gunner'});Object.assign(s.squad[2],{x:tank.x,y:tank.y,vehicleId:tank.id,vehicleSeat:'driver'});
  tank.crew={gunner:s.squad[0].id,driver:s.squad[2].id};
  Object.assign(body,{x:p.x-p.radius-70,y:p.y-80,alive:true,downed:true,stabilized:true,missionWait:false,hp:1,
    injury:{cause:'blast',region:'leftLeg',severity:'critical',amputated:true,stabilized:true},bleed:0,bleedDuration:18});
  Object.assign(h,{x:body.x+40,y:body.y});setHumanPlayers(s,[h.id]);
  run(s,2,{},stepCoop);assert.equal(s.status,'playing');assert.equal(s.phaseTime,0,'remote stabilization never grants pickup credit');
  run(s,3,{[h.id]:{interact:true,moveX:1}},stepCoop);assert.ok(Math.hypot(body.x-p.x,body.y-p.y)<p.radius);
  run(s,p.duration+1,{[h.id]:{interact:true}},stepCoop);assert.equal(s.status,'won');assert.equal(body.downed,true);assert.equal(body.hp,1);
});
