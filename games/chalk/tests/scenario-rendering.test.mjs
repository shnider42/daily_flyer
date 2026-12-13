import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioMarkers, scenarioReplacesObjective, drawScenarioMarkers, drawScenarioMinimap } from '../public/scenario-rendering.mjs';
import { generateScenario } from '../public/scenario-generator.mjs';
import { battlefieldPalette, drawBattlefieldTerrain } from '../public/battlefield-rendering.mjs';

function fixture(mode='sectors'){
  return {scenario:true,time:10,scenarioConfig:{gameType:mode},scenarioState:{team:'blue',
    sectors:[{id:'sector-a',x:800,y:200,radius:92,owner:'blue',capture:.6},{id:'sector-b',x:800,y:800,radius:92,owner:null,capture:-.3},{id:'sector-c',x:800,y:1400,radius:92,owner:'red',capture:-1}],
    extraction:{x:100,y:800},deployments:{blue:{x:100,y:800},red:{x:1500,y:800}},
    recoveryCase:{x:800,y:800,carried:false},pendingSupport:[]}};
}
function context(){
  const text=[],calls=[];
  const methods={measureText:s=>({width:String(s).length*6}),fillText:s=>text.push(s)};
  const ctx=new Proxy(methods,{get:(target,key)=>key in target?target[key]:(...args)=>calls.push({key,args})});
  return{ctx,text,calls};
}

test('all three sectors show stable names, ownership and bounded progress on desktop and touch',()=>{
  const state=fixture(),markers=scenarioMarkers(state);
  assert.deepEqual(markers.map(m=>m.label),['A · BLUE','B · NEUTRAL','C · RED']);
  assert.deepEqual(markers.map(m=>m.capture),[.6,-.3,-1]);assert.equal(scenarioReplacesObjective(state),true);
  for(const touch of [true,false]){
    const {ctx,text}=context();drawScenarioMarkers(ctx,state,{zoom:.8,touch},{left:0,top:0,right:1600,bottom:1600});
    assert.ok(text.includes('A · BLUE'));assert.ok(text.includes('B · NEUTRAL'));assert.ok(text.includes('C · RED'));
  }
  const {ctx,text}=context();drawScenarioMinimap(ctx,state,.1);assert.deepEqual(text,['A','B','C']);
});

test('recovery markers obey the public case projection and never inspect hidden actors or private objective state',()=>{
  const state=fixture('recovery');state.scenarioState.recoveryCase=null;
  for(const key of ['squad','enemies','allies','case','objectives','world','pendingSupport'])Object.defineProperty(state,key,{get(){throw new Error(`Private ${key} read`);}});
  assert.deepEqual(scenarioMarkers(state).map(m=>m.kind),['extraction']);
  const {ctx,text}=context();drawScenarioMarkers(ctx,state,{zoom:1});
  assert.deepEqual(text,['YOUR EXTRACTION']);
  state.scenarioState.recoveryCase={x:700,y:600,carried:true};
  assert.deepEqual(scenarioMarkers(state).find(m=>m.kind==='case'),{kind:'case',id:'recovery-case',x:700,y:600,radius:40,label:'CASE CARRIER',shortLabel:'CASE',color:'#edc482'});
});

test('own support arrivals cluster nearby artillery rounds and expire instead of cluttering the battlefield',()=>{
  const state=fixture('elimination');state.scenarioState.pendingSupport=[
    {kind:'artillery',x:800,y:800,at:14},{kind:'artillery',x:820,y:780,at:14.65},{kind:'artillery',x:790,y:830,at:15.3},
    {kind:'supply',x:200,y:300,at:16},{kind:'airstrike',x:1200,y:600,at:8},{kind:'unknown',x:200,y:200,at:15},
  ];
  const markers=scenarioMarkers(state);assert.equal(markers.length,2);
  assert.equal(markers[0].label,'ARTILLERY ×3 · 4s');assert.equal(markers[1].label,'SUPPLIES · 6s');
  assert.equal(scenarioReplacesObjective(state),false,'support does not suppress the ordinary mission objective');
  state.time=19;assert.deepEqual(scenarioMarkers(state),[]);
});

test('assembly labels appear on overview only; menus and offscreen views do not draw marker work',()=>{
  const state=fixture('elimination'),{ctx,text,calls}=context();
  assert.deepEqual(scenarioMarkers(state),[]);
  assert.deepEqual(scenarioMarkers(state,{showMap:true}).map(m=>m.label),['BLUE ASSEMBLY','RED ASSEMBLY']);
  drawScenarioMarkers(ctx,state,{showMap:true,menu:true});assert.equal(calls.length,0);assert.equal(text.length,0);
  drawScenarioMarkers(ctx,fixture(),{zoom:1},{left:5000,top:5000,right:6000,bottom:6000});assert.equal(calls.length,0);
});

test('generated rural, industrial and river scenery reaches the existing differentiated terrain painters',()=>{
  for(const [mapType,environment,required] of [['rural','hedgerow',['field']],['industrial','industrial',['yard','wall']],['river','river',['river','bridge']]]){
    const {world}=generateScenario({mapType,mapSize:3400,seed:20261212,mapSeed:20261212});
    assert.equal(world.environment,environment);assert.ok(battlefieldPalette(world));
    for(const kind of required)assert.ok(world.terrain.some(t=>t.kind===kind),`${mapType} has visible ${kind} terrain`);
    const {ctx,calls}=context();for(const terrain of world.terrain)drawBattlefieldTerrain(ctx,terrain,world);
    assert.ok(calls.filter(c=>c.key==='fillRect').length>10,`${mapType} has a painted terrain surface`);
    assert.ok(world.buildings.every(b=>b.baseWalls?.length&&b.style&&b.material));
    assert.ok(world.structuralSolids.every(s=>world.terrain.some(t=>t.id===s.id&&t.x===s.x&&t.y===s.y&&t.w===s.w&&t.h===s.h)),`${mapType} collision cover has matching art geometry`);
    for(const solid of world.streetSolids){const prop=world.props.find(p=>p.id===solid.propId);assert.ok(prop);assert.deepEqual(prop.bounds,{x:solid.x,y:solid.y,w:solid.w,h:solid.h});}
  }
});

test('vehicle map markers use only finite own depot supplies and frozen anonymous recon projections',()=>{
  const state=fixture('elimination');
  state.scenarioState.vehicleLogistics={depots:[{id:'own-bay',x:200,y:300,radius:150,supplies:{ammo:44,parts:3,fuel:90}}]};
  state.scenarioState.vehicleRecon={flares:[{id:'f1',x:650,y:600,radius:500,expiresAt:20}],contacts:[
    {id:'c1',x:672,y:624,radius:35,expiresAt:20,observedAt:8,unconfirmed:true},
    {id:'expired',x:200,y:300,expiresAt:9,unconfirmed:true},
    {id:'invalid',x:200,y:300,expiresAt:20,unconfirmed:false},
  ]};
  for(const key of ['squad','enemies','allies','world','vehicleRecon','vehicleLogistics'])Object.defineProperty(state,key,{get(){throw new Error(`Private ${key} read`);}});
  const markers=scenarioMarkers(state),dot=markers.find(m=>m.kind==='recon-contact');
  assert.deepEqual(markers.map(m=>m.kind),['depot','flare','recon-contact']);
  assert.equal(dot.label,'UNCONFIRMED · LAST KNOWN');assert.equal(dot.shortLabel,'?');
  assert.equal('faction' in dot,false);assert.equal('actorId' in dot,false);
  assert.equal(scenarioMarkers(state,{showMap:true}).find(m=>m.kind==='depot').label,'DEPOT · AMMO 44 · PARTS 3 · FUEL 90');
  const {ctx,text,calls}=context();drawScenarioMarkers(ctx,state,{zoom:1,touch:true});drawScenarioMinimap(ctx,state,.1);
  assert.ok(text.includes('SERVICE DEPOT'));assert.ok(text.includes('?'));assert.ok(calls.filter(c=>c.key==='arc').length>6,'anonymous dots have diffuse edges');
  state.time=21;assert.deepEqual(scenarioMarkers(state).map(m=>m.kind),['depot']);
});
