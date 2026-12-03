/** Small game-state model for an intentional, finite steadying breath.
 * Values are authored for play and do not model respiratory physiology. */
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const finite=(value,fallback)=>Number.isFinite(Number(value))?Number(value):fallback;

export class BreathControl {
  constructor({maxHoldSeconds=5.5,settleSeconds=.45,recoverySeconds=6.5}={}){
    this.maxHoldSeconds=clamp(finite(maxHoldSeconds,5.5),1,12);
    this.settleSeconds=clamp(finite(settleSeconds,.45),.05,2);
    this.recoverySeconds=clamp(finite(recoverySeconds,6.5),1,20);
    this.reset();
  }
  reset(){
    this.requested=false;this.holding=false;this.phase='idle';this.reserve=1;this.holdSeconds=0;this.recoveryRemaining=0;this.requiresRelease=false;this._moving=false;this._aiming=false;this._exertion=0;this._events=[];
    return this.snapshot;
  }
  get snapshot(){
    const settleProgress=this.holding?clamp(this.holdSeconds/this.settleSeconds,0,1):0;
    const settle=settleProgress*settleProgress*(3-2*settleProgress);
    const floor=this._moving?.62:this._aiming?.24:.48;
    const fatigue=this.holding?clamp((.18-this.reserve)/.18,0,1)*.20:0;
    const swayMultiplier=this.holding?1-(1-floor)*settle+fatigue:1+this._exertion*(this.phase==='exhausted'?.55:.22);
    return {requested:this.requested,holding:this.holding,phase:this.phase,reserve:this.reserve,holdSeconds:this.holdSeconds,maxHoldSeconds:this.maxHoldSeconds,settleProgress,swayMultiplier,recoveryRemaining:this.recoveryRemaining,requiresRelease:this.requiresRelease};
  }
  drainEvents(){return this._events.splice(0);}
  _event(phase){this._events.push({type:'breath',phase,reserve:this.reserve});if(this._events.length>12)this._events.shift();}
  setRequested(value){
    const requested=!!value;
    if(requested===this.requested)return this.snapshot;
    this.requested=requested;
    if(!requested){this.requiresRelease=false;if(this.holding)this._finishHold(false);}
    else this._tryHold();
    return this.snapshot;
  }
  release(){return this.setRequested(false);}
  _tryHold(){
    if(!this.requested||this.holding||this.requiresRelease||this.recoveryRemaining>1e-9||this.reserve<.30-1e-9)return false;
    this.holding=true;this.phase='holding';this.holdSeconds=0;this._event('hold');return true;
  }
  _finishHold(exhausted){
    this.holding=false;this.holdSeconds=0;this.phase=exhausted?'exhausted':'recovering';
    this.recoveryRemaining=exhausted?1.40:.35;
    this._exertion=exhausted?1:Math.max(this._exertion,(1-this.reserve)*.25);
    if(exhausted)this.requiresRelease=true;
    this._event(exhausted?'exhausted':'release');
  }
  tick(dt,{moving=false,aiming=false}={}){
    if(!Number.isFinite(dt)||dt<=0)return this.snapshot;
    this._moving=!!moving;this._aiming=!!aiming;
    let remaining=dt;
    // Piecewise integration crosses the hold, exhale and recovery boundaries
    // at their actual times, including a single large simulation step.
    for(let transitions=0;remaining>1e-9&&transitions<12;transitions++){
      this._tryHold();
      if(this.holding){
        const rate=(this._moving?1.65:1)/this.maxHoldSeconds;
        const step=Math.min(remaining,this.reserve/rate);
        this.reserve=Math.max(0,this.reserve-step*rate);this.holdSeconds+=step;remaining-=step;this._exertion*=Math.exp(-step/2.5);
        if(this.reserve<=1e-9){this.reserve=0;this._finishHold(true);}else break;
      }else if(this.recoveryRemaining>1e-9){
        const step=Math.min(remaining,this.recoveryRemaining);
        this.recoveryRemaining=Math.max(0,this.recoveryRemaining-step);remaining-=step;this._exertion*=Math.exp(-step/2.5);
        if(this.recoveryRemaining<=1e-9&&this.phase==='exhausted')this.phase='recovering';
      }else{
        let step=remaining;
        if(this.requested&&!this.requiresRelease&&this.reserve<.30)step=Math.min(step,(.30-this.reserve)*this.recoverySeconds);
        const wasFull=this.reserve>=1-1e-9;
        this.reserve=clamp(this.reserve+step/this.recoverySeconds,0,1);remaining-=step;this._exertion*=Math.exp(-step/2.5);
        if(this.reserve>=1-1e-9){this.reserve=1;this.phase='idle';this._exertion=0;if(!wasFull)this._event('recovered');}
        else this.phase='recovering';
        if(step<=1e-12&&!this._tryHold())break;
      }
    }
    return this.snapshot;
  }
}
