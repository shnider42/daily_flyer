import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareBuildingInteriors, getSolidWalls, buildingAt } from '../public/building-geometry.mjs';
import { createDestructionState, applyEnvironmentBlast, advanceEnvironmentDamage, syncBuildingDamage, buildingSupports, COLLAPSE_WARNING_SECONDS } from '../public/destruction.mjs';
import { createGame, applyBreach, step, hasLineOfSight, findPath } from '../public/sim.mjs';
import { CoopStateHydrator, predictMovement } from '../public/coop-client.mjs';
import { Renderer } from '../public/renderer.mjs';
import { drawStructuralDamage } from '../public/structural-rendering.mjs';

function fixture(material='masonry'){
  const world=prepareBuildingInteriors({width:1000,height:800,buildings:[{id:'house',x:200,y:200,w:240,h:240,tone:.3,material}],
    streetSolids:[{id:'crate:cover',propId:'crate',x:600,y:200,w:40,h:32,material:'wood'}],
    structuralSolids:[{id:'garden-wall',kind:'wall',x:100,y:600,w:720,h:30,material:'stone'}],
    props:[{id:'crate',type:'crate',x:600,y:200,w:40,h:32}],roads:[]});
  return {world,destruction:createDestructionState(),house:world.buildings[0]};
}
function hitBay(f,bay,weapon='tank-cannon',time=10,options){
  const p=buildingSupports(f.house)[bay],x=bay===0||bay===3?f.house.x-1:f.house.x+f.house.w+1;
  return applyEnvironmentBlast(f.world,f.destruction,{x,y:p.y,weapon,radius:112,time,sourceId:42,sourceTeam:'blue'},options);
}
function makeUnstable(f,options){for(const bay of [0,1,2])for(let i=0;i<9;i++)hitBay(f,bay,'tank-cannon',10,options);return f;}

test('small arms, flash, smoke and fragmentation cannot flatten a building',()=>{
  for(const weapon of ['bullet','rifle','frag','flashbang','smoke','grenade','40mm']){
    const f=fixture();for(let i=0;i<45;i++)hitBay(f,i%4,weapon);
    advanceEnvironmentDamage(f.world,f.destruction,100,[]);
    assert.equal(f.house.collapsed===true,false,weapon);
    assert.equal(f.destruction.structural?.buildings.length||0,0,weapon);
  }
});

test('heavy ordnance must compromise multiple independent bays, with material and durability affecting resistance',()=>{
  const timber=fixture('wood'),masonry=fixture('masonry'),concrete=fixture('concrete'),hard=fixture('masonry');
  hitBay(timber,0);hitBay(masonry,0);hitBay(concrete,0);hitBay(hard,0,'tank-cannon',10,{durability:2});
  assert.ok(timber.house.structuralDamage.integrity[0]<masonry.house.structuralDamage.integrity[0]);
  assert.ok(masonry.house.structuralDamage.integrity[0]<concrete.house.structuralDamage.integrity[0]);
  assert.ok(masonry.house.structuralDamage.integrity[0]<hard.house.structuralDamage.integrity[0]);
  for(let i=0;i<100;i++)hitBay(masonry,0);
  assert.deepEqual(masonry.house.structuralDamage.integrity,[0,100,100,100]);
  assert.equal(masonry.house.structuralDamage.condition,'damaged');
  assert.equal(advanceEnvironmentDamage(masonry.world,masonry.destruction,100,[]).collapsed.length,0);
});

test('a wall-centre hit breaches but cannot remotely weaken far-away support bays',()=>{
  const f=fixture();f.house.h=600;prepareBuildingInteriors(f.world);
  const hit=applyEnvironmentBlast(f.world,f.destruction,{x:199,y:500,radius:76,weapon:'rocket',time:1});
  assert.ok(hit.created.length>0);
  assert.equal(f.destruction.structural?.buildings.length||0,0);
});

test('collapse warns first, lets occupants escape, then kills standing, downed and vehicle occupants inside exactly once',()=>{
  const f=makeUnstable(fixture());
  const actors=[{id:1,x:280,y:280,hp:100,alive:true},{id:2,x:320,y:320,hp:0,alive:true,downed:true},
    {id:3,x:300,y:300,hp:100,alive:true,vehicleId:99},{id:4,x:280,y:280,hp:100,alive:true},
    {id:5,x:199,y:300,hp:100,alive:true},{id:6,x:280,y:280,hp:100,alive:true,evacuated:true}];
  assert.equal(f.house.structuralDamage.condition,'unstable');
  assert.equal(f.house.structuralDamage.collapseAt,10+COLLAPSE_WARNING_SECONDS);
  assert.equal(advanceEnvironmentDamage(f.world,f.destruction,11,actors).changed,false);
  assert.ok(actors.every(a=>a.alive));actors[3].x=480;
  const collapse=advanceEnvironmentDamage(f.world,f.destruction,12,actors);
  assert.equal(collapse.collapsed.length,1);assert.deepEqual(collapse.killed.map(a=>a.id),[1,2,3]);
  assert.ok(actors.slice(0,3).every(a=>!a.alive&&a.hp===0&&a.deathCause==='collapse'));
  assert.ok(actors.slice(3).every(a=>a.alive));
  assert.equal(advanceEnvironmentDamage(f.world,f.destruction,20,actors).killed.length,0);
  assert.equal(f.house.walls.length,0);
  assert.equal(buildingAt(f.world,{x:300,y:300}),null,'rubble no longer provides an enclosed interior');
  assert.equal(hasLineOfSight({world:f.world},{x:150,y:300},{x:500,y:300}),true);
});

test('long walls lose bounded cells, wooden cover breaks sooner, and shared solids match the visible gaps',()=>{
  const f=fixture();
  applyEnvironmentBlast(f.world,f.destruction,{x:620,y:199,radius:100,weapon:'rocket',time:1});
  assert.equal(f.world.streetSolids.length,0,'a direct rocket destroys the small wooden crate');
  assert.equal(f.world.props[0].destroyed,true);
  for(let i=0;i<3;i++)applyEnvironmentBlast(f.world,f.destruction,{x:450,y:599,radius:100,weapon:'rocket',time:1});
  assert.equal(f.world.structuralSolids.length,2,'only one 120-unit section is removed');
  const [left,right]=f.world.structuralSolids;
  assert.equal(left.x,100);assert.equal(left.w,240);assert.equal(right.x,460);assert.equal(right.w,360);
  assert.equal(hasLineOfSight({world:f.world},{x:400,y:550},{x:400,y:680}),true);
  assert.equal(hasLineOfSight({world:f.world},{x:700,y:550},{x:700,y:680}),false);
  assert.ok(getSolidWalls(f.world).every(w=>w.propId!=='crate'));
});

test('the same seed plus a structural snapshot reconstructs exactly and reset restores walls and props',()=>{
  const source=makeUnstable(fixture()),remote=fixture();
  applyEnvironmentBlast(source.world,source.destruction,{x:620,y:199,radius:100,weapon:'rocket',time:1});
  advanceEnvironmentDamage(source.world,source.destruction,12,[]);
  const snapshot=JSON.parse(JSON.stringify(source.destruction));
  assert.equal(syncBuildingDamage(remote.world,snapshot).changed,true);
  assert.deepEqual(remote.world.walls,source.world.walls);
  assert.deepEqual(remote.world.streetSolids,source.world.streetSolids);
  assert.deepEqual(remote.house.structuralDamage,source.house.structuralDamage);
  assert.deepEqual(remote.world.destroyedCover,source.world.destroyedCover);
  assert.equal(syncBuildingDamage(remote.world,snapshot).changed,false);
  assert.equal(syncBuildingDamage(remote.world,createDestructionState()).changed,true);
  assert.deepEqual(remote.house.walls,remote.house.baseWalls);assert.equal(remote.house.collapsed,false);
  assert.equal(remote.world.streetSolids.length,1);assert.equal(remote.world.props[0].destroyed,false);
});

test('malformed structural extensions fail atomically before valid breaches are applied',()=>{
  const source=makeUnstable(fixture());
  for(const change of [s=>s.structural.buildings[0].integrity=[0,0,0,-1],s=>s.structural.buildings[0].buildingId='missing',
    s=>s.structural.buildings[0].collapsed=true,s=>s.structural.buildings[0].integrity=[100,100,100,100],
    s=>s.structural.covers.push({id:'fake',coverId:'structure:garden-wall',column:900,row:0,integrity:0})]){
    const remote=fixture(),snapshot=structuredClone(source.destruction),original=structuredClone(remote.world.walls);change(snapshot);
    assert.equal(syncBuildingDamage(remote.world,snapshot).changed,false);assert.deepEqual(remote.world.walls,original);
    assert.equal(remote.world.geometryRevision,0);
  }
});

test('disabled environment and collapse-only modifiers have distinct effects',()=>{
  const off=fixture(),local=fixture();
  for(let i=0;i<20;i++)hitBay(off,i%3,'tank-cannon',10,{enabled:false});
  assert.equal(off.destruction.revision,0);assert.equal(off.destruction.structural,undefined);
  for(let i=0;i<20;i++)hitBay(local,i%3,'tank-cannon',10,{collapse:false});
  assert.ok(local.destruction.breaches.length>0);
  assert.equal(local.destruction.structural?.buildings.length||0,0);
  assert.equal(advanceEnvironmentDamage(local.world,local.destruction,30,[]).collapsed.length,0);
});

test('campaign clock commits collapse, records corpses, switches survivors and opens navigation',()=>{
  const game=createGame({mission:0,seed:17}),house=game.world.buildings.find(b=>b.id==='b30a');
  game.maxEnemies=0;game.enemies=[];game.civilians=[];
  const victim=game.squad[0];Object.assign(victim,{x:house.x+55,y:house.y+55});
  const f={world:game.world,destruction:game.destruction,house};
  for(const bay of [0,1,2])for(let i=0;i<4;i++){
    const p=buildingSupports(house)[bay],x=bay===0||bay===3?house.x-1:house.x+house.w+1;
    applyBreach(game,{x,y:p.y,weapon:'tank-cannon',radius:112,sourceId:game.squad[1].id});
  }
  assert.equal(house.structuralDamage.condition,'unstable');
  for(let i=0;i<105;i++)step(game,{},1/60);
  assert.equal(house.collapsed,true);assert.equal(victim.alive,false);
  assert.ok(game.bodies.some(b=>b.actorId===victim.id));
  const route=findPath(game,{x:house.x-40,y:house.y+60,radius:13},{x:house.x+house.w+40,y:house.y+60});
  assert.equal(route.length,1,'collapsed footprint has a direct navigable crossing');
});

test('late co-op hydration reconstructs collapsed collision before local prediction',()=>{
  const source=createGame({mission:0,seed:17}),house=source.world.buildings.find(b=>b.id==='b30a');
  const f={world:source.world,destruction:source.destruction,house};makeUnstable(f);
  advanceEnvironmentDamage(source.world,source.destruction,12,[]);
  Object.assign(source.squad[0],{x:house.x-18,y:house.y+60});
  const {world,grid,stages,...state}=source;
  const packet={init:{seed:17,mission:0,difficulty:source.difficulty,epoch:1,squadRoles:source.squadRoles},state,
    worldProps:world.props,room:{code:'ABCDEF',players:[{id:'peer',actorId:source.squad[0].id,role:'leader'}]},selfId:'peer'};
  const hydrated=new CoopStateHydrator().apply(packet,'peer');
  assert.equal(hydrated.changedGeometry,true);assert.deepEqual(hydrated.game.world.walls,world.walls);
  assert.equal(hydrated.game.world.buildings.find(b=>b.id===house.id).collapsed,true);
  const predicted=predictMovement(hydrated.game.squad[0],{moveX:1},.5,hydrated.game.world);
  assert.ok(predicted.x>house.x,'prediction crosses the former wall instead of rubber-banding at an invisible facade');
});

test('collapse repaints only its small room cache and never rebuilds the full battlefield',()=>{
  const f=fixture(),methods={measureText:text=>({width:String(text).length*6})};
  const ctx=new Proxy(methods,{get:(target,key)=>key in target?target[key]:(()=>{})});
  const renderer=new Renderer({clientWidth:1280,clientHeight:720,getContext:()=>ctx});
  const patch={width:240,height:240,getContext:()=>ctx},map={width:1000,height:800};
  renderer.mapCache=map;renderer.geometryWorld=f.world;renderer.mapGeometryRevision=0;
  renderer.houseCutaways=[{building:f.house,canvas:patch,amount:0,wallRevision:0}];
  renderer.makeMap=()=>assert.fail('collapse must preserve the bounded district texture');
  makeUnstable(f);advanceEnvironmentDamage(f.world,f.destruction,12,[]);
  let repaints=0;renderer.drawInterior=()=>repaints++;
  renderer.refreshHouseGeometry(f.world);renderer.refreshHouseGeometry(f.world);
  renderer.updateHouseCutaways({squad:[],world:f.world},{},12);
  assert.equal(repaints,1);assert.equal(renderer.houseCutaways[0].amount,1);
  assert.equal(renderer.houseCutaways[0].canvas,patch);assert.equal(renderer.mapCache,map);
  assert.equal(renderer.houseVisibility({x:300,y:300},{}),1);
});

test('unseen collapse warnings and dust stay concealed, expire, and respect reduced motion and map views',()=>{
  const f=makeUnstable(fixture()),draws=[];
  const methods={fillText:text=>draws.push(text),ellipse:()=>draws.push('dust')};
  const ctx=new Proxy(methods,{get:(target,key)=>key in target?target[key]:(()=>{})});
  drawStructuralDamage(ctx,f.world,11,{},null,()=>false);assert.deepEqual(draws,[]);
  drawStructuralDamage(ctx,f.world,11,{},null,()=>true);assert.ok(draws.some(text=>text.includes('EVACUATE')));
  advanceEnvironmentDamage(f.world,f.destruction,12,[]);
  for(const view of [{},{reducedMotion:true},{showMap:true},{menu:true}]){
    draws.length=0;drawStructuralDamage(ctx,f.world,12,view,null,()=>false);assert.deepEqual(draws,[]);
  }
  draws.length=0;drawStructuralDamage(ctx,f.world,12,{},null,()=>true);assert.equal(draws.length,8);
  draws.length=0;drawStructuralDamage(ctx,f.world,20,{},null,()=>true);assert.deepEqual(draws,[]);
  for(const view of [{reducedMotion:true},{showMap:true},{menu:true}]){
    drawStructuralDamage(ctx,f.world,12,view,null,()=>true);assert.deepEqual(draws,[]);
  }
});
