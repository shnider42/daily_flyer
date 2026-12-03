import {normalizeGunnerBindings} from './keybindings.mjs';
import {getGunshipStation,GUNSHIP_SEATS,GUNSHIP_AIM_LIMITS} from './gunship.mjs';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const continuous=new Set(['aimUp','aimDown','aimLeft','aimRight','fire']);
const seats={seat25:0,seat40:1,seat105:2};
const formTarget=target=>Boolean(target?.isContentEditable||target?.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"]),[role="textbox"]'));
const revokedPointerLocks=new WeakMap();
function pointerLockGuard(document){
  let revoked=revokedPointerLocks.get(document);
  if(!revoked){
    revoked=new WeakSet();revokedPointerLocks.set(document,revoked);
    // Legacy requests have no Promise or request ID. A queued grant can arrive
    // after its controller is destroyed; one weak guard per document releases
    // revoked targets without retaining controllers or calling their UI hooks.
    document.addEventListener('pointerlockchange',()=>{
      if(document.pointerLockElement&&revoked.has(document.pointerLockElement))try{document.exitPointerLock();}catch{}
    });
  }
  return revoked;
}

// The gunner has no flight axes. Aim is a bounded angle in the shared aircraft's
// frame; releasing a thumb holds that angle while the pilot keeps flying.
export class GunnerControls {
  constructor({surface,pad,knob,fire,settings={},onPause,onAction,onAnyGesture,onRelease,onPress,onCancel,onPointerLockChange}){
    Object.assign(this,{surface,pad,knob,fire,settings,onPause,onAction,onAnyGesture,onRelease,onPress,onCancel,onPointerLockChange});
    this.document=surface.ownerDocument||document;this.window=this.document.defaultView||window;
    this.active=false;this.keys=new Set();this.listeners=[];
    this.seats=[...GUNSHIP_SEATS];this.seat=this.seats[0];this.yaw=0;this.pitch=0;this.zoom=false;
    this.padId=this.fireId=this.mouseFireId=null;this.anchor=null;
    this.pointerLockState=this.hasPointerLockAPI()?'unlocked':'unavailable';
    this._lockWanted=false;this._lockRequest=null;this._lockFailure=null;this._lockReleasing=false;this._entryMouseDown=false;this._entryPointerId=null;
    this._pauseRequested=false;this._destroyed=false;this._lockListeners=[];
    this.axes={x:0,y:0};this.refreshBindings();this.bind();
  }
  on(el,event,handler){el.addEventListener(event,handler);this.listeners.push(()=>el.removeEventListener(event,handler));}
  capture(el,id){try{el.setPointerCapture(id);return true;}catch{return false;}}
  release(el,id){if(id===null)return;try{if(el.hasPointerCapture?.(id))el.releasePointerCapture(id);}catch{}}
  owns(id){return [this.padId,this.fireId,this.mouseFireId].includes(id);}
  resetPad(){const id=this.padId;this.padId=null;this.anchor=null;this.axes={x:0,y:0};this.knob.style.transform='translate(-50%,-50%)';this.pad.classList.remove('active');this.release(this.pad,id);}
  resetFire(){const id=this.fireId;this.fireId=this.mouseFireId=null;this.fire.classList.remove('held');this.surface.classList.remove('firing');this.release(this.fire,id);}
  constrain(){
    if(!this.seats.includes(this.seat))this.seat=this.seats[0];
    const limits=getGunshipStation(this.seat).aimLimits||GUNSHIP_AIM_LIMITS;
    this.yaw=clamp(Number.isFinite(this.yaw)?this.yaw:0,limits.yawMin,limits.yawMax);
    this.pitch=clamp(Number.isFinite(this.pitch)?this.pitch:0,limits.pitchMin,limits.pitchMax);
  }
  hasPointerLockAPI(){return typeof this.surface.requestPointerLock==='function'&&typeof this.document.exitPointerLock==='function';}
  setPointerLockState(state){if(this.pointerLockState===state)return;this.pointerLockState=state;if(!this._destroyed)this.onPointerLockChange?.(state);}
  locked(){return this._lockWanted&&this.pointerLockState==='locked'&&this.document.pointerLockElement===this.surface;}
  pause(){if(this._pauseRequested)return;this._pauseRequested=true;this.clear();this.onPause?.();}
  cleanupPointerLockListeners(){
    if(!this._destroyed)return;
    this._lockListeners.splice(0).forEach(remove=>remove());
  }
  releaseNativePointerLock(){
    this._lockWanted=false;this._lockFailure=null;this._entryMouseDown=false;this._entryPointerId=null;
    if(this._lockRequest||this.document.pointerLockElement===this.surface)pointerLockGuard(this.document).add(this.surface);
    if(this._lockRequest)this._lockRequest.cancelled=true;
    if(this.pointerLockState!=='unavailable')this.setPointerLockState('unlocked');
    if(this.document.pointerLockElement===this.surface&&!this._lockReleasing){
      // The browser may grant before its queued change event. Observing our
      // element here settles that request even if both later events see null.
      this._lockRequest=null;
      this._lockReleasing=true;
      try{this.document.exitPointerLock();}catch{this._lockReleasing=false;this.setPointerLockState('unavailable');}
    }
    this.cleanupPointerLockListeners();
  }
  releasePointerLock(){this.clear();}
  failPointerLock(request,error=null){
    const current=this._lockRequest===request;
    if(!current&&(this._lockFailure!==request||this._lockRequest))return;
    if(!request.cancelled&&!this._destroyed&&this.active&&!request.warned&&(error||!request.promise)){
      request.warned=true;
      const name=typeof error?.name==='string'?error.name:'pointerlockerror',message=typeof error?.message==='string'?error.message:'';
      console.warn(`[Skyward] Mouse capture unavailable (${name})${message?': '+message:''}`);
    }
    if(!current)return;
    this._lockRequest=null;this._lockWanted=false;
    this._lockFailure=!request.cancelled&&!this._destroyed?request:null;
    if(!request.cancelled&&!this._destroyed)this.clear({releaseLock:false});
    this.setPointerLockState(request.cancelled?'unlocked':'unavailable');
    this.cleanupPointerLockListeners();
  }
  pointerLockChanged(){
    if(this.document.pointerLockElement===this.surface){
      const request=this._lockRequest;this._lockRequest=null;
      if(!this.active||this._destroyed||!this._lockWanted||request?.cancelled||this._lockReleasing){this.releaseNativePointerLock();return;}
      if(this.pointerLockState==='locked')return;
      this.clear({releaseLock:false});
      if(this.active&&this._lockWanted&&!this._destroyed)this.setPointerLockState('locked');
      else this.releaseNativePointerLock();
    }else if(this._lockReleasing){
      this._lockReleasing=false;this.cleanupPointerLockListeners();
    }else if(this.pointerLockState==='locked'){
      // Escape is often consumed by the browser; loss itself must cancel and
      // pause. The keyboard path shares this latch so it cannot pause twice.
      this.pause();
    }else if(this.document.pointerLockElement&&this._lockRequest){
      this.clear();this.setPointerLockState('unavailable');
    }else if(this._lockRequest?.cancelled&&!this._lockRequest.promise){
      // A grant followed by focus loss may queue two events which both see
      // null. Retire that void request so retry works; the weak guard still
      // catches any truly late grant after this controller has gone away.
      this._lockRequest=null;this.cleanupPointerLockListeners();
    }
  }
  requestPointerLock(){
    if(!this.active||this._destroyed||this._pauseRequested||this._lockRequest||this._lockReleasing)return false;
    if(this.locked())return true;
    this.clear({releaseLock:false});
    if(!this.active||this._destroyed)return false;
    // Never move a lock held by another canvas or embedded game to this one.
    if(!this.hasPointerLockAPI()||this.document.pointerLockElement){this.setPointerLockState('unavailable');return false;}
    const request={cancelled:false,promise:false};this._lockRequest=request;this._lockFailure=null;this._lockWanted=true;
    revokedPointerLocks.get(this.document)?.delete(this.surface);this.setPointerLockState('requesting');
    if(!this.active||this._destroyed||request.cancelled){this._lockRequest=null;this.cleanupPointerLockListeners();return false;}
    try{
      const result=this.surface.requestPointerLock();
      // Older browsers return void and report only document events. Newer
      // browsers additionally return a Promise; neither failure path escapes.
      request.promise=!!result&&typeof result.then==='function';
      if(request.promise)Promise.resolve(result).then(()=>{
        if(this._lockRequest!==request)return;
        if(this.document.pointerLockElement===this.surface)this.pointerLockChanged();
        else{
          this._lockRequest=null;this._lockWanted=false;
          if(!request.cancelled&&!this._destroyed)this.pause();
          else{this.setPointerLockState('unlocked');this.cleanupPointerLockListeners();}
        }
      },error=>this.failPointerLock(request,error));
    }catch(error){this.failPointerLock(request,error);return false;}
    return true;
  }
  bind(){
    for(const [event,handler]of [['pointerlockchange',()=>this.pointerLockChanged()],['pointerlockerror',()=>{if(this._lockRequest)this.failPointerLock(this._lockRequest);}]]){
      this.document.addEventListener(event,handler);this._lockListeners.push(()=>this.document.removeEventListener(event,handler));
    }
    this.on(this.pad,'pointerdown',e=>{
      if(!this.active||this._pauseRequested||e.button>0||this.padId!==null||this.owns(e.pointerId))return;
      if(!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return;
      e.preventDefault();const r=this.pad.getBoundingClientRect();this.anchor={x:e.clientX,y:e.clientY,radius:Math.max(1,Math.min(r.width,r.height)*.38)};
      this.padId=e.pointerId;this.axes={x:0,y:0};this.pad.classList.add('active');
      if(!this.capture(this.pad,e.pointerId)){this.resetPad();return;}this.onAnyGesture?.();
    });
    this.on(this.pad,'pointermove',e=>{
      if(!this.active||e.pointerId!==this.padId||!this.anchor)return;
      if(!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return;
      e.preventDefault();const r=this.anchor.radius;let x=(e.clientX-this.anchor.x)/r,y=(e.clientY-this.anchor.y)/r;
      const length=Math.hypot(x,y);if(length>1){x/=length;y/=length;}
      const dead=clamp((this.settings.deadZone??12)/100,0,.3),curve=v=>Math.abs(v)<=dead?0:Math.sign(v)*(Math.abs(v)-dead)/(1-dead);
      this.axes={x:curve(x),y:-curve(y)};this.knob.style.transform='translate(calc(-50% + '+x*r+'px),calc(-50% + '+y*r+'px))';
    });
    this.on(this.fire,'pointerdown',e=>{
      if(!this.active||this._pauseRequested||e.button>0||this.fireId!==null||this.owns(e.pointerId))return;
      e.preventDefault();this.fireId=e.pointerId;this.fire.classList.add('held');
      if(!this.capture(this.fire,e.pointerId)){this.resetFire();return;}this.onAnyGesture?.();this.onPress?.();
    });
    this.on(this.surface,'pointerdown',e=>{
      if(!this.active||this._pauseRequested||e.pointerType==='touch'||e.button>0||this.locked())return;
      e.preventDefault();this.onAnyGesture?.();this.requestPointerLock();this._entryMouseDown=true;this._entryPointerId=e.pointerId;
    });
    this.on(this.document,'mousemove',e=>{
      if(!this.active||this._pauseRequested||!this.locked()||!Number.isFinite(e.movementX)||!Number.isFinite(e.movementY))return;
      const sensitivity=clamp(this.settings.sensitivity??1,.4,1.8)*(this.zoom?.0007:.0017);
      this.yaw+=clamp(e.movementX,-100,100)*sensitivity;
      this.pitch-=clamp(e.movementY,-100,100)*sensitivity;this.constrain();
    });
    this.on(this.document,'mousedown',e=>{
      if(!this.active||this._pauseRequested||!this.locked()||this._entryMouseDown||e.button!==0||this.mouseFireId!==null)return;
      e.preventDefault();this.mouseFireId='locked';this.surface.classList.add('firing');this.onAnyGesture?.();this.onPress?.();
    });
    this.on(this.document,'mouseup',e=>{
      if(e.button!==0)return;this._entryMouseDown=false;this._entryPointerId=null;
      if(this.mouseFireId!==null){this.resetFire();this.onRelease?.();}
    });
    const end=e=>{
      if(e.pointerId===this._entryPointerId){this._entryMouseDown=false;this._entryPointerId=null;}
      if(e.pointerId===this.padId)this.resetPad();
      if(e.pointerId===this.fireId||e.pointerId===this.mouseFireId){this.resetFire();this.onRelease?.();}
    };
    for(const event of ['pointerup','pointercancel','lostpointercapture'])for(const el of [this.pad,this.fire,this.surface])this.on(el,event,end);
    for(const event of ['pointerup','pointercancel'])this.on(this.window,event,end);
    this.on(this.window,'keydown',e=>{
      if(!this.active||this._pauseRequested)return;
      if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey){this.clear();return;}
      if(formTarget(e.target)){this.clear();return;}
      this.refreshBindings();const action=e.code==='Escape'?'pause':this.codeToAction.get(e.code);
      if(!action)return;e.preventDefault();if(e.repeat)return;this.onAnyGesture?.();
      if(continuous.has(action)){this.keys.add(e.code);if(action==='fire')this.onPress?.();}
      else if(Object.hasOwn(seats,action))this.selectSeat(this.seats[seats[action]]);
      else if(action==='zoom')this.toggleZoom();
      else if(action==='recenter')this.recenter();
      else if(action==='pause')this.pause();
      else this.onAction?.(action);
    });
    this.on(this.window,'keyup',e=>{const fired=this.keys.has(this.keyBindings.fire);this.keys.delete(e.code);if(fired&&!this.keys.has(this.keyBindings.fire))this.onRelease?.();});
    for(const event of ['blur','resize','orientationchange'])this.on(this.window,event,()=>this.clear());
    if(this.window.visualViewport?.addEventListener)this.on(this.window.visualViewport,'resize',()=>this.clear());
    this.on(this.document,'visibilitychange',()=>{if(this.document.hidden)this.clear();});
    this.on(this.document,'focusin',e=>{if(formTarget(e.target))this.clear();});
    this.on(this.surface,'contextmenu',e=>{if(this.active)e.preventDefault();});
  }
  refreshBindings(){
    const bindings=normalizeGunnerBindings(this.settings.gunnerBindings);
    if(this.keyBindings&&Object.entries(bindings).every(([action,code])=>this.keyBindings[action]===code))return;
    this.keyBindings=bindings;this.codeToAction=new Map(Object.entries(bindings).filter(([,code])=>code!==null).map(([action,code])=>[code,action]));this.keys.clear();
  }
  setActive(active){if(this._destroyed||this.active===active)return;this.active=active;if(!active)this.clear();else this._pauseRequested=false;}
  // The app supplies only stations accepted for this participant. Selection
  // shortcuts cannot leave that set; the relay also enforces seat ownership.
  configure({seats:allowed=this.seats,seat=this.seat}={}){
    const next=[...new Set((Array.isArray(allowed)?allowed:[]).filter(id=>typeof id==='string'&&getGunshipStation(id)?.id===id))];
    if(!next.length)return false;
    const selected=next.includes(seat)?seat:next[0];
    if(selected===this.seat&&next.length===this.seats.length&&next.every((id,i)=>id===this.seats[i]))return true;
    this.clear();this.seats=next;this.seat=selected;this.yaw=this.pitch=0;this.zoom=false;this.constrain();return true;
  }
  selectSeat(seat){if(!this.seats.includes(seat))return false;this.clear({cancel:false,releaseLock:false});this.seat=seat;this.constrain();this.onAction?.('seat',this.seat);return true;}
  toggleZoom(){this.zoom=!this.zoom;this.onAction?.('zoom',this.zoom);}
  recenter(){this.yaw=this.pitch=0;this.onAction?.('recenter');}
  reset(input={}){this.clear();this.seat=this.seats.includes(input.seat)?input.seat:this.seats.includes(this.seat)?this.seat:this.seats[0];this.yaw=input.yaw||0;this.pitch=input.pitch||0;this.zoom=false;this.constrain();}
  read(dt=0){
    this.refreshBindings();const down=key=>this.keys.has(this.keyBindings[key])?1:0;
    if(this.active&&!this._pauseRequested){
      const rate=(this.zoom?.28:.6)*clamp(this.settings.sensitivity??1,.4,1.8)*clamp(Number.isFinite(dt)?dt:0,0,.1);
      this.yaw+=clamp(this.axes.x+down('aimRight')-down('aimLeft'),-1,1)*rate;
      this.pitch+=clamp(this.axes.y+down('aimUp')-down('aimDown'),-1,1)*rate;this.constrain();
    }
    return {seat:this.seat,yaw:this.yaw,pitch:this.pitch,fire:this.active&&!this._pauseRequested&&(this.fireId!==null||this.mouseFireId!==null||!!down('fire')),zoom:this.zoom};
  }
  clear({cancel=true,releaseLock=true}={}){this.keys.clear();this.resetPad();this.resetFire();if(releaseLock)this.releaseNativePointerLock();if(cancel&&this.onCancel)this.onCancel();else this.onRelease?.();}
  destroy(){if(this._destroyed)return;this._destroyed=true;this.active=false;this.clear();this.listeners.splice(0).forEach(fn=>fn());this.cleanupPointerLockListeners();}
}
