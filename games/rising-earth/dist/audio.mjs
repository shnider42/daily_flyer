// Original procedural sound design. No extracted game audio or remote requests.
export class GameAudio {
  constructor(){this.context=null;this.master=null;this.volume=.45;this.lastStep=0;}
  unlock(){
    if(this.unavailable)return;
    try{
    if(!this.context){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;this.context=new AC();this.master=this.context.createGain();this.master.gain.value=this.volume;this.master.connect(this.context.destination);}
    if(this.context.state==='suspended')this.context.resume().catch(()=>{});
    }catch{this.unavailable=true;this.context=null;this.master=null;}
  }
  setVolume(v){this.volume=v;if(this.master)this.master.gain.setTargetAtTime(v,this.context.currentTime,.03);}
  tone(freq,end,duration=.2,type='sine',volume=.18,delay=0){
    if(!this.context||this.context.state!=='running'||!this.volume)return;
    const t=this.context.currentTime+delay,o=this.context.createOscillator(),g=this.context.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),t+duration);g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(volume,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+duration);o.connect(g);g.connect(this.master);o.start(t);o.stop(t+duration+.02);o.onended=()=>{o.disconnect();g.disconnect();};
  }
  noise(duration=.15,volume=.12,frequency=1100){
    if(!this.context||this.context.state!=='running'||!this.volume)return;
    const c=this.context,b=c.createBuffer(1,Math.floor(c.sampleRate*duration),c.sampleRate),a=b.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*Math.pow(1-i/a.length,1.7);
    const s=c.createBufferSource(),g=c.createGain(),f=c.createBiquadFilter();s.buffer=b;f.type='lowpass';f.frequency.value=frequency;g.gain.value=volume;s.connect(f);f.connect(g);g.connect(this.master);s.start();s.onended=()=>{s.disconnect();f.disconnect();g.disconnect();};
  }
  play(kind,power=1){
    if(kind==='swing'){this.noise(.12,.13,1900);this.tone(260,85,.12,'triangle',.07);}
    if(kind==='hit'){this.noise(.16,.25*power,2000);this.tone(120,35,.15,'sine',.38*power);this.tone(420,80,.07,'triangle',.1);}
    if(kind==='blast'){this.tone(750,150,.26,'sawtooth',.075);this.tone(1200,480,.17,'sine',.13);this.noise(.17,.08,4000);}
    if(kind==='explode'){this.noise(.5,.34,1500);this.tone(80,24,.45,'sine',.35);}
    if(kind==='dodge'){this.noise(.22,.17,3400);this.tone(420,170,.18,'triangle',.07);}
    if(kind==='charge'){this.tone(95,170,.7,'sawtooth',.035);this.tone(190,340,.7,'sine',.07);}
    if(kind==='disc-charge'){this.tone(360,1100,.6,'sine',.09);this.tone(720,1400,.5,'triangle',.035);}
    if(kind==='disc'){this.noise(.35,.1,5000);this.tone(1450,650,.4,'triangle',.08);}
    if(kind==='beam'){this.noise(.85,.26,2700);this.tone(160,65,.8,'sawtooth',.1);this.tone(740,320,.65,'sine',.15);}
    if(kind==='pickup'){[440,660,880].forEach((f,i)=>this.tone(f,f,.15,'sine',.11,i*.09));}
    if(kind==='level'){[330,440,554,660,880].forEach((f,i)=>this.tone(f,f*.99,.32,'triangle',.12,i*.11));}
    if(kind==='ui'){this.tone(600,800,.07,'sine',.05);}
    if(kind==='block'){this.noise(.12,.1,3400);this.tone(650,180,.14,'triangle',.15);}
    if(kind==='step'){this.noise(.065,.025,800);}
  }
}
