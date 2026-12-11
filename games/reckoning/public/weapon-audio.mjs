/** Designed firearm palettes from recorded rifle reports and action excerpts.
 * Self-loading and automatic palettes are processed, not exact-model recordings.
 * Source/processing credits live beside the audio assets. The generated buffers
 * are only a loading/failure fallback and quiet trajectory-linked near misses.
 */
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const finite=(value,fallback)=>Number.isFinite(value)?value:fallback;
const ASSETS={
  'shot-1':new URL('./audio/rifle-shot-1.wav',import.meta.url).href,
  'shot-2':new URL('./audio/rifle-shot-2.wav',import.meta.url).href,
  'shot-3':new URL('./audio/rifle-shot-3.wav',import.meta.url).href,
  bolt:new URL('./audio/bolt-cycle.wav',import.meta.url).href,
  reload:new URL('./audio/reload-action.wav',import.meta.url).href,
};
const REFLECTIONS={
  open:[[.13,.055,2800],[.25,.026,1800]],
  trench:[[.034,.115,4200],[.087,.065,2500]],
  village:[[.052,.15,4800],[.145,.075,2700]],
  ruins:[[.041,.16,4400],[.118,.09,2300]],
  forest:[[.085,.052,2400],[.19,.022,1600]],
  winter:[[.08,.025,2100]],
  bocage:[[.075,.045,2700],[.17,.022,1600]],
};
const MAX_GROUPS=12,MAX_SOURCES=56;
const RIFLE={action:'bolt',fallback:'rifle',cycle:.62,rate:.985,level:.73,highpass:45,cutoff:14500,reflectionLength:.48,reflectionLevel:1};
const SUPPORT={action:'automatic',fallback:'machinegun',cycle:.13,rate:.97,level:.66,highpass:65,cutoff:12300,length:.25,reflectionLength:.18,reflectionLevel:.68,decayAt:.044,decayLevel:.28};
const FIREARMS={
  rifle:RIFLE,
  carbine:{...RIFLE,legacyCarbine:true,fallback:'carbine',cycle:.35,rate:1.035,level:.73*.96,highpass:80,length:1.12},
  g98:{...RIFLE,cycle:1.35},
  kar98k:{...RIFLE,cycle:1.25,rate:1,highpass:55,length:1.35},
  g43:{action:'self-loading',fallback:'self-loading',cycle:.34,rate:1.015,level:.7,highpass:65,cutoff:11200,length:.92,reflectionLength:.36,reflectionLevel:.95},
  mp40:{action:'automatic',fallback:'automatic',cycle:.12,rate:1.11,level:.52,highpass:150,cutoff:6800,length:.19,reflectionLength:.13,reflectionLevel:.55,decayAt:.035,decayLevel:.24},
  mg08:{...SUPPORT,cycle:.15,rate:.91,highpass:45,length:.29,decayAt:.058,decayLevel:.31},
  mg0815:{...SUPPORT,cycle:.15,rate:.94,highpass:50,length:.28,decayAt:.052},
  mg34:{...SUPPORT,cycle:.09,rate:1.005,length:.19,decayAt:.033,decayLevel:.23},
  mg42:{...SUPPORT,cycle:.06,rate:1.085,level:.61,highpass:90,length:.125,decayAt:.022,decayLevel:.19,reflectionLength:.095,reflectionLevel:.5},
  springfield:{...RIFLE,cycle:1.3,rate:1.012,highpass:55,length:1.32},
  garand:{action:'self-loading',fallback:'self-loading',cycle:.32,rate:1.035,level:.71,highpass:75,cutoff:12800,length:.76,reflectionLength:.32,reflectionLevel:.92},
  thompson:{action:'automatic',fallback:'automatic',cycle:.1,rate:.98,level:.55,highpass:120,cutoff:7400,length:.21,reflectionLength:.14,reflectionLevel:.58,decayAt:.032,decayLevel:.27},
  bar1918:{...SUPPORT,cycle:.13,rate:.945,level:.69,length:.32,decayAt:.055,decayLevel:.3},
  bar:{...SUPPORT,cycle:.13,rate:.96,level:.69,length:.3,decayAt:.05,decayLevel:.3},
  leeEnfield:{...RIFLE,cycle:1.15,rate:1.025,highpass:65,length:1.24},
  lewis:{...SUPPORT,cycle:.13,rate:.975,highpass:85,length:.27},
  bren:{...SUPPORT,cycle:.12,rate:.985,level:.68,highpass:80,length:.26},
  berthier:{...RIFLE,cycle:1.4,rate:.96,highpass:40,length:1.4},
  chauchat:{...SUPPORT,cycle:.25,rate:.925,level:.69,highpass:50,length:.41,decayAt:.065,decayLevel:.35,reflectionLength:.26},
  mosin:{...RIFLE,cycle:1.3,rate:.97,level:.76,highpass:40,length:1.45},
  ppsh:{action:'automatic',fallback:'automatic',cycle:.075,rate:1.2,level:.5,highpass:210,cutoff:8900,length:.135,reflectionLength:.09,reflectionLevel:.48,decayAt:.022,decayLevel:.22},
  dp27:{...SUPPORT,cycle:.12,rate:.955,level:.68,highpass:70,length:.27},
  wz29:{...RIFLE,cycle:1.3,rate:1.005,highpass:55,length:1.32},
  wz28:{...SUPPORT,cycle:.13,rate:.95,level:.68,length:.3},
};
export const FIREARM_AUDIO_PROFILES=Object.freeze(Object.fromEntries(Object.entries(FIREARMS).map(([key,profile])=>[key,Object.freeze(profile)])));
const ACTION_PROFILE={bolt:'kar98k','self-loading':'g43',automatic:'mp40'};
function firearm(detail){
  if(Object.hasOwn(FIREARMS,detail.weapon))return FIREARMS[detail.weapon];
  return FIREARMS[ACTION_PROFILE[detail.weapon]||ACTION_PROFILE[detail.action]]||RIFLE;
}

export class WeaponAudio {
  constructor(context,output,{fetcher=globalThis.fetch,assets=ASSETS,random=Math.random,fallbacks=null}={}){
    this.context=context;this.output=output;this.fetcher=fetcher;this.assets=assets;this.random=random;
    this.samples=new Map();this.groups=new Set();this.lastEvents=new Map();this.lastVariant=-1;
    this.requests=new Set();this.loading=null;this.destroyed=false;
    this.fallback=fallbacks||this.createFallbacks();
  }

  load(){
    if(this.destroyed)return Promise.resolve(0);
    if(this.loading)return this.loading;
    if(typeof this.fetcher!=='function')return Promise.resolve(0);
    this.loading=Promise.allSettled(Object.entries(this.assets).map(async([id,url])=>{
      const controller=new AbortController();this.requests.add(controller);
      const timeout=setTimeout(()=>controller.abort(),10000);timeout.unref?.();
      try{
        const response=await this.fetcher(url,{signal:controller.signal,cache:'force-cache'});
        if(!response.ok)throw Error('Audio download failed');
        const encoded=await response.arrayBuffer();
        if(this.destroyed)return;
        const decoded=await this.context.decodeAudioData(encoded);
        if(this.destroyed)return;
        if(decoded.numberOfChannels===1)this.samples.set(id,decoded);
        else{
          const mono=this.context.createBuffer(1,decoded.length,decoded.sampleRate),data=mono.getChannelData(0);
          for(let channel=0;channel<decoded.numberOfChannels;channel++){
            const source=decoded.getChannelData(channel);
            for(let i=0;i<data.length;i++)data[i]+=source[i]/decoded.numberOfChannels;
          }
          this.samples.set(id,mono);
        }
      }finally{clearTimeout(timeout);this.requests.delete(controller);}
    })).then(()=>this.samples.size);
    return this.loading;
  }

  createFallbacks(){
    const ctx=this.context,sr=ctx.sampleRate,buffers={};
    const create=(name,duration,generate)=>{
      const buffer=ctx.createBuffer(1,Math.ceil(sr*duration),sr),data=buffer.getChannelData(0);
      let peak=0;
      for(let i=0;i<data.length;i++){data[i]=generate(i/sr,i);peak=Math.max(peak,Math.abs(data[i]));}
      const scale=peak>.001?.78/peak:1;
      for(let i=0;i<data.length;i++)data[i]*=scale;
      buffers[name]=buffer;
    };
    for(const [name,body,length] of [['rifle',.066,.85],['carbine',.048,.85],['self-loading',.057,.72],['automatic',.028,.24],['machinegun',.055,.45]]){
      let low=0,grain=0;
      create(name,length,(t)=>{
        const noise=this.random()*2-1;low+=(noise-low)*.075;grain+=(noise-grain)*.38;
        const attack=Math.min(1,t/.00035),tail=Math.max(0,1-t/length),weight=name==='automatic'?.58:1;
        // Broadband pressure onset and damped body; no swept oscillator pitch.
        return attack*tail*(noise*.62*Math.exp(-t/.0045)+grain*.46*Math.exp(-t/.023)
          +low*1.55*weight*Math.exp(-t/body)+Math.sin(t*2*Math.PI*(name==='automatic'?158:104))*.075*weight*Math.exp(-t/.035)
          +low*.24*weight*Math.exp(-t/(name==='automatic'?.065:.19)));
      });
    }
    let metal=0;
    create('mechanism',.24,(t)=>{
      const noise=this.random()*2-1;metal+=(noise-metal)*.23;
      const snap=Math.exp(-t/.008)+.48*Math.exp(-Math.abs(t-.092)/.009)+.7*Math.exp(-Math.abs(t-.178)/.006);
      return(noise-metal)*snap*.52+metal*.12*Math.exp(-t/.09);
    });
    create('near-miss',.075,t=>{
      const envelope=Math.min(1,t/.0004)*Math.exp(-t/.009);
      return(this.random()*2-1)*envelope;
    });
    return buffers;
  }

  acousticContext(detail={},kind='shot',volume=1){
    const player=detail.isPlayer===true||(detail.isPlayer!==false&&detail.distanceMeters===undefined&&kind!=='enemy-shot');
    const distance=player?0:clamp(finite(detail.distanceMeters,75),0,500);
    const occluded=!!detail.occluded;
    const terrain=Object.hasOwn(REFLECTIONS,detail.environment)?detail.environment:'open';
    const attenuation=player?1:Math.pow(1+distance/24,-.78);
    return{
      player,distance,terrain,occluded,
      gain:clamp(finite(volume,1),0,1.2)*attenuation*(occluded?.55:1),
      pan:player?0:clamp(finite(detail.pan,0),-1,1),
      delay:player?0:Math.min(.24,distance/343),
      cutoff:occluded?1050:Math.max(1800,14500/(1+distance/44))*(terrain==='forest'?.87:terrain==='winter'?.92:1),
    };
  }

  group(priority,sourceId){
    const count=()=>[...this.groups].reduce((sum,group)=>sum+group.entries.size,0);
    while(this.groups.size>=MAX_GROUPS||count()>MAX_SOURCES-8){
      const ordered=[...this.groups].sort((a,b)=>a.priority-b.priority||a.created-b.created);
      this.dispose(ordered[0]);
    }
    const group={priority,sourceId,created:this.context.currentTime,entries:new Set(),ended:false};
    this.groups.add(group);return group;
  }

  dispose(group){
    if(!group||group.ended)return;
    for(const entry of [...group.entries])this.endEntry(group,entry,true);
    group.ended=true;this.groups.delete(group);
  }

  endEntry(group,entry,stop=false){
    entry.source.onended=null;
    if(stop)try{entry.source.stop();}catch{/* A source may already have ended. */}
    try{entry.source.disconnect();}catch{/* Already disconnected. */}
    for(const node of entry.nodes)try{node.disconnect();}catch{/* Already disconnected. */}
    group.entries.delete(entry);
    if(!group.entries.size){group.ended=true;this.groups.delete(group);}
  }

  cancelMechanics(sourceId){
    for(const group of [...this.groups])if(group.sourceId===sourceId){
      for(const entry of [...group.entries])if(entry.role==='mechanism')this.endEntry(group,entry,true);
    }
  }

  playBuffer(group,buffer,{delay=0,gain=1,pan=0,cutoff=14000,highpass=45,rate=1,duration,offset=0,attack=0,decayAt=0,decayLevel=1,role='report'}={}){
    if(this.destroyed||group.ended||!buffer||gain<=0)return;
    const ctx=this.context,when=ctx.currentTime+Math.max(0,delay);
    const speed=clamp(rate,.5,2.5),available=Math.max(0,buffer.duration-offset);
    const length=Math.min(finite(duration,available/speed),available/speed);
    if(length<.004)return;
    const source=ctx.createBufferSource();
    source.buffer=buffer;source.playbackRate.setValueAtTime(speed,when);
    const low=ctx.createBiquadFilter();low.type='lowpass';low.Q.value=.55;low.frequency.setValueAtTime(clamp(cutoff,500,ctx.sampleRate*.46),when);
    const high=ctx.createBiquadFilter();high.type='highpass';high.Q.value=.55;high.frequency.setValueAtTime(highpass,when);
    const envelope=ctx.createGain();
    envelope.gain.setValueAtTime(attack>0?0:gain,when);
    if(attack>0)envelope.gain.linearRampToValueAtTime(gain,when+Math.min(attack,length*.2));
    const tailLevel=gain*clamp(decayLevel,.02,1);
    if(decayAt>0)envelope.gain.exponentialRampToValueAtTime(tailLevel,when+Math.min(decayAt,length*.5));
    envelope.gain.setValueAtTime(decayAt>0?tailLevel:gain,when+Math.max(.001,length-Math.min(.035,length*.25)));
    envelope.gain.linearRampToValueAtTime(0,when+length);
    source.connect(high);high.connect(low);low.connect(envelope);
    const nodes=[high,low,envelope];
    if(ctx.createStereoPanner){
      const panner=ctx.createStereoPanner();panner.pan.setValueAtTime(clamp(pan,-1,1),when);
      envelope.connect(panner);panner.connect(this.output);nodes.push(panner);
    }else envelope.connect(this.output);
    const entry={source,nodes,role};group.entries.add(entry);
    source.onended=()=>this.endEntry(group,entry);
    source.start(when,Math.max(0,offset),length*speed);source.stop(when+length+.01);
  }

  admitted(kind,sourceId,interval){
    if(this.destroyed)return false;
    const key=kind+':'+sourceId,now=this.context.currentTime;
    if(now-(this.lastEvents.get(key)??-100)<interval)return false;
    this.lastEvents.set(key,now);
    if(this.lastEvents.size>80)for(const [id,time] of this.lastEvents)if(now-time>5)this.lastEvents.delete(id);
    while(this.lastEvents.size>128)this.lastEvents.delete(this.lastEvents.keys().next().value);
    return true;
  }

  shot(kind,volume,detail={}){
    const sourceId=detail.sourceId??(kind==='enemy-shot'?'enemy':'player');
    if(!this.admitted('shot',sourceId,.045))return false;
    const sound=this.acousticContext(detail,kind,volume);
    if(sound.gain<.001)return false;
    this.cancelMechanics(sourceId);
    const profile=firearm(detail),carbine=profile.legacyCarbine;
    const cycle=clamp(finite(detail.cycleDuration,profile.cycle),profile.action==='automatic'?.045:profile.action==='self-loading'?.14:.3,3);
    const cycleScale=cycle/(carbine?.35:.62);
    const recordings=['shot-1','shot-2','shot-3'].map(id=>this.samples.get(id)).filter(Boolean);
    let variant=Math.floor(this.random()*recordings.length);
    if(recordings.length>1&&variant===this.lastVariant)variant=(variant+1)%recordings.length;
    this.lastVariant=variant;
    const buffer=recordings[variant]||this.fallback[profile.fallback];
    const rate=profile.rate*(.985+this.random()*.03);
    const group=this.group(sound.player?2:sound.distance<35?1:0,sourceId);
    const gain=profile.level*sound.gain,delay=sound.delay;
    this.playBuffer(group,buffer,{delay,gain,pan:sound.pan,cutoff:Math.min(sound.cutoff,profile.cutoff),rate,
      highpass:profile.highpass,duration:profile.length,decayAt:profile.decayAt,decayLevel:profile.decayLevel});
    // Reflections keep the source direction; their softer diffuse return is
    // different in a trench, masonry, vegetation and snow.
    for(const [after,amount,cutoff] of REFLECTIONS[sound.terrain]){
      this.playBuffer(group,buffer,{delay:delay+after,gain:gain*amount*profile.reflectionLevel,pan:sound.pan*.72,
        cutoff:Math.min(cutoff,sound.cutoff*.8),rate:rate*.97,duration:profile.reflectionLength,highpass:Math.max(95,profile.highpass),
        decayAt:profile.decayAt,decayLevel:profile.decayLevel});
    }
    if(sound.distance<48&&!sound.occluded){
      const bolt=this.samples.get('bolt'),options={role:'mechanism',attack:.002,
        pan:sound.pan*.8,cutoff:Math.min(sound.cutoff,carbine?5500:4800),highpass:220};
      if(profile.action!=='bolt'){
        // Short receiver motion is designed from action excerpts. It is not
        // a sped-up manual cycle or a claim of an authentic MP40/G43 recording.
        const automatic=profile.action==='automatic',action=bolt&&bolt.duration>=1.1?bolt:this.fallback.mechanism;
        const closeOffset=action===bolt?.905:.178;
        const mechanics={...options,cutoff:Math.min(sound.cutoff,automatic?4100:5600),highpass:automatic?330:250,rate:automatic?1.12:1.035};
        this.playBuffer(group,action,{...mechanics,delay:delay+Math.min(automatic?.014:.018,cycle*.12),
          offset:0,duration:Math.min(automatic?.024:.035,cycle*.19),gain:(automatic?.074:.078)*sound.gain});
        this.playBuffer(group,action,{...mechanics,delay:delay+Math.min(automatic?.061:.066,cycle*.51),
          offset:closeOffset,duration:Math.min(automatic?.032:.062,cycle*.27),gain:(automatic?.068:.072)*sound.gain});
      // Use the actual action transients, leaving out pauses in the recording.
      // Keeping near-original pitch preserves metal weight at gameplay cadence.
      }else if(bolt&&bolt.duration>=1.1){
        this.playBuffer(group,bolt,{...options,delay:delay+(carbine?.055:.17)*cycleScale,gain:.1*sound.gain,
          offset:0,duration:carbine?.075:.13,rate:carbine?1.04:1});
        this.playBuffer(group,bolt,{...options,delay:delay+(carbine?.14:.36)*cycleScale,gain:.085*sound.gain,
          offset:.905,duration:carbine?.17:.205,rate:carbine?1.04:1});
      }else this.playBuffer(group,this.fallback.mechanism,{...options,delay:delay+(carbine?.07:.2)*cycleScale,
        gain:.1*sound.gain,duration:carbine?.19:.24,rate:carbine?1.04:1});
    }
    if(detail.nearMiss&&!sound.player){
      const miss=typeof detail.nearMiss==='object'?detail.nearMiss:{};
      this.playBuffer(group,this.fallback['near-miss'],{delay:.008,gain:.12*clamp(finite(miss.intensity,.6),0,1),
        pan:clamp(finite(miss.pan,sound.pan),-1,1),cutoff:11000,highpass:1700,duration:.045});
    }
    return true;
  }

  reload(volume,detail={}){
    const sourceId=detail.sourceId??'player';
    if(!this.admitted('reload',sourceId,.15))return false;
    const sound=this.acousticContext(detail,'shot',volume);
    if(sound.gain<.001)return false;
    this.cancelMechanics(sourceId);
    const duration=clamp(finite(detail.duration,2.3),.5,10),profile=firearm(detail),carbine=profile.legacyCarbine;
    const automatic=profile.action==='automatic',receiver=profile.action!=='bolt';
    const mechanicRate=carbine?1.025:automatic?1.08:receiver?1.035:1;
    const group=this.group(sound.player?2:0,sourceId),clip=this.samples.get('reload');
    const options={role:'mechanism',attack:.002,pan:sound.pan,cutoff:Math.min(sound.cutoff,6000),highpass:190};
    if(clip&&clip.duration>=1.3){
      const bolt=this.samples.get('bolt'),action=bolt&&bolt.duration>=1.1?bolt:this.fallback.mechanism;
      const closeOffset=action===bolt?.905:0;
      // The loaded phrase contains handling pauses. Sequence its distinct
      // transients to the reload timer instead of stretching its pitch/speed.
      for(const [fraction,offset,length,level] of [[.025,0,.22,.15],[.36,.28,.23,.12],[.64,.83,.19,.13]]){
        this.playBuffer(group,clip,{...options,delay:sound.delay+duration*fraction,
          offset,duration:Math.min(length,duration*.2),gain:level*sound.gain,rate:mechanicRate});
      }
      this.playBuffer(group,action,{...options,delay:sound.delay+duration*.86,
        offset:closeOffset,duration:Math.min(automatic?.065:receiver?.085:.205,duration*.12),gain:.13*sound.gain,rate:mechanicRate});
    }else{
      for(const [fraction,level,rate] of [[.025,.19,.9],[.32,.1,carbine?.95:1.1],[.53,.075,1.25],[.83,.2,1.05]]){
        this.playBuffer(group,this.fallback.mechanism,{...options,delay:sound.delay+duration*fraction,gain:level*sound.gain,
          cutoff:Math.min(sound.cutoff,automatic?4300:5200),rate,duration:Math.min(receiver?.085:.18,duration*.12)});
      }
    }
    return true;
  }

  nearMiss(volume,detail={}){
    const id=detail.sourceId??'incoming';
    if(!this.admitted('near-miss',id,.08))return false;
    const gain=.12*clamp(finite(volume,1),0,1);
    if(gain<.001)return false;
    const group=this.group(2,id);
    this.playBuffer(group,this.fallback['near-miss'],{gain,
      pan:clamp(finite(detail.pan,0),-1,1),highpass:1700,cutoff:11000,duration:.045});
    return true;
  }

  stopAll(){for(const group of [...this.groups])this.dispose(group);this.lastEvents.clear();}
  destroy(){
    if(this.destroyed)return;
    this.destroyed=true;this.stopAll();
    for(const controller of this.requests)controller.abort();this.requests.clear();
    this.samples.clear();this.fallback={};
  }
}
