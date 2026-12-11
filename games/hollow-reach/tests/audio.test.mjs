import test from 'node:test';
import assert from 'node:assert/strict';
import { Soundscape, acousticProfile, normalizeMix, DEFAULT_MIX } from '../public/audio.js';

class Parameter {
  constructor(value = 0) { this.value = value; this.events = []; }
  cancelScheduledValues(time) { this.events.push(['cancel', time]); }
  setTargetAtTime(value, time, constant) { this.value = value; this.events.push(['target', value, time, constant]); }
  setValueAtTime(value, time) { this.value = value; this.events.push(['set', value, time]); }
  exponentialRampToValueAtTime(value, time) { this.value = value; this.events.push(['ramp', value, time]); }
}

class AudioNode {
  constructor(kind) {
    this.kind = kind; this.connections = []; this.starts = []; this.stops = []; this.disconnected = false;
    for (const name of ['gain', 'frequency', 'Q', 'pan', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release']) this[name] = new Parameter();
  }
  connect(other) { this.connections.push(other); return other; }
  disconnect() { this.disconnected = true; this.connections = []; }
  start(...args) { this.starts.push(args); }
  stop(...args) { this.stops.push(args); }
}

class AudioContextStub {
  constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 1000; this.nodes = []; this.destination = new AudioNode('destination'); }
  node(kind) { const node = new AudioNode(kind); this.nodes.push(node); return node; }
  createGain() { return this.node('gain'); }
  createBiquadFilter() { return this.node('filter'); }
  createStereoPanner() { return this.node('panner'); }
  createBufferSource() { return this.node('buffer-source'); }
  createOscillator() { return this.node('oscillator'); }
  createDynamicsCompressor() { return this.node('compressor'); }
  createConvolver() { return this.node('convolver'); }
  createBuffer(channels, length) { const data = Array.from({length:channels}, () => new Float32Array(length)); return { getChannelData:index => data[index] }; }
  async resume() { this.state = 'running'; }
  async close() { this.state = 'closed'; }
}

async function withAudio(run) {
  const Context = globalThis.AudioContext, Webkit = globalThis.webkitAudioContext;
  globalThis.AudioContext = AudioContextStub;
  delete globalThis.webkitAudioContext;
  const sound = new Soundscape();
  try { await sound.start(); await run(sound, sound.context); }
  finally {
    sound.stop();
    if (Context === undefined) delete globalThis.AudioContext; else globalThis.AudioContext = Context;
    if (Webkit === undefined) delete globalThis.webkitAudioContext; else globalThis.webkitAudioContext = Webkit;
  }
}

test('mix settings retain valid values and normalize malformed or missing data',()=>{
  assert.deepEqual(normalizeMix(null),DEFAULT_MIX);
  const mix=normalizeMix({effectsVolume:0,ambienceVolume:.31,musicVolume:2,suitVolume:null,stereoWidth:-1,dynamicRange:'invalid'});
  assert.deepEqual(mix,{effectsVolume:0,ambienceVolume:.31,musicVolume:1,suitVolume:1,stereoWidth:0,dynamicRange:'balanced'});
});

test('all four buses independently control both their direct and reverberant signals',async()=>{
  await withAudio((sound,context)=>{
    sound.play('cutter',200,100);sound.play('reload');sound.play('vent',400,100);sound.play('complete');
    assert.deepEqual(new Set([...sound._voices].map(v=>v.bus)),new Set(['effects','suit','ambience','music']));
    for(const v of sound._voices){assert.ok(v.nodes[3].connections.includes(sound.buses[v.bus]));assert.ok(v.nodes[4].connections.includes(sound.reverbSends[v.bus]));}
    sound.configure({effectsVolume:0,ambienceVolume:.2,musicVolume:.4,suitVolume:.6});
    for(const [bus,n]of [['effects',0],['ambience',.2],['music',.4],['suit',.6]]){assert.equal(sound.buses[bus].gain.value,n);assert.equal(sound.reverbSends[bus].gain.value,n);}
    const before=sound._voices.size;context.currentTime=1;sound.play('cutter');assert.equal(sound._voices.size,before);
  });
});

test('night compression and mono width apply immediately to existing sources',async()=>{
  await withAudio(sound=>{
    sound.player={x:100,y:100};sound.play('monster',500,100);
    const voice=[...sound._voices][0];assert.ok(voice.pan.pan.value>.1);
    sound.configure({dynamicRange:'night',stereoWidth:0});
    assert.equal(sound.compressor.ratio.value,8);assert.equal(sound.compressor.threshold.value,-25);
    assert.equal(voice.pan.pan.value,0);assert.ok(sound._dronePans.every(p=>p.node.pan.value===0));
    sound.configure({dynamicRange:'full',stereoWidth:1});assert.equal(sound.compressor.ratio.value,2);assert.ok(voice.pan.pan.value>.1);
  });
});

test('rubber and grated footsteps differ in resonance; room acoustics retain occlusion',async()=>{
  await withAudio((sound,context)=>{
    sound.play('footstep',0,0,{material:'rubber'});const rubber=[...sound._voices][0];
    context.currentTime=.5;sound.play('footstep',0,0,{material:'grate'});const grate=[...sound._voices][1];
    assert.ok(grate.nodes.filter(n=>n.kind==='oscillator').length>rubber.nodes.filter(n=>n.kind==='oscillator').length);
    const small=acousticProfile(300,100,{x:100,y:100},{environment:'medical'});
    const large=acousticProfile(300,100,{x:100,y:100},{environment:'cargo'});
    const blocked=acousticProfile(300,100,{x:100,y:100},{environment:'cargo',occluded:true});
    assert.ok(large.wetScale>small.wetScale*2);assert.ok(blocked.cutoff<1000);assert.ok(blocked.gain<large.gain*.4);
  });
});

test('new impacts, corpse cues and the reload latch have finite scheduled sources',async()=>{
  await withAudio((sound,context)=>{
    for(const name of ['impact','bodyfall','creature_death','body_crush','crate_break','reload_latch','suit_breath']){context.currentTime+=1;sound.play(name,300,100,{material:'metal'});}
    assert.equal(sound._voices.size,7);
    for(const voice of sound._voices)for(const node of voice.nodes){
      if(node.starts.length)assert.ok(node.stops.length>0,'every one-shot source has an end');
      for(const args of [...node.starts,...node.stops])assert.ok(args.every(Number.isFinite));
    }
    for(let i=0;i<100;i++){context.currentTime+=.1;sound.play('cutter');}
    assert.ok(sound._voices.size<=40);const nodes=[...sound._voices].flatMap(v=>v.nodes);sound.stop();assert.ok(nodes.every(n=>n.disconnected));
  });
});

test('breathing follows exertion smoothly and slow bed automation is bounded',async()=>{
  await withAudio((sound,context)=>{
    const player={x:300,y:1700,stamina:100,maxStamina:100,maxHp:100};
    for(let i=0;i<60;i++){context.currentTime+=1/60;sound.update(1/60,{player});}
    assert.equal(sound._voices.size,0);
    const schedules=sound.tensionGain.gain.events.filter(e=>e[0]==='target').length;
    assert.ok(schedules<=21,'slow music automation does not reschedule at display refresh rate');
    player.stamina=0;
    for(let i=0;i<20;i++){context.currentTime+=.25;sound.update(.25,{player});}
    assert.ok(sound._breathLoad>.5);assert.ok([...sound._voices].some(v=>v.bus==='suit'));
    const elapsed=sound._elapsed,count=sound._voices.size;sound.update(.25,{player,paused:true});
    assert.equal(sound._elapsed,elapsed);assert.equal(sound._voices.size,count);
  });
});

test('a bulkhead makes a cue quieter, muffled, and less spatially precise', () => {
  const player = {x:100, y:100};
  const direct = acousticProfile(500, 220, player);
  const blocked = acousticProfile(500, 220, player, {occluded:true});
  assert.ok(blocked.gain < direct.gain * .4);
  assert.ok(blocked.cutoff < 1000 && direct.cutoff > 10000);
  assert.ok(Math.abs(blocked.pan) < Math.abs(direct.pan) * .4);
  assert.ok(blocked.wetScale > direct.wetScale);
});

test('distant cues fade out instead of retaining a map-wide minimum volume', () => {
  const near = acousticProfile(120, 100, {x:100,y:100});
  const medium = acousticProfile(900, 100, {x:100,y:100});
  const far = acousticProfile(2000, 100, {x:100,y:100});
  assert.ok(near.gain > medium.gain && medium.gain > far.gain);
  assert.equal(acousticProfile(3000,100,{x:100,y:100}).gain, 0);
  assert.equal(acousticProfile(0,0,{x:900,y:800},{occluded:true}).gain, 1);
  assert.ok(Object.values(acousticProfile(NaN,Infinity,{x:NaN,y:0},{occluded:Infinity,intensity:NaN})).every(Number.isFinite));
});

test('the wall filter precedes both the direct voice and reverb send', async () => {
  await withAudio((sound, context) => {
    sound.player = {x:100,y:100};
    sound.play('monster',500,100,{occluded:true});
    const voice = [...sound._voices][0];
    const [input, filter, output, pan, send] = voice.nodes;
    assert.equal(input.connections[0],filter);
    assert.equal(filter.type,'lowpass');
    assert.ok(filter.frequency.value < 1000);
    assert.equal(filter.connections[0],output);
    assert.ok(output.connections.includes(pan) && output.connections.includes(send));
    assert.ok(output.gain.value < .3);
    assert.ok(Math.abs(pan.pan.value) < .3);
    assert.ok(context.nodes.some(node => node.kind === 'buffer-source' && node.starts.length));
  });
});

test('vent warning builds over time and emergence waits for its own event', async () => {
  await withAudio((sound, context) => {
    sound.play('vent_warning',300,100);
    const warning = [...sound._voices][0];
    const delayed = warning.nodes.flatMap(node => node.starts).map(args => args[0]);
    assert.ok(Math.max(...delayed) > 1.8);
    assert.equal(sound._voices.size,1);
    assert.equal(sound._last.vent_breach,undefined);
    context.currentTime = 2.8;
    sound.play('vent_breach',300,100);
    assert.equal(sound._voices.size,2);
    assert.equal(sound._last.vent_breach,2.8);
  });
});

test('new station cues schedule finite synthesis and obey pause and mute', async () => {
  await withAudio((sound, context) => {
    for (const name of ['blackout','power_restore','creature_step','creature_search','relay_upload','coolant']) {
      context.currentTime += 1;
      sound.play(name,300,100,{occluded:true});
    }
    assert.equal(sound._voices.size,6);
    for (const voice of sound._voices) for (const node of voice.nodes) {
      for (const event of [...node.starts,...node.stops]) assert.ok(event.every(Number.isFinite));
    }
    sound.update(.016,{paused:true});
    const count = sound._voices.size;
    context.currentTime += .5;
    sound.play('vent_breach',300,100);
    assert.equal(sound._voices.size,count);
    sound.setEnabled(false);sound.update(.016,{paused:false});
    sound.play('vent_warning',300,100);
    assert.equal(sound._voices.size,count);
  });
});

test('tension changes gradually and blackout only changes the ambience bed', async () => {
  await withAudio((sound) => {
    sound.update(.25,{danger:1,power:true});
    assert.ok(sound._tension > 0 && sound._tension < .05);
    const tension = sound._tension;
    sound.update(.25,{danger:0,power:true,blackout:true});
    assert.ok(sound._tension < tension && sound._tension > tension * .95);
    assert.ok(sound.ventFilter.frequency.value < 300);
    assert.ok(sound.ambientGain.gain.value < .4);
    sound.update(.25,{danger:0,power:true,blackout:false});
    assert.ok(sound.ventFilter.frequency.value >= 600);
    assert.equal(sound._voices.size,0);
  });
});

test('sound is safe without AudioContext and teardown releases scheduled sources', async () => {
  const Context = globalThis.AudioContext, Webkit = globalThis.webkitAudioContext;
  delete globalThis.AudioContext;delete globalThis.webkitAudioContext;
  try {
    const unsupported = new Soundscape();
    assert.equal(await unsupported.start(),false);
    assert.doesNotThrow(() => {unsupported.play('cutter');unsupported.update(.2);unsupported.stop();});
  } finally {
    if (Context !== undefined) globalThis.AudioContext = Context;
    if (Webkit !== undefined) globalThis.webkitAudioContext = Webkit;
  }
  await withAudio((sound,context) => {
    sound.play('vent_warning',300,100);
    const nodes = [...sound._voices][0].nodes;
    sound.stop();
    assert.equal(sound._voices.size,0);
    assert.equal(sound.context,null);
    assert.equal(context.state,'closed');
    assert.ok(nodes.every(node => node.disconnected));
  });
});
