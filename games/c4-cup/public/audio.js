// All sources are synthesized locally. The exhaust loop is two crankshaft
// revolutions per cycle, recorded at a nominal 2,400 RPM with 32 variations.
const referenceRPM = 2400;
const clamp = (x,a=0,b=1) => Math.max(a,Math.min(x,b));
const TAU = Math.PI * 2;

function engineLoop(ctx) {
  const sr=ctx.sampleRate;
  const length=Math.round(sr*32*120/referenceRPM);
  const buf=ctx.createBuffer(2,length,sr);
  const left=buf.getChannelData(0),right=buf.getChannelData(1);
  // Odd and even cylinders feed separate pipes. Each bank has the uneven
  // spacing of a small-block cross-plane V8 even though the crank fires evenly.
  const order=[1,8,4,3,6,5,7,2], strength=[1,.92,.87,1,.91,1.08,.96,.89];
  const period=length/256;
  const pulse=new Float32Array(Math.round(sr*.039)),hiss=new Float32Array(pulse.length);
  for(let j=0;j<pulse.length;j++){
    const t=j/sr,attack=1-Math.exp(-t*7200);
    pulse[j]=attack*(
      1.18*Math.sin(TAU*(86*t+.19*(1-Math.exp(-t*610))))*Math.exp(-t*120)
      +.37*Math.sin(TAU*162*t)*Math.exp(-t*225)
      +.7*Math.sin(TAU*339*t)*Math.exp(-t*290)
      +.23*Math.sin(TAU*625*t)*Math.exp(-t*415)
      +.12*Math.sin(TAU*1010*t)*Math.exp(-t*500));
    hiss[j]=attack*.82*Math.exp(-t*345);
  }
  for(let j=0;j<256;j++){
    const cylinder=order[j%8];
    const bankL=cylinder%2===1;
    // Slightly unequal collector path lengths keep the burble in a mono mix.
    const idx=Math.round((j+.2+.055*(Math.random()-.5))*period+(bankL?0:sr*.00105));
    const energy=strength[cylinder-1]*(.88+Math.random()*.24);
    const near=bankL?left:right,far=bankL?right:left;
    for(let k=0;k<pulse.length;k++){
      const n=(idx+k)%length;
      const value=energy*(pulse[k]+hiss[k]*(2*Math.random()-1));
      near[n]+=value;
      far[(n+Math.round(.00064*sr))%length]+=value*.34;
    }
  }
  for(const data of [left,right]){
    let mean=0;
    for(const v of data) mean+=v;
    mean/=length;
    for(let j=0;j<length;j++) data[j]=Math.tanh((data[j]-mean)*.75);
  }
  return buf;
}
function noiseLoop(ctx){
  const n=ctx.createBuffer(2,Math.round(ctx.sampleRate*1.78),ctx.sampleRate);
  for(let c=0;c<2;c++){
    const a=n.getChannelData(c);
    for(let j=0;j<a.length;j++) a[j]=Math.random()*2-1;
  }
  return n;
}
function set(param,v,t,smoothing=.035){
  param.setTargetAtTime(v,t,smoothing);
}
function gain(ctx,to,initial=0){
  const node=ctx.createGain();
  node.gain.value=initial;
  node.connect(to);
  return node;
}
function filter(ctx,to,type,f,Q=.65){
  const node=ctx.createBiquadFilter();
  node.type=type;node.frequency.value=f;node.Q.value=Q;
  node.connect(to);return node;
}
function loop(ctx,buffer,to,rate=1,offset=0){
  const src=ctx.createBufferSource();
  src.buffer=buffer;src.loop=true;src.playbackRate.value=rate;src.connect(to);
  src.start(0,offset);return src;
}

export class Sound {
  constructor(){
    this.level=.65;
    this.ctx=null;
    this.active=false;
    this.voices=[];
    this.suspendTimer=0;
  }
  unlock(){
    if(!this.ctx){
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!Audio) return;
      try{
        const ctx=this.ctx=new Audio();
        this.master=gain(ctx,ctx.destination);
        this.bus=ctx.createDynamicsCompressor();
        this.bus.threshold.value=-11;
        this.bus.knee.value=7;
        this.bus.ratio.value=4;
        this.bus.attack.value=.006;
        this.bus.release.value=.13;
        this.bus.connect(this.master);
        this.engine=engineLoop(ctx);
        this.noise=noiseLoop(ctx);

        const exhaustGain=gain(ctx,this.bus);
        const bass=filter(ctx,exhaustGain,'peaking',155,.74);bass.gain.value=3.7;
        const pipe=filter(ctx,bass,'lowpass',550);
        const subcut=filter(ctx,pipe,'highpass',38);
        const motor=loop(ctx,this.engine,subcut,940/referenceRPM);
        this.motor={source:motor,level:exhaustGain.gain,tone:pipe.frequency};
        // Independent intake velocity, tire resonance, wind and rough-surface beds.
        const bed=(type,f,q,offset)=>{
          const amp=gain(ctx,this.bus),eq=filter(ctx,amp,type,f,q);
          const src=loop(ctx,this.noise,eq,1,offset);
          return {level:amp.gain,freq:eq.frequency,speed:src.playbackRate};
        };
        this.intake=bed('bandpass',340,.7,.1);
        this.wind=bed('lowpass',600,.5,.3);
        this.tire=bed('bandpass',1100,5,.54);
        this.howl=bed('bandpass',760,19,.9);
        this.grit=bed('lowpass',260,.95,1.3);
        this.road=bed('bandpass',160,.62,1.6);
      }catch{
        this.ctx?.close?.().catch(()=>{});
        this.ctx=null;
        return;
      }
    }
    clearTimeout(this.suspendTimer);
    if(this.ctx.state!=='running') this.ctx.resume().catch(()=>{});
    this.active=true;
    set(this.master.gain,this.level,this.ctx.currentTime,.012);
  }
  volume(v){
    this.level=clamp(Number(v)||0);
    if(this.ctx&&this.active) set(this.master.gain,this.level,this.ctx.currentTime,.02);
  }
  quiet(){
    this.active=false;
    this.currentRace=null;
    if(!this.ctx) return;
    set(this.master.gain,0,this.ctx.currentTime,.009);
    for(const voice of [this.motor,this.intake,this.wind,this.road,this.grit,this.tire,this.howl,...this.voices]){
      set(voice.level,0,this.ctx.currentTime,.008)
    }
    clearTimeout(this.suspendTimer);
    this.suspendTimer=setTimeout(()=>{
      if(!this.active&&this.ctx?.state==='running') this.ctx.suspend().catch(()=>{});
    },130);
  }
  // Short transients have their own gain envelope and stop immediately after it.
  burst(kind,f0,f1,amount,duration,delay=0){
    if(!this.ctx||!this.active||amount<=0) return;
    const ctx=this.ctx,t=ctx.currentTime+delay;
    const amp=gain(ctx,this.bus);
    amp.gain.setValueAtTime(0,t);
    amp.gain.linearRampToValueAtTime(amount,t+.004);
    amp.gain.exponentialRampToValueAtTime(.0001,t+duration);
    let src,freq;
    if(kind==='noise'){
      const eq=filter(ctx,amp,'lowpass',f0,.86);
      src=ctx.createBufferSource();src.buffer=this.noise;src.connect(eq);
      freq=eq.frequency;src.start(t,Math.random()*.9);
    }else{
      src=ctx.createOscillator();src.type=kind;src.connect(amp);
      freq=src.frequency;src.start(t);
    }
    freq.setValueAtTime(f0,t);freq.exponentialRampToValueAtTime(f1,t+duration);
    src.stop(t+duration+.01);
  }
  beep(go=false){
    const tone=go?1046.5:523.25;
    this.burst('sine',tone,tone,.37,go?.62:.33);
    this.burst('sine',2*tone,2*tone,.085,go?.5:.23);
  }
  impact(force){
    const k=Math.sqrt(clamp(force));
    this.burst('triangle',150,36,.64*k,.29);
    this.burst('noise',6400,430,.96*k,.28+.27*k);
    if(force>.23){
      this.burst('sine',510,208,.13*k,.18,.013);
      this.burst('noise',3300,380,.42*k,.29,.093);
      this.burst('triangle',99,49,.25*k,.3,.08);
    }
  }
  addRival(){
    const ctx=this.ctx;
    const amp=gain(ctx,this.bus);
    const pan=ctx.createStereoPanner?.();
    if(pan) pan.connect(amp);
    const eq=filter(ctx,pan||amp,'lowpass',850);
    const source=loop(ctx,this.engine,eq,.4,Math.random()*this.engine.duration);
    const voice={source,tone:eq.frequency,level:amp.gain,pan:pan?.pan,awake:true};
    this.voices.push(voice);
    return voice;
  }
  tick(race,input={},dt=.016,watching=0){
    if(!this.active||!this.ctx) return;
    const ctx=this.ctx,t=ctx.currentTime,p=race.cars[watching];
    if(!p) return;
    if(this.currentRace!==race){
      this.currentRace=race;
      this.prevGear=p.gear;
      this.prevGas=0;
      this.stagedRPM=p.rpm;
      this.nextPop=0;this.nextThump=0;
    }
    const staged=race.time===0;
    const throttle=staged?clamp(input?.gas||0):p.throttle;
    this.stagedRPM+=((940+throttle*4420)-this.stagedRPM)*clamp(dt*7);
    const rpm=staged?this.stagedRPM:p.rpm;
    const v=Math.abs(p.speed), rev=clamp(rpm/6600),speed=clamp(v/70);
    const wobble=(1-rev)*.015*(Math.sin(t*13.87)+.6*Math.cos(t*7.16));
    const limiter=rpm>6500&&input?.gas>.55 ? .65+.35*Math.sin(t*81) : 1;
    const off=p.dnf||p.serviceTime>0;
    const wear=p.wear||{},flat=Math.max(...(wear.wheels||[0]));
    if(!off&&v>1&&flat>=.6&&t>=this.nextThump){
      const rim=flat>=.98;
      this.burst('noise',rim?4100:490,rim?780:105,(rim?.4:.72)*clamp(v/7),.095);
      this.burst('triangle',rim?410:92,47,.16*clamp(v/7),.08);
      this.nextThump=t+Math.max(.064,2.05/v);
    }
    const misfire=wear.engine>.35?1-.74*wear.engine*Math.max(0,Math.sin(t*18)+.25*Math.cos(t*53)):1;
    const load=off?0:misfire*(.22+.21*rev+.28*throttle)*(p.shiftTime>0?.57:1)*limiter;
    set(this.motor.source.playbackRate,rpm/referenceRPM*(1+wobble),t,.023);
    set(this.motor.level,load,t,.022);
    set(this.motor.tone,470+rev*1150+throttle*(780+1320*rev),t);
    set(this.intake.level,off?0:(.021+.15*throttle)*rev,t);
    set(this.intake.freq,275+rev*810,t);
    set(this.wind.level,.37*speed*speed*(p.drafting?.66:1),t,.12);
    set(this.wind.freq,430+speed*1080,t,.12);
    set(this.road.level,Math.sqrt(speed)*.23,t);
    set(this.road.freq,115+speed*195,t);
    const loose=wear.fire?.48:p.offroad?clamp(v/12):0;
    set(this.grit.level,loose*(.54+.15*Math.sin(t*63)),t);
    set(this.grit.freq,430+speed*1300,t);
    set(this.grit.speed,.62+speed,t);
    const skid=clamp((p.slip-.07)/.86)*clamp(v/5)*(p.offroad?.28:1);
    const pitch=840+350*speed-215*skid+47*Math.sin(t*27)+35*Math.sin(t*59);
    set(this.tire.level,.73*skid,t);
    set(this.tire.freq,pitch*1.46,t);
    set(this.howl.level,.93*skid,t);
    set(this.howl.freq,pitch,t);
    if(this.prevGear!==p.gear){
      this.burst('noise',2050,315,.41,.12);
      this.burst('sine',176,61,.24,.15,.012);
      this.prevGear=p.gear;
    }
    if(this.prevGas>.54&&throttle<.2&&rpm>3740&&t>this.nextPop){
      this.burst('noise',1350,230,.5*rev,.145,.027);
      this.burst('triangle',123,58,.17*rev,.155,.03);
      this.nextPop=t+.25;
    }
    this.prevGas=throttle;
    // Offset firing phases across rivals. Relative velocity drives Doppler;
    // wrapping distance around the lap keeps the sound continuous at the line.
    for(let j=1;j<Math.max(race.cars.length,this.voices.length+1);j++){
      const c=race.cars[j===watching?0:j], voice=this.voices[j-1]||this.addRival();
      const dz=c?race.distance(p.s,c.s):Infinity, dx=c?c.d-p.d:0;
      const d=Math.hypot(dz,dx);
      if(d>88||c?.dnf||c?.serviceTime>0){
        if(voice.awake){set(voice.level,0,t,.1);voice.awake=false;}
        continue;
      }
      voice.awake=true;
      const proximity=1/(1+(d/9)**1.65);
      const radial=(c.speed-p.speed)*dz/Math.max(1,d);
      const doppler=clamp(343/(343+radial),.75,1.29);
      const pan=(dx*Math.cos(p.angle)-dz*Math.sin(p.angle))/Math.max(4,d*.74);
      set(voice.source.playbackRate,(1+j*.0025)*c.rpm/referenceRPM*doppler,t,.045);
      set(voice.level,proximity*(.13+.105*c.throttle),t,.045);
      set(voice.tone,360+proximity*(900+1300*c.throttle),t,.06);
      if(voice.pan) set(voice.pan,clamp(pan,-.93,.93),t,.045);
    }
  }
}
