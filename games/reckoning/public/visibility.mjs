/** Stable, world-anchored visibility. Exploration remembers ground, never units.
 * Sample at a bounded cadence and ease the shading; actor LOS remains exact.
 */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export class BattlefieldVisibility {
  constructor(world,{cellSize=48}={}){
    this.world=world;this.cellSize=cellSize;
    this.cols=Math.ceil(world.width/cellSize);this.rows=Math.ceil(world.height/cellSize);
    const count=this.cols*this.rows;this.level=new Float32Array(count);this.target=new Float32Array(count);this.explored=new Uint8Array(count);
    this.clock=0;this.initialized=false;this.revision=-1;this.sampleCount=0;
  }
  update(dt,observers,radius,lineOfSight,{revision=0}={}){
    this.clock-=dt;
    if(this.clock<=0||revision!==this.revision||!this.initialized){
      this.target.fill(0);this.clock=.12;this.revision=revision;this.sampleCount++;
      for(const observer of observers.filter(a=>a&&a.health>0)){
        const r=typeof radius==='function'?radius(observer):radius;
        const left=clamp(Math.floor((observer.x-r)/this.cellSize),0,this.cols-1),right=clamp(Math.ceil((observer.x+r)/this.cellSize),0,this.cols-1);
        const top=clamp(Math.floor((observer.y-r)/this.cellSize),0,this.rows-1),bottom=clamp(Math.ceil((observer.y+r)/this.cellSize),0,this.rows-1);
        // Bound the occluder set once for this observer instead of for each tile.
        const local={...this.world,obstacles:this.world.obstacles.filter(o=>o.opaque&&distance(observer,{x:o.x+o.w/2,y:o.y+o.h/2})<r+Math.hypot(o.w,o.h)),smokes:this.world.smokes};
        for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
          const i=y*this.cols+x,point={x:(x+.5)*this.cellSize,y:(y+.5)*this.cellSize},d=distance(observer,point);
          if(d>r||!lineOfSight(local,observer,point))continue;
          const strength=1-clamp((d-r*.64)/(r*.36),0,1)*.75;
          this.target[i]=Math.max(this.target[i],strength);this.explored[i]=1;
        }
      }
      if(!this.initialized){this.level.set(this.target);this.initialized=true;}
    }
    const rise=1-Math.exp(-dt*10),fall=1-Math.exp(-dt*3);
    for(let i=0;i<this.level.length;i++)this.level[i]+=(this.target[i]-this.level[i])*(this.target[i]>this.level[i]?rise:fall);
  }
  opacity(index,density=.65){
    const strength=clamp(Number.isFinite(density)?density:.65,.15,1);
    const shadow=this.explored[index]?.34:.62;
    return clamp(shadow*(.55+strength*.65)*(1-this.level[index]*.96),0,.82);
  }
  draw(g,canvas,{camera,viewport,density=.65}={}){
    if(!canvas||!this.initialized)return;
    if(canvas.width!==this.cols||canvas.height!==this.rows){canvas.width=this.cols;canvas.height=this.rows;}
    const f=canvas.getContext('2d');f.clearRect(0,0,this.cols,this.rows);
    for(let y=0;y<this.rows;y++)for(let x=0;x<this.cols;x++){
      f.fillStyle=`rgba(12,19,19,${this.opacity(y*this.cols+x,density).toFixed(3)})`;f.fillRect(x,y,1,1);
    }
    const scale=camera.scale,left=viewport.w/2-camera.x*scale,top=viewport.h/2-camera.y*scale;
    g.save();g.imageSmoothingEnabled=true;g.drawImage(canvas,left,top,this.cols*this.cellSize*scale,this.rows*this.cellSize*scale);g.restore();
  }
}
