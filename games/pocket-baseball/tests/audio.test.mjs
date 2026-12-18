import test from 'node:test';
import assert from 'node:assert/strict';
import { BallparkAudio } from '../public/audio.mjs';

class Parameter {
  constructor(){this.value=0;this.values=[];}
  setValueAtTime(value){this.values.push(value);this.value=value;}
  linearRampToValueAtTime(value){this.values.push(value);this.value=value;}
  exponentialRampToValueAtTime(value){assert(value>0);this.values.push(value);this.value=value;}
  setTargetAtTime(value){this.values.push(value);this.value=value;}
  cancelAndHoldAtTime(time){assert(Number.isFinite(time)&&time>=0);this.holds=(this.holds||0)+1;}
}
class AudioNode {
  constructor(){for(const key of ['gain','frequency','Q','pan','threshold','knee','ratio','attack','release'])this[key]=new Parameter();this.stops=[];this.starts=[];}
  connect(node){return node;}
  disconnect(){this.disconnected=true;}
  start(...args){this.starts.push(args);}
  stop(at){this.stops.push(at);if(at===undefined)this.onended?.();}
}
class Context {
  constructor(){this.state='suspended';this.currentTime=0;this.sampleRate=8000;this.buffers=0;this.nodes=[];this.destination=new AudioNode();}
  node(){const n=new AudioNode();this.nodes.push(n);return n;}
  createGain(){return this.node();}createOscillator(){return this.node();}createBufferSource(){return this.node();}
  createBiquadFilter(){return this.node();}createDynamicsCompressor(){return this.node();}createStereoPanner(){return this.node();}
  createBuffer(channels,length){this.buffers++;const data=new Float32Array(length);return {getChannelData:()=>data};}
  async resume(){this.state='running';}async suspend(){this.state='suspended';}
}
function install(t){const previous=globalThis.AudioContext;globalThis.AudioContext=Context;t.after(()=>{if(previous===undefined)delete globalThis.AudioContext;else globalThis.AudioContext=previous;});}

test('effects remain silent until audio is explicitly unlocked', async t=>{
  install(t);const audio=new BallparkAudio();
  audio.event({type:'contact',quality:1});audio.update({time:1,phase:'live'});
  assert.equal(audio.context,null);
  await audio.unlock();audio.event({type:'contact',quality:1});
  assert.equal(audio.context.state,'running');assert(audio.sources.size>3);
});

test('frequent effects reuse two cached noise buffers rather than allocating per impact', async t=>{
  install(t);const audio=new BallparkAudio();await audio.unlock();
  for(let i=0;i<40;i++){audio.context.currentTime+=.2;audio.bat(i/40);audio.glove();audio.footstep();}
  assert.equal(audio.context.buffers,2);assert.equal(audio.noiseBuffers.size,2);
  for(const buffer of audio.noiseBuffers.values())assert(buffer.getChannelData(0).every(v=>Number.isFinite(v)&&Math.abs(v)<=1));
});

test('mute stops ambient and pending effects; restoring audio can resume', async t=>{
  install(t);const audio=new BallparkAudio();await audio.unlock();audio.update({time:1,phase:'ready'});audio.organ();
  assert(audio.ambient);assert(audio.sources.size>1);
  audio.setEnabled(false);assert.equal(audio.sources.size,0);assert.equal(audio.ambient,null);
  const count=audio.context.nodes.length;audio.event({type:'contact'});assert.equal(audio.context.nodes.length,count);
  audio.setEnabled(true);audio.update({time:2,phase:'ready'});assert(audio.ambient);
});

test('pause and menu clear pending sounds and do not schedule footsteps', async t=>{
  install(t);const audio=new BallparkAudio();await audio.unlock();
  const state={time:1,phase:'brawl',brawl:{stage:'charge'}};audio.update(state);audio.crowd(true);
  assert(audio.sources.size>1);audio.update(state,{paused:true});assert.equal(audio.sources.size,0);
  const count=audio.context.nodes.length;audio.update({...state,time:4},{paused:true});assert.equal(audio.context.nodes.length,count);
  audio.update({...state,time:5},{paused:false});assert(audio.sources.size>0);
  audio.update(state,{active:false});assert.equal(audio.sources.size,0);
});

test('crowd calls are rate limited and fight events remain bounded', async t=>{
  install(t);const audio=new BallparkAudio();await audio.unlock();audio.crowd(true);
  const afterFirst=audio.context.nodes.length;for(let i=0;i<20;i++)audio.crowd(true);assert.equal(audio.context.nodes.length,afterFirst);
  for(const event of [{type:'fight-action',action:'jab'},{type:'fight-action',action:'guard'},{type:'fight-action',action:'dodge'},{type:'fight-hit',blocked:false},{type:'fight-hit',blocked:true},{type:'fight-end'}])audio.event(event);
  for(const node of audio.context.nodes)for(const key of ['gain','frequency'])assert(node[key].values.every(Number.isFinite));
  audio.reset();assert.equal(audio.sources.size,0);assert.equal(audio.cooldowns.size,0);
});

test('slow crowd automation is bounded independently of display refresh while play changes react immediately', async t=>{
  install(t);
  for(const rate of [30,60,120]){
    const audio=new BallparkAudio();await audio.unlock();
    for(let frame=0;frame<rate*10;frame++){
      audio.context.currentTime=frame/rate;
      audio.update({time:frame/rate,phase:'ready'});
    }
    const gain=audio.ambient.gain.gain;
    assert.equal(gain.values.length,100,`${rate} Hz should schedule crowd targets at 10 Hz`);
    assert.equal(gain.holds,100,'superseded envelope segments should be held before retargeting');
    const before=gain.values.length;
    audio.context.currentTime+=.001;
    audio.update({time:10,phase:'brawl'});
    assert.equal(gain.values.length,before+1,'a play-state reaction cannot wait for the next envelope refresh');
    assert(gain.value>.015,'the fight crowd target should react immediately');
    audio.update({time:10,phase:'brawl'},{paused:true});
    assert.equal(audio.ambient,null);assert.equal(audio.sources.size,0);
    audio.update({time:10,phase:'brawl'},{paused:false});
    assert.equal(audio.ambient.gain.gain.values.length,1,'resume should initialize its new envelope immediately');
    audio.setEnabled(false);assert.equal(audio.ambient,null);assert.equal(audio.sources.size,0);
  }
});


test('a bunt uses a soft tap and does not schedule a full swing whoosh', async t=>{
  install(t);const audio=new BallparkAudio();await audio.unlock();
  const before=audio.sources.size;
  audio.event({type:'swing',bunt:true});assert.equal(audio.sources.size,before);
  audio.event({type:'contact',quality:1,bunt:true});
  const buntSources=audio.sources.size-before;assert.equal(buntSources,2);
  audio.reset();audio.event({type:'contact',quality:1,bunt:false});
  assert(audio.sources.size>buntSources);
});

test('the actual slide, base touch and tag each have one separate sound', async t=>{
  install(t);const audio=new BallparkAudio();await audio.unlock();
  const calls=[];
  for (const name of ['slide','footstep','tag','crowd','glove']) audio[name]=(...args)=>calls.push([name,...args]);
  const runner={id:12,sliding:false},state={runners:[runner],battingSide:1};
  audio.event({type:'safe',runnerId:12,base:1},state);
  assert.deepEqual(calls.map(c=>c[0]),['footstep']);
  assert(calls[0][2]>0,'the first-base line should be on the right');
  audio.context.currentTime=.5;runner.sliding=true;
  audio.event({type:'slide',runnerId:12,base:3,quality:'early'},state);
  audio.event({type:'safe',runnerId:12,base:3},state);
  audio.event({type:'tag-call',runnerId:12,call:'out',base:3,close:true},state);
  audio.event({type:'out',runnerId:12,base:3,kind:'tag',outs:3},state);
  assert.deepEqual(calls.map(c=>c[0]),['footstep','slide','tag','crowd']);
  assert(calls[1][1]<0&&calls[2][1]<0,'slide and tag at third should both pan left');
  assert.deepEqual(calls[3],['crowd',true,false],'close tag against the home team gets a groan');
});

test('a reception pops once, a pickup is softer, carrying the ball stays silent', async t=>{
  install(t);const audio=new BallparkAudio();await audio.unlock();
  const calls=[],state={fielders:[{id:'RF',x:45,z:73},{id:'SS',x:-12,z:24}]};
  audio.glove=(hard,where)=>calls.push({hard,...where});
  for(const kind of ['pickoff','carry','catch'])audio.event({type:'fielded',kind,fielder:'RF'},state);
  audio.event({type:'catch',fielder:'RF'},state);
  audio.event({type:'out',kind:'catch',outs:1},state);
  audio.event({type:'fielded',kind:'pickup',fielder:'SS'},state);
  audio.event({type:'fielded',kind:'receive',fielder:'SS'},state);
  audio.event({type:'out',kind:'force',outs:2},state);
  assert.deepEqual(calls.map(c=>c.hard),[true,false,true]);
  assert(calls[0].pan>0&&calls[1].pan<0&&calls[0].level<calls[1].level);
});

test('barrel, park reflections and wall materials produce distinct effects without changing game state', async t=>{
  install(t);const audio=new BallparkAudio();await audio.unlock();
  const noise=[],tones=[];
  audio.noise=(duration,volume,options)=>noise.push({duration,volume,...options});
  audio.tone=frequency=>tones.push(frequency);
  const hit=(park,squared,exitVelocity)=>{
    noise.length=0;
    const state={options:{park},rng:618},snapshot=structuredClone(state);
    audio.event({type:'contact',quality:.75,squared,exitVelocity},state);
    assert.deepEqual(state,snapshot);return noise.slice();
  };
  const soft=hit('fenway',.12,53),solid=hit('fenway',1,109),again=hit('fenway',1,109);
  const shea=hit('shea',1,109),yard=hit('maple',1,109);
  assert(solid[0].volume>soft[0].volume&&solid[0].frequency<soft[0].frequency);
  assert.notEqual(solid[0].frequency,again[0].frequency);
  assert(solid.length>yard.length&&solid.at(-1).delay<shea.at(-1).delay);
  tones.length=0;audio.crowd=()=>{};
  audio.event({type:'wall',x:-45,z:85,zone:'ivy',speed:18});
  const ivy=tones.length;tones.length=0;audio.context.currentTime=1;
  audio.event({type:'wall',x:-45,z:85,zone:'monster',speed:18});
  assert(tones.length>ivy);
});

test('ambient voices are cached, grow with the count and duck as a pitch approaches', async t=>{
  install(t);const audio=new BallparkAudio();await audio.unlock();
  const state={time:2,phase:'ready',strikes:0,options:{park:'yankee',innings:3},score:[0,0],inning:1};
  audio.update(state);const normal=audio.ambient.gain.gain.value,voice=audio.voices;
  assert(voice.getChannelData(0).every(v=>Number.isFinite(v)&&Math.abs(v)<=1));
  const buffers=audio.context.buffers;
  audio.context.currentTime=.2;state.strikes=2;state.inning=3;audio.update(state);
  assert(audio.ambient.gain.gain.value>normal);
  state.phase='pitch';audio.update(state);assert(audio.ambient.gain.gain.value<normal);
  audio.reset();state.phase='ready';state.options.park='maple';audio.update(state);audio.crowd(true);
  assert(audio.ambient.gain.gain.value<normal*.5);
  assert.equal(audio.context.buffers,buffers);assert.equal(audio.voices,voice);
});
