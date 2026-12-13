import test from 'node:test';
import assert from 'node:assert/strict';
import { planScenarioTactics, recordScenarioShot, scenarioCoverQuality, scenarioFriendlyLaneClear } from '../public/scenario-tactics.mjs';
import { createScenarioGame, scenarioView, stepScenario, scenarioCommand, setScenarioHumans } from '../public/scenario-combat.mjs';
import { solidContainsPoint, segmentSolidEntry } from '../public/terrain-geometry.mjs';

const soldier=(id=1,extra={})=>({id,life:0,faction:'blue',squadId:'blue:main',squadIndex:0,squadSlot:id-1,
  x:440,y:500,angle:0,alive:true,active:true,downed:false,role:'rifleman',hp:120,maxHp:120,radius:13,
  ammo:30,magSize:30,reserve:120,reloadTimer:0,suppression:0,smokes:2,medkits:2,...extra});
const world=(walls=[])=>({width:1800,height:1440,walls,streetSolids:[],structuralSolids:[],geometryRevision:0});
const sight=(p={})=>({id:900,x:960,y:530,vehicle:false,lastSeenAt:0,confidence:1,...p});
function context(actor,extra={}){
  return {actor,time:0,world:world(),friends:[actor],squadmates:[actor],vehicles:[],goal:{x:1200,y:500},
    order:'advance',perception:{visible:[],remembered:[],hazards:[],threat:null},...extra};
}
function perceive(ctx,target,time){return{...ctx,time,perception:{visible:[{...target,lastSeenAt:time}],remembered:[],hazards:[],threat:null}};}

test('pinned squadmates reserve separate body-width shelter behind actual geometry',()=>{
  const walls=[{x:500,y:390,w:60,h:80},{x:500,y:590,w:60,h:80}],map=world(walls),a=soldier(1,{suppression:.9}),b=soldier(2,{y:560,suppression:.9}),target=sight();
  const ca=context(a,{world:map,friends:[a,b],squadmates:[a,b]}),cb=context(b,{world:map,friends:[a,b],squadmates:[a,b]});
  const da=planScenarioTactics(perceive(ca,target,1)),db=planScenarioTactics(perceive(cb,target,1));
  assert.equal(da.tactic,'pinned');assert.equal(db.tactic,'pinned');
  assert.ok(da.moveTarget&&db.moveTarget);
  assert.equal(scenarioCoverQuality(ca,da.moveTarget,target),1);assert.equal(scenarioCoverQuality(cb,db.moveTarget,target),1);
  assert.ok(Math.hypot(da.moveTarget.x-db.moveTarget.x,da.moveTarget.y-db.moveTarget.y)>=48);
  assert.equal(da.fire,false);assert.equal(db.fire,false);
});

test('tactical shelter uses the dry bank inside a river bounding box without crossing the water polygon',()=>{
  const water={x:400,y:300,w:400,h:400,points:[{x:400,y:300},{x:800,y:300},{x:800,y:700}]};
  const map=world([{x:500,y:390,w:60,h:80},{x:500,y:590,w:60,h:80}]);map.navigationSolids=[water];
  const actor=soldier(1,{suppression:.9}),target=sight(),ctx=context(actor,{world:map});
  const result=planScenarioTactics(perceive(ctx,target,1));
  assert.equal(result.tactic,'pinned');assert.ok(result.moveTarget,'a dry legal shelter is not rejected by the river AABB');
  assert.equal(solidContainsPoint(water,result.moveTarget,14),false);
  assert.equal(segmentSolidEntry(actor,result.moveTarget,water,14),Infinity);
  assert.equal(scenarioCoverQuality(ctx,result.moveTarget,target),1);
});

test('a real friendly hull supplies directional cover and an exposed side does not count',()=>{
  const a=soldier(),tank={id:77,kind:'tank',x:550,y:500,angle:0,hullLength:94,hullWidth:56,collidable:true},ctx=context(a,{vehicles:[tank]}),target=sight({x:1000,y:500});
  assert.equal(scenarioCoverQuality(ctx,{x:480,y:500},target),1);
  assert.equal(scenarioCoverQuality(ctx,{x:550,y:420},target),0);
  const decision=planScenarioTactics(perceive({...ctx,actor:Object.assign(a,{suppression:.9})},target,1));
  assert.ok(decision.moveTarget);assert.equal(scenarioCoverQuality(ctx,decision.moveTarget,target),1);
});

test('contact reaction, settled aim, and real round-counted bursts prevent instant continuous fire',()=>{
  const a=soldier(),ctx=context(a,{goal:a,order:'hold'}),target=sight({x:850,y:500});
  assert.equal(planScenarioTactics(perceive(ctx,target,0)).fire,false);
  assert.equal(planScenarioTactics(perceive(ctx,target,.2)).fire,false);
  assert.equal(planScenarioTactics(perceive(ctx,target,1)).fire,true);
  for(const time of [1,1.15,1.3]){assert.equal(planScenarioTactics(perceive(ctx,target,time)).fire,true);recordScenarioShot(a,time);}
  assert.equal(planScenarioTactics(perceive(ctx,target,1.45)).fire,false);
  assert.equal(planScenarioTactics(perceive(ctx,target,2)).fire,false);
  assert.equal(planScenarioTactics(perceive(ctx,target,3)).fire,true);
  a.x+=12;assert.equal(planScenarioTactics(perceive(ctx,target,3.05)).fire,false);
  assert.equal(planScenarioTactics(perceive(ctx,target,3.4)).fire,true);
});

test('rifles refuse a friendly firing lane regardless of the damage modifier',()=>{
  const a=soldier(),b=soldier(2,{x:600,y:500}),target=sight({x:850,y:500});
  assert.equal(scenarioFriendlyLaneClear(a,target,[a,b]),false);
  b.downed=true;assert.equal(scenarioFriendlyLaneClear(a,target,[a,b]),false);b.downed=false;
  const ctx=context(a,{goal:a,order:'hold',friends:[a,b],squadmates:[a,b]});
  planScenarioTactics(perceive(ctx,target,0));assert.equal(planScenarioTactics(perceive(ctx,target,1)).fire,false);
  b.y=555;assert.equal(scenarioFriendlyLaneClear(a,target,[a,b]),true);
  assert.equal(planScenarioTactics(perceive(ctx,target,1.4)).fire,true);
});

test('an empty gun seeks protection before beginning the unchanged reload',()=>{
  const a=soldier(1,{ammo:0}),target=sight(),ctx=context(a,{world:world([{x:500,y:390,w:60,h:80}])});
  const first=planScenarioTactics(perceive(ctx,target,1));assert.equal(first.tactic,'reload');assert.ok(first.moveTarget);assert.equal(first.reload,false);
  Object.assign(a,first.moveTarget);const sheltered=planScenarioTactics(perceive(ctx,target,1.5));
  assert.equal(sheltered.reload,true);assert.equal(sheltered.fire,false);
});

test('a pinned soldier without hard cover can use its finite smoke',()=>{
  const a=soldier(1,{suppression:.9}),ctx=context(a),target=sight({x:850,y:500});
  const decision=planScenarioTactics(perceive(ctx,target,1));assert.equal(decision.tactic,'pinned');assert.ok(decision.smokeTarget);
  assert.equal(planScenarioTactics(perceive(ctx,target,1.1)).smokeTarget,null);
  assert.equal(planScenarioTactics(perceive(ctx,target,2)).smokeTarget,null);
});

test('pinning without any known attacker stops movement and screens the soldier without inventing a bearing',()=>{
  const a=soldier(1,{suppression:.9,ammo:0}),ctx=context(a,{time:1});
  const decision=planScenarioTactics(ctx);assert.equal(decision.tactic,'pinned');assert.equal(decision.moveTarget,null);
  assert.equal(decision.target,null);assert.equal(decision.lookAt,null);assert.equal(decision.fire,false);assert.equal(decision.reload,true);
  assert.deepEqual(decision.smokeTarget,{x:a.x,y:a.y});assert.equal(planScenarioTactics({...ctx,time:1.4}).smokeTarget,null);
});

test('critical bleed time does not make a helper run into a visible gun; smoke permits recovery',()=>{
  const a=soldier(1,{role:'medic'}),casualty=soldier(3,{x:600,y:500,hp:0,downed:true,bleed:27}),target=sight({x:960,y:500}),
    ctx=context(a,{goal:casualty,casualty,friends:[a,casualty],world:world([{x:500,y:390,w:60,h:80}])});
  const exposed=planScenarioTactics(perceive(ctx,target,1));assert.equal(exposed.tactic,'cover');assert.ok(exposed.smokeTarget);
  assert.notDeepEqual(exposed.moveTarget,{x:casualty.x,y:casualty.y});
  const screened=planScenarioTactics(perceive({...ctx,smokes:[{x:710,y:500,radius:110,ttl:10}]},target,1.5));
  assert.equal(screened.tactic,'recover');assert.equal(screened.moveTarget,casualty);
});

test('a live demolition withdrawal takes priority over contact, pinning and casualty aid',()=>{
  const a=soldier(1,{suppression:.95}),target=sight(),goal={x:200,y:800},ctx=context(a,{goal,urgentWithdrawal:true,casualty:soldier(3,{downed:true})});
  const decision=planScenarioTactics(perceive(ctx,target,1));assert.equal(decision.tactic,'withdraw');assert.equal(decision.moveTarget,goal);assert.equal(decision.fire,false);
});

test('private squads remain stable across a reserve arrival, respawn and public projection',()=>{
  const s=createScenarioGame({config:{seed:44,mapSeed:44,mapSize:1800,playMode:'versus',alliedSquads:2,enemySquads:1,
    civilians:false,vehicles:false,reinforcements:true,reinforcementLimit:2,dynamicEvents:false,timeLimit:0,fogOfWar:false}});
  setScenarioHumans(s,s.squad.map(a=>a.id));
  const own=s.squad.filter(a=>a.faction==='blue'),initial=s.allies.filter(a=>a.faction==='blue');
  assert.equal(new Set(own.map(a=>a.squadId)).size,1);assert.equal(new Set(initial.map(a=>a.squadId)).size,2);
  assert.ok(initial.every(a=>a.squadId!==own[0].squadId));
  assert.equal(scenarioCommand(s,own[0].id,{type:'callin',kind:'reinforcement',point:s.spawns.blue[0]}).ok,true);
  s.time=8;stepScenario(s,{},.05);
  const reserves=s.allies.filter(a=>a.faction==='blue'&&!initial.includes(a));assert.equal(reserves.length,3);
  assert.equal(new Set(reserves.map(a=>a.squadId)).size,1);assert.ok(!initial.some(a=>a.squadId===reserves[0].squadId));
  const group=own[0].squadId;own[0].alive=false;own[0].hp=0;own[0].respawnAt=s.time;stepScenario(s,{},.05);assert.equal(own[0].squadId,group);
  own[0].tactic='cover';s.squad[4].tactic='flank';const view=scenarioView(s,'blue',own[0].id);
  assert.equal(view.squad[0].tactic,'cover');assert.ok(view.enemies.length);
  for(const a of [...view.squad,...view.allies,...view.enemies])for(const key of ['squadId','squadIndex','squadSlot','path','targetId','memory','perception'])assert.equal(Object.hasOwn(a,key),false,key);
  assert.ok(view.enemies.every(a=>!Object.hasOwn(a,'tactic')));
});
