import test from 'node:test';
import assert from 'node:assert/strict';
import {appFixture} from './helpers/app-fixture.mjs';
import {createArenaMission} from '../public/arena.mjs';
import {flightInstrumentState} from '../public/flight-instruments.mjs';

const node=(display,key)=>display.querySelector(`[data-attitude="${key}"]`);
const change=(document,key,value)=>document.getElementById('settings-content').dispatch('input',{
  target:{dataset:{setting:key},type:typeof value==='boolean'?'checkbox':'select-one',checked:value,value},
});

test('flight instruments follow the rendered aircraft through cockpit look and live preference changes',async t=>{
  const {app,document,window,frame}=await appFixture(t);
  app.startMission(createArenaMission({mode:'freeflight'},'f16'));
  const display=document.getElementById('attitude-display');
  window.dispatch('keydown',{code:'ArrowRight'});
  window.dispatch('keydown',{code:'ArrowDown'});
  for(let n=0;n<12;n++)frame(17);
  window.dispatch('keyup',{code:'ArrowRight'});
  window.dispatch('keyup',{code:'ArrowDown'});
  assert.equal(display.hidden,false);
  let expected=flightInstrumentState(app.renderer.lastRender.player);
  assert.ok(expected.bankDegrees>1);
  assert.ok(expected.pitchDegrees>0);
  assert.equal(node(display,'bank-value').textContent,expected.bankText);
  assert.equal(node(display,'pitch-value').textContent,expected.pitchText);

  document.getElementById('camera-button').onclick();
  document.querySelector('[data-camera-mode="cockpit"]').onclick();
  document.getElementById('close-camera').onclick();
  const scene=document.getElementById('view'),pointer={pointerId:8,pointerType:'mouse',button:0,buttons:1};
  scene.dispatch('pointerdown',{...pointer,clientX:200,clientY:200});
  scene.dispatch('pointermove',{...pointer,clientX:340,clientY:160});
  frame(17);
  assert.ok(app.renderer.lastRender.options.lookX<-.8);
  assert.equal(display.getAttribute('data-camera'),'cockpit');
  expected=flightInstrumentState(app.renderer.lastRender.player);
  assert.equal(node(display,'bank').getAttribute('transform'),`rotate(${expected.horizonRotation.toFixed(2)})`);
  assert.equal(node(display,'pitch').getAttribute('transform'),`translate(0 ${expected.pitchOffset.toFixed(2)})`);
  change(document,'units','aviation');frame(17);
  expected=flightInstrumentState(app.renderer.lastRender.player,{units:'aviation'});
  assert.equal(node(display,'vertical-value-unit').textContent,'FT/MIN');
  assert.equal(node(display,'altitude-value').textContent,expected.altitudeText);
  change(document,'showAttitude',false);change(document,'showVerticalSpeed',false);frame(17);
  assert.equal(display.hidden,true);
  change(document,'showVerticalSpeed',true);frame(17);
  assert.equal(display.hidden,false);
  assert.equal(display.getAttribute('data-attitude-visible'),'false');
});

test('spectator instruments use the watched pilot rather than the lost local airframe',async t=>{
  const {app,document,frame}=await appFixture(t),team=app.team;
  const players=[{id:'lead',name:'Lead',aircraft:'f16',startMode:'airborne',connected:true,ready:true},
    {id:'wing',name:'Wing',aircraft:'camel',startMode:'airborne',connected:true,ready:true}];
  const config={mode:'squadron',mapId:'canyon',durationSeconds:300,lives:1};
  Object.assign(team,{code:'ABC234',id:'lead',hostId:'lead',isHost:true,connected:true,mode:'squadron',config,role:'pilot',roomState:'flying',missionId:'first-light',roster:players});
  team.callbacks.onStart({missionId:'first-light',mode:'squadron',config,players,hostId:'lead',runId:'instruments-watch',seed:1,role:'pilot'});
  app.sim.player.y=3000;app.sim.player.health=0;app.sim.player.crashed=true;
  frame(120);
  const display=document.getElementById('attitude-display'),watched=app.renderer.lastRender.options.player;
  assert.equal(app.renderer.lastRender.options.playerId,'wing');
  assert.equal(display.hidden,false);
  assert.equal(node(display,'altitude-value').textContent,flightInstrumentState(watched).altitudeText);
  assert.notEqual(node(display,'altitude-value').textContent,flightInstrumentState(app.sim.player).altitudeText);
});
