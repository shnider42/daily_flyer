import {basisFromOrientation,orientationFromPose} from './orientation.mjs';
import {sampleNuclearExposure,sampleNuclearFlash} from './nuclear-aftermath.mjs';

const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const point=value=>value&&['x','y','z'].every(key=>Number.isFinite(value[key]));
const keyOf=effect=>String(effect.id??`${effect.payload}:${effect.x}:${effect.y}:${effect.z}`);
const quiet=()=>({flash:0,afterimage:0,radiation:0,noise:0,geigerLevel:0,visible:false,title:'',detail:'',clearing:false,distance:Infinity,level:'clear',noiseStep:0,exposure:0});

/** Camera-local light exposure; the aircraft's attitude is only a fallback.
 * A tail camera, inverted cockpit and gunner station each keep their own view. */
export function nuclearView(listener,camera){
  const matrix=camera?.matrixWorld?.elements;
  const forward=matrix?.length===16?{x:-matrix[8],y:-matrix[9],z:-matrix[10]}
    :point(camera?.forward)?camera.forward:basisFromOrientation(orientationFromPose(listener)).forward;
  return {eye:point(camera?.position)?camera.position:listener,forward};
}

/** Presentation only. Initial exposure is latched once, so turning back toward
 * an old cloud cannot replay a flash and looking away cannot erase an afterimage.
 * No visual preference changes exposure or authoritative mission rules. */
export class NuclearFeedback{
  constructor(){this.reset();}
  reset(sim){return this._reset(sim,!!sim);}
  _reset(sim,consumeExisting){
    this.sim=sim;this.identity=null;this.lastTime=finite(sim?.time);this.seen=new Set();this.impulses=[];
    this.radiation=0;this.previousExposure=0;this.trend=0;
    if(consumeExisting)for(const effect of sim.effects||[])if(effect.type==='nuclear')this.seen.add(keyOf(effect));
    return this;
  }
  update(sim,elapsed,options={}){
    if(!sim?.player){this.reset();return quiet();}
    const listener=options.listener||sim.player,settings=options.settings||{},time=finite(sim.time);
    const identity=`${sim.multiplayer?.runId||sim.mission?.id||''}:${listener.id||'local'}:${listener.lifeId||1}`;
    if(sim!==this.sim)this._reset(sim,false);
    // Guest prediction can run slightly ahead of the next host snapshot. That
    // ordinary correction is not a checkpoint and must not erase an afterimage.
    const rewindTolerance=sim.worldAuthority===false?.65:1e-6;
    if(sim===this.sim&&((this.identity!==null&&identity!==this.identity)||time+rewindTolerance<this.lastTime))this._reset(sim,true);
    this.identity=identity;this.lastTime=time;
    const dt=clamp(finite(elapsed),0,.2),suspended=!!options.suspended;
    const dead=listener.alive===false||listener.crashed||finite(listener.health,1)<=0;
    const effects=sim.effects||[],view=nuclearView(listener,options.camera);
    for(const effect of effects){
      if(effect.type!=='nuclear')continue;
      const key=keyOf(effect);if(this.seen.has(key))continue;this.seen.add(key);
      if(suspended||dead||!point(view.eye))continue;
      // The raw exposure deliberately ignores the user's presentation settings;
      // this allows the slider to be changed without replaying the detonation.
      const sample=sampleNuclearFlash([effect],view.eye,view.forward,{flashIntensity:1,reducedMotion:false});
      if(sample.exposure>.002&&finite(effect.age)<finite(sample.flashDuration,1)){
        this.impulses.push({id:key,born:time-Math.max(0,finite(effect.age)),strength:clamp(sample.exposure,0,1),
          flashDuration:Math.max(.2,finite(sample.flashDuration,1.8)),afterimageDuration:Math.max(1,finite(sample.afterimageDuration,8))});
      }
    }
    this.impulses=this.impulses.filter(impulse=>time-impulse.born<impulse.afterimageDuration).slice(-8);
    if(this.seen.size>192){
      const active=new Set(effects.filter(effect=>effect.type==='nuclear').map(keyOf));
      this.seen=new Set([...this.seen].filter(id=>active.has(id)).concat([...this.seen].slice(-96)));
    }
    if(suspended||dead){
      // Pause hides presentation at the frozen simulation time. Keep an
      // existing exposure for resume; unseen paused effects were consumed above.
      if(dead)this.impulses.length=0;
      this.radiation=0;this.previousExposure=0;this.trend=0;return quiet();
    }
    let flash=0,afterimage=0,exposure=0;
    for(const impulse of this.impulses){
      const age=Math.max(0,time-impulse.born),bright=clamp(1-age/impulse.flashDuration,0,1);
      const recovery=clamp(1-age/impulse.afterimageDuration,0,1);
      flash=Math.max(flash,impulse.strength*Math.pow(bright,1.7));
      afterimage=Math.max(afterimage,impulse.strength*Math.pow(recovery,1.65)*(1-Math.exp(-age*2.5)));
      exposure=Math.max(exposure,impulse.strength*recovery);
    }
    const flashGain=clamp(finite(settings.nuclearFlashIntensity,70)/100,0,1),reduced=!!settings.reducedMotion;
    flash*=flashGain*(reduced?.14:.98);afterimage*=flashGain*(reduced?.08:.46);
    const environment=sampleNuclearExposure(effects,listener,sim.mission?.weather||{});
    const target=clamp(finite(environment.intensity),0,1),slew=target>this.radiation?.22:.65;
    this.radiation+=(target-this.radiation)*(1-Math.exp(-dt/slew));
    if(target===0&&this.radiation<.003)this.radiation=0;
    this.trend+=(target-this.previousExposure-this.trend)*(1-Math.exp(-dt*3));this.previousExposure=target;
    const radiation=this.radiation,nearest=environment.nearest;
    const clearing=target<radiation-.018||this.trend<-.0015;
    const level=target>=.72?'extreme':target>=.32?'danger':target>=.035?'elevated':'clear';
    const visible=radiation>.025||exposure>.12;
    let title='',detail='';
    if(radiation>.025){
      title=level==='extreme'?'RADIATION · EXTREME':level==='danger'?'RADIATION · HIGH':'RADIATION DETECTED';
      const proximity=nearest&&Number.isFinite(nearest.distance)?`${(nearest.distance/1000).toFixed(1)} km from burst`:'Contaminated air';
      detail=`${clearing?'EXPOSURE FALLING':'TURN CLEAR OF PLUME'} · ${proximity}`;
    }else if(exposure>.12){title=flash>.07?'FLASH EXPOSURE':'VISION RECOVERING';detail='Keep flying · instruments remain available';}
    return {flash:clamp(flash,0,.98),afterimage:clamp(afterimage,0,.5),radiation,
      noise:radiation*(reduced?.055:.14),geigerLevel:radiation,visible,title,detail,clearing,
      distance:finite(nearest?.distance,Infinity),level,noiseStep:reduced?0:Math.floor(time*7)%64,exposure};
  }
}

/** Mount once, then update only changed values. The wash sits beneath the flight
 * HUD and has no hit targets; it cannot steal a touch stick or a mouse gesture. */
export class NuclearOverlay{
  constructor(container){
    this.container=container;this.last=new Map();
    if(!container)return;
    container.classList.add('nuclear-feedback');container.hidden=true;
    container.innerHTML='<div class="nuclear-flash" aria-hidden="true"></div><div class="nuclear-afterimage" aria-hidden="true"></div><div class="nuclear-radiation-edge" aria-hidden="true"></div><div class="nuclear-scintillation" aria-hidden="true"></div><div class="nuclear-meter" hidden><strong role="status" aria-live="polite"></strong><span></span><i aria-hidden="true"><b></b></i></div>';
    this.flash=container.querySelector('.nuclear-flash');this.afterimage=container.querySelector('.nuclear-afterimage');
    this.edge=container.querySelector('.nuclear-radiation-edge');this.noise=container.querySelector('.nuclear-scintillation');
    this.meter=container.querySelector('.nuclear-meter');this.title=this.meter.querySelector('strong');
    this.detail=this.meter.querySelector('span');this.bar=this.meter.querySelector('b');
  }
  paint(state){
    if(!this.container)return;
    const s=state||quiet(),changed=(key,value,write)=>{if(this.last.get(key)!==value){this.last.set(key,value);write(value);}};
    const shown=s.visible||s.flash>.002||s.afterimage>.002||s.radiation>.005;
    changed('hidden',!shown,value=>this.container.hidden=value);
    if(!shown)return;
    for(const [key,node,value]of [['flash',this.flash,s.flash],['afterimage',this.afterimage,s.afterimage],['edge',this.edge,s.radiation*.6],['noise',this.noise,s.noise]])
      changed(key,clamp(finite(value),0,1).toFixed(3),value=>node.style.opacity=value);
    changed('step',s.noiseStep,value=>this.noise.style.backgroundPosition=`${value*17%128}px ${value*29%128}px`);
    changed('meter',!s.visible,value=>this.meter.hidden=value);
    changed('title',s.title,value=>this.title.textContent=value);
    changed('detail',s.detail,value=>this.detail.textContent=value);
    changed('level',s.level,value=>this.meter.dataset.level=value);
    changed('bar',Math.round(s.radiation*100),value=>this.bar.style.transform=`scaleX(${value/100})`);
  }
}
