// Limit drawing work without delaying simulation/input on intervening callbacks.
export class FramePacer {
  constructor() {this.reset();}

  reset() {
    this.nextDue=null;
    this.lastTime=null;
    this.fps=null;
  }

  shouldRender(now,fps=0) {
    if(!Number.isFinite(now))return false;
    if(!Number.isFinite(fps)||fps<=0) {
      this.reset();
      return true;
    }
    const interval=1000/fps;
    if(this.nextDue===null||this.fps!==fps||now<this.lastTime) {
      this.nextDue=now+interval;
      this.lastTime=now;
      this.fps=fps;
      return true;
    }
    this.lastTime=now;
    if(now+.01<this.nextDue)return false;
    if(now-this.nextDue>=interval*2)this.nextDue=now+interval;
    else {
      // Carry the fractional deadline across callbacks, rather than rounding a
      // 30fps target down to 24fps on a 144Hz display. Skip any missed slots.
      const slots=Math.max(1,Math.floor((now-this.nextDue)/interval)+1);
      this.nextDue+=interval*slots;
    }
    return true;
  }
}

// Foreground frame pacing only. The app resets this when play starts or resumes,
// and samples frames that were actually drawn (not skipped animation callbacks).
export class FramePerformance {
  constructor({targetFps=60,capacity=240}={}) {
    this.targetFps=Number.isFinite(targetFps)&&targetFps>0?targetFps:60;
    this.frames=new Float64Array(Math.max(16,Math.min(1200,Math.floor(capacity)||240)));
    this.severeGaps=new Float64Array(3);
    this.scale=1;
    this.reset();
  }

  reset(now,options) {
    if(Number.isFinite(options?.scale))this.scale=Math.max(.5,Math.min(1,options.scale));
    this.lastTime=null;
    this.warmupUntil=Number.isFinite(now)?now+2000:null;
    this.nextChangeAt=0;
    this.count=0;
    this.index=0;
    this.totalMs=0;
    this.worstMs=0;
    this.longFrames=0;
    this.gaps=0;
    this.severeCount=0;
    this.severeIndex=0;
    this.consecutiveGaps=0;
    this.windowMs=0;
    this.windowFrames=0;
    this.goodMs=0;
    return this.scale;
  }

  sample(now,options) {
    if(!Number.isFinite(now))return this.scale;
    if(this.lastTime===null) {
      this.lastTime=now;
      if(this.warmupUntil===null)this.warmupUntil=now+2000;
      return this.scale;
    }
    const elapsed=now-this.lastTime;
    // Repeated or backwards timestamps are not frames, and cannot move the clock.
    if(elapsed<=0)return this.scale;
    this.lastTime=now;
    this.worstMs=Math.max(this.worstMs,elapsed);
    if(elapsed>50)this.longFrames++;

    // Every foreground interval belongs in the diagnostics, including a genuine
    // stall. Only adaptive quality decisions distinguish severe gaps below.
    if(this.count===this.frames.length)this.totalMs-=this.frames[this.index];
    else this.count++;
    this.frames[this.index]=elapsed;
    this.totalMs+=elapsed;
    this.index=(this.index+1)%this.frames.length;

    if(elapsed>250) {
      // Keep these hitches visible in diagnostics, but do not resize the drawing
      // buffer in response to one scene build, save, or browser interruption.
      this.gaps++;
      this.windowMs=0;
      this.windowFrames=0;
      this.goodMs=0;
      if(options?.adaptive===false||now<this.warmupUntil) {
        this.severeCount=0;
        this.consecutiveGaps=0;
        return this.scale;
      }
      this.consecutiveGaps++;
      this.severeGaps[this.severeIndex]=now;
      this.severeIndex=(this.severeIndex+1)%this.severeGaps.length;
      this.severeCount=Math.min(this.severeGaps.length,this.severeCount+1);
      const repeated=this.severeCount===3&&now-this.severeGaps[this.severeIndex]<=2000;
      // Three consecutive giant frames also cover renderers below one FPS,
      // where even a two-second window cannot contain enough observations.
      if((repeated||this.consecutiveGaps>=3)&&now>=this.nextChangeAt&&this.scale>.5) {
        this.scale=Math.max(.5,Math.round((this.scale-.15)*100)/100);
        this.nextChangeAt=now+3000;
        this.severeCount=0;
        this.consecutiveGaps=0;
      }
      return this.scale;
    }
    this.consecutiveGaps=0;

    if(options?.adaptive===false) {
      this.windowMs=0;
      this.windowFrames=0;
      this.goodMs=0;
      this.severeCount=0;
      return this.scale;
    }
    if(now<this.warmupUntil)return this.scale;
    this.windowMs+=elapsed;
    this.windowFrames++;
    if(this.windowMs<2000)return this.scale;

    const fps=this.windowFrames*1000/this.windowMs;
    if(fps<this.targetFps*.8) {
      this.goodMs=0;
      if(now>=this.nextChangeAt&&this.scale>.5) {
        this.scale=Math.max(.5,Math.round((this.scale-.15)*100)/100);
        this.nextChangeAt=now+3000;
        this.severeCount=0;
      }
    }else if(fps>=this.targetFps*.97) {
      this.goodMs+=this.windowMs;
      if(this.goodMs>=10000&&now>=this.nextChangeAt&&this.scale<1) {
        this.scale=Math.min(1,Math.round((this.scale+.1)*100)/100);
        this.nextChangeAt=now+3000;
        this.goodMs=0;
      }
    }else this.goodMs=0;
    this.windowMs=0;
    this.windowFrames=0;
    return this.scale;
  }

  // Call at UI cadence, not on every frame. Only this reporting path allocates.
  // FPS and p95 describe all intervals in the bounded recent sample window,
  // including severe stalls; counts and worstMs cover all frames since reset.
  summary() {
    const recent=this.frames.slice(0,this.count).sort();
    return {
      fps:this.totalMs>0?this.count*1000/this.totalMs:0,
      p95Ms:this.count?recent[Math.ceil(this.count*.95)-1]:0,
      worstMs:this.worstMs,
      longFrames:this.longFrames,
      gaps:this.gaps,
      samples:this.count,
      scale:this.scale,
    };
  }
}
