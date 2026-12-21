// Procedural Foley plus one bundled scream. Audio starts on a gesture.
import {wilhelm} from './wilhelm.js';
import {crosswind,road} from './physics.js';
const clamp = x => Math.max(0, Math.min(1, x));
const between = (lo, hi) => lo + (hi - lo) * Math.random();
const tau = 2 * Math.PI;
// First location and repeat distance in metres. These follow the scenery
// survey so a cue happens as its object comes into view at any ride speed.
const landmarks = {
  dam:[62,96], bazaar:[31,117], glow:[119,211], orchard:[38,113], storm:[49,89]
};

// The lightweight scenery has a shorter draw distance and its own spacing.
// Alternate sides at visible spill outlets, gates and passing turbines.
const canvasLandmarks={...landmarks,dam:[40,80],bazaar:[40,140],storm:[12,96]};

// Pre-color the noise for each surface. Two cascaded one-poles on either
// side of the pass band avoid a white-noise tail on small speakers.
function texture(ctx, seconds, low, high, wheels = false) {
  const rate = 24000;
  const buf = ctx.createBuffer(1, Math.ceil(rate * seconds), rate);
  const data = buf.getChannelData(0);
  const a = 1 - Math.exp(-tau * low / rate);
  const b = 1 - Math.exp(-tau * high / rate);
  let lp = 0, lp2 = 0, hp = 0, hp2 = 0, power = 0;
  for (let i = 0; i < data.length; ++i) {
    const t = i / rate;
    lp += b * (2 * Math.random() - 1 - lp);
    lp2 += b * (lp - lp2);
    hp += a * (lp2 - hp);
    hp2 += a * (lp2 - hp - hp2);
    // Slightly mismatched wheel diameters make the two pulses phase in
    // and out as the board rolls. The reference speed is about 18 m/s.
    const pulse = wheels ? 1 + .17 * Math.sin(tau * 80 * t) + .12 * Math.sin(tau * 78 * t) : 1;
    data[i] = (lp2 - hp - hp2) * pulse * Math.min(1, i / 48, (data.length - i) / 48);
    power += data[i] * data[i];
  }
  const gain = .19 * Math.sqrt(data.length / power);
  for (let i = 0; i < data.length; ++i) data[i] *= gain;
  return buf;
}

// Gains are smoothed at audio rate even if a frame stalls.
function set(param, value, t, decay = .045) {
  param.setTargetAtTime(value, t, decay);
}
function loop(ctx, out, source, pan = 0) {
  const amp = ctx.createGain();
  amp.gain.value = 0;
  const node = source ? ctx.createBufferSource() : ctx.createOscillator();
  if (source) {
    node.buffer = source;
    node.loop = true;
  }
  node.connect(amp);
  const panner = ctx.createStereoPanner && pan ? ctx.createStereoPanner() : null;
  if (panner) {
    panner.pan.value = pan;
    amp.connect(panner);
    panner.connect(out);
  } else amp.connect(out);
  node.start();
  const pitch = node.playbackRate || node.frequency;
  return (t, gain, rate, side) => {
    set(amp.gain, gain, t, .03);
    set(pitch, rate, t, .027);
    if (panner && side !== undefined) set(panner.pan, side, t, .09);
  };
}

// One reusable voice tracks the nearest vehicle. The uneven pulses and
// harmonic engine orders repeat exactly at the loop boundary.
function motor(ctx,out,body,grit) {
  const buf=ctx.createBuffer(1,12000,12000), data=buf.getChannelData(0);
  for(let i=0;i<data.length;i++){
    const t=tau*i/data.length;
    const phase=39*t+.16*Math.sin(4*t)+.06*Math.sin(2*t);
    data[i]=(.11*Math.sin(phase)+.29*Math.sin(phase*2)+.13*Math.sin(phase*4)+
      .069*Math.sin(phase*6+.4)+.032*Math.sin(phase*11))*(.95+.05*Math.cos(3*t));
  }
  const pan=ctx.createStereoPanner?.();
  if(pan)pan.connect(out);
  const engine=loop(ctx,pan||out,buf), tires=loop(ctx,pan||out,grit), air=loop(ctx,pan||out,body);
  return (t,gain,pitch=1,side=0,speed=0)=>{
    if(pan)set(pan.pan,side,t,.033);
    engine(t,gain*.39,pitch);
    tires(t,gain*(.12+.24*speed),pitch*.77);
    air(t,gain*(.24+.48*speed),pitch*1.03);
  };
}

export class RideSound {
  constructor() {
    this.wind = .65;
    this.wheelsVolume = .8;
    this.effects = .8;
    this.active = false;
    this.lastS = -1;
  }
  levels(settings) {
    if (!settings) return;
    for (const key of ['wind', 'wheelsVolume', 'effects']) {
      if (Number.isFinite(settings[key])) this[key] = clamp(settings[key]);
    }
  }
  unlock(settings) {
    this.levels(settings);
    clearTimeout(this.sleep);
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const c = this.ctx = new Audio({latencyHint: 'interactive'});
        // Start immediately during the gesture for iOS Safari.
        const prime = c.createBufferSource();
        prime.buffer = c.createBuffer(1, 1, c.sampleRate);
        prime.connect(c.destination);
        prime.start();
        this.build(c);
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      this.active = true;
      this.nextMix = 0;
      this.nextAmbient = this.ctx.currentTime + 1.7;
      this.lastS = -1;
    } catch {
      // Playback may be unavailable in a webview. Keep the ride playable.
      this.active = false;
      this.ctx?.close().catch(() => {});
      this.ctx = this.bus = this.master = null;
    }
  }
  build(c) {
    const master = this.master = c.createDynamicsCompressor();
    master.threshold.value = -11;
    master.knee.value = 9;
    master.ratio.value = 4;
    master.attack.value = .003;
    master.release.value = .18;
    // A horn, blast, four wheels and the rest of the pack can all hit on
    // the same tick. Leave quiet details intact and round off the peaks
    // that slip through the compressor during its first few milliseconds.
    const guard=c.createGain(), ceiling=c.createWaveShaper();
    const curve=new Float32Array(2049);
    for(let i=0;i<curve.length;i++){
      const x=(i-1024)/512;
      curve[i]=Math.abs(x)<.71?x:Math.sign(x)*(.71+.24*Math.tanh((Math.abs(x)-.71)/.24));
    }
    guard.gain.value=.5;
    ceiling.curve=curve;
    master.connect(guard);guard.connect(ceiling);ceiling.connect(c.destination);
    const bus = this.bus = c.createGain();
    bus.gain.value = 0;
    bus.connect(master);
    this.body = texture(c, 2.83, 48, 330, true);
    this.grit = texture(c, 1.71, 520, 2100);
    this.hiss = texture(c, 2.32, 1700, 5400);
    this.air = loop(c, bus, texture(c, 3.61, 34, 205), -.16);
    this.rush = loop(c, bus, texture(c, 2.91, 260, 1800), .22);
    this.roll = loop(c, bus, this.body, -.09);
    this.road = loop(c, bus, this.grit, .09);
    this.leftPack = loop(c,bus,this.grit,-.81);
    this.rightPack = loop(c,bus,this.body,.81);
    this.bearing = loop(c, bus, null);
    this.scrub = loop(c, bus, this.hiss);
    this.squeal = loop(c, bus, null);
    this.bed = loop(c, bus, texture(c, 3.16, 145, 1250), -.35);
    this.fx = c.createGain();
    this.fx.connect(bus);
    this.fx.gain.value = this.effects;
    this.call = wilhelm(c);
    this.engine = this.tails = this.voice = this.places = null;
    this.carAudible = false;
    this.horns = new WeakSet();
    this.gearHits = new WeakMap();
    this.splashes = new WeakSet();
    this.impacts = new WeakSet();
  }
  silence() {
    this.active = false;
    if (!this.bus) return;
    set(this.bus.gain, 0, this.ctx.currentTime, .018);
    this.bed(this.ctx.currentTime,0,1,-.35);
    this.engine?.(this.ctx.currentTime,0);
    // A quick restart must not resurrect a delayed horn, scream or blast.
    if(this.tails)set(this.tails.gain,0,this.ctx.currentTime,.012);
    this.tails=this.voice=this.places=null;
    clearTimeout(this.sleep);
    // Release mobile audio resources after the final chime or pause fade.
    this.sleep = setTimeout(() => {
      if (!this.active && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    }, 1400);
  }
  // A short pitched or textured voice with a defined lifetime. Schedules
  // subsequent impacts in audio time, independent of frame rate.
  hit(out, buffer, delay, length, gain, from, to, attack = .003) {
    if (gain <= .0001) return;
    const c = this.ctx;
    const now = c.currentTime + delay;
    const src = buffer ? c.createBufferSource() : c.createOscillator();
    if (buffer) src.buffer = buffer;
    const p = buffer ? src.playbackRate : src.frequency;
    p.setValueAtTime(from, now);
    p.exponentialRampToValueAtTime(to, now + length * .78);
    const amp = c.createGain();
    amp.gain.setValueAtTime(0, now);
    amp.gain.linearRampToValueAtTime(gain, now + attack);
    amp.gain.exponentialRampToValueAtTime(.00001, now + length);
    src.connect(amp);
    amp.connect(out);
    if (buffer) src.start(now, between(0, .82));
    else src.start(now);
    src.stop(now + length + .003);
  }
  knock(delay, level, pitch = 1, out=this.bus) {
    this.hit(out, this.grit, delay, .074, .37 * level, pitch, .44 * pitch);
    this.hit(out, this.body, delay, .15, .52 * level, pitch * 1.6, pitch * .64);
    this.hit(out, null, delay, .116, .074 * level, 208 * pitch, 107 * pitch);
  }
  // Route an entire impact, including its delayed gear sounds, to the
  // point of contact. Works in mono when stereo panning isn't available.
  at(gain=1,side=0,submix=null){
    const c=this.ctx;
    if(!this.tails){
      this.tails=c.createGain();
      this.tails.connect(this.fx);
    }
    let out=submix||this.tails;
    if(side&&c.createStereoPanner){
      const p=c.createStereoPanner();
      p.pan.value=side;
      p.connect(out);out=p;
    }
    if(gain===1)return out;
    const g=c.createGain();
    g.gain.value=gain;
    g.connect(out);
    return g;
  }
  traffic(t,state){
    const speed=state.crashed?0:state.v;
    let best=72*72, car;
    if(!state.crashed||!state.impact?.events?.eject){
      for(const other of state.cars||[]){
        const dx=other.x-state.x,dz=other.s-state.s,d=dx*dx+dz*dz;
        if(d<best){best=d;car=other}
      }
    }
    this.carClose=!!car&&best<30*30;
    if(!car||!this.effects){
      if(this.carAudible)this.engine(t,0);
      this.carAudible=false;
      return;
    }
    const dx=car.x-state.x,dz=car.s-state.s,closing=car.v+speed;
    const pan=dx/Math.sqrt(dx*dx+1.8+.055*dz*dz);
    const approach=dz/Math.sqrt(best+3);
    const doppler=343/(343-closing*approach);
    const pitch=(car.type==='pickup'?.71:car.type==='hatch'?1.2:1)*(.74+car.v*.034)*doppler;
    this.engine??=motor(this.ctx,this.fx,this.body,this.grit);
    this.engine(t,1/(1+best/110),pitch,pan,clamp(closing/42));
    this.carAudible=true;
    // Horn only on a conflict. Commit once per car, even after a pause.
    if(state.crashed||car.brake>.1||dz<3||dz>Math.max(10,closing*.79)||
       Math.abs(dx)>car.width/2+1||this.horns.has(car))return;
    this.horns.add(car);
    const out=this.at(.47+.53*clamp(1-dz/38),pan);
    const root=(car.type==='pickup'?305:car.type==='hatch'?413:358)*doppler;
    for(const f of [root,root*1.206]){
      this.hit(out,null,0,.54,.074,f,f*.98,.019);
      this.hit(out,null,.006,.42,.041,f*2,f*1.96,.018);
      this.hit(out,null,.009,.34,.019,f*3,f*2.95,.02);
    }
  }
  scream(out,player){
    const c=this.ctx, t=c.currentTime;
    if(this.voice&&t<this.voice.until){
      if(!player)return;
      const g=this.voice.amp.gain;
      g.cancelScheduledValues(t);set(g,0,t,.017);
    }
    const src=c.createBufferSource(),amp=c.createGain();
    src.buffer=this.call;
    const start=t+.145;
    // Let the first syllable clear the hit, then recede over the drop.
    src.playbackRate.setValueAtTime(1,start);
    src.playbackRate.exponentialRampToValueAtTime(.79,start+1.34);
    amp.gain.setValueAtTime(0,start);
    amp.gain.linearRampToValueAtTime(.89,start+.019);
    amp.gain.setValueAtTime(.89,start+.25);
    amp.gain.exponentialRampToValueAtTime(.15,start+1.08);
    src.connect(amp);amp.connect(out);
    src.start(start);
    this.voice={amp,until:start+1.4};
  }
  wreck(out,events,player=false) {
    if(!events)return;
    if(events.blast){
      this.hit(out,this.hiss,0,.34,1.17,1.38,.27);
      this.hit(out,this.body,.004,1.62,2.2,1.86,.25);
      this.hit(out,this.grit,.018,1.03,1.16,1.5,.25);
      this.hit(out,null,.014,.92,.41,153,23,.007);
      this.hit(out,this.body,.18,2.2,1.04,.72,.16,.029);
      for(let i=0;i<6;i++)this.knock(.23+.091*i,between(.14,.34),between(.87,2.73),out);
    }
    for(const key of ['wheelFL','wheelFR','wheelRL','wheelRR']){
      if(!events[key])continue;
      const t=between(.03,.142),f=between(603,1090);
      this.knock(t,.64,2.42,out);
      this.hit(out,null,t,.21,.054,f*2,f*1.63);
    }
    if(events.helmet){
      this.hit(out,this.grit,.047,.14,.88,1.75,.73);
      this.hit(out,null,.056,.35,.091,298,217);
    }
    for(const key of ['shoeL','shoeR'])if(events[key]){
      this.hit(out,this.hiss,key==='shoeL'?.151:.232,.35,.41,.49,1.09,.038);
    }
    if(events.eject)this.scream(out,player);
  }
  // Contacts come from the solver. A board can keep rattling after the
  // rider has stopped, or bounce away before the first body strike.
  tumble(fall){
    if(!this.active||!this.bus||!this.effects)return;
    const t=this.ctx.currentTime;
    if(fall.bodyStrike>.07&&!(t<this.nextBody)){
      const n=fall.bodyStrike;
      this.nextBody=t+.077;
      this.hit(this.fx,this.body,0,.18+.27*n,n*1.23,1.18,.41);
      this.hit(this.fx,null,.006,.2+.18*n,.23*n,127,36);
      this.hit(this.fx,this.grit,0,.14,.43*n,1.13,.42);
    }
    if(fall.boardStrike>.055&&!fall.events?.blast&&!(t<this.nextBoard)){
      this.nextBoard=t+.042;
      this.knock(0,this.effects*fall.boardStrike*1.4,between(1.32,1.9));
    }
    if(fall.splashAt!=null&&!this.splashes.has(fall)){
      this.splashes.add(fall);
      const out=this.at();
      this.hit(out,this.body,0,.87,1.53,1.3,.46);
      this.hit(out,this.grit,.01,.84,.94,1.6,.48,.057);
      this.hit(out,this.hiss,.07,1.47,.64,1.16,.65,.18);
    }
    for(const key in fall.gear){
      const part=fall.gear[key];
      if(!(part.strike>.08)||t<this.gearHits.get(part))continue;
      this.gearHits.set(part,t+.094);
      const hip=fall.points.hip,dx=part.p.x-hip.x;
      const volume=part.strike/(1+.02*part.p.distanceToSquared(hip));
      if(volume<.043)continue;
      const out=this.at(volume,dx/Math.sqrt(4+dx*dx));
      if(key==='helmet'){
        this.knock(0,1.24,.96,out);
        this.hit(out,null,.003,.28,.14,274,198);
      }else if(key.startsWith('wheel'))this.knock(0,.92,2.6,out);
      else this.hit(out,this.grit,0,.19,.74,.78,.43);
    }
    if(fall.scrape>.1&&!(t<this.nextScuff)){
      this.nextScuff=t+.093;
      this.hit(this.fx,this.grit,0,.29,.46*fall.scrape,between(.6,.97),.41,.027);
    }
  }
  cue(name,force=1,kind='rail',events) {
    if (!this.master) return;
    const fx = this.effects;
    switch (name) {
      case 'start':
        this.placeId=null;
        this.knock(0, fx, 1.09);
        this.knock(.091, fx * .72, .89);
        break;
      case 'tick':
        this.hit(this.master, this.grit, 0, .055, .22 * fx, 1.75, .8);
        break;
      case 'bump':
        this.knock(0,fx*.55,1.26);
        this.hit(this.fx,this.body,.023,.18,.49,1.37,.49);
        break;
      case 'crash':
        if(!fx)return;
        if(kind==='bail'){
          // A shoe scuffs the deck on takeoff. The solver supplies the
          // body thump on landing and all subsequent gear bounces.
          this.hit(this.fx,this.grit,0,.12,.33,1.44,.81);
          this.knock(.013,fx*(.44+.46*force),1.54);
          this.hit(this.fx,this.hiss,.028,.54,.26+.34*force,.44,1.2,.07);
          this.wreck(this.at(),events,true);
          break;
        }
        this.hit(this.fx,this.hiss,0,.38,.52*force,1.4,.19,.007);
        this.hit(this.fx,this.body,.014,.51,1.27*force,1.25,.36);
        this.hit(this.fx,null,.017,.39,.26*force,128,34);
        this.knock(.008,fx*force,1.11);
        if(kind==='car'){
          this.hit(this.fx,this.body,.02,.67,1.15*force,2.5,.46);
          for(const f of [106,269,575,881,1104])
            this.hit(this.fx,null,.035,.67,.083*force,f,f*.63);
          for(let i=0;i<5;i++)
            this.hit(this.fx,this.hiss,.07+i*.065,.12,.41*force,between(1.14,1.91),.68);
        }else if(kind!=='rider'){
          // Short inharmonic rail ring, distinct from a soft collision.
          for(const f of [212,478,801,1379]){
            this.hit(this.fx,null,.005,.23+force*.38,.055*force,f,f*.88);
          }
        }
        this.wreck(this.at(),events,true);
        break;
      case 'recover':
        this.knock(0, .62 * fx);
        this.knock(.126, .4 * fx, 1.4);
        break;
      case 'finish':
      case 'split': {
        const notes = name === 'finish' ? [523.25, 659.26, 784, 1046.5] : [659.26, 784];
        notes.forEach((n, i) => {
          this.hit(this.master, null, .093 * i, .64, fx * .084, n, n, .006);
          this.hit(this.master, null, .093 * i, .24, fx * .018, n * 2.01, n * 2);
        });
        break;
      }
    }
  }
  // Long, slowly changing calls beyond the glass. The distant reflection
  // has a shorter, darker top end than the direct sound.
  whale(out,side,index){
    const c=this.ctx, f=[168,133,209,152][index%4];
    const upper=index%3===0?1.36:1.76;
    const reflect=this.at(.36,-side*.61,this.places);
    for(const [voice,gain,harmonic,delay] of [
      [out,.046,1,0],[out,.016,2.006,.02],[out,.007,3.04,.04],[reflect,.046,1,.46]
    ]){
      const src=c.createOscillator(),amp=c.createGain(),t=c.currentTime+delay;
      const pitch=f*harmonic;
      src.frequency.setValueAtTime(pitch*.74,t);
      src.frequency.exponentialRampToValueAtTime(pitch,t+.36);
      src.frequency.exponentialRampToValueAtTime(pitch*upper,t+1.19);
      src.frequency.exponentialRampToValueAtTime(pitch*upper*.89,t+1.67);
      src.frequency.exponentialRampToValueAtTime(pitch*.8,t+2.63);
      amp.gain.setValueAtTime(0,t);
      amp.gain.linearRampToValueAtTime(gain,t+.47);
      amp.gain.linearRampToValueAtTime(gain*.63,t+1.37);
      amp.gain.exponentialRampToValueAtTime(.0001,t+2.63);
      src.connect(amp);amp.connect(voice);src.start(t);src.stop(t+2.67);
    }
  }
  surroundings(t,state,course,speed,lite){
    const {s,v,crashed}=state, id=course.id;
    if(this.placeId!==id){
      this.placeId=id;
      this.lastStation=-1;
      this.lastGust=null;
    }
    const [base,every]=(lite?canvasLandmarks:landmarks)[id];
    const nearest=Math.max(0,Math.round((s-base)/every));
    const distance=base+nearest*every-s;
    const side=nearest%2?1:-1;
    const pass=1/(1+(distance/21)**2);
    const pan=side*.85*Math.sqrt(pass);
    const force=id==='storm'?crosswind(course,s)/2.4:0;
    const shelter=1-.58*state.tuck;
    // Keep horns and the instant of a fall clear, even partway through a
    // long sound. The whole scene shares the existing pause/mute fade.
    const focus=crashed?.08:this.carClose?.24:1;
    const volume=this.effects*focus;
    if(!this.places){
      this.places=this.ctx.createGain();
      this.places.connect(this.at());
    }
    set(this.places.gain,focus,t,.036);
    switch(id){
      case 'dam':{
        const drop=clamp(road(course,s).grade);
        this.bed(t,volume*(.046+.18*pass+.096*drop),.52+.52*pass+.23*drop,pan);
        break;
      }
      case 'bazaar':
        this.bed(t,volume*(.062-.03*pass),.54+.12*Math.sin(t*.63),pan*.6);
        break;
      case 'glow':
        this.bed(t,volume*(.13+.035*Math.sin(t*.91)),.19+.055*pass,pan*.4);
        break;
      case 'orchard':
        this.bed(t,volume*(.064-.03*speed),1.23+.17*Math.sin(t*1.2),-pan*.6);
        break;
      case 'storm':{
        const turbine=pass*(.5+.5*Math.cos(4.8*t))**4;
        this.bed(t,volume*(.08+.14*turbine+.24*Math.abs(force)*shelter),
          .56+.46*Math.abs(force),force?-.77*force:pan);
        break;
      }
    }
    // Look slightly ahead to accommodate each sound's attack. Remember
    // the station so braking or a long stop cannot retrigger a cue.
    const index=Math.floor((s+Math.min(v*.71,22)-base)/every);
    const passed=index>this.lastStation&&base+index*every<course.length-25;
    this.lastStation=Math.max(this.lastStation,index);
    if(crashed||!this.effects||state.test)return;
    if(id==='orchard'&&t>this.nextAmbient){
      this.nextAmbient=t+between(4.7,8.5);
      const bird=this.at(1,-side*.63,this.places);
      const f=between(1580,2310);
      this.hit(bird,null,0,.15,.012,f,f*1.51,.026);
      this.hit(bird,null,.09,.18,.014,f*1.33,f*.79,.03);
      this.hit(bird,null,.33,.22,.012,f*1.13,f*1.38,.03);
    }
    if(id==='storm'&&force){
      const gust=course.gusts.find(g=>s>g.from&&s<g.to);
      if(gust!==this.lastGust){
        this.lastGust=gust;
        const out=this.at(1,-Math.sign(force)*.65,this.places);
        this.hit(out,this.hiss,0,.38,.13,1.12,.24);
        this.hit(out,this.body,.04,2.62,.32,1.52,.27,.039);
        this.hit(out,this.body,.39,3.34,.24,.68,.31,.46);
        this.hit(this.at(.8,Math.sign(force)*.62,this.places),this.body,1.19,3,.23,.57,.25,.58);
      }
    }
    if(!passed||v<1)return;
    const direction=index%2?.72:-.72;
    const out=this.at(1,direction,this.places);
    const doppler=Math.min(v,48)/343;
    if(id==='dam'){
      // Spill gates open over lapping white water and a low generator hum.
      this.hit(out,this.body,0,2.1,.32,.91,.49,.32);
      this.hit(out,this.hiss,.14,1.58,.18,.72,.54,.54);
      for(const hz of [98,196.4,292]){
        this.hit(out,null,0,1.85,.023,hz*(1+doppler),hz*(1-doppler),.36);
      }
    }else if(id==='bazaar'){
      // A tap on a hanging brass lamp. Its inharmonic ring reflects off
      // the opposite wall of the gate just after the strike.
      const echo=this.at(.34,-direction,this.places);
      const f=[493,618,414,550,462][index%5];
      const strike=(where,delay,freq)=>{
        this.hit(where,this.grit,delay,.09,.12,1.4,.88);
        this.hit(where,null,delay,.83,.044,freq,freq*.993);
        this.hit(where,null,delay,.56,.024,freq*2.73,freq*2.7);
        this.hit(where,null,delay,.29,.013,freq*4.81,freq*4.79);
      };
      strike(out,0,f);strike(echo,.069,f);
      if(index%3!==1)strike(out,between(.11,.34),f*1.16);
    }else if(id==='glow'){
      this.whale(out,direction,index);
    }else if(id==='orchard'){
      // A gas burner builds from a click to a broad, slightly pulsing roar.
      this.hit(out,this.grit,0,.09,.17,2.06,1.21);
      this.hit(out,this.body,.043,1.75,.28,1.38,.84,.24);
      this.hit(out,this.grit,.068,1.37,.17,.49,.63,.26);
      this.hit(out,this.hiss,.072,1.19,.105,.68,.52,.32);
    }else if(id==='storm'){
      for(const delay of [0,.43,.86]){
        this.hit(out,this.grit,delay,.53,.086,.39,.15,.16);
        this.hit(out,this.body,delay,.58,.14,.83,.46,.19);
      }
    }
  }
  update(dt, state, course, settings, lite=false) {
    if (!this.active || !this.bus) return;
    const t = this.ctx.currentTime;
    this.levels(settings);
    const {v, s, offroad, crashed, push, tuck, brake, lean} = state;
    const speed = clamp(v / 25);
    // Leave headroom in wind and wheel pitch above 56 mph on deep drops.
    const over = course.drops ? clamp((v - 25) / 18) : 0;
    const turn = Math.abs(lean);
    const slip = Math.max(Math.abs(state.slide), .78 * (state.skid || 0));
    const vol = this.wheelsVolume;
    if (push > .58 && !this.pushing && !crashed) {
      this.hit(this.bus, this.grit, 0, .24, .55 * vol, .48, 1.28, .023);
      this.hit(this.bus, this.body, .012, .27, .41 * vol, .86, .38);
    }
    this.pushing = push > .58 || (this.pushing && push > .32);
    if (this.lastS < 0 || s < this.lastS || !!offroad !== this.rough) {
      this.rough = !!offroad;
      this.nextJoint = s + (offroad ? .4 : between(7, 19));
    }
    this.lastS = s;
    if (s >= this.nextJoint && !crashed && v > 1) {
      this.nextJoint = s + (offroad ? between(1.2, 3.2) : between(11, 31));
      const tap = vol * (.08 + speed * .24) * (offroad ? 1.4 : .88);
      // Two trucks cross a seam about 65 cm apart.
      this.knock(0, tap, between(.86, 1.18));
      this.knock(.65 / v, tap * .76, between(.83, 1.28));
    }
    if (t < this.nextMix) return;
    this.nextMix = t + 1 / 45;
    set(this.bus.gain, 1, t, .026);
    set(this.fx.gain, this.effects, t);
    this.traffic(t,state);
    const riding = crashed ? 0 : 1;
    const breeze = (1 + .07 * Math.sin(3.8 * t) + .044 * Math.cos(10 * t)) * (1 - tuck * .23);
    const wind = this.wind * speed * (.24 + .76 * speed) * breeze * riding;
    let left=0,right=0,leftRate=.8,rightRate=.8;
    for(const rival of state.pack||[]){
      if(rival.finished)continue;
      const dx=rival.x-state.x,dz=rival.s-s;
      const range=1/(1+.09*(dx*dx+dz*dz));
      if(range<.02)continue;
      const loud=range*clamp(rival.v/15)*vol*(.4+.45*Math.abs(rival.slide));
      const pitch=.36+rival.v*.042-.018*(rival.v-v)*Math.sign(dz);
      if(rival.crashed){
        if(rival.fallTime<.2&&rival.impact&&!this.impacts.has(rival.impact)){
          this.impacts.add(rival.impact);
          const out=this.at(.64/(1+.025*(dx*dx+dz*dz)),dx/Math.sqrt(dx*dx+2+.071*dz*dz));
          if(!(crashed&&rival.impact.kind==='rider')){
            this.hit(out,this.body,0,.41,.92,1.35,.37);
            this.hit(out,this.hiss,.04,.34,.32,1,.29);
          }
          this.wreck(out,rival.impact.events);
        }
      }else if(dx<0&&loud>left){left=loud;leftRate=pitch}
      else if(dx>=0&&loud>right){right=loud;rightRate=pitch}
    }
    this.leftPack(t,left,Math.max(.25,leftRate));
    this.rightPack(t,right,Math.max(.25,rightRate));
    this.air(t, wind * .51*(1-.38*(state.draft||0)), .75 + speed * .49 + .18 * over);
    this.rush(t, wind * (.19 + .04 * turn + .07 * over), .59 + .61 * speed + .38 * over);
    const wheels = vol * Math.sqrt(speed) * riding;
    const rate = .23 + 1.28 * speed + .56 * over;
    const gravel = offroad ? 1 : 0;
    this.roll(t, wheels * (.33 + .12 * turn + gravel * .2), rate * (1 - gravel * .24));
    this.road(t, wheels * (.09 + .055 * turn + gravel * .24), .47 + speed * .82);
    this.bearing(t, wheels * .019 * (1 - .87 * slip) * (1 - gravel), 69 + v * 19.4);
    const shudder = Math.sin(t * 93) * .06 + Math.sin(t * 31) * .11;
    this.scrub(t, wheels * (.34 * slip + .23 * brake + .09 * gravel) * (1 + shudder),
      .22 + speed * .21 + slip * .25 + shudder * .2);
    this.squeal(t, wheels * slip * slip * .033 * (1 - gravel), 495 + 380 * speed + shudder * 215);
    const id = course.id;
    if(landmarks[id]){
      this.surroundings(t,state,course,speed,lite);
      return;
    }
    const coast = id === 'coast'||id==='tide';
    const forest = id === 'forest' || id === 'alpine';
    const ambient = this.effects * (1 - speed * .78);
    if (id === 'everest') {
      const gust = .5 + .3 * Math.cos(.95 * t) + .2 * Math.sin(2.8 * t);
      this.bed(t, ambient * (.07 + gust * .09), .8 + gust * .55);
    } else if (id === 'vesuvius') {
      this.bed(t, ambient * (.16 + .05 * Math.sin(.72 * t)), .19);
    } else {
      this.bed(t, ambient * (coast ? .087 + .042 * Math.sin(t * .87) : .052),
        coast ? .76 : forest ? 1.04 : .41);
    }
    if (t > this.nextAmbient) {
      this.nextAmbient = t + between(4.8, 10.2);
      if (crashed) return;
      if(id==='prism'){
        const tone=[246.94,329.63,369.99,493.88][Math.floor(s/150)%4];
        this.hit(this.fx,null,0,2.7,.026,tone,tone,.18);
        this.hit(this.fx,null,.32,2.2,.016,tone*1.5,tone*1.5,.16);
      }else if(id==='cable'){
        for(const delay of [0,.25])for(const f of [678,1678,2311])
          this.hit(this.fx,null,delay,1.4,.021,f,f*.994,.009);
      }else if (id === 'olympus') {
        // Two staggered rolls of thunder behind the pillars.
        this.hit(this.fx, this.body, 0, 2.7, .22, .65, .24, .24);
        this.hit(this.fx, this.body, .57, 3.5, .16, .47, .27, .45);
      } else if (id === 'vesuvius') {
        this.hit(this.fx, this.body, 0, 1.9, .26, .79, .22, .09);
        for (let i = 0; i < 4; i++)
          this.hit(this.fx, this.grit, between(.08, .94), .15, .05, between(.55, 1.2), .27);
      }
      if (speed > .68) return;
      const note = (delay, duration, level, a, b) =>
        this.hit(this.fx, null, delay, duration, level * (1 - speed), a, b, .035);
      if (forest) {
        const f = between(1730, 2370);
        note(0, .17, .016, f, f * 1.55);
        note(.092, .21, .013, f * 1.26, f * .74);
        note(.31, .16, .012, f * 1.2, f * 1.41);
      } else if (id === 'night') {
        for (let i = 0; i < 7; i++) note(i * .097, .083, .004, 3350, 3510);
      } else if (coast) {
        note(0, .61, .014, 1040, 650);
        note(.052, .46, .006, 2030, 1220);
      }
    }
  }
}
