import test from 'node:test';
import assert from 'node:assert/strict';
import {appFixture} from './helpers/app-fixture.mjs';
import {getOperation,OPERATIONS} from '../public/operations.mjs';
import {loadoutStores} from '../public/aircraft-systems.mjs';
import {terrainHeight} from '../public/terrain.mjs';

function selectOperation(document,id){
  document.getElementById('operations-button').onclick();
  document.getElementById('operation-list').onclick({target:{closest:()=>({dataset:{operation:id}})}});
}
function selectAircraft(document,id){
  document.getElementById('free-button').onclick();
  document.getElementById('aircraft-list').onclick({target:{closest:()=>({dataset:{aircraft:id}})}});
}

test('the Operations board exposes six new missions in their own groups and previews routes and boss contacts',async t=>{
  const {document,app}=await appFixture(t);
  document.getElementById('operations-button').onclick();
  document.querySelector('[data-operation-group="theater"]').onclick();
  assert.equal(document.getElementById('operation-count').textContent,'3 AVAILABLE');
  for(const m of OPERATIONS.filter(m=>m.theater))assert.match(document.getElementById('operation-list').innerHTML,new RegExp(m.title));
  assert.doesNotMatch(document.getElementById('operation-list').innerHTML,/Ridge Runner|North Sea Shuttle/);
  assert.match(document.getElementById('operation-brief').innerHTML,/map-road|Moving enemies/);
  document.querySelector('[data-operation-group="bosses"]').onclick();
  assert.equal(document.getElementById('operation-count').textContent,'3 AVAILABLE');
  assert.match(document.getElementById('operation-brief').innerHTML,/HEAVY CONTACT/);
  assert.equal(document.getElementById('operation-loadout-field').hidden,false);
  document.getElementById('launch-operation').onclick();
  assert.ok(app.sim.bosses.length);assert.match(document.getElementById('theater-readout').innerHTML,/boss-components/);
});

test('new sortie loadout choices change actual stores and remain independent from fixed legacy challenges',async t=>{
  const {document,app}=await appFixture(t);
  selectOperation(document,'op-iron-anvil');
  const select=document.getElementById('operation-systems-loadout');select.value='intercept';select.onchange();
  assert.match(document.getElementById('operation-loadout-note').textContent,/Trade bombs/);
  document.getElementById('launch-operation').onclick();
  assert.equal(app.sim.player.systems.loadout,'intercept');
  const stores=loadoutStores(app.sim.aircraft,'intercept');
  assert.equal(app.sim.player.bombs,stores.bombs);assert.equal(app.sim.player.missiles,stores.missiles);
  selectOperation(document,'op-heavy-metal');
  assert.equal(document.getElementById('operation-loadout-field').hidden,true);
  document.getElementById('launch-operation').onclick();
  assert.equal(app.sim.player.systems.loadout,'balanced');
});

test('five free-flight regions use their real terrain and selected loadout while keeping legacy landscapes available',async t=>{
  const {document,app}=await appFixture(t);
  for(const region of ['coastal','alpine','industrial','desert','arctic']){
    selectAircraft(document,'f16');
    document.getElementById('free-biome').value='region:'+region;
    const loadout=document.getElementById('free-systems-loadout');loadout.value='recon';loadout.onchange();
    document.getElementById('launch-free').onclick();
    assert.equal(app.sim.mission.regionId,region);assert.equal(app.sim.player.systems.loadout,'recon');
    assert.ok(app.sim.player.y>terrainHeight(app.sim.player.x,app.sim.player.z,app.sim.mission));
    assert.equal(app.sim.player.bombs,0);
  }
  selectAircraft(document,'f16');document.getElementById('free-biome').value='countryside';document.getElementById('launch-free').onclick();
  assert.equal(app.sim.mission.regionId,undefined);assert.equal(app.sim.mission.biome,'countryside');
});

test('quick defense preserves both held sticks and explicit defenses report independent inventories',async t=>{
  const {document,app,window}=await appFixture(t);
  selectOperation(document,'op-iron-anvil');document.getElementById('launch-operation').onclick();
  const flight=document.getElementById('flight-stick'),yaw=document.getElementById('yaw-thrust-stick');
  flight.dispatch('pointerdown',{pointerId:11,clientX:50,clientY:50});flight.dispatch('pointermove',{pointerId:11,clientX:80,clientY:80});
  yaw.dispatch('pointerdown',{pointerId:22,clientX:50,clientY:50});yaw.dispatch('pointermove',{pointerId:22,clientX:20,clientY:20});
  const input=app.controls.read(0),p=app.sim.player,initialFlares=p.systems.flares,initialChaff=p.systems.chaff;
  const quick=document.getElementById('countermeasure-quick');assert.equal(quick.hidden,false);assert.equal(quick.disabled,false);
  assert.equal(document.getElementById('countermeasure-quick-state').textContent,'READY');
  quick.onclick();assert.equal(p.systems.flares,initialFlares-1);assert.equal(p.systems.chaff,initialChaff);
  assert.deepEqual(app.controls.read(0),input);assert.equal(document.getElementById('flight-screen').classList.contains('aircraft-controls-open'),false);
  document.getElementById('chaff-action').onclick();assert.equal(p.systems.chaff,initialChaff-1);
  document.getElementById('ecm-action').onclick();assert.ok(p.systems.ecmActive>0);assert.equal(document.getElementById('ecm-state').textContent,'ACTIVE');
  window.dispatch('pointerup',{pointerId:33});assert.deepEqual(app.controls.read(0),input);
  assert.match(document.getElementById('aircraft-systems-panel').innerHTML,/Engines|Flight controls/);
});

test('solo checkpoint UI restores the same mission with clean input and cannot create a medal record',async t=>{
  const {document,app,frame}=await appFixture(t);
  selectOperation(document,'op-iron-anvil');document.getElementById('launch-operation').onclick();
  const sim=app.sim;assert.equal(sim.canRestoreCheckpoint,true);
  sim.time=64;sim.player.health=20;app.controls.keys.add('ArrowLeft');
  document.getElementById('pause-button').onclick();assert.equal(document.getElementById('pause-checkpoint').hidden,false);
  document.getElementById('pause-checkpoint').onclick();
  assert.equal(app.sim,sim);assert.equal(app.screen,'flight');assert.equal(app.paused,false);assert.ok(sim.player.health>20);assert.equal(app.controls.keys.size,0);
  sim.time=100;sim.status='success';sim.progress=1;frame(120);
  assert.equal(app.screen,'debrief');assert.equal(app.flightLog.flights[0].medal,null);assert.equal(app.flightLog.records.length,0);
  assert.equal(document.getElementById('debrief-checkpoint').hidden,true);
});

test('squadron start resolves theater operations and host-owned loadouts and hides solo checkpoint controls',async t=>{
  const {document,app}=await appFixture(t),mission=getOperation('op-iron-anvil');
  assert.match(document.getElementById('room-mission').innerHTML,/op-iron-anvil|op-breakwater/);
  const players=[{id:'lead',name:'Lead',aircraft:'f18',loadout:'intercept',startMode:'airborne',ready:true,connected:true},{id:'wing',name:'Wing',aircraft:'a10',loadout:'strike',startMode:'airborne',ready:true,connected:true}];
  const config={mode:'squadron',mapId:'canyon',durationSeconds:600,lives:3};
  Object.assign(app.team,{id:'lead',hostId:'lead',isHost:true,connected:true,code:'ABC234',mode:'squadron',missionId:mission.id,config,roster:players,roomState:'flying'});
  app.team.callbacks.onStart({missionId:mission.id,mode:'squadron',config,players,hostId:'lead',runId:'boss-team',seed:1,role:'pilot'});
  assert.equal(app.sim.mission.id,mission.id);assert.equal(app.sim.player.systems.loadout,'intercept');assert.ok(app.sim.bosses.length);
  document.getElementById('pause-button').onclick();assert.equal(document.getElementById('pause-checkpoint').hidden,true);
});

test('visible boss components replace the overlapping boss navigation label without hiding offscreen or recovery guidance',async t=>{
  const {document,app,frame}=await appFixture(t);
  selectOperation(document,'op-iron-anvil');document.getElementById('launch-operation').onclick();
  const component=app.sim.targets.find(target=>target.bossId&&target.role==='payload')||app.sim.targets.find(target=>target.bossId);
  app.sim.targetId=component.id;
  app.renderer.project=()=>({x:600,y:300,visible:true});frame(17);
  const targetMarker=document.getElementById('target-marker'),navigation=document.getElementById('waypoint-pointer');
  assert.equal(targetMarker.hidden,false);assert.equal(navigation.hidden,true,'the selected visible subsystem supplies engagement guidance');
  app.renderer.project=()=>({x:600,y:300,visible:false});frame(17);
  assert.equal(targetMarker.hidden,true);assert.equal(navigation.hidden,false,'boss direction remains available when the component is hidden');
  assert.match(navigation.textContent,/ANVIL/);
  app.renderer.project=()=>({x:1250,y:300,visible:true});frame(17);
  assert.equal(navigation.hidden,false,'the renderer edge allowance cannot suppress guidance for a component beyond the viewport');
  app.renderer.project=()=>({x:600,y:300,visible:true});app.sim.bossState.stage='return';frame(17);
  assert.equal(navigation.hidden,false);assert.match(navigation.textContent,/RECOVER/,'return runway guidance remains visible');
});
