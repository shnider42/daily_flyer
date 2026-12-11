/* HOLLOW REACH — original procedural sound design. No recordings or external assets.
 * Sound only begins after start() is called from an intentional user gesture.
 */
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const finite = (n, fallback = 0) => Number.isFinite(Number(n)) ? Number(n) : fallback;
const rand = (a, b) => a + Math.random() * (b - a);
export const DEFAULT_MIX=Object.freeze({effectsVolume:1,ambienceVolume:.8,musicVolume:.7,suitVolume:1,dynamicRange:'balanced',stereoWidth:1});
export function normalizeMix(value={}){
  const s=value&&typeof value==='object'?value:{};
  const result={};for(const key of ['effectsVolume','ambienceVolume','musicVolume','suitVolume','stereoWidth'])result[key]=s[key]===null?DEFAULT_MIX[key]:clamp(finite(s[key],DEFAULT_MIX[key]),0,1);
  result.dynamicRange=['full','balanced','night'].includes(s.dynamicRange)?s.dynamicRange:'balanced';return result;
}
const ENVIRONMENT={medical:{wet:.55,cutoff:15000},workshop:{wet:.86,cutoff:17000},reactor:{wet:1.05,cutoff:13500},archive:{wet:.69,cutoff:14000},cargo:{wet:1.35,cutoff:18000},transit:{wet:1.3,cutoff:19000},tram:{wet:.6,cutoff:14000},corridor:{wet:1.15,cutoff:19000},relay:{wet:.72,cutoff:15500},observation:{wet:.95,cutoff:18000}};
const SUIT_SOUNDS=new Set(['reload','reload_latch','empty','rotate','pickup','heal','hurt','death','suit_breath']);
const aliases = {
  shoot: 'cutter', fire: 'cutter', plasma: 'cutter', cutterFire: 'cutter',
  shotgun: 'scatter', scatterFire: 'scatter', riveter: 'scatter',
  damage: 'hurt', playerHit: 'hurt', enemyHit: 'hit', limb: 'sever',
  dismember: 'sever', limbSever: 'sever', slow: 'stasis', grab: 'kinesis',
  telekinesis: 'kinesis', release: 'throw', explode: 'explosion',
  ammo: 'pickup', medkit: 'pickup', key: 'pickup', weapon: 'pickup',
  checkpoint: 'terminal', activate: 'terminal', power: 'terminal',
  enemy: 'monster', growl: 'monster', spawn: 'vent',
  dry: 'empty', dryfire: 'empty', win: 'complete', victory: 'complete',
  step: 'footstep', switch: 'rotate', switchWeapon: 'rotate',
  ventWarning: 'vent_warning', ventBreach: 'vent_breach',
  powerRestore: 'power_restore', creatureStep: 'creature_step',
  creatureSearch: 'creature_search', relayUpload: 'relay_upload',
};

/** Acoustic hints are deliberately less precise through bulkheads. Geometry is
 * supplied by the simulation; this module never queries hidden enemy state. */
export function acousticProfile(x = 0, y = 0, player = {}, options = {}) {
  const source = options && typeof options === 'object' ? options : {};
  const local = source.local ?? (!x && !y);
  const dx = local ? 0 : finite(x) - finite(player?.x);
  const dy = local ? 0 : finite(y) - finite(player?.y);
  const distance = Math.hypot(dx, dy);
  const occlusion = local ? 0 : clamp(finite(source.occluded), 0, 1);
  const diffuse = Boolean(source.diffuse);
  const environment=ENVIRONMENT[source.environment]||ENVIRONMENT.corridor;
  const distanceGain = 1 / (1 + Math.max(0, distance - 50) / 510);
  const farFade = clamp(1 - Math.max(0, distance - 1100) / 1500, 0, 1);
  return {
    distance,
    gain: distanceGain * farFade * (1 - occlusion * .64) * clamp(finite(source.intensity, 1), 0, 1.25),
    // A wall carries the low knock and reverberation, not a crisp directional growl.
    pan: clamp(dx / (420 + distance * .16), -.87, .87) * (1 - occlusion * .66) * (diffuse ? .2 : 1) * clamp(finite(source.stereoWidth,1),0,1),
    cutoff: Math.max(520, environment.cutoff - Math.min(distance, 1500) * 6.5) * (1 - occlusion) + Math.max(520, 980 - distance * .22) * occlusion,
    wetScale: environment.wet * (1 + occlusion * .55 + (diffuse ? .35 : 0)),
  };
}

export class Soundscape {
  constructor() {
    this.context = null;
    this.enabled = true;
    this.volume = .65;
    this.failed = false;
    this.paused = false;
    this.player = { x: 0, y: 0 };
    this._tension = 0;
    this._ambientNodes = [];
    this._voices = new Set();
    this._last = Object.create(null);
    this._nextDistant = 9;
    this._nextVent = 18;
    this._nextHeart = 0;
    this._elapsed = 0;
    this._disposed = false;
    this.mix=normalizeMix();this.buses={};this.reverbSends={};this.environment='medical';this._mixTimer=0;this._breathLoad=0;this._nextBreath=0;
    this._dronePans=[];
  }

  async start() {
    if (!this.enabled || this.failed) return false;
    if (this.context) {
      if (this.context.state === 'suspended') {
        try { await this.context.resume(); } catch { return false; }
      }
      return this.context.state === 'running';
    }
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) { this.failed = true; return false; }
    try {
      this._disposed = false;
      this.context = new Context({ latencyHint: 'interactive' });
      const c = this.context;
      this.master = c.createGain();
      this.master.gain.value = this.enabled ? this.volume * .67 : 0;
      this.gate = c.createGain();
      this.gate.gain.value = this.paused ? 0 : 1;
      this.compressor = c.createDynamicsCompressor();
      this.compressor.threshold.value = -15;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = .0025;
      this.compressor.release.value = .18;
      this.compressor.connect(this.gate);
      this.gate.connect(this.master);
      this.master.connect(c.destination);
      this.reverb = c.createConvolver();
      this.reverb.buffer = this._impulse(2.7);
      this.reverbReturn = c.createGain();
      this.reverbReturn.gain.value = .28;
      this.reverb.connect(this.reverbReturn);
      this.reverbReturn.connect(this.compressor);
      for(const bus of ['effects','ambience','music','suit']){
        this.buses[bus]=c.createGain();this.buses[bus].connect(this.compressor);
        this.reverbSends[bus]=c.createGain();this.reverbSends[bus].connect(this.reverb);
      }
      this.configure(this.mix);
      this.noise = this._noiseBuffer(3.8, false);
      this.lowNoise = this._noiseBuffer(4.2, true);
      this._ambient();
      if (c.state === 'suspended') await c.resume();
      return c.state === 'running';
    } catch {
      this.failed = true;
      this.stop();
      return false;
    }
  }

  setVolume(value) {
    this.volume = clamp(finite(value, .65), 0, 1);
    this._applyVolume();
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this._applyVolume();
  }

  configure(value={}){
    if(!value||typeof value!=='object')value={};
    this.mix=normalizeMix({...this.mix,...value});
    if(['full','reduced','off'].includes(value.gore))this.gore=value.gore;
    if(!this.context)return;
    for(const bus of ['effects','ambience','music','suit']){
      this._target(this.buses[bus]?.gain,this.mix[`${bus}Volume`],.06);
      this._target(this.reverbSends[bus]?.gain,this.mix[`${bus}Volume`],.06);
    }
    const profile={full:{threshold:-9,knee:12,ratio:2,attack:.008,release:.2},balanced:{threshold:-15,knee:18,ratio:4,attack:.0025,release:.18},night:{threshold:-25,knee:24,ratio:8,attack:.0015,release:.26}}[this.mix.dynamicRange];
    for(const [key,n]of Object.entries(profile))this._target(this.compressor?.[key],n,.08);
    for(const item of this._dronePans)this._target(item.node.pan,item.base*this.mix.stereoWidth,.08);
    for(const voice of this._voices)this._target(voice.pan?.pan,voice.panBase*this.mix.stereoWidth,.08);
  }

  _applyVolume() {
    if (!this.context || !this.master) return;
    this._target(this.master.gain, this.enabled ? this.volume * .67 : 0, .08);
  }

  _target(parameter, value, duration = .2) {
    if (!this.context || !parameter) return;
    const now = this.context.currentTime;
    parameter.cancelScheduledValues(now);
    parameter.setTargetAtTime(value, now, Math.max(.005, duration));
  }

  _noiseBuffer(seconds, brown) {
    const c = this.context;
    const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
    const data = buffer.getChannelData(0);
    let prior = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      if (brown) { prior = (prior + white * .023) / 1.023; data[i] = prior * 3.8; }
      else data[i] = white;
    }
    return buffer;
  }

  _impulse(seconds) {
    const c = this.context, length = Math.ceil(c.sampleRate * seconds);
    const buffer = c.createBuffer(2, length, c.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let smooth = 0;
      for (let i = 0; i < length; i++) {
        const progress = i / length;
        smooth = smooth * .56 + (Math.random() * 2 - 1) * .44;
        const onset = Math.min(1, i / (c.sampleRate * .025));
        data[i] = smooth * Math.pow(1 - progress, 3.7) * onset;
      }
      // Unequal early reflections suggest a large, hard-surfaced compartment.
      for (const [time, level] of [[.043, .45], [.081, .24], [.139, .16], [.217, .1]]) {
        const i = Math.round((time + channel * .0043) * c.sampleRate);
        if (i < length) data[i] += level * (channel ? -.65 : 1);
      }
    }
    return buffer;
  }

  _ambient() {
    const c = this.context;
    this.ambientGain = c.createGain();
    this.ambientGain.gain.value = .6;
    this.ambientGain.connect(this.buses.ambience);
    this._ambientNodes.push(this.ambientGain);
    this.musicGain=c.createGain();this.musicGain.gain.value=1;this.musicGain.connect(this.buses.music);this._ambientNodes.push(this.musicGain);
    const noise = c.createBufferSource();
    noise.buffer = this.lowNoise; noise.loop = true;
    this.ventFilter = c.createBiquadFilter();
    this.ventFilter.type = 'lowpass'; this.ventFilter.frequency.value = 370;
    this.ventFilter.Q.value = .6;
    const ventGain = c.createGain(); ventGain.gain.value = .075;
    noise.connect(this.ventFilter); this.ventFilter.connect(ventGain);
    ventGain.connect(this.ambientGain); noise.start();
    this._ambientNodes.push(noise, this.ventFilter, ventGain);

    const hiss = c.createBufferSource(); hiss.buffer = this.noise; hiss.loop = true;
    const band = c.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 680; band.Q.value = 1.3;
    const hissGain = c.createGain(); hissGain.gain.value = .009;
    hiss.connect(band); band.connect(hissGain); hissGain.connect(this.ambientGain); hiss.start();
    this._ambientNodes.push(hiss, band, hissGain);

    this.droneGains = [];
    const fundamentals = [31.8, 47.9, 63.55, 94.7];
    for (let i = 0; i < fundamentals.length; i++) {
      const osc = c.createOscillator(); osc.type = 'sine'; osc.frequency.value = fundamentals[i];
      const g = c.createGain(); g.gain.value = [ .029, .009, .005, .001 ][i];
      const pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
      if (pan.pan) {const base=i % 2 ? .32 : -.32;pan.pan.value=base*this.mix.stereoWidth;this._dronePans.push({node:pan,base});}
      osc.connect(g); g.connect(pan); pan.connect(this.musicGain); osc.start();
      const drift = c.createOscillator(); drift.frequency.value = .037 + i * .012;
      const driftGain = c.createGain(); driftGain.gain.value = .18 + i * .07;
      drift.connect(driftGain); driftGain.connect(osc.frequency); drift.start();
      this.droneGains.push(g);
      this._ambientNodes.push(osc, g, pan, drift, driftGain);
    }
    // A bowed-metal layer emerges slowly as danger rises; it is not a combat cue.
    const scrape = c.createBufferSource(); scrape.buffer = this.lowNoise; scrape.loop = true;
    const resonator = c.createBiquadFilter(); resonator.type = 'bandpass'; resonator.frequency.value = 176; resonator.Q.value = 12;
    this.tensionGain = c.createGain(); this.tensionGain.gain.value = .002;
    scrape.connect(resonator); resonator.connect(this.tensionGain);
    this.tensionGain.connect(this.musicGain); this.tensionGain.connect(this.reverbSends.music); scrape.start();
    this._ambientNodes.push(scrape, resonator, this.tensionGain);
  }

  _voice(x, y, gain = 1, wet = .24, lifetime = 2, options = {}) {
    const c = this.context;
    // Finished attack tails are less important than a fresh deliberate action.
    // The cap covers the entire graph, including diffuse station one-shots.
    if(this._voices.size>=40)this._disposeVoice([...this._voices].find(v=>v.bus==='ambience')||this._voices.values().next().value);
    const input = c.createGain(); input.gain.value = gain;
    const bus=this.buses[options.bus]?options.bus:'effects';
    const acoustics = acousticProfile(x, y, this.player, {environment:this.environment,stereoWidth:this.mix.stereoWidth,...options});
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = acoustics.cutoff; filter.Q.value = .55;
    const output = c.createGain(); output.gain.value = acoustics.gain;
    const pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    if (pan.pan) pan.pan.value = acoustics.pan;
    const send = c.createGain(); send.gain.value = wet * acoustics.wetScale;
    input.connect(filter); filter.connect(output); output.connect(pan); pan.connect(this.buses[bus]);
    output.connect(send); send.connect(this.reverbSends[bus]);
    const panBase=acousticProfile(x,y,this.player,{environment:this.environment,...options,stereoWidth:1}).pan;
    const voice = { input, bus, pan, panBase, nodes: [input, filter, output, pan, send], until: c.currentTime + lifetime + 2.8 };
    this._voices.add(voice);
    return voice;
  }

  _envelope(param, start, duration, peak, attack = .004, sustain = .001) {
    param.setValueAtTime(.00001, start);
    param.exponentialRampToValueAtTime(Math.max(.0001, peak), start + Math.min(attack, duration * .3));
    param.exponentialRampToValueAtTime(Math.max(.00001, sustain), start + duration);
  }

  _noise(voice, { delay = 0, duration = .1, gain = .15, freq = 2400, q = .8, type = 'bandpass', low = false, rate = 1, attack = .002 } = {}) {
    const c = this.context, now = c.currentTime + delay;
    const source = c.createBufferSource(); source.buffer = low ? this.lowNoise : this.noise;
    source.playbackRate.value = rate;
    const filter = c.createBiquadFilter(); filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
    const env = c.createGain(); this._envelope(env.gain, now, duration, gain, attack);
    source.connect(filter); filter.connect(env); env.connect(voice.input);
    source.start(now, Math.random() * .4); source.stop(now + duration + .015);
    voice.nodes.push(source, filter, env);
  }

  _tone(voice, { delay = 0, duration = .2, gain = .1, freq = 100, end = freq, type = 'sine', attack = .003, filter = 0 } = {}) {
    const c = this.context, now = c.currentTime + delay;
    const source = c.createOscillator(); source.type = type;
    source.frequency.setValueAtTime(Math.max(10, freq), now);
    if (end !== freq) source.frequency.exponentialRampToValueAtTime(Math.max(10, end), now + duration);
    const env = c.createGain(); this._envelope(env.gain, now, duration, gain, attack);
    source.connect(env);
    if (filter) {
      const low = c.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = filter;
      env.connect(low); low.connect(voice.input); voice.nodes.push(low);
    } else env.connect(voice.input);
    source.start(now); source.stop(now + duration + .02);
    voice.nodes.push(source, env);
  }

  _metal(voice, fundamental = 420, strength = .08, delay = 0, duration = .5) {
    // Non-harmonic partials decay at different rates, avoiding a musical ping.
    for (const [ratio, level, decay] of [[1, 1, 1], [1.481, .56, .73], [2.131, .29, .47], [3.77, .16, .25]]) {
      this._tone(voice, { freq: fundamental * ratio, gain: strength * level, delay,
        duration: duration * decay, end: fundamental * ratio * .986, attack: .001 });
    }
  }

  play(requested, x = 0, y = 0, options = {}) {
    if (!this.enabled || this.paused || !this.context || this.context.state !== 'running' || this._disposed) return;
    const name = aliases[requested] || requested;
    const now = this.context.currentTime;
    const cooldown = { hit: .035, sever: .055, footstep: .15, empty: .19, monster: 1.8, vent: 1, hurt: .13, vent_warning: 1.2, vent_breach: .5, creature_step: .24, creature_search: 3.5, blackout: 1, power_restore: 1, coolant: 1, relay_upload: 1,impact:.065,bodyfall:.09,creature_death:.18,body_crush:.14,suit_breath:.8 }[name] || .025;
    if (now - (this._last[name] ?? -100) < cooldown) return;
    const bus=options.bus||(SUIT_SOUNDS.has(name)?'suit':name==='complete'?'music':['vent','blackout','power_restore'].includes(name)?'ambience':'effects');
    if(this.mix[`${bus}Volume`]===0)return;
    this._last[name] = now;
    const voice = (gain = 1, wet = .24, lifetime = 2) => this._voice(x, y, gain, wet, lifetime, {...options,bus});
    let v;
    switch (name) {
      case 'cutter':
        v = voice(.95, .29);
        this._tone(v, { freq: 142, end: 39, gain: .63, duration: .23 });
        this._noise(v, { freq: 4700, gain: .51, duration: .055, type: 'highpass' });
        this._noise(v, { freq: 1200, gain: .32, duration: .22, low: true });
        this._tone(v, { type: 'sawtooth', freq: 730, end: 94, gain: .1, duration: .12, filter: 1900 });
        this._metal(v, rand(490, 560), .031, .018, .37);
        this._metal(v, 1120, .011, .19, .13);
        break;
      case 'scatter':
        v = voice(1.05, .37);
        this._tone(v, { freq: 102, end: 27, gain: .79, duration: .37 });
        this._noise(v, { freq: 2300, gain: .8, duration: .16, type: 'highpass' });
        this._noise(v, { freq: 510, gain: .59, duration: .44, low: true });
        this._metal(v, 198, .071, .025, .66);
        this._noise(v, { delay: .18, duration: .08, gain: .12, freq: 1750 });
        this._metal(v, 850, .023, .29, .24);
        break;
      case 'hit':
        v = voice(.82, .14);
        this._tone(v, { freq: rand(155, 215), end: 54, gain: .16, duration: .11 });
        this._noise(v, { freq: 870, gain: .2, duration: .085, low: true });
        this._noise(v, { freq: 3000, gain: .11, duration: .03 });
        break;
      case 'impact':{
        const material=options.material||'metal';
        v=voice(.72,material==='rubber'?.08:.32,1.6);
        this._tone(v,{freq:material==='metal'?171:100,end:40,gain:.18,duration:.13});
        this._noise(v,{freq:material==='rubber'?540:material==='flesh'?860:3100,gain:material==='rubber'?.15:.24,duration:material==='flesh'?.12:.046,low:material!=='metal'});
        if(material==='metal'){this._metal(v,rand(420,670),.047,.008,.52);this._metal(v,1280,.013,.08,.19);}
        else if(material==='composite'){for(let i=0;i<3;i++)this._noise(v,{delay:.035+i*.038,freq:900+i*510,gain:.065,duration:.026});}
        break;}
      case 'bodyfall':
        v=voice(.72,.25,1.8);
        this._tone(v,{freq:104,end:29,gain:.37,duration:.28});
        this._noise(v,{freq:410,gain:.23,duration:.24,low:true});
        this._noise(v,{delay:.11,freq:1850,gain:.08,duration:.3,attack:.035});
        this._tone(v,{delay:.17,freq:77,end:34,gain:.11,duration:.17});
        if(options.material!=='rubber')this._metal(v,options.material==='grate'?210:145,.023,.03,.48);
        break;
      case 'creature_death':
        v=voice(.48,.37,2.2);
        this._noise(v,{freq:330,q:3.8,gain:.4,duration:.71,low:true,rate:.6,attack:.035});
        this._noise(v,{delay:.04,freq:1280,q:2.6,gain:.14,duration:.34,attack:.025});
        this._tone(v,{freq:91,end:25,gain:.17,duration:.54,type:'triangle',filter:380});
        break;
      case 'body_crush':
        v=voice(.77,.17,1.8);
        this._tone(v,{freq:113,end:28,gain:.39,duration:.23});
        this._noise(v,{freq:440,gain:.27,duration:.19,low:true});
        if(this.gore!=='off'){
          this._noise(v,{freq:1560,q:1.8,gain:this.gore==='reduced'?.09:.24,duration:.16});
          this._noise(v,{delay:.065,freq:2800,gain:this.gore==='reduced'?.04:.12,duration:.03});
        }
        break;
      case 'crate_break':
        v=voice(.71,.31,2.1);
        this._noise(v,{freq:1630,gain:.38,duration:.14});
        this._tone(v,{freq:132,end:47,gain:.24,duration:.19});
        for(let i=0;i<4;i++){this._noise(v,{delay:.08+i*.07,freq:1100+i*370,gain:.11-i*.02,duration:.032});this._metal(v,310+i*133,.013,.06+i*.08,.14);}
        break;
      case 'sever':
        v = voice(.88, .2);
        this._noise(v, { freq: 1450, gain: this.gore==='off'?.05:this.gore==='reduced'?.14:.32, duration: .18, q: .65 });
        this._noise(v, { freq: 430, gain: .24, duration: .23, low: true });
        this._tone(v, { freq: 185, end: 44, gain: .21, duration: .15 });
        for (let i = 0; i < 3; i++) this._noise(v, { delay: .06 + i * .04, freq: rand(1300, 3100), gain: .07, duration: .018 });
        break;
      case 'stomp':
        v = voice(1, .28);
        this._tone(v, { freq: 92, end: 26, gain: .7, duration: .32 });
        this._noise(v, { freq: 670, gain: .48, duration: .15, low: true });
        this._noise(v, { freq: 2400, gain: .25, duration: .045 });
        this._metal(v, 180, .04, .022, .62);
        break;
      case 'stasis':
        v = voice(.75, .55, 3);
        this._noise(v, { freq: 1050, q: 6, gain: .28, duration: .65, attack: .03, rate: .6 });
        this._tone(v, { freq: 280, end: 38, gain: .21, duration: .75, attack: .02 });
        this._tone(v, { freq: 298, end: 40, gain: .09, duration: .8, attack: .03 });
        this._noise(v, { delay: .21, freq: 3300, gain: .08, duration: .95, attack: .1 });
        break;
      case 'kinesis':
        v = voice(.65, .47);
        this._tone(v, { freq: 44, end: 119, gain: .22, duration: .52, attack: .09 });
        this._tone(v, { freq: 67, end: 174, gain: .09, duration: .42, attack: .04 });
        this._noise(v, { freq: 1220, gain: .13, duration: .4, attack: .06 });
        this._metal(v, 360, .018, .05, .5);
        break;
      case 'throw':
        v = voice(.8, .3);
        this._noise(v, { freq: 760, gain: .36, duration: .22, low: true, attack: .02 });
        this._tone(v, { freq: 130, end: 35, gain: .22, duration: .23 });
        this._metal(v, 290, .022, .01, .21);
        break;
      case 'explosion':
        v = voice(1.05, .57, 4);
        this._tone(v, { freq: 83, end: 22, gain: .83, duration: 1.25 });
        this._noise(v, { freq: 1900, gain: .87, duration: .38 });
        this._noise(v, { freq: 330, gain: .75, duration: 1.85, low: true });
        for (let i = 0; i < 7; i++) this._metal(v, rand(170, 920), rand(.016, .047), rand(.18, .93), rand(.12, .8));
        break;
      case 'reload':
        v = voice(.7, .18, 2);
        this._noise(v, { freq: 2100, gain: .13, duration: .07 });
        this._metal(v, 480, .033, .035, .15);
        this._noise(v, { delay: .28, freq: 880, gain: .17, duration: .13, low: true });
        this._metal(v, 720, .025, .58, .18);
        this._noise(v, { delay: .72, freq: options.weapon===1?850:2600, gain: .13, duration: .1,low:options.weapon===1 });
        // The ready latch is its own simulation event at the actual reload end.
        break;
      case 'reload_latch':
        v=voice(.64,.13,1.2);
        this._noise(v,{freq:2300,gain:.15,duration:.045});
        this._metal(v,options.weapon===1?380:720,.028,.012,.12);
        this._tone(v,{freq:128,end:67,gain:.11,duration:.1});
        break;
      case 'suit_breath':
        v=voice(.42,.035,2.4);
        this._noise(v,{freq:560,q:1.2,gain:.19,duration:.57,attack:.19,low:true,rate:.8});
        this._noise(v,{delay:.62,freq:1060,q:.8,gain:.1,duration:.7,attack:.24,rate:.76});
        break;
      case 'empty':
      case 'rotate':
        v = voice(.65, .15);
        this._noise(v, { freq: 2400, gain: .1, duration: .028 });
        this._metal(v, name === 'rotate' ? 490 : 720, .025, .005, .085);
        if (name === 'rotate') this._noise(v, { delay: .06, freq: 650, gain: .08, duration: .09, low: true });
        break;
      case 'pickup':
        v = voice(.5, .19);
        this._noise(v, { freq: 1500, gain: .1, duration: .065 });
        this._metal(v, 610, .023, .035, .22);
        this._tone(v, { freq: 106, end: 91, gain: .05, duration: .14 });
        break;
      case 'heal':
        v = voice(.7, .2);
        this._metal(v, 770, .025, 0, .12);
        this._noise(v, { delay: .08, freq: 3400, gain: .22, duration: .62, attack: .03 });
        this._noise(v, { delay: .38, freq: 670, gain: .07, duration: .43, low: true });
        break;
      case 'terminal':
        v = voice(.62, .38, 3);
        this._noise(v, { freq: 670, gain: .18, duration: .36, low: true });
        this._tone(v, { freq: 42, end: 68, gain: .17, duration: 1.3, attack: .13 });
        this._tone(v, { delay: .18, freq: 208, gain: .043, duration: 1.15, attack: .09 });
        this._metal(v, 311, .025, .2, .85);
        break;
      case 'door':
        v = voice(.74, .39, 3);
        this._noise(v, { freq: 580, gain: .35, duration: .95, low: true, attack: .07 });
        this._noise(v, { freq: 2200, gain: .11, duration: .76, attack: .1 });
        this._tone(v, { freq: 62, end: 93, gain: .18, duration: .8, attack: .07 });
        this._metal(v, 145, .07, .77, .6);
        break;
      case 'alarm':
        v = voice(.58, .52, 4);
        for (let i = 0; i < 2; i++) {
          this._tone(v, { delay: i * .95, freq: 156, end: 197, gain: .13, duration: .72, type: 'triangle', filter: 550, attack: .14 });
          this._tone(v, { delay: i * .95, freq: 167, end: 203, gain: .06, duration: .74, attack: .16 });
        }
        break;
      case 'vent':
        v = voice(.52, .66, 3);
        this._metal(v, rand(140, 230), .1, 0, .8);
        this._noise(v, { delay: .08, freq: 630, gain: .27, duration: .65, low: true, attack: .02 });
        this._metal(v, 430, .04, .23, .31);
        break;
      case 'vent_warning':
        // A stressed cover, then increasingly short pauses. Emergence is a
        // separate simulation event so pausing cannot advance the encounter.
        v = voice(.68, .68, 3.4);
        this._noise(v, { freq: 280, q: 2.6, gain: .3, duration: 2.35, low: true, attack: .3, rate: .7 });
        for (const [i, delay] of [0, .66, 1.2, 1.62, 1.92].entries()) {
          this._metal(v, 126 + i * 9, .027 + i * .007, delay, .48);
          this._noise(v, { delay: delay + .025, freq: 760 + i * 90, gain: .045 + i * .012, duration: .16, q: 2.2 });
        }
        this._noise(v, { delay: 1.8, freq: 425, q: 4, gain: .16, duration: .58, low: true, attack: .14 });
        break;
      case 'vent_breach':
        v = voice(.88, .58, 3.3);
        this._tone(v, { freq: 108, end: 31, gain: .42, duration: .46 });
        this._noise(v, { freq: 1730, gain: .48, duration: .18 });
        this._noise(v, { freq: 365, gain: .4, duration: .78, low: true, attack: .035 });
        this._metal(v, 173, .075, .025, .95);
        this._metal(v, 341, .035, .21, .37);
        this._metal(v, 229, .025, .47, .51);
        this._noise(v, { delay: .22, freq: 690, q: 3.7, gain: .19, duration: .86, low: true, attack: .14, rate: .7 });
        break;
      case 'creature_step':
        v = voice(.34, .38, 1.4);
        this._tone(v, { freq: rand(67, 93), end: 31, gain: .13, duration: .16 });
        this._noise(v, { freq: 510, gain: .15, duration: .12, low: true, attack: .015 });
        this._noise(v, { delay: .05, freq: 1750, gain: .042, duration: .19, attack: .04 });
        this._metal(v, rand(155, 210), .009, .06, .23);
        break;
      case 'creature_search':
        // Dry scraping and a strained breath suggest movement, not a locator ping.
        v = voice(.36, .63, 3);
        this._noise(v, { freq: 320, q: 3.4, gain: .37, duration: 1.3, low: true, attack: .24, rate: .65 });
        this._noise(v, { delay: .26, freq: 1180, q: 3.6, gain: .095, duration: .7, attack: .17, rate: .7 });
        this._metal(v, 210, .016, .54, .32);
        break;
      case 'blackout':
        v = voice(.67, .5, 3.8);
        this._noise(v, { freq: 3100, gain: .22, duration: .07 });
        this._metal(v, 192, .052, .016, .47);
        this._tone(v, { freq: 92, end: 20, gain: .3, duration: 1.75, type: 'triangle', filter: 330, attack: .045 });
        this._noise(v, { delay: .1, freq: 410, gain: .27, duration: 1.6, low: true, attack: .08 });
        break;
      case 'power_restore':
        v = voice(.65, .51, 4.3);
        for (const delay of [0, .31, .83]) {
          this._metal(v, 136, .042, delay, .25);
          this._noise(v, { delay, freq: 1860, gain: .095, duration: .06 });
        }
        this._tone(v, { delay: .23, freq: 25, end: 61, gain: .26, duration: 2.3, type: 'triangle', filter: 250, attack: .55 });
        this._noise(v, { delay: .48, freq: 470, gain: .25, duration: 2.25, low: true, attack: .7 });
        break;
      case 'coolant':
        v = voice(.58, .44, 4.5);
        this._metal(v, 218, .035, 0, .5);
        this._tone(v, { delay: .08, freq: 38, end: 75, gain: .19, duration: 2.6, attack: .75 });
        this._noise(v, { delay: .19, freq: 1550, gain: .27, duration: 2.4, attack: .55 });
        this._noise(v, { delay: .22, freq: 290, gain: .36, duration: 2.6, low: true, attack: .65 });
        this._metal(v, 144, .029, 2.2, .8);
        break;
      case 'relay_upload':
        v = voice(.52, .35, 4.4);
        this._noise(v, { freq: 1140, q: 3, gain: .16, duration: 1.35, attack: .16 });
        this._noise(v, { delay: .5, freq: 2470, q: 2.5, gain: .1, duration: .7, attack: .15 });
        this._metal(v, 274, .03, 1.2, .85);
        this._tone(v, { delay: 1.25, freq: 98, end: 91, gain: .12, duration: 1.75, attack: .34 });
        this._tone(v, { delay: 1.38, freq: 146, end: 138, gain: .037, duration: 1.4, attack: .4 });
        break;
      case 'monster':
        v = voice(.57, .5, 3);
        this._noise(v, { freq: 380, q: 4.2, gain: .62, duration: .81, low: true, rate: .65, attack: .08 });
        this._noise(v, { delay: .05, freq: 1450, q: 5, gain: .2, duration: .63, rate: .7, attack: .11 });
        this._tone(v, { freq: 78, end: 34, gain: .12, duration: .65, type: 'triangle', filter: 400, attack: .09 });
        break;
      case 'hurt':
        v = voice(.72, .13);
        this._tone(v, { freq: 99, end: 30, gain: .47, duration: .27 });
        this._noise(v, { freq: 410, q: 2.5, gain: .29, duration: .28, low: true });
        this._noise(v, { freq: 1800, gain: .14, duration: .1 });
        break;
      case 'death':
        v = voice(.67, .65, 5);
        this._tone(v, { freq: 96, end: 22, gain: .46, duration: 2.8, attack: .035 });
        this._noise(v, { freq: 350, gain: .49, duration: 2.3, low: true, attack: .05 });
        this._metal(v, 119, .05, .06, 1.5);
        break;
      case 'complete':
        v = voice(.6, .65, 7);
        for (const [i, frequency] of [65.4, 97.9, 130.8, 155.6].entries()) {
          this._tone(v, { delay: i * .23, freq: frequency, gain: .09 / (1 + i * .4), duration: 4.5, attack: 1.1 });
        }
        this._noise(v, { freq: 470, gain: .13, duration: 3.5, low: true, attack: .7 });
        break;
      case 'footstep':
        v = voice(.29, options.material==='rubber'?.1:.24);
        this._tone(v, { freq: rand(82, 119), end: 39, gain: .13, duration: .09 });
        this._noise(v, { freq: options.material==='rubber'?570:1600, gain: .1, duration: .05,low:options.material==='rubber' });
        if(options.material!=='rubber')this._metal(v, options.material==='grate'?rand(380,520):rand(200,330), options.material==='grate'?.019:.012, .01, options.material==='grate'?.23:.15);
        this._noise(v,{delay:.047,freq:720,gain:.026,duration:.08,low:true});
        break;
      default: break;
    }
  }

  update(dt, { danger = 0, health = 1, power = false, blackout = false, paused = false, player = null, environment = null } = {}) {
    const step = clamp(finite(dt), 0, .25);
    if (player) this.player = player;
    if(ENVIRONMENT[environment])this.environment=environment;
    if (Boolean(paused) !== this.paused) {
      this.paused = Boolean(paused);
      if (this.gate) this._target(this.gate.gain, this.paused ? 0 : 1, .085);
    }
    if (!this.context || this._disposed) return;
    const now = this.context.currentTime;
    for (const voice of this._voices) {
      if (now >= voice.until) this._disposeVoice(voice);
    }
    if (this.paused || !this.enabled || this.context.state !== 'running') return;
    this._elapsed += step;
    const target = clamp(finite(danger), 0, 1);
    const tau = target > this._tension ? 5.2 : 11;
    this._tension += (target - this._tension) * (1 - Math.exp(-step / tau));
    const t = this._tension;
    // Schedule the slowly changing bed at 20Hz rather than cancelling and
    // rebuilding AudioParam ramps for every rendered frame.
    this._mixTimer+=step;
    if(this._mixTimer>=.05){
      this._mixTimer%=.05;this._target(this.tensionGain?.gain, .002 + t * .105, .7);
      if (this.droneGains.length) {
        this._target(this.droneGains[1].gain, .009 + t * .016, .8);
        this._target(this.droneGains[2].gain, .005 + t * .019, .8);
        this._target(this.droneGains[3].gain, .001 + t * .011, .8);
      }
    }
    const powered = Boolean(power) && !blackout;
    if (this._power !== powered || this._blackout !== Boolean(blackout)) {
      this._power = powered; this._blackout = Boolean(blackout);
      this._target(this.ventFilter.frequency, blackout ? 175 : powered ? 600 : 370, blackout ? .28 : 1.6);
      this._target(this.ambientGain.gain, blackout ? .31 : .6, blackout ? .22 : 1.3);
    }
    const hpRaw = finite(health, 1);
    const hp = hpRaw > 1 ? hpRaw / Math.max(1, finite(player?.maxHp, 100)) : hpRaw;
    if (hp > 0 && hp < .36 && this._elapsed > this._nextHeart && this._voices.size < 40) {
      const strength = .08 + (.36 - hp) * .23;
      const voice = this._voice(0, 0, .7, .06,2,{bus:'suit'});
      this._tone(voice, { freq: 60, end: 31, gain: strength, duration: .15 });
      this._tone(voice, { delay: .16, freq: 53, end: 29, gain: strength * .58, duration: .13 });
      this._nextHeart = this._elapsed + .64 + clamp(hp, 0, .36) * 1.2;
    }
    const stamina=clamp(finite(this.player?.stamina,100)/Math.max(1,finite(this.player?.maxStamina,100)),0,1);
    const exertion=clamp((1-stamina)*1.25+(hp<.4?.2:0),0,1);
    this._breathLoad+=(exertion-this._breathLoad)*(1-Math.exp(-step/(exertion>this._breathLoad?1.6:4.5)));
    if(this._breathLoad>.24&&this._elapsed>=this._nextBreath&&this._voices.size<36){this.play('suit_breath',0,0,{local:true,intensity:this._breathLoad,bus:'suit'});this._nextBreath=this._elapsed+2.4-this._breathLoad*.7;}
    if (this._elapsed >= this._nextDistant && this._voices.size < 35) {
      const voice = this._voice(finite(this.player?.x) + rand(-800, 800), finite(this.player?.y) + rand(-300, 300), .13, .8, 4, { occluded: true, diffuse: true,bus:'ambience' });
      this._metal(voice, rand(75, 195), rand(.035, .11), 0, rand(.8, 1.7));
      this._noise(voice, { freq: 500, gain: .11, duration: .22, low: true });
      this._nextDistant = this._elapsed + rand(8, 19);
    }
    if (this._elapsed >= this._nextVent && this._voices.size < 35) {
      const voice = this._voice(finite(this.player?.x) + rand(-700, 700), finite(this.player?.y) - 500, .13, .7, 4, { occluded: true, diffuse: true,bus:'ambience' });
      this._noise(voice, { freq: 1380, q: 2.3, gain: .18, duration: 1.8, attack: .32 });
      this._noise(voice, { delay: .2, freq: 320, gain: .19, duration: 2.2, low: true, attack: .4 });
      this._nextVent = this._elapsed + rand(18, 34);
    }
  }

  _disposeVoice(voice) {
    for (const node of voice.nodes) {
      try { node.stop?.(); } catch { /* One-shot source may already have ended. */ }
      try { node.disconnect(); } catch { /* Disconnected during teardown. */ }
    }
    this._voices.delete(voice);
  }

  stop() {
    this._disposed = true;
    for (const voice of this._voices) this._disposeVoice(voice);
    for (const node of this._ambientNodes) {
      try { node.stop?.(); } catch { /* Already stopped. */ }
      try { node.disconnect(); } catch { /* Already disconnected. */ }
    }
    this._ambientNodes.length = 0;
    this._dronePans=[];
    for(const node of [...Object.values(this.buses),...Object.values(this.reverbSends)]){try{node.disconnect();}catch{}}
    this.buses={};this.reverbSends={};
    for (const node of [this.reverb, this.reverbReturn, this.compressor, this.gate, this.master]) {
      try { node?.disconnect(); } catch { /* Context teardown. */ }
    }
    const old = this.context;
    this.context = null;
    this.noise = null;
    this.lowNoise = null;
    this.master = null;
    this.gate = null;
    if (old && old.state !== 'closed') old.close().catch(() => {});
    this._last = Object.create(null);
  }
}
