import test from 'node:test';
import assert from 'node:assert/strict';
import { GameAudio, ARTILLERY_AUDIO_LIMIT, CASUALTY_AUDIO_LIMIT } from '../public/audio.mjs';
import { FIREARM_AUDIO_PROFILES } from '../public/weapon-audio.mjs';
import { WEAPON_PROFILES } from '../public/weapons.mjs';
import { createVoiceDirector, chooseSquadLine } from '../public/squad-voice.mjs';

class Param {
  constructor(value=0){this.value=value;this.events=[];}
  setValueAtTime(value,time){this.value=value;this.events.push({value,time});}
  linearRampToValueAtTime(value,time){this.events.push({value,time});}
  exponentialRampToValueAtTime(value,time){this.events.push({value,time});}
  setTargetAtTime(value,time){this.value=value;this.events.push({value,time});}
  cancelScheduledValues(){}
}
class Node {
  constructor(kind){this.kind=kind;this.connections=[];this.disconnected=false;}
  connect(node){this.connections.push(node);return node;}
  disconnect(){this.disconnected=true;}
}
class Source extends Node {
  constructor(kind){super(kind);this.playbackRate=new Param(1);this.frequency=new Param(440);this.startedAt=null;this.stoppedNow=false;}
  start(time=0,offset=0,duration){this.startedAt=time;this.offset=offset;this.playDuration=duration;}
  stop(time){if(time===undefined)this.stoppedNow=true;else this.scheduledStop=time;}
}
class Buffer {
  constructor(channels,length,sampleRate){this.numberOfChannels=channels;this.length=length;this.sampleRate=sampleRate;this.duration=length/sampleRate;this.data=Array.from({length:channels},()=>new Float32Array(length));}
  getChannelData(channel){return this.data[channel];}
}
class Context {
  constructor(){this.sampleRate=8000;this.currentTime=0;this.state='suspended';this.sources=[];this.nodes=[];this.destination=new Node('destination');this.decodeCount=0;this.events=[];}
  createBuffer(channels,length,rate){return new Buffer(channels,length,rate);}
  createBufferSource(){const source=new Source('buffer');this.sources.push(source);return source;}
  createOscillator(){const source=new Source('oscillator');this.sources.push(source);return source;}
  createGain(){const node=new Node('gain');node.gain=new Param(1);this.nodes.push(node);return node;}
  createBiquadFilter(){const node=new Node('filter');node.frequency=new Param(350);node.Q=new Param(1);this.nodes.push(node);return node;}
  createStereoPanner(){const node=new Node('panner');node.pan=new Param();this.nodes.push(node);return node;}
  createDynamicsCompressor(){const node=new Node('compressor');for(const name of ['threshold','knee','ratio','attack','release'])node[name]=new Param();this.nodes.push(node);return node;}
  async decodeAudioData(bytes){this.decodeCount++;if(!bytes.byteLength)throw Error('unsupported audio');const duration=bytes.byteLength===8?14:bytes.byteLength===2?1.6:bytes.byteLength===3?1.13:1.38;const buffer=new Buffer(1,Math.ceil(duration*this.sampleRate),this.sampleRate);buffer.getChannelData(0)[0]=.72;return buffer;}
  resume(){this.events.push('resume');this.state='running';return Promise.resolve();}
  suspend(){this.state='suspended';return Promise.resolve();}
  close(){this.state='closed';return Promise.resolve();}
}

function install(t){
  const previous=globalThis.AudioContext;globalThis.AudioContext=Context;
  t.after(()=>{if(previous===undefined)delete globalThis.AudioContext;else globalThis.AudioContext=previous;});
}
const failedFetch=async()=>{throw Error('offline');};
const recordedFetch=async url=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(url.includes('rifle-shot')?2:url.includes('bolt-cycle')?3:4)});
function output(source){
  const high=source.connections[0],low=high.connections[0],gain=low.connections[0],pan=gain.connections[0];
  return{high,low,gain,pan};
}

test('gesture resume is not held up by asset loading and destruction aborts pending requests',async t=>{
  install(t);let requests=0,aborted=0;
  const audio=new GameAudio({fetcher:(_url,{signal})=>{
    requests++;
    return new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>{aborted++;reject(Error('aborted'));},{once:true}));
  }});
  assert.equal(await audio.unlock(),true);
  assert.equal(audio.context.state,'running');assert.equal(requests,5);
  const pending=audio.weapons.load();
  audio.destroy();
  assert.equal(await pending,0);assert.equal(aborted,5);
});

test('decoded recordings are cached and simultaneous distinct shooters retain their reports',async t=>{
  install(t);let fetches=0;
  const audio=new GameAudio({fetcher:async(...args)=>{fetches++;return recordedFetch(...args);},random:()=>.5});
  t.after(()=>audio.destroy());await audio.unlock();await audio.weapons.load();
  const ctx=audio.context;
  assert.equal(ctx.decodeCount,5);assert.equal(fetches,5);
  audio.sound('enemy-shot',1,{sourceId:'left',isPlayer:false,distanceMeters:60,pan:-.7,weapon:'rifle'});
  const left=ctx.sources[0],firstCount=ctx.sources.length;
  audio.sound('enemy-shot',1,{sourceId:'right',isPlayer:false,distanceMeters:60,pan:.7,weapon:'rifle'});
  const right=ctx.sources[firstCount];
  assert.ok(ctx.sources.length>firstCount,'a second shooter in the same frame must be audible');
  assert.notEqual(left.buffer,right.buffer,'successive reports should use different captured takes');
  assert.equal(left.buffer.duration,1.6,'the loaded recording should replace the generated fallback');
  assert.equal(output(left).pan.pan.value,-.7);assert.equal(output(right).pan.pan.value,.7);
  const count=ctx.sources.length;
  audio.sound('enemy-shot',1,{sourceId:'right',isPlayer:false,distanceMeters:60});
  assert.equal(ctx.sources.length,count,'duplicate same-source events are still bounded');
  await audio.unlock();
  assert.equal(fetches,5);assert.equal(ctx.decodeCount,5,'firing/unlocking must not decode assets again');
});

test('distance and solid cover change report timing, brightness and level without random direction',async t=>{
  install(t);const audio=new GameAudio({fetcher:failedFetch});t.after(()=>audio.destroy());
  await audio.unlock();await audio.weapons.load();const ctx=audio.context;
  audio.sound('shot',1,{sourceId:'near',isPlayer:false,distanceMeters:5,pan:-.8,environment:'open'});
  const near=ctx.sources[0],start=ctx.sources.length;
  audio.sound('shot',1,{sourceId:'far',isPlayer:false,distanceMeters:150,pan:.8,environment:'open',occluded:true});
  const far=ctx.sources[start],a=output(near),b=output(far);
  assert.ok(far.startedAt>near.startedAt+.1&&far.startedAt<=.25,'distant arrival is delayed but remains responsive');
  assert.ok(b.low.frequency.value<a.low.frequency.value*.3,'a report behind solid cover should lose high frequencies');
  assert.ok(b.gain.gain.value<a.gain.gain.value*.4,'far, obstructed fire should be quieter');
  assert.equal(a.pan.pan.value,-.8);assert.equal(b.pan.pan.value,.8);
  assert.ok(ctx.sources.every(source=>source.kind==='buffer'),'firearm fallback must not use the old descending oscillator');
  for(const source of [near,far]){
    const data=source.buffer.getChannelData(0);
    assert.ok(data.every(Number.isFinite));
    assert.ok(data.some(value=>Math.abs(value)>.5),'fallback must still produce a usable report');
    assert.ok(data.every(value=>Math.abs(value)<=1),'fallback buffers must not clip');
  }
});

test('decoder failures leave a usable cached fallback instead of breaking gunfire',async t=>{
  install(t);const audio=new GameAudio({fetcher:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)})});
  t.after(()=>audio.destroy());await audio.unlock();
  assert.equal(await audio.weapons.load(),0);assert.equal(audio.context.decodeCount,5);
  audio.sound('shot',1,{sourceId:'first',isPlayer:true});
  const fallback=audio.context.sources[0].buffer,count=audio.context.sources.length;
  audio.sound('shot',1,{sourceId:'second',isPlayer:true});
  assert.equal(audio.context.sources[count].buffer,fallback,'fallback waveforms should be cached, not regenerated during firing');
  assert.equal(audio.context.decodeCount,5);assert.equal(fallback.duration,.85);
});

test('recorded mechanics keep their pitch, end within cadence and follow the reload timer',async t=>{
  install(t);const audio=new GameAudio({fetcher:recordedFetch});t.after(()=>audio.destroy());
  await audio.unlock();await audio.weapons.load();const ctx=audio.context;
  audio.sound('shot',1,{sourceId:'player',isPlayer:true,weapon:'rifle'});
  const report=ctx.sources[0],bolt=ctx.sources.filter(source=>source.buffer===audio.weapons.samples.get('bolt'));
  assert.equal(bolt.length,2);
  assert.ok(bolt.some(source=>source.offset>.9),'the captured closure transient must survive sequencing');
  assert.ok(bolt.every(source=>source.playbackRate.value>=.95&&source.playbackRate.value<=1.05));
  assert.ok(bolt.every(source=>source.scheduledStop<.62),'mechanics must finish before the rifle can fire again');
  const before=ctx.sources.length;
  audio.sound('reload',.65,{sourceId:'player',isPlayer:true,weapon:'rifle',duration:2.3});
  const reload=ctx.sources.slice(before);
  assert.ok(bolt.every(source=>source.stoppedNow),'reloading cancels the previous shot’s queued mechanical cycle');
  assert.equal(report.stoppedNow,false,'cancelling mechanics must preserve the rifle report’s natural decay');
  assert.ok(reload.some(source=>source.startedAt>1.9));
  assert.ok(reload.every(source=>source.scheduledStop<=2.3&&source.playbackRate.value<=1.05));
  const silentGroups=audio.weapons.groups.size;
  audio.sound('reload',0,{sourceId:'silent',weapon:'rifle',duration:2.3});
  assert.equal(audio.weapons.groups.size,silentGroups,'a zero-volume reload must not leave an empty voice group');
  ctx.currentTime=3;const next=ctx.sources.length;
  audio.sound('shot',1,{sourceId:'carbine',isPlayer:true,weapon:'carbine'});
  const carbine=ctx.sources.slice(next).filter(source=>source.buffer===audio.weapons.samples.get('bolt'));
  assert.equal(carbine.length,2);assert.ok(carbine.every(source=>source.scheduledStop<3.35));
});

test('a trajectory-linked near miss retains its own position independently of the distant report',async t=>{
  install(t);const audio=new GameAudio({fetcher:failedFetch});t.after(()=>audio.destroy());
  await audio.unlock();await audio.weapons.load();const ctx=audio.context;
  audio.sound('enemy-shot',1,{sourceId:'enemy',isPlayer:false,distanceMeters:130,pan:-.8,nearMiss:{pan:.9,intensity:.5}});
  const report=ctx.sources[0],crack=ctx.sources.find(source=>source.buffer===audio.weapons.fallback['near-miss']);
  assert.equal(output(report).pan.pan.value,-.8);assert.equal(output(crack).pan.pan.value,.9);
  assert.ok(crack.startedAt<report.startedAt);assert.ok(output(crack).gain.gain.value<.1);
});

test('pause and mute cancel future report, reflection and reload sources so they cannot resume stale',async t=>{
  install(t);const audio=new GameAudio({fetcher:failedFetch});t.after(()=>audio.destroy());
  await audio.unlock();await audio.weapons.load();const ctx=audio.context;
  audio.sound('shot',1,{sourceId:'player',isPlayer:true,weapon:'rifle',environment:'ruins'});
  audio.sound('reload',.65,{sourceId:'player',isPlayer:true,weapon:'rifle',duration:2.3});
  const before=[...ctx.sources];
  assert.ok(before.some(source=>source.startedAt>1),'reload should include scheduled mechanical actions');
  audio.pause(true);
  assert.equal(ctx.state,'suspended');
  assert.ok(before.every(source=>source.stoppedNow&&source.disconnected));
  audio.pause(false);
  const count=ctx.sources.length;
  audio.sound('shot',1,{sourceId:'player',isPlayer:true,weapon:'rifle'});
  assert.ok(ctx.sources.length>count,'a legitimate first shot after resuming should be accepted');
  const fresh=ctx.sources.slice(count);audio.setMuted(true);
  assert.ok(fresh.every(source=>source.stoppedNow&&source.disconnected));
  const mutedCount=ctx.sources.length;audio.sound('shot');
  assert.equal(ctx.sources.length,mutedCount);
});

test('crowded firefights have bounded live sources and finished voices disconnect their graph',async t=>{
  install(t);const audio=new GameAudio({fetcher:recordedFetch});t.after(()=>audio.destroy());
  await audio.unlock();await audio.weapons.load();const ctx=audio.context;
  for(let i=0;i<80;i++)audio.sound('enemy-shot',1,{sourceId:'enemy-'+i,isPlayer:false,distanceMeters:70,pan:(i%3)-1,environment:'ruins'});
  const active=ctx.sources.filter(source=>!source.stoppedNow);
  assert.ok(active.length>3&&active.length<=56,'simultaneous reports must be audible within a fixed source budget');
  for(const source of active)source.onended?.();
  assert.ok(active.every(source=>source.disconnected));
  const persistent=new Set([audio.master,...Object.values(audio.mixBuses)]);
  assert.ok(ctx.nodes.filter(node=>node.kind!=='compressor').every(node=>node.disconnected||persistent.has(node)),
    'one-shot filters, gains and panners must disconnect after their last source ends');
});

test('the WWI bolt closes later without slowing the recorded mechanism pitch',async t=>{
  install(t);const audio=new GameAudio({fetcher:recordedFetch});t.after(()=>audio.destroy());
  await audio.unlock();await audio.weapons.load();
  audio.sound('shot',1,{sourceId:'1918-rifle',isPlayer:true,weapon:'rifle',cycleDuration:1.35});
  const bolt=audio.context.sources.filter(source=>source.buffer===audio.weapons.samples.get('bolt'));
  assert.equal(bolt.length,2);
  assert.ok(Math.max(...bolt.map(source=>source.scheduledStop))>.9);
  assert.ok(bolt.every(source=>source.scheduledStop<1.35&&source.playbackRate.value===1));
});

test('scene soundscapes and whistle cues stop cleanly on pause, silence and destruction',async t=>{
  install(t);const audio=new GameAudio({fetcher:failedFetch});t.after(()=>audio.destroy());
  await audio.unlock();await audio.weapons.load();
  audio.setAmbience('station');assert.ok(audio.ambientTimer);
  const before=audio.context.sources.length;audio.sound('whistle',.7,{pan:-.4});
  const whistle=audio.context.sources.slice(before);
  assert.ok(whistle.length>=6&&whistle.some(source=>source.startedAt>.2));
  audio.pause(true);assert.equal(audio.ambientTimer,null);
  assert.ok(whistle.every(source=>source.stoppedNow));
  audio.pause(false);assert.ok(audio.ambientTimer);
  audio.setAmbience('off');audio.stopTransientSounds();
  assert.equal(audio.ambientTimer,null);assert.equal(audio.ambientNodes.length,0);assert.equal(audio.activeNodes.size,0);
  audio.setAmbience('trench');assert.ok(audio.ambientTimer);audio.destroy();assert.equal(audio.ambientTimer,null);
});

test('rolling artillery stays within its voice budget and clears on pause, mute and ceasefire',async t=>{
  install(t);const audio=new GameAudio({fetcher:failedFetch});t.after(()=>audio.destroy());
  await audio.unlock();const ctx=audio.context;
  for(let i=0;i<80;i++){
    ctx.currentTime+=.5;audio.sound('distant-artillery',.6,{pan:i%2?.5:-.5});
    if(i%5===0)audio.sound('explosion',.8,{pan:.2});
    if(i%7===0)audio.sound('barrage-rumble',.65);
    if(i%9===0)audio.sound('artillery-incoming',.7);
    assert.ok([...audio.activeNodes].filter(entry=>entry.group.startsWith('artillery-')).length<=ARTILLERY_AUDIO_LIMIT);
  }
  assert.ok(ctx.sources.some(source=>source.stoppedNow),'old distant tails are retired instead of accumulating');
  audio.pause(true);assert.equal(audio.activeNodes.size,0);
  const count=ctx.sources.length;audio.sound('explosion',1);assert.equal(ctx.sources.length,count);
  audio.pause(false);audio.sound('artillery-incoming',.7);assert.ok(audio.activeNodes.size>0);
  audio.sound('ceasefire',0);assert.equal(audio.activeNodes.size,0);
  audio.sound('distant-artillery',.5);audio.setMuted(true);assert.equal(audio.activeNodes.size,0);
});

test('period weapon IDs use distinct designed report duration, weight and filtering',async t=>{
  install(t);const audio=new GameAudio({fetcher:recordedFetch,random:()=>.5});t.after(()=>audio.destroy());
  await audio.unlock();await audio.weapons.load();const ctx=audio.context,reports={};
  for(const weapon of ['g98','kar98k','g43','mp40']){
    const before=ctx.sources.length;
    audio.sound('shot',1,{sourceId:weapon,isPlayer:true,weapon});
    reports[weapon]=ctx.sources[before];
  }
  const duration=source=>source.playDuration/source.playbackRate.value;
  assert.ok(duration(reports.g98)>1.5);assert.equal(duration(reports.kar98k),1.35);
  assert.ok(Math.abs(duration(reports.g43)-.92)<.00001);
  assert.ok(Math.abs(duration(reports.mp40)-.19)<.00001);
  const rifle=output(reports.g98),semi=output(reports.g43),automatic=output(reports.mp40);
  assert.ok(automatic.high.frequency.value>rifle.high.frequency.value*3,'the automatic palette removes more rifle bass');
  assert.ok(semi.high.frequency.value>rifle.high.frequency.value);
  assert.ok(automatic.gain.gain.events[0].value<rifle.gain.gain.events[0].value*.75,'the automatic onset has lower weight before its short decay');
  assert.ok(automatic.gain.gain.events.some(event=>event.time===.035&&event.value<.2),'the automatic report decays promptly between rounds');
  assert.ok(reports.mp40.playbackRate.value>reports.g98.playbackRate.value*1.1);
  const takes=['shot-1','shot-2','shot-3'].map(id=>audio.weapons.samples.get(id));
  assert.ok(Object.values(reports).every(source=>takes.includes(source.buffer)),'processed palettes reuse the documented source recordings');
});

test('self-loading and automatic receiver actions finish within cadence without a drawn-out manual cycle',async t=>{
  install(t);const audio=new GameAudio({fetcher:recordedFetch,random:()=>.5});t.after(()=>audio.destroy());
  await audio.unlock();await audio.weapons.load();const ctx=audio.context;
  const samples=[['g98','bolt',1.35],['kar98k','bolt',1.25],['g43','self-loading',.34],['mp40','automatic',.12],
    ['bolt','bolt',1.25],['self-loading','self-loading',.34],['automatic','automatic',.12],['unlisted','automatic',.12]];
  for(const [weapon,action,cycleDuration] of samples){
    const before=ctx.sources.length;
    audio.sound('shot',1,{sourceId:weapon,isPlayer:true,weapon,action,cycleDuration});
    const mechanism=ctx.sources.slice(before).filter(source=>source.buffer===audio.weapons.samples.get('bolt'));
    assert.equal(mechanism.length,2,weapon);
    assert.ok(mechanism.every(source=>source.scheduledStop<cycleDuration),`${weapon} action must finish before the next shot`);
    if(action==='bolt')assert.ok(mechanism.some(source=>source.startedAt>.7),'a manual bolt retains the longer deliberate movement');
    else{
      assert.ok(mechanism.every(source=>source.startedAt<.07),`${weapon} must not queue a later manual action`);
      assert.ok(mechanism.every(source=>source.playDuration/source.playbackRate.value<.07));
    }
  }
});

test('automatic fallback is short and reusable, while sustained fire stays bounded and stops on pause or mute',async t=>{
  install(t);const audio=new GameAudio({fetcher:failedFetch});t.after(()=>audio.destroy());
  await audio.unlock();await audio.weapons.load();const ctx=audio.context;
  for(let round=0;round<80;round++){
    ctx.currentTime=round*.12;
    const before=ctx.sources.length;
    audio.sound('shot',.8,{sourceId:'mp40-player',isPlayer:true,weapon:'mp40',action:'automatic',cycleDuration:.12});
    assert.equal(ctx.sources[before].buffer,audio.weapons.fallback.automatic);
    assert.ok(ctx.sources.filter(source=>!source.stoppedNow).length<=56);
    assert.ok(audio.weapons.groups.size<=12);
    const mechanics=[...audio.weapons.groups].filter(group=>group.sourceId==='mp40-player').flatMap(group=>[...group.entries]).filter(entry=>entry.role==='mechanism');
    assert.ok(mechanics.every(entry=>entry.source.scheduledStop<ctx.currentTime+.12));
  }
  const data=audio.weapons.fallback.automatic.getChannelData(0);
  assert.equal(audio.weapons.fallback.automatic.duration,.24);
  assert.ok(data.every(value=>Number.isFinite(value)&&Math.abs(value)<=1));
  assert.ok(data.some(value=>Math.abs(value)>.5));
  audio.pause(true);assert.equal(audio.weapons.groups.size,0);
  assert.ok(ctx.sources.every(source=>source.stoppedNow&&source.disconnected));
  const paused=ctx.sources.length;audio.sound('shot',1,{weapon:'mp40'});assert.equal(ctx.sources.length,paused);
  audio.pause(false);audio.sound('shot',1,{sourceId:'resumed',isPlayer:true,weapon:'mp40'});
  assert.ok(ctx.sources.length>paused);
  audio.setMuted(true);assert.equal(audio.weapons.groups.size,0);
  const muted=ctx.sources.length;audio.sound('shot',1,{weapon:'mp40'});assert.equal(ctx.sources.length,muted);
});

test('casualty impacts are muted physical textures with distance and position, without pitched or wet accents',async t=>{
  install(t);const audio=new GameAudio({fetcher:failedFetch});t.after(()=>audio.destroy());
  await audio.unlock();const ctx=audio.context;
  audio.sound('casualty-impact',.35,{cause:'bullet',distanceMeters:0,pan:-.6});
  const close=ctx.sources.slice();assert.equal(close.length,3);
  assert.ok(close.every(source=>source.kind==='buffer'));
  assert.ok(close.every(source=>source.scheduledStop-source.startedAt<=.19));
  const peak=source=>Math.max(...source.connections[0].connections[0].gain.events.map(event=>event.value));
  assert.ok(Math.max(...close.map(peak))<=.071);
  assert.ok(close.every(source=>source.connections[0].connections[0].connections[0].pan.value===-.6));
  ctx.currentTime=.1;const before=ctx.sources.length;
  audio.sound('casualty-impact',.35,{cause:'blast',distanceMeters:55,pan:.7});
  const distant=ctx.sources.slice(before);assert.equal(distant.length,3);
  assert.ok(peak(distant[0])<peak(close[0])*.15);
  assert.ok(distant[0].startedAt>ctx.currentTime+.15);
  ctx.currentTime=.2;const limit=ctx.sources.length;
  audio.sound('casualty-impact',.35,{distanceMeters:150});assert.equal(ctx.sources.length,limit,'distant body contact should be inaudible');
});

test('casualty cue voices remain bounded and are cleared with other combat transients',async t=>{
  install(t);const audio=new GameAudio({fetcher:failedFetch});t.after(()=>audio.destroy());
  await audio.unlock();const ctx=audio.context;
  for(let i=0;i<60;i++){
    ctx.currentTime=i*.1;audio.sound('casualty-impact',.35,{cause:'blast',pan:.3});
    assert.ok([...audio.activeNodes].filter(entry=>entry.group==='casualty-impact').length<=CASUALTY_AUDIO_LIMIT);
  }
  assert.ok(ctx.sources.some(source=>source.stoppedNow),'old impact tails are retired within the voice budget');
  audio.pause(true);assert.equal(audio.activeNodes.size,0);
  assert.ok(ctx.sources.every(source=>source.stoppedNow));
  audio.pause(false);audio.sound('casualty-impact',.35);assert.ok(audio.activeNodes.size>0);
  audio.setMuted(true);assert.equal(audio.activeNodes.size,0);
  const count=ctx.sources.length;audio.sound('casualty-impact',.35);assert.equal(ctx.sources.length,count);
});

test('the five sound settings control independent real gain buses and zero stops pending action sources',async t=>{
  install(t);const audio=new GameAudio({fetcher:failedFetch});t.after(()=>audio.destroy());
  audio.setMix({weaponVolume:.4,explosionVolume:.25,ambienceVolume:.6,voiceVolume:.3,uiVolume:.8});
  await audio.unlock();const ctx=audio.context;
  for(const [name,value] of Object.entries({weapons:.4,explosions:.25,ambience:.6,voices:.3,ui:.8})){
    assert.equal(audio.mixBuses[name].gain.value,value);assert.equal(audio.mixBuses[name].connections[0],audio.bus);
  }
  audio.sound('shot',1,{sourceId:'own',isPlayer:true,weapon:'g98'});assert.ok(audio.weapons.groups.size>0);
  audio.setMix({weaponVolume:0});assert.equal(audio.weapons.groups.size,0);
  const count=ctx.sources.length;audio.sound('shot',1,{sourceId:'muted',isPlayer:true});assert.equal(ctx.sources.length,count);
  audio.sound('explosion',.6);assert.ok([...audio.activeNodes].every(entry=>entry.busName==='explosions'));
  audio.setMix({explosionVolume:0});assert.equal(audio.activeNodes.size,0);
  audio.sound('click',.5);assert.ok([...audio.activeNodes].every(entry=>entry.busName==='ui'));
  assert.equal(audio.mixBuses.ambience.gain.value,.6,'muting artillery and weapons must not affect ambience');
  audio.setMix({weaponVolume:Infinity,voiceVolume:-4,uiVolume:7});
  assert.equal(audio.levels.weapons,0);assert.equal(audio.levels.voices,0);assert.equal(audio.levels.ui,1);
});

test('a settings sound check plays through a separate output while combat remains paused',async t=>{
  install(t);const audio=new GameAudio({fetcher:recordedFetch});t.after(()=>audio.destroy());
  await audio.unlock();await audio.weapons.load();audio.setAmbience('trench');audio.pause(true);
  const ctx=audio.context;assert.equal(ctx.state,'suspended');
  assert.equal(await audio.testBus('weapons'),true);
  assert.equal(audio.paused,true);assert.equal(audio.master.gain.value,0);assert.equal(ctx.state,'running');
  assert.equal(audio.ambientTimer,null,'testing sound must not restart scene scheduling');
  assert.equal(audio.previewMaster.gain.value,audio.volume*audio.levels.weapons);
  const preview=[...audio.previewWeapons.groups].flatMap(group=>[...group.entries].map(entry=>entry.source));
  assert.ok(preview.length>0);assert.equal(audio.weapons.groups.size,0,'the test does not borrow gameplay event state');
  const count=ctx.sources.length;audio.sound('shot',1,{sourceId:'game'});assert.equal(ctx.sources.length,count);
  audio.stopTest();assert.equal(audio.previewMaster,null);assert.equal(audio.previewTimer,null);assert.equal(ctx.state,'suspended');
  assert.ok(preview.every(source=>source.stoppedNow&&source.disconnected));
  assert.equal(audio.paused,true);
  audio.setMix({explosionVolume:.2});assert.equal(await audio.testBus('explosions'),true);
  assert.equal(audio.previewMaster.gain.value,audio.volume*.2);
  assert.ok([...audio.activeNodes].every(entry=>entry.preview&&entry.busName==='explosions'));
  audio.setMuted(true);assert.equal(audio.activeNodes.size,0);assert.equal(audio.previewTimer,null);
  assert.equal(await audio.testBus('ui'),false);assert.equal(await audio.testBus('unknown'),false);
});

test('closing settings during voice loading cannot produce a late preview or resume combat',async t=>{
  install(t);let finishVoice;
  const audio=new GameAudio({fetcher:url=>url.includes('squad-voice')?new Promise(resolve=>{finishVoice=resolve;}):failedFetch()});
  t.after(()=>audio.destroy());await audio.unlock();audio.pause(true);
  const preview=audio.testBus('voices');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(typeof finishVoice,'function');audio.stopTest();
  finishVoice({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
  assert.equal(await preview,false);assert.equal(audio.voices.active.size,0);assert.equal(audio.previewMaster,null);
  assert.equal(audio.paused,true);assert.equal(audio.context.state,'suspended');
});

test('human squad orders load once, retain natural speed and stop on pause or mute',async t=>{
  install(t);let voiceFetches=0;
  const audio=new GameAudio({fetcher:async url=>{if(url.includes('squad-voice')){voiceFetches++;return{ok:true,arrayBuffer:async()=>new ArrayBuffer(8)};}return recordedFetch(url);}});
  t.after(()=>audio.destroy());await audio.unlock();const ctx=audio.context;
  assert.equal(voiceFetches,0,'speech loads when used rather than blocking the first frame');
  audio.sound('squad-order',.8,{command:'move'});await audio.voices.load();await Promise.resolve();
  assert.equal(voiceFetches,1);assert.equal(audio.voices.active.size,1);
  const [first]=audio.voices.active;assert.equal(first.source.playbackRate.value,1);assert.equal(first.lineId,'go');
  for(let i=0;i<80;i++)audio.sound('squad-order',.8,{command:i%2?'hold':'move'});
  assert.equal(audio.voices.active.size,1,'repeated clicks do not stack shouted orders');
  audio.pause(true);assert.equal(audio.voices.active.size,0);assert.equal(first.source.stoppedNow,true);
  audio.pause(false);ctx.currentTime=35;audio.sound('squad-order',.8,{command:'hold'});
  assert.equal(audio.voices.active.size,1);audio.setMix({voiceVolume:0});assert.equal(audio.voices.active.size,0);
  audio.sound('squad-select',.5);assert.ok(audio.activeNodes.size>0,'a quiet selection cue belongs to UI, independently of voices');
  audio.setMuted(true);assert.equal(audio.activeNodes.size,0);assert.equal(voiceFetches,1);
});

test('speech scheduling varies complete phrases and prevents routine orders drowning out urgent help',()=>{
  const director=createVoiceDirector();
  const first=chooseSquadLine(director,'move',0);assert.equal(first.line.id,'go');
  assert.equal(chooseSquadLine(director,'hold',1),null);
  assert.equal(chooseSquadLine(director,'hold',6),null,'routine orders share a cooldown');
  const help=chooseSquadLine(director,'assist',7);assert.equal(help.line.id,'medic');assert.equal(help.priority,3);
  const second=chooseSquadLine(director,'move',31);assert.notEqual(second.line.id,first.line.id);
  assert.equal(chooseSquadLine(director,'invented-story-dialogue',40),null);
});

test('all national weapons have designed report profiles and machine gun receiver motion fits actual cadence',async t=>{
  install(t);const audio=new GameAudio({fetcher:recordedFetch,random:()=>.5});t.after(()=>audio.destroy());
  await audio.unlock();await audio.weapons.load();const ctx=audio.context;
  for(const [id,weapon] of Object.entries(WEAPON_PROFILES)){
    assert.ok(FIREARM_AUDIO_PROFILES[id],`${id} must not silently inherit a manual rifle sound`);
    assert.equal(FIREARM_AUDIO_PROFILES[id].action,weapon.action);
  }
  const reports={};
  for(const id of ['mg08','mg34','mg42','thompson','bar','garand']){
    const start=ctx.sources.length,weapon=WEAPON_PROFILES[id];
    audio.sound('shot',1,{sourceId:id,isPlayer:true,weapon:id,cycleDuration:weapon.interval});
    reports[id]=ctx.sources[start];
    const mechanism=ctx.sources.slice(start).filter(source=>source.buffer===audio.weapons.samples.get('bolt'));
    assert.ok(mechanism.every(source=>source.scheduledStop<weapon.interval),`${id} receiver finishes inside its firing interval`);
  }
  const duration=source=>source.playDuration/source.playbackRate.value;
  assert.ok(duration(reports.mg42)<duration(reports.mg34));assert.ok(duration(reports.mg34)<duration(reports.mg08));
  assert.ok(duration(reports.thompson)<duration(reports.bar));assert.ok(duration(reports.garand)>.7);
  audio.stopTransientSounds();
  for(let i=0;i<90;i++){
    ctx.currentTime=2+i*.06;
    audio.sound('shot',1,{sourceId:'fast-mg',isPlayer:true,weapon:'mg42',cycleDuration:.06});
    assert.ok(audio.weapons.groups.size<=12);
    assert.ok([...audio.weapons.groups].reduce((sum,group)=>sum+group.entries.size,0)<=56);
  }
  audio.pause(true);assert.equal(audio.weapons.groups.size,0);
});

test('native-style fetch retains its global receiver for both weapon decoding and the paused voice preview',async t=>{
  install(t);const previous=globalThis.fetch;let weaponRequests=0,voiceRequests=0;
  globalThis.fetch=function(url){
    assert.equal(this,globalThis,'browser fetch must not receive a GameAudio or SquadVoice instance');
    if(url.includes('squad-voice')){voiceRequests++;return Promise.resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});}
    weaponRequests++;return recordedFetch(url);
  };
  const audio=new GameAudio();t.after(()=>{audio.destroy();globalThis.fetch=previous;});
  await audio.unlock();assert.equal(await audio.weapons.load(),5);assert.equal(weaponRequests,5);
  audio.pause(true);assert.equal(await audio.testBus('voices'),true);
  assert.equal(voiceRequests,1);assert.equal(audio.voices.active.size,1);assert.equal(audio.paused,true);
  assert.equal(audio.master.gain.value,0);assert.ok([...audio.voices.active].every(entry=>entry.preview));
  audio.stopTest();assert.equal(audio.context.state,'suspended');assert.equal(audio.voices.active.size,0);
});

test('a temporary speech download failure can be retried rather than staying silent for the session',async t=>{
  install(t);let attempts=0;
  const audio=new GameAudio({fetcher:url=>{
    if(!url.includes('squad-voice'))return recordedFetch(url);
    attempts++;return Promise.resolve(attempts===1?{ok:false}:{ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
  }});t.after(()=>audio.destroy());await audio.unlock();audio.pause(true);
  assert.equal(await audio.testBus('voices'),false);
  assert.equal(await audio.testBus('voices'),true);assert.equal(attempts,2);assert.equal(audio.paused,true);
});
