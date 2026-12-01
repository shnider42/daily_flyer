// Original procedural audio: reusable noise, capped one-shot sources and no network assets.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const level=(v,fallback)=>v==null?fallback:clamp(Number(v)>1?Number(v)/100:Number(v)||0,0,1);
export class RangeAudio {
  constructor(settings={}){
    this.settings=settings;this.context=null;this.active=false;this.disposed=false;
    this.sources=new Set();this.maxSources=40;this.noise=null;this.wind=null;
    this._visibility=()=>{if(typeof document!=='undefined'&&document.hidden)this._suspend();else if(this.active)this._resume();};
    if(typeof document!=='undefined')document.addEventListener('visibilitychange',this._visibility);
  }
  async unlock(){
    if(this.disposed)return false;
    if(!this.context){
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!Audio)return false;
      try{
        const c=this.context=new Audio({latencyHint:'interactive'});
        this.master=c.createGain();this.master.gain.value=level(this.settings.volume,.65);
        this.compressor=c.createDynamicsCompressor();
        this.compressor.threshold.value=-13;this.compressor.knee.value=15;this.compressor.ratio.value=5;this.compressor.attack.value=.002;this.compressor.release.value=.2;
        this.master.connect(this.compressor);this.compressor.connect(c.destination);
        this.echo=c.createDelay(.5);this.echo.delayTime.value=.155;
        this.echoFilter=c.createBiquadFilter();this.echoFilter.type='lowpass';this.echoFilter.frequency.value=1700;
        this.echoGain=c.createGain();this.echoGain.gain.value=.21;
        this.echo.connect(this.echoFilter);this.echoFilter.connect(this.echoGain);this.echoGain.connect(this.master);
        this.noise=c.createBuffer(1,c.sampleRate*3,c.sampleRate);
        const a=this.noise.getChannelData(0);let previous=0;
        for(let i=0;i<a.length;i++){const white=Math.random()*2-1;previous=(previous+white*.02)/1.02;a[i]=white*.8+previous*.2;}
        this.wind=c.createBufferSource();this.wind.buffer=this.noise;this.wind.loop=true;
        const wf=c.createBiquadFilter();wf.type='lowpass';wf.frequency.value=420;
        const wh=c.createBiquadFilter();wh.type='highpass';wh.frequency.value=75;
        this.windGain=c.createGain();this.windGain.gain.value=level(this.settings.ambientVolume,.35)*.028;
        this.wind.connect(wf);wf.connect(wh);wh.connect(this.windGain);this.windGain.connect(this.master);this.wind.start();
      }catch{return false;}
    }
    this.active=true;await this._resume();return this.context.state==='running';
  }
  updateSettings(settings={}){
    this.settings={...this.settings,...settings};if(!this.context)return;
    this.master.gain.setTargetAtTime(level(this.settings.volume,.65),this.context.currentTime,.04);
    this.windGain.gain.setTargetAtTime(level(this.settings.ambientVolume,.35)*.028,this.context.currentTime,.15);
  }
  _resume(){
    if(!this.context||!this.active||this.disposed||(typeof document!=='undefined'&&document.hidden))return Promise.resolve();
    return this.context.resume().catch(()=>{});
  }
  _suspend(){
    if(!this.context)return;
    for(const source of [...this.sources]){try{source.stop();}catch{}source._finish?.();}
    this.sources.clear();this.context.suspend().catch(()=>{});
  }
  setActive(value){this.active=!!value;if(this.active)this._resume();else this._suspend();}
  _ready(){return !!(this.context&&this.active&&!this.disposed&&this.context.state==='running'&&!(typeof document!=='undefined'&&document.hidden));}
  _track(source,cleanup){
    while(this.sources.size>=this.maxSources){const first=this.sources.values().next().value;try{first.stop();}catch{}first._finish?.();}
    this.sources.add(source);let finished=false;
    source._finish=()=>{if(finished)return;finished=true;this.sources.delete(source);try{source.disconnect();}catch{}cleanup?.();};
    source.onended=source._finish;
  }
  _retainBus(bus){bus._voices++;}
  _releaseBus(bus){if(--bus._voices<=0){for(const node of bus._nodes)try{node.disconnect();}catch{}}}
  _bus(pan=0,echo=.2){
    const c=this.context,gain=c.createGain(),panner=c.createStereoPanner?c.createStereoPanner():c.createGain();
    if(panner.pan)panner.pan.value=clamp(pan,-1,1);
    gain.connect(panner);panner.connect(this.master);
    const send=c.createGain();send.gain.value=echo;panner.connect(send);send.connect(this.echo);
    gain._voices=0;gain._nodes=[gain,panner,send];return gain;
  }
  _noise(at,duration,amp,frequency=1800,q=.6,type='bandpass',bus){
    if(amp<=0)return;
    const c=this.context,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
    s.buffer=this.noise;f.type=type;f.frequency.value=frequency;f.Q.value=q;
    g.gain.setValueAtTime(.00001,at);g.gain.linearRampToValueAtTime(amp,at+.0015);g.gain.exponentialRampToValueAtTime(.00001,at+duration);
    s.connect(f);f.connect(g);g.connect(bus);this._retainBus(bus);this._track(s,()=>{f.disconnect();g.disconnect();this._releaseBus(bus);});
    s.start(at,Math.random()*(2.8-duration));s.stop(at+duration+.012);
  }
  _tone(at,duration,amp,f0,f1=f0,bus,wave='sine'){
    if(amp<=0)return;
    const c=this.context,s=c.createOscillator(),g=c.createGain();s.type=wave;
    s.frequency.setValueAtTime(f0,at);s.frequency.exponentialRampToValueAtTime(Math.max(20,f1),at+duration);
    g.gain.setValueAtTime(.00001,at);g.gain.linearRampToValueAtTime(amp,at+.002);g.gain.exponentialRampToValueAtTime(.00001,at+duration);
    s.connect(g);g.connect(bus);this._retainBus(bus);this._track(s,()=>{g.disconnect();this._releaseBus(bus);});s.start(at);s.stop(at+duration+.01);
  }
  shot(weapon,{distance=0,pan=0,npc=false}={}){
    if(!this._ready())return;
    const c=this.context,t=c.currentTime+.005+Math.min(Math.max(distance,0)/343,1.5);
    const ambient=npc?level(this.settings.ambientVolume,.35):1;
    const attenuation=ambient/(1+Math.max(0,distance)*.045);
    if(attenuation<.002)return;
    const bus=this._bus(pan,npc?.14:.3),s=weapon.sound||'rifle';
    if(s==='air'){
      this._noise(t,.034,.1*attenuation,2400,.8,'bandpass',bus);
      this._tone(t,.07,.045*attenuation,260,100,bus);return;
    }
    const profile={
      rimfire:[.19,.045,2800,.055,170,72,.11],
      pistol:[.31,.065,2100,.1,145,65,.17],
      'pistol-heavy':[.35,.078,1850,.13,125,53,.21],
      rifle:[.4,.082,2600,.15,110,43,.26],
      'rifle-heavy':[.44,.105,2400,.18,95,36,.3],
      automatic:[.3,.065,2700,.105,140,55,.2],
      heavy:[.53,.14,1900,.27,69,27,.5],
      musket:[.44,.18,800,.22,115,30,.48],
      shotgun:[.43,.12,1400,.19,110,37,.3]
    }[s]||[.4,.08,2200,.15,110,43,.25];
    const [snap,crack,freq,body,f0,f1,tail]=profile;
    this._noise(t,crack,snap*attenuation,freq*(npc?.72:1),.55,'bandpass',bus);
    this._tone(t+.003,tail,body*attenuation,f0,f1,bus);
    this._noise(t+.008,tail,.19*attenuation,s==='musket'?360:640,.7,'lowpass',bus);
    if(s==='heavy')this._noise(t+.06,.28,.17*attenuation,110,.5,'lowpass',bus);
    if(!npc&&s!=='musket')this._noise(t+.004,.018,.14*attenuation,4300,.6,'highpass',bus);
  }
  mechanical(type){
    if(!this._ready())return;
    if(typeof type==='object')type=type.action||type.type;
    const c=this.context,t=c.currentTime+.004,bus=this._bus(0,.018);
    const click=(time,amp=.09,freq=2200)=>{this._noise(time,.023,amp,freq,1.5,'bandpass',bus);this._tone(time,.035,amp*.22,800,430,bus);};
    switch(type){
      case 'clip':
        this._tone(t,.38,.1,1720,1510,bus);this._tone(t+.005,.2,.055,2510,2400,bus);click(t,.055,3200);break;
      case 'cycle':case 'open':case 'close':
        click(t,.11,1300);this._noise(t+.03,.16,.07,1100,1,'bandpass',bus);click(t+.19,.15,2600);break;
      case 'load':case 'single':
        this._noise(t,.11,.045,720,.8,'bandpass',bus);click(t+.1,.13,1900);break;
      case 'unload':case 'eject':
        click(t,.08,2600);click(t+.1,.06,1350);break;
      case 'clear':
        click(t,.11,1400);click(t+.16,.1,2100);click(t+.34,.14,1700);break;
      case 'dryfire':case 'jam':case 'blocked':
        click(t,.085,2700);this._tone(t,.045,.025,290,140,bus);break;
      case 'powder':case 'ram':case 'prime':case 'maintain':case 'inspect':
        this._noise(t,.16,.025,type==='ram'?600:1700,.7,'bandpass',bus);if(type==='prime')click(t+.1,.045,1900);break;
      case 'safety':click(t,.05,3100);break;
      default:click(t,.04,1900);
    }
  }
  impact(material='paper',distance=0,score=0){
    if(!this._ready())return;
    const t=this.context.currentTime+.005+Math.min(Math.max(distance,0)/343,1.5),bus=this._bus(0,.13);
    // Targets remain audible at distance without overwhelming close-range firing.
    const a=1/(1+Math.max(distance,0)*.015);
    if(material==='steel'||material==='metal'){
      this._noise(t,.025,.18*a,2400,1,'bandpass',bus);
      this._tone(t,.55,.095*a,score>=9?1140:860,score>=9?1100:825,bus);
      this._tone(t,.33,.05*a,1540,1510,bus);
    }else if(material==='paper'){
      this._noise(t,.038,.12*a,1900,.8,'highpass',bus);
    }else if(material==='wood'){
      this._noise(t,.065,.13*a,670,.8,'bandpass',bus);this._tone(t,.07,.03*a,170,100,bus);
    }else this._noise(t,.085,.09*a,430,.8,'lowpass',bus);
  }
  dispose(){
    if(this.disposed)return;this.disposed=true;this.active=false;
    if(typeof document!=='undefined')document.removeEventListener('visibilitychange',this._visibility);
    this._suspend();try{this.wind?.stop();}catch{}
    if(this.context)this.context.close().catch(()=>{});this.context=null;this.noise=null;
  }
}
