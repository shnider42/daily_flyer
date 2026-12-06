import test from 'node:test';
import assert from 'node:assert/strict';
import {NuclearFeedback,nuclearView} from '../public/nuclear-feedback.mjs';
import {FlightAudio,radiationClickRate,synthesizeGeigerClick} from '../public/audio.mjs';
import {NUCLEAR_PAYLOADS} from '../public/payloads.mjs';
import {orientationFromEuler} from '../public/orientation.mjs';
import {COMBAT_AUDIO_LIMITS} from '../public/combat-audio.mjs';
import {CRISIS_OPERATIONS} from '../public/crisis-missions.mjs';
import {appFixture} from './helpers/app-fixture.mjs';

const settings={sound:true,volume:60,effectsVolume:70,nuclearFlashIntensity:70};
const burst=(extra={})=>({id:'n1',type:'nuclear',payload:'atomic',x:0,y:1000,z:3500,radius:2600,
  life:NUCLEAR_PAYLOADS.atomic.effectLife,age:.02,burst:'surface',groundY:0,...extra});
const flight=(effects=[])=>({mission:{id:'aftermath-test',weather:{wind:{x:3,z:1}}},time:10,
  effects,player:{id:'local',lifeId:1,x:0,y:1000,z:0,health:100,orientation:orientationFromEuler(0,0,0)}});
const step=(sim,seconds)=>{sim.time+=seconds;for(const effect of sim.effects)effect.age+=seconds;};
const sample=(sim,extra={})=>new NuclearFeedback().update(sim,.1,{settings,...extra});
const facing=forward=>({position:{x:0,y:1000,z:0},forward});

test('the initial nuclear flash follows the camera angle and range rather than the aircraft heading',()=>{
  const sim=flight([burst()]),front=sample(sim),rear=sample(sim,{camera:facing({x:0,y:0,z:-1})});
  assert.ok(front.flash>.2,'a frontal flash creates a strong scene wash');
  assert.ok(front.flash>rear.flash*100,'a flash behind the view does not blind the pilot');
  sim.player.orientation=orientationFromEuler(Math.PI,0,0);
  const cockpit=sample(sim),lookingBack=sample(sim,{camera:facing({x:0,y:0,z:1})});
  assert.ok(lookingBack.flash>cockpit.flash*100,'free look and gunner cameras use their actual viewing direction');
  const far=flight([burst({z:15000})]);assert.ok(front.flash>sample(far).flash*4);
});

test('WebGL camera matrix and software camera direction use the same viewing basis',()=>{
  const listener=flight().player;
  const matrix={position:{x:1,y:2,z:3},matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,-1,0,0,0,0,1]}};
  assert.deepEqual(nuclearView(listener,matrix).forward,{x:-0,y:-0,z:1});
  assert.deepEqual(nuclearView(listener,matrix).eye,{x:1,y:2,z:3});
  assert.deepEqual(nuclearView(listener,facing({x:1,y:0,z:0})).forward,{x:1,y:0,z:0});
});

test('look-away retains an afterimage but looking back at the same detonation never creates a second exposure',()=>{
  const sim=flight([burst()]),feedback=new NuclearFeedback();
  const first=feedback.update(sim,.016,{settings});assert.ok(first.flash>.1);
  step(sim,1);
  const turned=feedback.update(sim,.016,{settings,camera:facing({x:0,y:0,z:-1})});
  assert.ok(turned.afterimage>.03,'visual recovery continues after the pilot looks away');
  step(sim,3);
  const returned=feedback.update(sim,.016,{settings});
  assert.equal(returned.flash,0);assert.ok(returned.afterimage>0&&returned.afterimage<turned.afterimage);
  const awayFirst=flight([burst()]),other=new NuclearFeedback();
  other.update(awayFirst,.016,{settings,camera:facing({x:0,y:0,z:-1})});
  step(awayFirst,.2);assert.ok(other.update(awayFirst,.016,{settings}).flash<.005,'an existing flash is not re-latched after turning toward it');
});

test('late snapshots, paused effects, respawn and checkpoint rewinds cannot replay blinding',()=>{
  const old=flight([burst({age:30})]);assert.equal(sample(old).flash,0);assert.equal(sample(old).afterimage,0);
  const sim=flight([burst()]),feedback=new NuclearFeedback();
  assert.equal(feedback.update(sim,.016,{settings,suspended:true}).flash,0);
  step(sim,.1);assert.equal(feedback.update(sim,.016,{settings}).flash,0);
  const live=flight([burst()]),latched=new NuclearFeedback();assert.ok(latched.update(live,.016,{settings}).flash>.1);
  live.player.lifeId++;assert.equal(latched.update(live,.016,{settings}).flash,0);
  live.effects.push(burst({id:'n2'}));assert.ok(latched.update(live,.016,{settings}).flash>.1);
  live.time-=2;assert.equal(latched.update(live,.016,{settings}).flash,0);
  latched.reset(live);assert.equal(latched.update(live,.016,{settings}).afterimage,0);
});

test('routine host corrections do not erase a guest pilot’s latched afterimage',()=>{
  const sim=flight([burst()]);sim.worldAuthority=false;
  const feedback=new NuclearFeedback();feedback.update(sim,.016,{settings});step(sim,.8);
  const before=feedback.update(sim,.016,{settings});assert.ok(before.afterimage>.05);
  sim.time-=.1;sim.effects[0].age-=.1;
  const corrected=feedback.update(sim,.016,{settings,camera:facing({x:0,y:0,z:-1})});
  assert.ok(corrected.afterimage>.05,'ordinary snapshot time adjustment retains the original exposure');
  assert.equal(feedback.impulses.length,1,'a repeated snapshot still cannot add another flash');
  sim.time-=2;assert.equal(feedback.update(sim,.016,{settings}).afterimage,0,'a large reset consumes old effects');
});

test('the real pause and resume controls hide an afterimage without erasing its frozen recovery',async t=>{
  const {app,document,frame}=await appFixture(t);
  app.startMission(CRISIS_OPERATIONS[0]);
  const pilot=app.sim.player;
  app.sim.detonateNuclearAt({x:pilot.x+Math.sin(pilot.heading)*3500,y:pilot.y,
    z:pilot.z+Math.cos(pilot.heading)*3500,payload:'atomic',burst:'airburst'});
  for(let i=0;i<20;i++)frame(50);
  const overlay=document.getElementById('nuclear-feedback'),image=overlay.querySelector('.nuclear-afterimage');
  const before=Number(image.style.opacity),time=app.sim.time;
  assert.ok(before>.05,'the pilot has a lingering exposed-view afterimage');
  document.getElementById('pause-button').onclick();frame(1000);
  assert.equal(app.paused,true);assert.equal(app.sim.time,time);assert.equal(overlay.hidden,true);assert.equal(app.audio.radiation,0);
  document.getElementById('resume-button').onclick();frame(17);
  assert.equal(app.paused,false);assert.equal(overlay.hidden,false);
  assert.ok(Number(image.style.opacity)>before*.9,'resume continues the same recovery instead of curing exposure');
});

test('flash accessibility controls preserve radiation feedback and leave simulation values untouched',()=>{
  const sim=flight([burst({x:0,y:0,z:0})]);sim.player.y=120;sim.player.z=-500;
  const before=structuredClone(sim),normal=sample(sim),reduced=sample(sim,{settings:{...settings,reducedMotion:true}}),off=sample(sim,{settings:{...settings,nuclearFlashIntensity:0}});
  assert.ok(normal.flash>0&&normal.radiation>0);
  assert.ok(reduced.flash<normal.flash*.2&&reduced.afterimage<normal.afterimage*.2);
  assert.equal(off.flash,0);assert.equal(off.afterimage,0);
  assert.equal(normal.radiation,reduced.radiation);assert.equal(normal.radiation,off.radiation);
  assert.equal(normal.geigerLevel,off.geigerLevel);assert.equal(off.visible,true);
  assert.deepEqual(sim,before,'presentation cannot change effects, health, position or time');
});

test('radiation has a smooth exit, readable trend and no noise or sound while paused',()=>{
  const sim=flight([burst({x:0,y:0,z:0,age:30})]);sim.player.y=100;sim.player.x=200;
  const feedback=new NuclearFeedback();let view;
  for(let i=0;i<15;i++){step(sim,.1);view=feedback.update(sim,.1,{settings});}
  assert.ok(view.radiation>.1);assert.match(view.title,/RADIATION/);assert.ok(view.geigerLevel>0);assert.ok(view.noise<=.14);
  const near=view.radiation;sim.player.x=40000;step(sim,.1);view=feedback.update(sim,.1,{settings});
  assert.ok(view.radiation>0&&view.radiation<near,'exposure display falls instead of snapping off');assert.equal(view.clearing,true);
  view=feedback.update(sim,.1,{settings,suspended:true});assert.equal(view.noise,0);assert.equal(view.geigerLevel,0);assert.equal(view.visible,false);
});

class Param{constructor(value=0){this.value=value;}setValueAtTime(v){this.value=v;}setTargetAtTime(v){this.value=v;}linearRampToValueAtTime(v){this.value=v;}exponentialRampToValueAtTime(v){this.value=v;}cancelScheduledValues(){}}
class Node{constructor(ctx,type){this.ctx=ctx;this.type=type;this.connections=[];ctx.nodes.push(this);}connect(node){this.connections.push(node);}disconnect(){this.disconnected=true;this.connections=[];}start(at=0){this.startedAt=at;}stop(at=0){this.stoppedAt=at;}}
class Context{
  constructor(){this.currentTime=0;this.sampleRate=8000;this.state='running';this.nodes=[];this.destination={};}
  async resume(){this.state='running';}
  createGain(){return Object.assign(new Node(this,'gain'),{gain:new Param(1)});}
  createDynamicsCompressor(){return Object.assign(new Node(this,'compressor'),Object.fromEntries(['threshold','knee','ratio','attack','release'].map(k=>[k,new Param()])));}
  createOscillator(){return Object.assign(new Node(this,'oscillator'),{frequency:new Param()});}
  createBiquadFilter(){return Object.assign(new Node(this,'filter'),{frequency:new Param(),Q:new Param()});}
  createBufferSource(){return Object.assign(new Node(this,'source'),{playbackRate:new Param(1)});}
  createStereoPanner(){return Object.assign(new Node(this,'panner'),{pan:new Param()});}
  createBuffer(channels,length,rate){const data=new Float32Array(length);return{duration:length/rate,getChannelData:()=>data};}
  advance(dt){this.currentTime+=dt;for(const node of this.nodes)if(!node.ended&&Number.isFinite(node.stoppedAt)&&node.stoppedAt<=this.currentTime){node.ended=true;node.onended?.();}}
}
async function withAudio(run){const previous=globalThis.AudioContext;globalThis.AudioContext=Context;try{const audio=new FlightAudio(settings);await audio.unlock();audio.setActive(true);audio.geigerRandom=()=>.5;await run(audio);}finally{globalThis.AudioContext=previous;}}

test('Geiger click density rises continuously with exposure and the click has a short finite transient',()=>{
  assert.equal(radiationClickRate(0),0);assert.equal(radiationClickRate(NaN),0);
  assert.ok(radiationClickRate(.8)>radiationClickRate(.1)*8);assert.ok(radiationClickRate(100)<=41);
  const pcm=synthesizeGeigerClick(24000);assert.ok(pcm.length<24000*.025);assert.equal(pcm[0],0);
  assert.ok(pcm.every(Number.isFinite));assert.ok(Math.max(...pcm.map(Math.abs))<1);assert.ok(Math.abs(pcm.at(-1))<.001);
});

test('high exposure produces more aperiodic Geiger clicks without accumulating an audio backlog',async()=>{
  await withAudio(audio=>{
    const count=(level,seconds)=>{let clicks=0;for(let i=0;i<seconds*60;i++){audio.ctx.advance(1/60);const n=audio.setRadiation(level,1/60);assert.ok(n<=4);clicks+=n;}return clicks;};
    const low=count(.1,4);audio.setRadiation(0);const high=count(.9,4);
    assert.ok(high>low*6,`${high} high-exposure clicks versus ${low} low-exposure clicks`);
    assert.ok(audio.voices.size<COMBAT_AUDIO_LIMITS.voices);
    audio.ctx.advance(30);assert.ok(audio.setRadiation(.9,30)<=4,'a long frame cannot replay thirty seconds of clicks');
    for(const voice of audio.voices)assert.ok(voice.at<=audio.ctx.currentTime+.055);
    audio.setRadiation(0);assert.equal(audio.voices.size,0);
  });
});

test('Geiger playback shares effects/master mute, pauses cleanly and cannot evict received-damage cues',async()=>{
  await withAudio(audio=>{
    for(let i=0;i<40;i++){audio.ctx.advance(.02);audio.setRadiation(1,.02);}
    const clicks=[...audio.voices];assert.ok(clicks.length>0);assert.ok(clicks.every(voice=>voice.kind==='geiger'));
    audio.setActive(false);assert.equal(audio.voices.size,0);assert.ok(clicks.every(voice=>voice.nodes.every(node=>node.disconnected)));
    audio.setActive(true);audio.setSettings({...settings,effectsVolume:0});assert.equal(audio.setRadiation(1,.2),0);
    audio.setSettings(settings);audio.setRadiation(1,.2,{suspended:true});assert.equal(audio.voices.size,0);
    for(let i=0;i<COMBAT_AUDIO_LIMITS.voices;i++){audio.ctx.currentTime+=.1;audio.cue('hit',{intensity:.8});}
    const impacts=[...audio.voices];assert.equal(impacts.length,COMBAT_AUDIO_LIMITS.voices);
    for(let i=0;i<20;i++)audio.setRadiation(1,.2);
    assert.deepEqual([...audio.voices],impacts,'priority-one instrument clicks never replace an impact');
    audio.setSettings({...settings,sound:false});assert.equal(audio.voices.size,0);
  });
});
