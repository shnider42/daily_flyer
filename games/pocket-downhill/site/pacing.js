// Some browsers mask the GPU name even on software rasterizers. Count a
// sustained run of slow foreground frames, independent of any one long stall.
export class Pacing {
  elapsed=0;
  samples=0;
  slow=0;
  observe(dt,eligible){
    if(!eligible||!Number.isFinite(dt)||dt<=0||dt>1.5){
      this.elapsed=this.samples=this.slow=0;
      return false;
    }
    this.elapsed+=Math.min(.33,dt);
    this.samples++;
    if(dt>1/15)this.slow++;
    if(this.elapsed<3||this.samples<10)return false;
    const stalled=this.slow/this.samples>.78&&this.elapsed/this.samples>1/12;
    this.elapsed=this.samples=this.slow=0;
    return stalled;
  }
}
