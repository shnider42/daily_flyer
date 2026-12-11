/** Recorded firearm layer plus original synthesized ambience and interface cues. */
import { WeaponAudio } from './weapon-audio.mjs';
import { SCENE_BEDS, playSceneCue } from './scene-sound.mjs';
import { SquadVoice } from './squad-voice.mjs';
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const MIN_INTERVAL = { whistle: 1.5, 'artillery-incoming': 2.5, 'distant-artillery': .25, 'barrage-rumble': 8, 'casualty-impact': .08, 'squad-select': .16, 'structure-collapse': .15, 'bridge-collapse': .5, aircraft: 4, vehicle: 1.5, order: .8, paper: .4, pencil: .4, 'radio-tune': 1, 'distant-shell': 3, train: 4, workshop: 2, clock: 1, footfall: 2, hit: .09, explosion: .18, step: .16, reload: .12, radio: .35, click: .04, complete: .7 };
export const ARTILLERY_AUDIO_LIMIT=24;
export const CASUALTY_AUDIO_LIMIT=12;
export const AUDIO_MIX_KEYS=Object.freeze({weapons:'weaponVolume',explosions:'explosionVolume',ambience:'ambienceVolume',voices:'voiceVolume',ui:'uiVolume'});
export function soundBus(kind){
  if(['shot','enemy-shot','near-miss','reload','hit','casualty-impact'].includes(kind))return 'weapons';
  if(['explosion','distant-artillery','barrage-rumble','artillery-incoming','distant-shell','structure-collapse','bridge-collapse'].includes(kind))return 'explosions';
  if(['squad-order','whistle','order'].includes(kind))return 'voices';
  if(['train','workshop','clock','footfall','step','civilian-footstep','courtyard-knock','aircraft','vehicle'].includes(kind))return 'ambience';
  return 'ui';
}

export class GameAudio {
  constructor(audioOptions = {}) {
    this.context = null;
    this.master = null;
    this.bus = null;
    this.volume = .55;
    this.muted = false;
    this.paused = false;
    this.destroyed = false;
    this.ambience = 'off';
    this.ambientNodes = [];
    this.ambientTimer = null;
    this.activeNodes = new Set();
    this.lastSound = new Map();
    this.noiseBuffers = {};
    // Web IDL fetch requires its Window/Worker receiver in browsers. Calling
    // a saved native function as WeaponAudio.fetcher would give it our class
    // instance as `this`, silently forcing fallbacks and preventing speech.
    const fetcher=audioOptions.fetcher===undefined?globalThis.fetch:audioOptions.fetcher;
    this.audioOptions = {...audioOptions,fetcher:typeof fetcher==='function'&&fetcher===globalThis.fetch?fetcher.bind(globalThis):fetcher};
    this.weapons = null;
    this.voices = null;
    this.mixBuses = {};
    this.levels = {weapons:1,explosions:.85,ambience:.75,voices:.85,ui:.6};
    this.currentBus = 'ui';
    this.soundEpoch = 0;
    this.previewEpoch = 0;
    this.previewNodes = [];
    this.previewMaster = null;
    this.previewOutput = null;
    this.previewWeapons = null;
    this.previewTimer = null;
    this.previewBusName = null;
    this.previewPending = null;
  }

  async unlock({preview=false}={}) {
    if (this.destroyed) return false;
    try {
      if (!this.context) {
        const Constructor = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Constructor) return false;
        this.context = new Constructor({ latencyHint: 'interactive' });
        this.bus = this.context.createDynamicsCompressor();
        this.bus.threshold.value = -18;
        this.bus.knee.value = 18;
        this.bus.ratio.value = 5;
        this.bus.attack.value = .003;
        this.bus.release.value = .18;
        this.master = this.context.createGain();
        this.master.gain.value = this.muted || this.paused ? 0 : this.volume;
        this.bus.connect(this.master); this.master.connect(this.context.destination);
        for(const name of Object.keys(AUDIO_MIX_KEYS)){
          const bus=this.context.createGain();bus.gain.value=this.levels[name];bus.connect(this.bus);this.mixBuses[name]=bus;
        }
        this.createNoiseBuffers();
        this.weapons = new WeaponAudio(this.context, this.mixBuses.weapons, this.audioOptions);
        this.voices = new SquadVoice(this.context,this.mixBuses.voices,this.audioOptions);
        this.rebuildAmbience();
      }
      // Resume during the user gesture. Asset fetching/decoding never blocks it.
      const resume = (!this.paused||preview) && this.context.state === 'suspended' ? this.context.resume() : null;
      this.weapons?.load().catch(() => {});
      if (resume) await resume;
      return this.context.state === 'running';
    } catch { return false; }
  }

  createNoiseBuffers() {
    const count = Math.ceil(this.context.sampleRate * 3);
    for (const type of ['white', 'brown']) {
      const buffer = this.context.createBuffer(1, count, this.context.sampleRate);
      const data = buffer.getChannelData(0);
      let previous = 0;
      for (let i = 0; i < count; i++) {
        const white = Math.random() * 2 - 1;
        previous = (previous + .02 * white) / 1.02;
        data[i] = type === 'brown' ? previous * 3.5 : white;
      }
      this.noiseBuffers[type] = buffer;
    }
  }

  track(source, nodes = [], group = '', busName=this.currentBus) {
    const entry = { source, nodes, group, busName, preview:!!this.previewOutput };
    this.activeNodes.add(entry);
    source.onended = () => {
      try { source.disconnect(); } catch { /* already disconnected */ }
      nodes.forEach(node => { try { node.disconnect(); } catch { /* already disconnected */ } });
      this.activeNodes.delete(entry);
    };
  }

  outputFor(busName){return this.previewOutput||this.mixBuses[busName]||this.bus;}

  reserveVoice(group='') {
    const artillery=group.startsWith('artillery-'),casualty=group==='casualty-impact';
    const voices=artillery?[...this.activeNodes].filter(entry=>entry.group.startsWith('artillery-')):
      casualty?[...this.activeNodes].filter(entry=>entry.group==='casualty-impact'):[];
    const groupLimit=artillery?ARTILLERY_AUDIO_LIMIT:casualty?CASUALTY_AUDIO_LIMIT:Infinity;
    if(this.activeNodes.size<72&&voices.length<groupLimit)return true;
    // Nearby danger takes priority over an old distant tail. No layered barrage
    // can allocate an unbounded number of Web Audio sources on a phone.
    const victim=artillery?(voices.find(entry=>entry.group==='artillery-distant')||(group!=='artillery-distant'?voices[0]:null)):casualty?voices[0]:null;
    if(!victim)return false;
    victim.source.onended=null;
    try{victim.source.stop();victim.source.disconnect();}catch{/* already ended */}
    victim.nodes.forEach(node=>{try{node.disconnect();}catch{/* already disconnected */}});
    this.activeNodes.delete(victim);return true;
  }

  noise({ delay = 0, duration = .1, gain = .15, type = 'white', cutoff = 5000, filterType = 'lowpass', attack = .002, pan = 0, release = .01, group = '', busName=this.currentBus } = {}) {
    if (!this.context || !this.bus || this.destroyed || !this.reserveVoice(group)) return;
    if(!this.previewOutput&&this.levels[busName]===0)return;
    const now = this.context.currentTime + delay;
    const source = this.context.createBufferSource();
    source.buffer = this.noiseBuffers[type] || this.noiseBuffers.white;
    const filter = this.context.createBiquadFilter(); filter.type = filterType;
    filter.frequency.setValueAtTime(cutoff, now); filter.Q.value = .6;
    const envelope = this.context.createGain();
    envelope.gain.setValueAtTime(.0001, now);
    envelope.gain.linearRampToValueAtTime(Math.max(.0001, gain), now + Math.min(attack, duration * .3));
    envelope.gain.exponentialRampToValueAtTime(.0001, now + Math.max(.015, duration - release));
    source.connect(filter); filter.connect(envelope);
    const nodes = [filter, envelope];
    if (this.context.createStereoPanner && pan) {
      const panner = this.context.createStereoPanner(); panner.pan.value = clamp(pan, -1, 1);
      envelope.connect(panner); panner.connect(this.outputFor(busName)); nodes.push(panner);
    } else envelope.connect(this.outputFor(busName));
    this.track(source, nodes, group,busName);
    const availableOffset = Math.max(0, source.buffer.duration - duration - .02);
    source.start(now, Math.random() * availableOffset); source.stop(now + duration);
  }

  tone({ delay = 0, duration = .1, from = 100, to = 55, gain = .12, type = 'sine', pan = 0, attack = .004, group = '', busName=this.currentBus } = {}) {
    if (!this.context || !this.bus || this.destroyed || !this.reserveVoice(group)) return;
    if(!this.previewOutput&&this.levels[busName]===0)return;
    const now = this.context.currentTime + delay;
    const source = this.context.createOscillator(); source.type = type;
    source.frequency.setValueAtTime(Math.max(12, from), now);
    source.frequency.exponentialRampToValueAtTime(Math.max(12, to), now + duration);
    const envelope = this.context.createGain();
    envelope.gain.setValueAtTime(.0001, now);
    envelope.gain.linearRampToValueAtTime(Math.max(.0001, gain), now + Math.min(attack, duration * .3));
    envelope.gain.exponentialRampToValueAtTime(.0001, now + duration);
    source.connect(envelope); const nodes=[envelope];
    if(this.context.createStereoPanner&&pan){const panner=this.context.createStereoPanner();panner.pan.value=clamp(pan,-1,1);envelope.connect(panner);panner.connect(this.outputFor(busName));nodes.push(panner);}else envelope.connect(this.outputFor(busName));
    this.track(source, nodes, group,busName); source.start(now); source.stop(now + duration + .01);
  }

  sound(kind, volume = 1, detail = {}) {
    if(kind==='ceasefire'){this.stopTransientSounds();return;}
    if (!this.context || this.context.state !== 'running' || this.muted || this.paused || this.destroyed || this.volume === 0) return;
    this.currentBus=soundBus(kind);
    if(this.levels[this.currentBus]===0)return;
    if(kind==='squad-order')return this.playSquadOrder(detail.command||'follow',volume,detail);
    if (kind === 'shot' || kind === 'enemy-shot') return this.weapons?.shot(kind, volume, detail);
    if (kind === 'near-miss') return this.weapons?.nearMiss(volume, detail);
    if (kind === 'reload' && (detail.weapon || Number.isFinite(detail.duration))) return this.weapons?.reload(volume, detail);
    const now = this.context.currentTime;
    if (now - (this.lastSound.get(kind) ?? -100) < (MIN_INTERVAL[kind] || .03)) return;
    if (this.activeNodes.size > 68 && kind !== 'explosion' && kind !== 'artillery-incoming') return;
    this.lastSound.set(kind, now);
    const v = clamp(Number.isFinite(volume) ? volume : 1, 0, 1.2);
    if (!v) return;
    if(playSceneCue(this,kind,v,detail))return;
    switch (kind) {
      case 'squad-select':
        this.noise({duration:.035,gain:.038*v,cutoff:1800,filterType:'bandpass'});
        this.noise({delay:.045,duration:.055,gain:.018*v,cutoff:620,type:'brown'});
        break;
      case 'structure-collapse':
      case 'bridge-collapse':
        this.noise({duration:2.4,gain:.19*v,cutoff:880,type:'brown',attack:.025,release:.5,group:'artillery-near'});
        for(const delay of [.06,.22,.48,.81])this.noise({delay,duration:.13,gain:.045*v,cutoff:2200-delay*1000,filterType:'bandpass',group:'artillery-near'});
        break;
      case 'aircraft':
        this.noise({duration:2.8,gain:.075*v,cutoff:580,type:'brown',attack:.8,release:.55,pan:detail.pan||0});
        this.tone({duration:2.6,from:92,to:69,gain:.024*v,type:'triangle',attack:.7,pan:detail.pan||0});
        break;
      case 'vehicle':
        this.noise({duration:1.4,gain:.035*v,cutoff:430,type:'brown',attack:.3,release:.3,pan:detail.pan||0});
        this.tone({duration:1.3,from:52,to:49,gain:.013*v,type:'triangle',attack:.3,pan:detail.pan||0});
        break;
      case 'casualty-impact': {
        const supplied=Number.isFinite(detail.distanceMeters)?detail.distanceMeters:Number.isFinite(detail.distance)?detail.distance:0;
        const distance=clamp(supplied,0,500);
        if(distance>80)break;
        const level=v*Math.pow(1+distance/9,-1.05),delay=Math.min(.2,distance/343);
        const pan=clamp(Number.isFinite(detail.pan)?detail.pan:0,-1,1),group='casualty-impact';
        // Cloth and equipment reaching the soil, without wet splatter, a
        // musical impact, or a bonus accent for a more severe wound.
        this.noise({delay,duration:detail.cause==='blast'?.19:.15,gain:.2*level,type:'brown',cutoff:440,attack:.006,release:.045,pan,group});
        this.noise({delay:delay+.012,duration:.075,gain:.047*level,cutoff:1500,attack:.009,release:.025,pan,group});
        this.noise({delay:delay+.039,duration:.028,gain:.019*level,cutoff:2200,filterType:'bandpass',attack:.001,release:.01,pan,group});
        break;
      }
      case 'hit':
        this.noise({ duration: .12, gain: .18 * v, cutoff: 740 });
        this.tone({ duration: .09, from: 82, to: 42, gain: .12 * v });
        break;
      case 'reload':
        this.noise({ duration: .045, gain: .13 * v, cutoff: 3500, filterType: 'bandpass' });
        this.noise({ delay: .13, duration: .07, gain: .1 * v, cutoff: 1800, filterType: 'bandpass' });
        this.tone({ delay: .18, duration: .04, from: 390, to: 210, gain: .035 * v, type: 'triangle' });
        break;
      case 'step':
        this.noise({ duration: .08, gain: .07 * v, cutoff: 900 });
        this.tone({ duration: .055, from: 70, to: 38, gain: .027 * v });
        break;
      case 'radio':
        this.noise({ duration: .34, gain: .07 * v, cutoff: 1300, filterType: 'bandpass' });
        this.tone({ delay: .03, duration: .055, from: 660, to: 650, gain: .023 * v });
        this.tone({ delay: .14, duration: .055, from: 660, to: 650, gain: .023 * v });
        break;
      case 'complete':
        // A quiet signal, deliberately without a victory fanfare.
        this.tone({ duration: .2, from: 392, to: 392, gain: .035 * v });
        this.tone({ delay: .18, duration: .32, from: 330, to: 330, gain: .028 * v });
        break;
      case 'click':
        this.noise({ duration: .025, gain: .05 * v, cutoff: 1700, filterType: 'bandpass' });
        break;
      default: break;
    }
  }

  updateMaster() {
    if (!this.master || !this.context) return;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.muted || this.paused ? 0 : this.volume, now, .025);
    if(this.previewMaster){this.previewMaster.gain.cancelScheduledValues(now);this.previewMaster.gain.setTargetAtTime(this.muted?0:this.volume*(this.levels[this.previewBusName]??1),now,.025);}
  }

  setMix(settings={}){
    const now=this.context?.currentTime||0;
    for(const [name,key] of Object.entries(AUDIO_MIX_KEYS)){
      if(!Number.isFinite(settings[key]))continue;
      this.levels[name]=clamp(settings[key],0,1);
      const bus=this.mixBuses[name];if(bus){bus.gain.cancelScheduledValues(now);bus.gain.setTargetAtTime(this.levels[name],now,.025);}
      if(this.levels[name]===0){
        if(name==='weapons')this.weapons?.stopAll();
        if(name==='voices'){this.soundEpoch++;this.voices?.stopAll();}
        for(const entry of [...this.activeNodes])if(entry.busName===name)this.stopEntry(entry);
        if(this.previewBusName===name)this.stopTest();
      }
    }
    this.updateMaster();
  }

  playSquadOrder(command,volume=1,detail={}){
    if(!this.voices||this.muted||this.paused||this.levels.voices===0)return false;
    if(this.voices.buffer)return this.voices.play(command,volume,detail);
    const epoch=this.soundEpoch,issuedAt=this.context.currentTime;
    this.voices.load().then(loaded=>{
      if(loaded&&!this.destroyed&&!this.paused&&!this.muted&&this.levels.voices>0&&epoch===this.soundEpoch&&this.context.currentTime-issuedAt<2)
        this.voices.play(command,volume,detail);
    });
    return false;
  }

  /** A short, isolated settings check. It never resumes game time or the game
   * master bus, even though Web Audio itself must run to make the preview heard.
   */
  async testBus(name){
    if(!Object.hasOwn(AUDIO_MIX_KEYS,name)||this.destroyed)return false;
    this.stopTest();const epoch=this.previewEpoch;this.previewPending=epoch;
    if(this.muted||this.volume===0||this.levels[name]===0){this.previewPending=null;return false;}
    const running=await this.unlock({preview:true});
    if(!running||this.destroyed||epoch!==this.previewEpoch){
      if(this.previewPending===epoch)this.previewPending=null;
      if(!this.destroyed&&this.paused&&this.previewPending===null&&!this.previewMaster&&this.context?.state==='running')try{this.context.suspend()?.catch?.(()=>{});}catch{/* The preview was cancelled during unlock. */}
      return false;
    }
    if(name==='voices'&&!this.voices.buffer){
      const loaded=await this.voices.load();
      if(!loaded||this.destroyed||epoch!==this.previewEpoch){if(epoch===this.previewEpoch)this.stopTest();return false;}
    }
    if(this.muted||this.volume===0||this.levels[name]===0){this.stopTest();return false;}
    const ctx=this.context,compressor=ctx.createDynamicsCompressor(),master=ctx.createGain();
    compressor.threshold.value=-18;compressor.knee.value=18;compressor.ratio.value=5;compressor.attack.value=.003;compressor.release.value=.18;
    master.gain.value=this.volume*this.levels[name];compressor.connect(master);master.connect(ctx.destination);
    this.previewPending=null;this.previewMaster=master;this.previewBusName=name;this.previewNodes=[compressor,master];
    const previousBus=this.currentBus;this.currentBus=name;this.previewOutput=compressor;
    try{
      if(name==='weapons'){
        this.previewWeapons=new WeaponAudio(ctx,compressor,{...this.audioOptions,fetcher:null,fallbacks:this.weapons.fallback});
        this.previewWeapons.samples=new Map(this.weapons.samples);
        this.previewWeapons.shot('shot',.65,{sourceId:'settings-preview',isPlayer:true,weapon:'kar98k'});
      }else if(name==='explosions')playSceneCue(this,'explosion',.35,{});
      else if(name==='voices')this.voices.play('hold',1,{}, {output:compressor,preview:true});
      else if(name==='ambience'){
        this.noise({duration:1.6,gain:.12,type:'brown',cutoff:720,attack:.35,release:.4});
        this.noise({duration:1.3,gain:.025,cutoff:2400,attack:.3,release:.35});
      }else{
        this.noise({duration:.035,gain:.08,cutoff:1700,filterType:'bandpass'});
        this.noise({delay:.22,duration:.09,gain:.045,cutoff:3100,filterType:'bandpass',attack:.015});
      }
    }finally{this.previewOutput=null;this.currentBus=previousBus;}
    this.previewTimer=setTimeout(()=>this.stopTest(),name==='explosions'?3400:2200);this.previewTimer.unref?.();
    return true;
  }

  stopEntry(entry){
    if(!entry||!this.activeNodes.has(entry))return;
    entry.source.onended=null;
    try{entry.source.stop();entry.source.disconnect();}catch{/* Already stopped. */}
    for(const node of entry.nodes)try{node.disconnect();}catch{/* Already disconnected. */}
    this.activeNodes.delete(entry);
  }

  stopTest(){
    this.previewEpoch++;this.previewPending=null;clearTimeout(this.previewTimer);this.previewTimer=null;
    this.previewWeapons?.destroy();this.previewWeapons=null;this.voices?.stopPreview();
    for(const entry of [...this.activeNodes])if(entry.preview)this.stopEntry(entry);
    for(const node of this.previewNodes)try{node.disconnect();}catch{/* Already disconnected. */}
    this.previewNodes=[];this.previewMaster=null;this.previewOutput=null;this.previewBusName=null;
    if(this.paused&&!this.destroyed&&this.context?.state==='running')try{this.context.suspend()?.catch?.(()=>{});}catch{/* Browser may already be suspended. */}
  }

  setVolume(value) {
    if (Number.isFinite(value)) this.volume = clamp(value, 0, 1);
    if(this.volume===0)this.stopTransientSounds();
    this.updateMaster();
  }

  setMuted(value) { this.muted = !!value; if (this.muted) this.stopTransientSounds(); this.updateMaster(); }

  setAmbience(name = 'off') {
    const next = ['menu', 'rain', 'snow', 'battle', 'off'].includes(name)||Object.hasOwn(SCENE_BEDS,name) ? name : 'off';
    if (next === this.ambience) return;
    this.ambience = next; this.rebuildAmbience();
  }

  stopAmbience() {
    clearTimeout(this.ambientTimer);this.ambientTimer=null;
    for (const { source, nodes } of this.ambientNodes) {
      try { source.stop(); } catch { /* stopped already */ }
      try { source.disconnect(); } catch { /* disconnected already */ }
      nodes.forEach(node => { try { node.disconnect(); } catch { /* disconnected already */ } });
    }
    this.ambientNodes = [];
  }

  rebuildAmbience() {
    if (!this.context || !this.bus || this.destroyed) return;
    this.stopAmbience();
    if (this.ambience === 'off') return;
    const now = this.context.currentTime;
    const rain = this.ambience === 'rain', preset=SCENE_BEDS[this.ambience];
    const source = this.context.createBufferSource();
    source.buffer = this.noiseBuffers[preset?.noise||(rain ? 'white' : 'brown')]; source.loop = true;
    const filter = this.context.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.value = preset?.cutoff||(rain ? 2100 : this.ambience === 'snow' ? 380 : 550);
    const gain = this.context.createGain();
    const level = preset?.level??(rain ? .035 : this.ambience === 'menu' ? .025 : .065);
    gain.gain.setValueAtTime(.0001, now); gain.gain.linearRampToValueAtTime(level, now + 1.4);
    source.connect(filter); filter.connect(gain); gain.connect(this.mixBuses.ambience||this.bus); source.start();
    this.ambientNodes.push({ source, nodes: [filter, gain] });
    // Very slow wind gusts modulate noise, not a musical drone.
    const gust = this.context.createOscillator(); gust.type = 'sine'; gust.frequency.value = rain ? .11 : .073;
    const depth = this.context.createGain(); depth.gain.value = level * .24;
    gust.connect(depth); depth.connect(gain.gain); gust.start();
    this.ambientNodes.push({ source: gust, nodes: [depth] });
    this.scheduleAmbience();
  }

  scheduleAmbience(){
    clearTimeout(this.ambientTimer);this.ambientTimer=null;
    const preset=SCENE_BEDS[this.ambience];
    if(!preset?.cue||this.paused||this.destroyed)return;
    this.ambientTimer=setTimeout(()=>{this.ambientTimer=null;if(!this.paused&&!this.destroyed)this.sound(preset.cue,.38);this.scheduleAmbience();},preset.period);
    this.ambientTimer.unref?.();
  }

  pause(value) {
    this.stopTest();this.paused = !!value; this.updateMaster();
    if (this.paused){this.stopTransientSounds();clearTimeout(this.ambientTimer);this.ambientTimer=null;}else this.scheduleAmbience();
    if (!this.context || this.destroyed) return;
    // Keep tab-switch handling quiet; a later user gesture can always unlock again.
    try {
      const operation = this.paused ? this.context.suspend() : this.context.resume();
      operation?.catch?.(() => {});
    } catch { /* browser may deny resume until the next user gesture */ }
  }

  stopTransientSounds() {
    this.soundEpoch++;this.stopTest();this.voices?.stopAll();
    this.weapons?.stopAll();
    for (const { source, nodes } of this.activeNodes) {
      source.onended = null;
      try { source.stop(); } catch { /* stopped already */ }
      try { source.disconnect(); } catch { /* disconnected already */ }
      nodes.forEach(node => { try { node.disconnect(); } catch { /* disconnected already */ } });
    }
    this.activeNodes.clear(); this.lastSound.clear();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true; this.stopAmbience();
    this.stopTransientSounds(); this.weapons?.destroy(); this.weapons = null;this.voices?.destroy();this.voices=null;
    for(const bus of Object.values(this.mixBuses))try{bus.disconnect();}catch{/* Already disconnected. */}this.mixBuses={};
    try { this.master?.disconnect(); this.bus?.disconnect(); this.context?.close()?.catch?.(() => {}); } catch { /* already closed */ }
    this.context = null; this.master = null; this.bus = null; this.noiseBuffers = {};
  }
}
