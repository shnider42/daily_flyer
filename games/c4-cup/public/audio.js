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
// Scatter many tiny impacts into a reusable sample rather than creating a
// separate audio node per chip. The laminate has a short, dry tearing sound.
// Loose glass rattles for longer, with higher, inharmonic ringing partials.
function breakup(ctx,glass){
  const sr=ctx.sampleRate;
  const buf=ctx.createBuffer(1,Math.ceil(sr*(glass?.83:.43)),sr);
  const out=buf.getChannelData(0),count=glass?89:42;
  for(let k=0;k<count;k++){
    const x=(k+Math.random()*.45)/count;
    const start=Math.floor(sr*x*x*(glass?.71:.36));
    const pitch=(glass?2760:570)*(.85+Math.random()*1.44);
    const ring=TAU*pitch/sr,second=TAU*Math.min(sr*.37,pitch*1.72)/sr;
    const decay=sr*(.46+Math.random())*(glass?.011:.005);
    const energy=(.48+.52*Math.random())*Math.exp(-2*x);
    for(let j=0;j<decay*6&&j+start<out.length;j++){
      const age=j/decay,env=energy*Math.min(1,j/(sr*.00028))*Math.exp(-age);
      const tap=Math.sin(ring*j)+.41*Math.sin(second*j);
      out[j+start]+=env*((glass?.32:.2)*tap+(glass?.32:.91)*(Math.random()*2-1));
    }
  }
  for(let i=0;i<out.length;i++)out[i]=Math.tanh(out[i]);
  return buf;
}

// The first pulse is the rail taking the load. A second, lower pulse comes
// through the firewall. Breakaway pieces ring and skip farther down the road.
// Synthesize the entire sequence once so a pileup cannot spawn a node per shard.
function frameBreak(ctx){
  const sr=ctx.sampleRate,buf=ctx.createBuffer(2,Math.ceil(sr*1.64),sr);
  const L=buf.getChannelData(0),R=buf.getChannelData(1);
  for(let j=0;j<39;j++){
    const load=j<5,d=load?[0,.021,.055,.118,.175][j]:.19+1.13*((j-5)/34)**1.33;
    const start=Math.round(sr*d);
    const f=(load?[86,174,62,219,106][j]:147+Math.random()*1010);
    const pan=load?.2*(j%3-1):(Math.random()*2-1)*.86;
    const gain=(load?.74:.33)*Math.exp(-d*1.51);
    const decay=sr*(load?.086:.028+.038*Math.random());
    let low=0,phase=0;
    for(let k=0;k<decay*5&&k+start<L.length;k++){
      const age=k/decay,env=gain*Math.min(1,k/(sr*.001))*Math.exp(-age);
      phase+=TAU*f/sr*(.74+Math.exp(-age*4)*.92);
      const white=Math.random()*2-1;
      low+=(white-low)*(load?.19:.64);
      const tone=.63*Math.sin(phase)+.32*Math.sin(phase*2.76)+.14*Math.sin(phase*5.29);
      const s=env*(tone+1.17*low+.21*white);
      L[k+start]+=s*(1-pan);R[k+start]+=s*(1+pan);
    }
  }
  for(const ch of [L,R])for(let j=0;j<ch.length;j++)ch[j]=Math.tanh(ch[j]);
  return buf
}

// One noisy double tap per camshaft turn. Running this loop at engine speed
// keeps a damaged valvetrain in time even on slow displays.
function valveLoop(ctx){
  const sr=ctx.sampleRate,step=sr*120/referenceRPM;
  const buf=ctx.createBuffer(1,Math.round(step*12),sr),out=buf.getChannelData(0);
  for(let cycle=0;cycle<12;cycle++){
    for(const delay of [0,.005]){
      const idx=Math.round(step*cycle+delay*sr);
      const level=(delay?.39:.83)*(.72+.28*Math.random());
      for(let j=0;j<sr*.021;j++){
        const t=j/sr;
        out[idx+j]+=level*Math.exp(-t*318)*Math.min(t*11000,1)*(
          .52*Math.sin(TAU*352*t)+.3*Math.sin(TAU*1431*t)+Math.random()-.5);
      }
    }
  }
  return buf;
}

// Capture a copy only on contact or repair. The sim mutates wear in place.
function snapshot(w){
  return {collapse:w?.collapse?.slice(),skin:w?.skin?.slice(),glass:w?.glass?.slice(),wheels:w?.wheels?.slice(),
    axle:w?.axle?.slice(),frame:w?.frame?.slice(),fire:w?.fire};
}
function increase(now,old,threshold=0){
  let amount=0;
  for(let i=0;i<(now?.length||0);i++){
    const prev=old?.[i]||0;
    if(!threshold)amount=Math.max(amount,now[i]-prev);
    else if(prev<threshold&&now[i]>=threshold)return 1;
  }
  return amount;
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
    this.transients=new Set();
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
        this.laminate=breakup(ctx,false);
        this.glass=breakup(ctx,true);
        this.crash=frameBreak(ctx);
        this.valves=valveLoop(ctx);

        const exhaustGain=gain(ctx,this.bus);
        const bass=filter(ctx,exhaustGain,'peaking',155,.74);bass.gain.value=3.7;
        const pipe=filter(ctx,bass,'lowpass',550);
        const subcut=filter(ctx,pipe,'highpass',38);
        const motor=loop(ctx,this.engine,subcut,940/referenceRPM);
        this.motor={source:motor,level:exhaustGain.gain,tone:pipe.frequency};
        // Independent intake velocity, tire resonance, wind and rough-surface beds.
        const bed=this.bed=(type,f,q,offset,buffer=this.noise)=>{
          const amp=gain(ctx,this.bus),eq=filter(ctx,amp,type,f,q);
          const src=loop(ctx,buffer,eq,1,offset);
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
    this.prevWear=null;
    if(!this.ctx) return;
    set(this.master.gain,0,this.ctx.currentTime,.009);
    // Long glass tails must not return when a suspended context is resumed.
    for(const src of this.transients)src.stop(this.ctx.currentTime+.05);
    this.transients.clear();
    for(const voice of [this.motor,this.intake,this.wind,this.road,this.grit,this.tire,this.howl,this.drag,this.hiss,this.tickValve,...this.voices]){
      if(!voice)continue;
      set(voice.level,0,this.ctx.currentTime,.008)
    }
    clearTimeout(this.suspendTimer);
    this.suspendTimer=setTimeout(()=>{
      if(!this.active&&this.ctx?.state==='running') this.ctx.suspend().catch(()=>{});
    },130);
  }
  track(src){
    this.transients.add(src);
    src.onended=()=>this.transients.delete(src);
  }
  outlet(level,pan){
    const ctx=this.ctx,stereo=pan&&ctx.createStereoPanner?.();
    if(stereo){stereo.pan.value=pan;stereo.connect(this.bus)}
    return gain(ctx,stereo||this.bus,level);
  }
  playChips(buffer,level,delay,rate,pan){
    if(!this.level||this.transients.size>=36)return;
    const ctx=this.ctx,t=ctx.currentTime+delay;
    const amp=this.outlet(level,pan),src=ctx.createBufferSource();
    src.buffer=buffer;src.playbackRate.value=rate;
    src.connect(amp);this.track(src);src.start(t);
  }
  // Short transients have their own gain envelope and stop immediately after it.
  burst(kind,f0,f1,amount,duration,delay=0,pan=0){
    if(!this.ctx||!this.active||!this.level||amount<=0||this.transients.size>=36)return;
    const ctx=this.ctx,t=ctx.currentTime+delay;
    const amp=this.outlet(0,pan);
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
    this.track(src);
    src.stop(t+duration+.01);
  }
  beep(go=false){
    const tone=go?1046.5:523.25;
    this.burst('sine',tone,tone,.37,go?.62:.33);
    this.burst('sine',2*tone,2*tone,.085,go?.5:.23);
  }
  impact(force,wear){
    if(!this.active||!this.ctx||!force)return;
    const k=Math.sqrt(clamp(force));
    const prev=this.currentRace?this.prevWear:null;
    const split=increase(wear?.skin,prev?.skin);
    const glass=increase(wear?.glass,prev?.glass);
    const hatch=(wear?.glass?.[1]||0)>=.8&&(prev?.glass?.[1]||0)<.8;
    const frame=increase(wear?.frame,prev?.frame);
    const axle=increase(wear?.axle,prev?.axle);
    const lost=increase(wear?.wheels,prev?.wheels,.98);
    const flat=increase(wear?.wheels,prev?.wheels,.6);
    const shift=i=>(wear?.skin?.[i]||0)-(prev?.skin?.[i]||0);
    const pan=.56*clamp(shift(2)+shift(4)+shift(6)-shift(1)-shift(3)-shift(5),-1,1);
    this.prevWear=snapshot(wear);
    this.nextRivalImpact=this.ctx.currentTime+.18;
    // The backed bumper alone produces a muted slap. Only fresh damage adds
    // material sounds. A second bump cannot shatter an already broken hatch.
    this.burst('triangle',137,36,.64*k,.29);
    this.burst('noise',730+3000*force,210,.84*k,.22+.19*force);
    if(split>.035)this.playChips(this.laminate,k*clamp(split*1.7)*.77,.007,.88+Math.random()*.23,pan);
    if(hatch)this.playChips(this.glass,k*.65,.024,.89+Math.random()*.18,pan);
    else if(glass>.045){
      // Laminated glass stars in place without raining fragments.
      this.burst('noise',6300,1630,k*glass*.49,.14,.019);
      this.burst('sine',1870,1210,k*glass*.09,.067,.023);
    }
    if(frame>.05||lost||axle>.2){
      this.burst('triangle',203,48,.33*k,.28,.039);
      this.burst('noise',4300,445,.53*k,.24,.067);
      this.burst('sine',462,198,.12*k,.18,.122);
    }
    if(flat&&!lost){
      this.burst('noise',6100,1300,.33*k,.83,.047,pan);
      this.burst('sine',165,44,.27*k,.12,.034);
    }
    const crush=increase(wear?.collapse,prev?.collapse);
    if(crush>.19){
      const energy=clamp((crush-.19)*1.38)*k;
      this.playChips(this.crash,.33*k+.55*energy,.009,1.05-.28*energy,pan*.29);
      this.burst('sine',108,29,.52*energy,.68,.016);
      this.burst('noise',1660,140,.79*energy,.57,.051,pan);
      if(glass>.22||hatch){
        this.playChips(this.glass,.45*energy,.134,.72,pan+.28);
        this.playChips(this.glass,.31*energy,.34,1.23,pan-.32);
      }
      if(lost)this.playChips(this.laminate,.35*energy,.42,.57,-pan);
    }
    if(wear?.fire&&!prev?.fire){
      this.burst('noise',990,192,.91*k,.82,.14);
      this.burst('triangle',100,35,.27*k,.49,.17);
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
  landing(p,t){
    const load=clamp(p.landing||0);
    if(load>this.lastLanding+.075&&t>=this.nextLanding){
      const strength=Math.sqrt(load),pan=.47*Math.sin(p.roll||0);
      this.burst('triangle',135,44,strength*.53,.3);
      this.burst('noise',2280,180,strength*.77,.38,0,pan);
      this.playChips(this.crash,.38*strength,.021,1.38-.25*strength,pan);
      if(load>.27)this.playChips(this.glass,strength*.23,.045,1.07,-pan);
      this.nextLanding=t+.115
    }
    this.lastLanding=load;
  }
  runningDamage(p,t,v,rpm,throttle,off){
    const w=p.wear||{};
    if(this.wasServiced&&!p.serviceTime)this.prevWear=snapshot(w);
    this.wasServiced=p.serviceTime>0;
    const moving=clamp((v-1)/9),flat=Math.max(...(w.wheels||[0]));
    const wheelPan=flat>=.6?(w.wheels.indexOf(flat)%2?.56:-.56):0;
    if(moving&&flat>=.6&&increase(w.wheels,this.prevWear?.wheels,.6)){
      // A bent link can cut through a replacement tire well after the hit.
      this.burst('noise',5700,720,.38*moving,.8,0,wheelPan);
      this.prevWear=snapshot(w);
    }
    const axle=Math.max(...(w.axle||[0]));
    let loose=w.hood||0;
    for(let i=0;i<(w.skin?.length||0);i++){
      if(w.skin[i]<.9)loose=Math.max(loose,w.skin[i]);
    }
    const starvation=clamp(((w.oil||0)-.38)*1.83);
    const knock=clamp(starvation*(.26+.74*throttle)+(w.engine||0)*.57);
    const steam=clamp(((w.temp||0)-.15)*1.45)*(w.radiator||0);
    // Create the three fault loops only when needed. Idle and service silence
    // scraping, wheel slap and loose-panel effects. A stopped wreck fades out.
    if(!this.drag&&!knock&&!steam&&!w.fire&&flat<.6&&axle<.15&&loose<.35)return;
    if(!this.drag){
      this.drag=this.bed('bandpass',1860,1.2,.68);
      this.hiss=this.bed('bandpass',3470,.77,.95);
      this.tickValve=this.bed('lowpass',2600,.78,0,this.valves);
    }
    const scraped=flat>=.98||p.dnf&&Math.max(...(w.collapse||[0]))>.27;
    const grounded=1-clamp((Math.abs(p.vy||0)-.5)*.52);
    const scrape=moving*grounded*(scraped?.42:clamp((loose-.58)*1.9)*.093);
    set(this.drag.level,scrape*(.73+.17*Math.cos(43*t)+.1*Math.sin(19*t)),t);
    set(this.drag.freq,640+clamp(v/26)*1240,t);
    set(this.drag.speed,.77+clamp(v/34)*.62,t);
    if(v>1)this.stoppedAt=t;
    const fade=clamp(1-(t-this.stoppedAt)*.25);
    set(this.hiss.level,fade*(w.fire?.22:steam*.095),t,.1);
    set(this.hiss.freq,w.fire?470:3600,t);
    set(this.tickValve.level,off?0:knock*(.19+.22*throttle),t);
    set(this.tickValve.speed,clamp(rpm/referenceRPM,.33,3),t,.02);
    set(this.tickValve.freq,3400-1950*starvation,t);
    if(!moving||!grounded)return;
    if(!scraped&&flat>=.6&&t>=this.nextThump){
      this.burst('noise',490,105,.68*moving,.095,0,wheelPan);
      this.burst('triangle',92,47,.17*moving,.08);
      this.nextThump=t+Math.max(.059,2.05/v);
    }
    // An unloaded halfshaft knocks as the driver picks the throttle back up.
    if(!off&&axle>.15&&throttle>.37&&this.prevGas<=.37&&t>=this.nextClunk){
      this.burst('triangle',218,71,.4*axle,.16);
      this.burst('noise',1250,410,.41*axle,.11,.025,.52*(w.axle[1]-w.axle[0]));
      this.nextClunk=t+.33;
    }
    if(loose>.35&&t>=this.nextPanel){
      const flex=moving*clamp((loose-.35)*1.45)*(.38+.62*clamp(v/45));
      this.burst('noise',1550,410,.29*flex,.13);
      this.burst('triangle',364,175,.085*flex,.1,.025);
      this.nextPanel=t+(.25+Math.random()*.5)*(p.offroad?.4:1)*(1-.58*flex);
    }
  }
  tick(race,input={},dt=.016,watching=0){
    if(!this.active||!this.ctx) return;
    const ctx=this.ctx,t=ctx.currentTime,p=race.cars[watching];
    if(!p) return;
    if(this.currentRace!==race||this.watching!==watching){
      this.currentRace=race;
      this.watching=watching;
      this.prevWear=snapshot(p.wear);
      this.wasServiced=false;
      this.nextClunk=this.nextPanel=this.nextRivalImpact=this.stoppedAt=t;
      this.prevGear=p.gear;
      this.prevGas=0;
      this.stagedRPM=p.rpm;
      this.nextPop=0;this.nextThump=0;
      this.lastSpill=this.riderLanded=null;this.lastLanding=0;this.nextLanding=0;
    }
    const staged=race.time===0;
    const throttle=staged?clamp(input?.gas||0):p.throttle;
    this.stagedRPM+=((940+throttle*4420)-this.stagedRPM)*clamp(dt*7);
    const rpm=staged?this.stagedRPM:p.rpm;
    const v=p.dnf?Math.hypot(p.speed,p.sideSpeed||0):Math.abs(p.speed), rev=clamp(rpm/6600),speed=clamp(v/70);
    const wobble=(1-rev)*.015*(Math.sin(t*13.87)+.6*Math.cos(t*7.16));
    const limiter=rpm>6500&&input?.gas>.55 ? .65+.35*Math.sin(t*81) : 1;
    const r=p.rider,off=p.dnf||p.serviceTime>0||!!r;
    const wear=p.wear||{};
    // A sparse network frame can arrive after the brief impact pulse.
    if(p.dnf&&increase(wear.collapse,this.prevWear?.collapse)>.27)this.impact(1,wear);
    if(p.dnf)this.landing(p,t);
    this.runningDamage(p,t,v,rpm,throttle,off);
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
    const loose=p.offroad&&Math.abs(p.vy||0)<1?clamp(v/12):0;
    set(this.grit.level,loose*(.54+.15*Math.sin(t*63)),t);
    set(this.grit.freq,430+speed*1300,t);
    set(this.grit.speed,.62+speed,t);
    const skid=clamp((p.slip-.07)/.86)*clamp(v/5)*(p.offroad?.28:1)*(p.dnf?0:1);
    const pitch=840+350*speed-215*skid+47*Math.sin(t*27)+35*Math.sin(t*59);
    set(this.tire.level,.73*skid,t);
    set(this.tire.freq,pitch*1.46,t);
    set(this.howl.level,.93*skid,t);
    set(this.howl.freq,pitch,t);
    if(r){
      // A stationary C4 is silent. Bearings, shoes and the coasting
      // freewheel take over, with race traffic heard from the rider's seat.
      const ride=r.mode==='bike',motion=clamp((r.fall?Math.hypot(r.speed,r.side):Math.abs(r.speed))/(ride?23:6));
      set(this.wind.level,.25*motion*motion,t);
      set(this.wind.freq,380+900*motion,t);
      set(this.road.level,ride?.10*motion:0,t);
      set(this.road.freq,260+310*motion,t);
      set(this.grit.level,r.offroad?.24*motion:0,t);
      if(this.hiss)set(this.hiss.level,0,t);
      if(r.electric&&!r.fall){
       set(this.howl.level,.13*(r.assist||0)+.018*motion,t);
       set(this.howl.freq,340+1140*motion+75*(r.assist||0),t)
      }
      if(r.fall){
       const f=r.fall,force=.42+.58*clamp(f.mph/75);
       if(this.lastSpill!==f.seed&&f.age<.5){
        this.burst('triangle',172,52,.52*force,.16);
        this.burst('noise',3550,630,.68*force,.22);
        if(ride)this.burst('sine',1180,710,.13,.21,.056,-.35)
       }
       this.lastSpill=f.seed;
       if(f.age>(f.flight??2*f.lift/9.81)){
        set(this.grit.level,.48*motion,t);
        set(this.grit.freq,1020+1200*motion,t);
        if(this.riderLanded!==f.seed&&f.age<(f.flight??2*f.lift/9.81)+.42){
         this.burst('sine',154,41,.7*force,.26);
         this.burst('noise',1380,295,.66*force,.32);
         if(ride)for(let i=0;i<3;i++)this.burst('noise',3100,750,.3/(i+1),.13,.17+i*.13,.36);
        }
        this.riderLanded=f.seed
       }
      }
      const step=Math.floor(r.cycle/Math.PI);
      if(motion>.016&&step!==this.lastStep){
       if(ride&&r.cadence>5)this.burst('noise',3200,1300,.045,.072);
       if(!ride){
        this.burst('noise',r.offroad?1380:760,150,.23,.12);
        this.burst('sine',106,62,.085,.1)
       }
      }
      this.lastStep=step;
      if(ride&&!r.fall&&r.cadence<5&&r.speed>1&&t>=(this.ratchetAt||0)){
       this.burst('noise',4620,1810,.065,.032);
       this.ratchetAt=t+Math.max(.039,.24/r.speed)
      }
    }
    if(!r&&this.prevGear!==p.gear){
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
      const listener=r||p;
      const dz=c?race.distance(listener.s,c.s):Infinity, dx=c?c.d-listener.d:0;
      const d=Math.hypot(dz,dx);
      // One localizable cue per nearby incident, even in a pile-up.
      const pan=(dx*Math.cos(listener.angle)-dz*Math.sin(listener.angle))/Math.max(4,d*.74);
      if(d<32&&c.impact>(voice.impact||0)+.24&&t>=this.nextRivalImpact){
        const level=c.impact*(1-d/32);
        this.burst('noise',1600,260,level*.53,.23,0,clamp(pan,-1,1));
        if(c.damage>.04)this.playChips(this.laminate,.28*level,.014,.84,clamp(pan,-1,1));
        this.nextRivalImpact=t+.17;
      }
      voice.impact=c?.impact||0;
      if(d>88||c?.rider||c?.dnf||c?.serviceTime>0){
        if(voice.awake){set(voice.level,0,t,.1);voice.awake=false;}
        continue;
      }
      voice.awake=true;
      const proximity=1/(1+(d/9)**1.65);
      const radial=(c.speed-listener.speed)*dz/Math.max(1,d);
      const doppler=clamp(343/(343+radial),.75,1.29);
      set(voice.source.playbackRate,(1+j*.0025)*c.rpm/referenceRPM*doppler,t,.045);
      set(voice.level,proximity*(.13+.105*c.throttle),t,.045);
      set(voice.tone,360+proximity*(900+1300*c.throttle),t,.06);
      if(voice.pan) set(voice.pan,clamp(pan,-.93,.93),t,.045);
    }
  }
}
