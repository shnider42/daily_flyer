import {createShotPlan,createMechanicalPlan,getWeaponAudioProfile} from './audio-profiles.mjs';

// Original game sound design. No recordings, downloads, or per-frame audio allocations.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const level=(v,fallback)=>v==null?fallback:clamp(Number(v)>1?Number(v)/100:Number(v)||0,0,1);
const hidden=()=>typeof document!=='undefined'&&document.hidden;
const disconnect=node=>{try{node?.disconnect();}catch{}};
const hash=value=>{let h=2166136261;for(const ch of String(value)){h^=ch.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
const LIMIT_CURVE=Float32Array.from({length:1025},(_,i)=>.94*Math.tanh((i/512-1)*1.35)/Math.tanh(1.35));

export function createNoiseBuffer(context,seed=0x44534645){
  const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*3),context.sampleRate),data=buffer.getChannelData(0);
  let state=(seed>>>0)||1;
  for(let i=0;i<data.length;i++){state^=state<<13;state^=state>>>17;state^=state<<5;data[i]=(state>>>0)/2147483648-1;}
  return buffer;
}

// Shared by live playback and offline QA. Master is last so zero really is silent.
export function createOutputStage(context,destination,{volume=1}={}){
  const input=context.createGain(),rumble=context.createBiquadFilter(),compressor=context.createDynamicsCompressor(),ceiling=context.createWaveShaper(),master=context.createGain();
  rumble.type='highpass';rumble.frequency.value=20;rumble.Q.value=.5;
  compressor.threshold.value=-12;compressor.knee.value=16;compressor.ratio.value=4;
  compressor.attack.value=.001;compressor.release.value=.16;
  ceiling.curve=LIMIT_CURVE;ceiling.oversample='2x';master.gain.value=level(volume,1);
  input.connect(rumble);rumble.connect(compressor);compressor.connect(ceiling);ceiling.connect(master);master.connect(destination);
  const nodes=[input,rumble,compressor,ceiling,master];
  return {input,master,compressor,nodes,disconnect(){nodes.forEach(disconnect);}};
}

/** Schedule one authored event. The returned handle owns every layer as a unit. */
export function scheduleAudioPlan(context,destination,plan,{at=context.currentTime,noiseBuffer,gain=1}={}){
  if(!plan?.layers?.length)throw new TypeError('An audio plan needs at least one layer');
  const sources=[],nodes=[];let ended=0,finished=false;
  const handle={sources,nodes,duration:plan.duration,onended:null,
    disconnect(){nodes.forEach(disconnect);},
    stop(){if(finished)return;for(const source of sources)try{source.stop();}catch{}finish();}
  };
  function finish(){if(finished)return;finished=true;handle.disconnect();handle.onended?.();}
  const noise=noiseBuffer||createNoiseBuffer(context),start=Math.max(context.currentTime,at);
  try{
    for(let i=0;i<plan.layers.length;i++){
      const layer=plan.layers[i],t=start+Math.max(0,layer.at),duration=Math.max(.006,layer.duration),amp=clamp(layer.gain*gain,0,2);
      const source=layer.kind==='noise'?context.createBufferSource():context.createOscillator(),envelope=context.createGain();
      sources.push(source);nodes.push(source,envelope);
      const attack=Math.min(duration*.18,layer.role==='tail'?.006:layer.role==='body'?.0025:.0008);
      envelope.gain.setValueAtTime(.000001,t);envelope.gain.linearRampToValueAtTime(Math.max(.000001,amp),t+attack);
      envelope.gain.exponentialRampToValueAtTime(.000001,t+duration);envelope.gain.setValueAtTime(0,t+duration+.002);
      if(layer.kind==='noise'){
        source.buffer=noise;
        const filter=context.createBiquadFilter();nodes.push(filter);filter.type=layer.filter||'bandpass';filter.Q.value=layer.q??.65;
        filter.frequency.setValueAtTime(clamp(layer.frequency,20,context.sampleRate*.45),t);
        if(layer.endFrequency)filter.frequency.exponentialRampToValueAtTime(clamp(layer.endFrequency,20,context.sampleRate*.45),t+duration);
        source.connect(filter);filter.connect(envelope);
      }else{
        source.type=layer.wave||'sine';source.frequency.setValueAtTime(clamp(layer.frequency,20,context.sampleRate*.45),t);
        source.frequency.exponentialRampToValueAtTime(clamp(layer.endFrequency??layer.frequency,20,context.sampleRate*.45),t+duration);source.connect(envelope);
      }
      envelope.connect(destination);
      source.onended=()=>{ended++;if(ended===sources.length)finish();};
      const offset=(hash(`${plan.weaponId}:${plan.variation??0}:${i}`)%10000)/10000*Math.max(0,noise.duration-duration-.02);
      if(layer.kind==='noise')source.start(t,offset);else source.start(t);
      source.stop(t+duration+.012);
    }
  }catch(error){handle.stop();throw error;}
  return handle;
}

export class RangeAudio{
  constructor(settings={}, {contextFactory}={}){
    this.settings={...settings};this.contextFactory=contextFactory;this.context=null;this.active=false;this.previewing=false;this.disposed=false;
    this.sources=new Set();this.voices=new Set();this.maxSources=64;this.maxVoices=16;this.variations=new Map();
    this.playedShots=0;this.playedMechanical=0;this.previewCount=0;this.lastWeaponId=null;this.lastAction=null;this.previewSerial=0;
    this._visibility=()=>{if(hidden()){this.stopPreview();this._suspend();}else if(this.active)this._resume();};
    if(typeof document!=='undefined')document.addEventListener('visibilitychange',this._visibility);
  }
  get snapshot(){return {state:this.context?.state||'unavailable',active:this.active,previewing:this.previewing,voices:this.voices.size,sources:this.sources.size,maxSources:this.maxSources,maxVoices:this.maxVoices,playedShots:this.playedShots,playedMechanical:this.playedMechanical,previewCount:this.previewCount,lastWeaponId:this.lastWeaponId,lastAction:this.lastAction};}
  async unlock({activate=true}={}){
    if(this.disposed)return false;
    if(activate)this.active=true;
    if(!this.context){
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!Audio&&!this.contextFactory)return false;
      try{
        const c=this.context=this.contextFactory?this.contextFactory():new Audio({latencyHint:'interactive'});
        this.output=createOutputStage(c,c.destination,{volume:level(this.settings.volume,.65)});this.master=this.output.master;this.compressor=this.output.compressor;
        this.noise=createNoiseBuffer(c);this._createEcho();
        this.wind=c.createBufferSource();this.wind.buffer=this.noise;this.wind.loop=true;
        const low=c.createBiquadFilter(),high=c.createBiquadFilter();low.type='lowpass';low.frequency.value=420;high.type='highpass';high.frequency.value=75;
        this.windGain=c.createGain();this.windGain.gain.value=this.active?level(this.settings.ambientVolume,.35)*.024:0;
        this.wind.connect(low);low.connect(high);high.connect(this.windGain);this.windGain.connect(this.output.input);this.wind.start();
        this.windNodes=[this.wind,low,high,this.windGain];
      }catch{
        this._destroyGraph();return false;
      }
    }
    this._updateWind();await this._resume();
    return !this.disposed&&(this.active||this.previewing)&&!hidden()&&this.context?.state==='running';
  }
  _createEcho(){
    const c=this.context;
    this.echo=c.createDelay(.5);this.echo.delayTime.value=.145;
    const filter=c.createBiquadFilter(),gain=c.createGain();filter.type='lowpass';filter.frequency.value=1750;gain.gain.value=.24;
    this.echo.connect(filter);filter.connect(gain);gain.connect(this.output.input);this.echoNodes=[this.echo,filter,gain];
  }
  _clearEcho(){
    this.echoNodes?.forEach(disconnect);this.echoNodes=[];
    if(this.context&&this.output&&!this.disposed)this._createEcho();
  }
  _updateWind(){
    if(!this.context||!this.windGain)return;
    const t=this.context.currentTime;this.windGain.gain.cancelScheduledValues(t);
    if(this.active)this.windGain.gain.setTargetAtTime(level(this.settings.ambientVolume,.35)*.024,t,.04);
    else this.windGain.gain.setValueAtTime(0,t);
  }
  updateSettings(settings={}){
    this.settings={...this.settings,...settings};if(!this.context)return;
    const value=level(this.settings.volume,.65),t=this.context.currentTime;
    this.master.gain.cancelScheduledValues(t);
    if(value===0)this.master.gain.setValueAtTime(0,t);else this.master.gain.setTargetAtTime(value,t,.025);
    this._updateWind();
  }
  async _resume(){
    const c=this.context;if(!c||(!this.active&&!this.previewing)||this.disposed||hidden())return;
    try{await c.resume();}catch{return;}
    // A pause may arrive while a browser permission/resume promise is pending.
    if(c===this.context&&(!this.active&&!this.previewing||this.disposed||hidden()))this._suspend();
  }
  _suspend(){
    for(const voice of [...this.voices])voice.handle.stop();
    this.voices.clear();this.sources.clear();this._clearEcho();
    if(this.context)try{this.context.suspend().catch(()=>{});}catch{}
  }
  setActive(value){this.stopPreview();this.active=!!value;this._updateWind();if(this.active)this._resume();else this._suspend();}
  _ready(){return !!(this.context&&this.active&&!this.disposed&&this.context.state==='running'&&!hidden());}
  _variation(weapon,action){const key=`${typeof weapon==='string'?weapon:weapon?.id}:${action}`,next=this.variations.get(key)||0;this.variations.set(key,(next+1)%4);return next;}
  _reserve(count,priority){
    if(count>this.maxSources)return false;
    while(this.sources.size+count>this.maxSources||this.voices.size>=this.maxVoices){
      let victim;
      for(const voice of this.voices)if(voice.priority<=priority&&(!victim||voice.priority<victim.priority))victim=voice;
      if(!victim)return false;
      victim.handle.stop();
    }
    return true;
  }
  _play(plan,{distance=0,pan=0,npc=false,priority=2}={}){
    if(!plan||!this.context||level(this.settings.volume,.65)===0)return false;
    const d=Math.max(0,Number(distance)||0),gain=(npc?level(this.settings.ambientVolume,.35):1)/(1+d*.045);
    if(gain<.002||!this._reserve(plan.layers.length,npc?0:priority))return false;
    const c=this.context,bus=c.createGain(),filter=c.createBiquadFilter(),panner=c.createStereoPanner?c.createStereoPanner():c.createGain(),send=c.createGain();
    filter.type='lowpass';filter.frequency.value=18000/(1+d*.025);filter.Q.value=.5;
    if(panner.pan)panner.pan.value=clamp(Number(pan)||0,-1,1);
    bus.connect(filter);filter.connect(panner);panner.connect(this.output.input);panner.connect(send);send.gain.value=(plan.echo||0)*(npc?.55:1);send.connect(this.echo);
    const nodes=[bus,filter,panner,send];let handle;
    try{handle=scheduleAudioPlan(c,bus,plan,{at:c.currentTime+.005+Math.min(d/343,1.5),noiseBuffer:this.noise,gain});}catch{nodes.forEach(disconnect);return false;}
    const voice={handle,priority:npc?0:priority};this.voices.add(voice);for(const source of handle.sources)this.sources.add(source);
    handle.onended=()=>{this.voices.delete(voice);for(const source of handle.sources)this.sources.delete(source);nodes.forEach(disconnect);};
    return true;
  }
  shot(weapon,options={}){
    if(!this._ready())return false;
    const plan=createShotPlan(weapon,{variation:this._variation(weapon,'shot')});
    if(!this._play(plan,options))return false;
    this.playedShots++;this.lastWeaponId=plan.weaponId;this.lastAction='shot';return true;
  }
  mechanical(type,weapon){
    if(!this._ready())return false;
    if(type&&typeof type==='object'){weapon=weapon||type.weaponId;type=type.type==='mechanical'?type.action:type.type;}
    const plan=createMechanicalPlan(weapon,type,{variation:this._variation(weapon,type)});
    if(!this._play(plan,{priority:1}))return false;
    this.playedMechanical++;this.lastWeaponId=plan.weaponId;this.lastAction=type;return true;
  }
  async preview(weapon,{action='shot'}={}){
    if(this.active||this.disposed||hidden()||!getWeaponAudioProfile(weapon))return false;
    this.stopPreview();const serial=this.previewSerial;this.previewing=true;
    if(!await this.unlock({activate:false})||serial!==this.previewSerial||this.active){if(serial===this.previewSerial)this.stopPreview();return false;}
    const variation=this._variation(weapon,action),plan=action==='shot'?createShotPlan(weapon,{variation}):createMechanicalPlan(weapon,action,{variation});
    if(!this._play(plan)){this.stopPreview();return false;}
    this.previewCount++;this.lastWeaponId=plan.weaponId;this.lastAction=action;
    this.previewTimer=setTimeout(()=>{if(serial===this.previewSerial)this.stopPreview();},(plan.duration+.4)*1000);return true;
  }
  stopPreview(){
    this.previewSerial++;clearTimeout(this.previewTimer);this.previewTimer=null;
    const wasPreviewing=this.previewing;this.previewing=false;
    if(wasPreviewing&&!this.active)this._suspend();
  }
  impact(material='paper',distance=0,score=0){
    if(!this._ready())return false;
    const noise=(at,duration,gain,frequency,filter='bandpass')=>({kind:'noise',at,duration,gain,frequency,filter,q:.8});
    const tone=(at,duration,gain,frequency,endFrequency)=>({kind:'tone',at,duration,gain,frequency,endFrequency});
    let layers;
    if(material==='steel'||material==='metal')layers=[noise(0,.025,.18,2400),tone(0,.55,.095,score>=9?1140:860,score>=9?1100:825),tone(0,.33,.05,1540,1510)];
    else if(material==='paper')layers=[noise(0,.038,.12,1900,'highpass')];
    else if(material==='wood')layers=[noise(0,.065,.13,670),tone(0,.07,.03,170,100)];
    else layers=[noise(0,.085,.09,430,'lowpass')];
    // Preserve target feedback at range while keeping propagation timing spatial.
    const d=Math.max(0,Number(distance)||0),boost=(1+d*.045)/(1+d*.015);
    return this._play({weaponId:`impact-${material}`,layers:layers.map(l=>({...l,gain:l.gain*boost})),duration:.57,echo:.13},{distance:d,priority:1});
  }
  _destroyGraph(){
    const c=this.context;for(const voice of [...this.voices])voice.handle.stop();this.voices.clear();this.sources.clear();
    try{this.wind?.stop();}catch{}this.windNodes?.forEach(disconnect);this.echoNodes?.forEach(disconnect);this.output?.disconnect();
    this.context=null;this.output=null;this.master=null;this.compressor=null;this.wind=null;this.windGain=null;this.noise=null;this.windNodes=[];this.echoNodes=[];
    if(c)try{c.close().catch(()=>{});}catch{}
  }
  dispose(){
    if(this.disposed)return;this.stopPreview();this.disposed=true;this.active=false;
    if(typeof document!=='undefined')document.removeEventListener('visibilitychange',this._visibility);
    this._destroyGraph();
  }
}
