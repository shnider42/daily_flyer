import { getWeapon } from './content.mjs';
import { getHandlingProfile, getHandlingPhase } from './handling.mjs';
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const detached = new Set(['magazine','clip','belt']);
const manual = new Set(['bolt','lever','pump']);
const feedNames = {magazine:'magazine',clip:'clip',belt:'belt',tube:'tube',stripper:'internal magazine',reservoir:'BB reservoir',muzzle:'barrel'};
const operationFields = ['chamber','rounds','feedInserted','actionOpen','needsCycle','jammed','powder','projectile','rammed','primed','condition','heat'];
const immediateActions = new Set(['aim','inspect','safety','fire']);
const timedActions = new Set(['load','unload','cycle','open','close','eject','single','clear','maintain','powder','ram','prime']);
function seeded(seed){let s=(seed>>>0)||1;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s>>>0)/4294967296;};}
/** Independent, persistent firearm game state. UI may invoke every action at any time. */
export class Firearm {
  constructor(weapon,options={}){
    this.weapon=typeof weapon==='string'?getWeapon(weapon):weapon;
    if(!this.weapon) throw new TypeError('Firearm requires a weapon definition');
    this.rng=options.rng || (options.seed!==undefined?seeded(options.seed):Math.random);
    this.jamsEnabled=options.jams!==false;
    this.condition=clamp(options.condition??.96,0,1);
    this.chamber='empty';this.rounds=0;this.feedInserted=!detached.has(this.weapon.feed);
    this.actionOpen=false;this.needsCycle=true;this.safety=false;this.jammed=false;
    this.aiming=false;this.inspecting=false;this.cooldown=0;this.shots=0;this.heat=0;
    this.powder=false;this.projectile=false;this.rammed=false;this.primed=false;
    this._events=[];this.operation=null;this._operationSerial=0;
    if(options.prepared) this.prepare();
  }
  get ready(){
    if(this.operation||this.safety||this.jammed||this.actionOpen||this.cooldown>0) return false;
    if(this.weapon.action==='muzzle') return this.powder&&this.projectile&&this.rammed&&this.primed;
    return !this.needsCycle&&(this.weapon.openBolt?this.feedInserted&&this.rounds>0:this.chamber==='live');
  }
  get snapshot(){
    const operation=this.operationSnapshot;
    let status=operation?operation.phaseLabel:this.jammed?'Jammed':this.safety?'Safety on':this.actionOpen?'Action open':this.ready?'Ready':this.weapon.action==='muzzle'?(this.projectile?'Projectile loaded':'Barrel empty'):this.chamber==='spent'?'Spent case':this.needsCycle?'Action uncocked':this.chamber==='live'?'Round chambered':'Chamber empty';
    return {weaponId:this.weapon.id,chamber:this.chamber,rounds:this.rounds,capacity:this.weapon.capacity,feedInserted:this.feedInserted,actionOpen:this.actionOpen,needsCycle:this.needsCycle,safety:this.safety,jammed:this.jammed,aiming:this.aiming,inspecting:this.inspecting,condition:this.condition,cooldown:this.cooldown,shots:this.shots,heat:this.heat,powder:this.powder,projectile:this.projectile,rammed:this.rammed,primed:this.primed,ready:this.ready,feedLabel:feedNames[this.weapon.feed],status,operation};
  }
  get operationSnapshot(){
    const op=this.operation;if(!op)return null;
    const progress=clamp(op.elapsed/op.profile.duration,0,1),phase=getHandlingPhase(op.profile,progress);
    return {id:op.id,action:op.action,label:op.profile.label,elapsed:op.elapsed,duration:op.profile.duration,progress,phase:phase.id,phaseLabel:phase.label,commitAt:op.profile.commitAt,ejectAt:op.profile.ejectAt,closeAt:op.profile.closeAt,before:op.before,from:op.before};
  }
  tick(dt){
    if(!Number.isFinite(dt)||dt<=0)return;
    this.cooldown=Math.max(0,this.cooldown-dt);this.heat=Math.max(0,this.heat-dt*.065);
    const op=this.operation;if(!op)return;
    op.elapsed=Math.min(op.profile.duration,op.elapsed+dt);
    const progress=op.elapsed/op.profile.duration;
    while(op.next<op.milestones.length&&op.milestones[op.next].at<=progress+1e-9){
      const milestone=op.milestones[op.next++];this._advanceOperation(op,milestone);
    }
    if(progress>=1-1e-9){
      this.operation=null;this.cooldown=0;
      const {ok,type,message,...data}=op.result;
      this._event(true,'actionend',message,{...data,action:op.action,operationId:op.id,duration:op.profile.duration});
    }else this.cooldown=Math.max(0,op.profile.duration-op.elapsed);
  }
  drainEvents(){return this._events.splice(0);}
  _event(ok,type,message,data={}){const e={ok,type,message,weaponId:this.weapon.id,...data};this._events.push(e);if(this._events.length>128)this._events.shift();return e;}
  _mechanical(message,action,data={}){return this._event(true,'mechanical',message,{action,...data});}
  _reject(message,action){return this._event(false,'blocked',message,{action});}
  setCondition(value){this.condition=clamp(Number(value)||0,0,1);return this.snapshot;}
  prepare(){
    this.operation=null;this._events.length=0;
    this.rounds=this.weapon.capacity;this.feedInserted=true;this.actionOpen=false;this.needsCycle=false;this.jammed=false;this.safety=false;this.cooldown=0;
    if(this.weapon.action==='muzzle'){this.rounds=0;this.chamber='live';this.powder=this.projectile=this.rammed=this.primed=true;}
    else if(this.weapon.openBolt){this.chamber='empty';}
    else{this.rounds--;this.chamber='live';}
    return this.snapshot;
  }
  perform(action){
    if(this.operation&&!['aim','inspect','safety'].includes(action))return this._reject('Finish the current handling action first.',action);
    if(immediateActions.has(action)||!timedActions.has(action)||this.cooldown>0)return this._performImmediate(action);
    // Validate and plan against an isolated state. No ammunition, pose, or
    // mechanical cue changes in the live simulation until its milestone.
    const draft=Object.assign(Object.create(Firearm.prototype),this,{_events:[],operation:null});
    const result=draft._performImmediate(action);
    if(!result.ok)return this._event(result.ok,result.type,result.message,{...result});
    const profile=getHandlingProfile(this.weapon,action),before=Object.freeze(Object.fromEntries(operationFields.map(key=>[key,this[key]])));
    const patch=Object.fromEntries(operationFields.filter(key=>draft[key]!==this[key]).map(key=>[key,draft[key]]));
    // The extract milestone temporarily opens/uncocks the action, even when
    // its start and end values are equal; restoring these fields is required.
    if(action==='cycle')for(const key of ['chamber','rounds','actionOpen','needsCycle'])patch[key]=draft[key];
    if(action==='clear'&&this.weapon.action!=='muzzle')for(const key of ['chamber','actionOpen','needsCycle','jammed'])patch[key]=draft[key];
    const milestones=profile.cues.map(c=>({...c,kind:'cue'}));
    if(action==='cycle')milestones.push({at:profile.ejectAt,kind:'extract'},{at:profile.closeAt,kind:'cycle-close'});
    else if(action==='clear'&&profile.ejectAt!==null)milestones.push({at:profile.ejectAt,kind:'extract'},{at:profile.commitAt,kind:'commit'});
    else milestones.push({at:profile.commitAt,kind:'commit'});
    milestones.sort((a,b)=>a.at-b.at);
    const op={id:++this._operationSerial,action,elapsed:0,profile,before,patch,result,milestones,next:0};
    this.operation=op;this.cooldown=profile.duration;
    const started=this._event(true,'actionstart',`${profile.label}…`,{action,duration:profile.duration,operationId:op.id});
    this._event(true,'handling','',{action,operationAction:action,operationId:op.id,cue:'grip',phase:'reach',progress:0});
    return started;
  }
  _advanceOperation(op,milestone){
    const common={operationAction:op.action,operationId:op.id,progress:milestone.at,duration:op.profile.duration};
    if(milestone.kind==='cue'){
      this._event(true,'handling','',{...common,action:op.action,cue:milestone.cue,phase:milestone.phase});return;
    }
    if(milestone.kind==='extract'){
      const ejected=this.chamber;this.chamber='empty';this.actionOpen=true;this.needsCycle=true;
      this._mechanical(op.action==='clear'?'Chamber contents removed while clearing.':'Action drawn back.', 'open',{...common,phase:'extract',ejected});return;
    }
    Object.assign(this,op.patch);
    const {ok,type,message,...data}=op.result;
    if(milestone.kind==='cycle-close')this._mechanical(message,'close',{...common,phase:'chamber',chambered:this.chamber==='live'});
    else this._mechanical(message,op.action,{...data,...common,phase:getHandlingPhase(op.profile,milestone.at).id,...(op.action==='clear'&&op.profile.ejectAt!==null?{ejected:null}:{})});
  }
  cancelOperation(reason='Handling interrupted.'){
    const op=this.operation;if(!op)return null;
    this.operation=null;this.cooldown=0;
    return this._event(true,'actioncancel',reason,{action:op.action,operationId:op.id,progress:op.elapsed/op.profile.duration});
  }
  _performImmediate(action){
    // View and safety actions do not wait for another action or change ammunition.
    if(action==='aim'){this.aiming=!this.aiming;return this._event(true,'aim',this.aiming?'Aiming':'Lowered',{aiming:this.aiming});}
    if(action==='inspect'){this.inspecting=!this.inspecting;return this._event(true,'inspect',this.inspecting?'Inspecting':'Inspection ended',{inspecting:this.inspecting});}
    if(action==='safety'){this.safety=!this.safety;return this._mechanical(this.safety?'Virtual safety on':'Virtual safety off',action,{safety:this.safety,virtual:true});}
    if(action==='fire')return this._fire();
    if(this.cooldown>0)return this._reject('The mechanism is still moving.',action);
    if(action==='load')return this._load();
    if(action==='unload')return this._unload();
    if(action==='cycle')return this._cycle();
    if(action==='open')return this._open();
    if(action==='close')return this._close();
    if(action==='eject')return this._eject();
    if(action==='single')return this._single();
    if(action==='clear'){
      if(!this.jammed)return this._reject('No stoppage is present.',action);
      const ejected=this.chamber;
      this.jammed=false;this.chamber='empty';this.needsCycle=true;this.actionOpen=false;this.cooldown=.7;
      if(this.weapon.action==='muzzle'){this.primed=false;this.chamber=this.projectile?'live':'empty';}
      return this._mechanical(this.weapon.action==='muzzle'?'Ignition stoppage cleared; barrel contents retained.':'Stoppage cleared; chamber empty.',action,{ejected:this.weapon.action==='muzzle'?null:ejected});
    }
    if(action==='maintain'){
      if(this.chamber==='live'||this.rounds>0||this.powder||this.projectile||this.jammed)return this._reject('Maintenance unavailable while ammunition or a stoppage remains.',action);
      this.condition=1;this.heat=0;this.cooldown=1;return this._mechanical('Bench maintenance complete.',action);
    }
    if(['powder','ram','prime'].includes(action))return this._muzzle(action);
    return this._reject('Unknown action.',action);
  }
  _load(){
    const w=this.weapon;
    if(w.action==='muzzle'){
      if(this.projectile)return this._reject('A projectile is already in the barrel.','load');
      this.projectile=true;this.rammed=false;this.chamber='live';this.cooldown=.5;
      return this._mechanical('Projectile loaded.','load');
    }
    if(detached.has(w.feed)){
      if(this.feedInserted)return this._reject(`The ${feedNames[w.feed]} is already inserted.`,'load');
      this.feedInserted=true;this.rounds=w.capacity;this.cooldown=w.feed==='belt'?.9:.5;
      return this._mechanical(`${w.capacity}-round ${feedNames[w.feed]} inserted.`,'load');
    }
    if(this.rounds>=w.capacity)return this._reject('The feed is full.','load');
    const amount=w.feed==='reservoir'?Math.min(25,w.capacity-this.rounds):w.feed==='stripper'?Math.min(w.capacity,w.capacity-this.rounds):1;
    this.rounds+=amount;this.cooldown=w.feed==='stripper'?.65:.28;
    return this._mechanical(w.feed==='stripper'?'Loading clip removed; internal magazine filled.':amount===1?'One cartridge added.':`${amount} BBs added.`,'load',{amount});
  }
  _unload(){
    const w=this.weapon;
    if(w.action==='muzzle'){
      if(!this.projectile&&!this.powder&&!this.primed)return this._reject('The barrel is already empty.','unload');
      this.powder=this.projectile=this.rammed=this.primed=false;this.chamber='empty';this.needsCycle=true;this.cooldown=.65;
      return this._mechanical('Barrel contents removed.','unload');
    }
    if(detached.has(w.feed)){
      if(!this.feedInserted)return this._reject(`No ${feedNames[w.feed]} is inserted.`,'unload');
      const removed=this.rounds;this.feedInserted=false;this.rounds=0;this.cooldown=.35;
      return this._mechanical(`${feedNames[w.feed][0].toUpperCase()+feedNames[w.feed].slice(1)} removed; chamber unchanged.`,'unload',{removed});
    }
    if(this.rounds<=0)return this._reject('The feed is already empty.','unload');
    const removed=w.feed==='reservoir'?Math.min(25,this.rounds):1;
    this.rounds-=removed;this.cooldown=.25;return this._mechanical(`${removed===1?'One cartridge':removed+' BBs'} removed; chamber unchanged.`,'unload',{removed});
  }
  _feed(){
    if(this.feedInserted&&this.rounds>0){this.rounds--;this.chamber='live';return true;}
    this.chamber='empty';return false;
  }
  _cycle(){
    const w=this.weapon;
    if(w.action==='muzzle')return this._reject('This firearm has no cycling cartridge action.','cycle');
    if(this.jammed)return this._reject('The stoppage prevents the action from cycling.','cycle');
    const ejected=this.chamber;this.chamber='empty';this.actionOpen=false;this.needsCycle=false;
    if(!w.openBolt)this._feed();
    this.cooldown=manual.has(w.action)?w.action==='bolt'?.62:.45:.3;
    return this._mechanical(w.openBolt?'Action cocked.':this.chamber==='live'?'Action cycled; round chambered.':'Action cycled; chamber empty.','cycle',{ejected,chambered:this.chamber==='live'});
  }
  _open(){
    if(this.weapon.action==='muzzle')return this._reject('No opening cartridge action.','open');
    if(this.jammed)return this._reject('The stoppage blocks the action.','open');
    if(this.actionOpen)return this._reject('The action is already open.','open');
    const ejected=this.chamber;this.chamber='empty';this.actionOpen=true;this.needsCycle=true;this.cooldown=.22;
    return this._mechanical('Action open; chamber empty.','open',{ejected});
  }
  _close(){
    if(this.weapon.action==='muzzle')return this._reject('No closing cartridge action.','close');
    if(this.jammed)return this._reject('The stoppage blocks the action.','close');
    if(!this.actionOpen)return this._reject('The action is already closed.','close');
    this.actionOpen=false;this.needsCycle=false;
    if(!this.weapon.openBolt&&this.chamber!=='live')this._feed();
    this.cooldown=.2;return this._mechanical(this.chamber==='live'?'Action closed; round chambered.':'Action closed.','close',{chambered:this.chamber==='live'});
  }
  _eject(){
    if(this.weapon.action==='muzzle')return this._unload();
    if(this.jammed)return this._reject('The stoppage traps the chamber contents.','eject');
    if(this.chamber==='empty')return this._reject('The chamber is already empty.','eject');
    const ejected=this.chamber;this.chamber='empty';this.actionOpen=true;this.needsCycle=true;this.cooldown=.3;
    return this._mechanical(ejected==='live'?'Live round removed; feed unchanged.':'Spent case removed; feed unchanged.','eject',{ejected});
  }
  _single(){
    if(this.weapon.action==='muzzle')return this._load();
    if(this.weapon.openBolt)return this._reject('Individual chamber loading is not represented for this action.','single');
    if(this.chamber!=='empty')return this._reject('The chamber is occupied.','single');
    if(!this.actionOpen)return this._reject('The action is closed.','single');
    this.chamber='live';this.cooldown=.3;return this._mechanical('One cartridge placed in the open action.','single');
  }
  _muzzle(action){
    if(this.weapon.action!=='muzzle')return this._reject('This firearm does not use that action.',action);
    if(action==='powder'){
      if(this.powder)return this._reject('A charge is already present.',action);
      // This abstract simulation permits independent states, with no prescribed UI order.
      this.powder=true;this.cooldown=.5;return this._mechanical('Charge state set.',action);
    }
    if(action==='ram'){
      if(!this.projectile)return this._reject('No projectile is present.',action);
      if(this.rammed)return this._reject('The projectile is already seated.',action);
      this.rammed=true;this.cooldown=.6;return this._mechanical('Projectile seated.',action);
    }
    if(this.primed)return this._reject('The ignition is already primed.',action);
    this.primed=true;this.needsCycle=false;this.cooldown=.4;return this._mechanical('Ignition primed.',action);
  }
  _fire(){
    const w=this.weapon;
    if(this.cooldown>0)return this._reject('The mechanism is still moving.','fire');
    if(this.safety)return this._event(false,'dryfire','Virtual safety is on.',{action:'fire',reason:'safety'});
    if(this.jammed)return this._event(false,'dryfire','Stoppage remains.',{action:'fire',reason:'jammed'});
    if(this.actionOpen)return this._event(false,'dryfire','Action is open.',{action:'fire',reason:'open'});
    if(w.action==='muzzle'){
      if(!(this.powder&&this.projectile&&this.rammed&&this.primed))return this._event(false,'dryfire','The musket states are incomplete.',{action:'fire',reason:'incomplete'});
    }else if(this.needsCycle||(!w.openBolt&&this.chamber!=='live')||(w.openBolt&&(!this.feedInserted||!this.rounds))){
      return this._event(false,'dryfire',this.needsCycle?'The action is uncocked.':this.chamber==='spent'?'A spent case remains.':'No chambered round.',{action:'fire',reason:this.needsCycle?'uncocked':'empty'});
    }
    const failureChance=(w.jamChance||.002)+(1-this.condition)*(1-this.condition)*.19+this.heat*.003;
    if(this.jamsEnabled&&this.rng()<failureChance){
      this.jammed=true;this.cooldown=.2;
      return this._event(false,'jam','A stoppage interrupted the shot.',{action:'fire'});
    }
    const ejected=(w.action==='semi'||w.action==='auto')?'spent':null;let clipEjected=false;
    if(w.action==='muzzle'){
      this.powder=this.projectile=this.rammed=this.primed=false;this.chamber='empty';this.needsCycle=true;
    }else if(w.openBolt){this.rounds--;this.chamber='empty';}
    else if(w.action==='semi'||w.action==='auto'){
      this.chamber='empty';this._feed();
      if(!this.rounds&&this.chamber==='empty'){
        this.actionOpen=true;
        if(w.feed==='clip'){this.feedInserted=false;clipEjected=true;}
      }
    }else{this.chamber=w.feed==='reservoir'?'empty':'spent';this.needsCycle=true;}
    this.shots++;this.condition=clamp(this.condition-(w.wear||.001),0,1);this.heat=clamp(this.heat+.045,0,1);this.cooldown=w.interval;
    const event=this._event(true,'shot','Shot fired.',{action:'fire',shot:this.shots,ejected,lastRound:this.chamber==='empty'&&this.rounds===0,velocity:w.velocity,drag:w.drag,dispersion:w.dispersion*(1+(1-this.condition)*.5+this.heat*.5),pellets:w.pellets||1,pelletSpread:w.pelletSpread||0,recoil:w.recoil,flash:w.flash,smoke:w.smoke,impact:w.impact,sound:w.sound});
    if(clipEjected)this._event(true,'clip','Empty clip ejected.',{action:'fire',afterShot:true});
    return event;
  }
}
