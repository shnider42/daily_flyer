// The garden and outings have six times their original radius.
export const worldRadius=area=>area===-1?63.36:60.72;
const margin=.26, epsilon=1e-8, bin=4;
const sq=(x,z)=>x*x+z*z;
const distance=(a,b)=>Math.sqrt(sq(a.x-b.x,a.z-b.z));
const point=(x,z)=>({x,z});

export function navigatorFor(map,area){
 const radius=worldRadius(area),limit=radius*radius;
 const width=Math.floor(2*radius/bin)+1;
 const cell=v=>Math.min(width-1,Math.max(0,Math.floor((v+radius)/bin)));
 const bins=Array.from({length:width*width},()=>[]);
 const circles=map.obstacles.map(({x,z,r})=>({x,z,r:r+margin}));
 for(const b of circles){
  for(let row=cell(b.z-b.r);row<=cell(b.z+b.r);row++)
   for(let col=cell(b.x-b.r);col<=cell(b.x+b.r);col++)
    bins[row*width+col].push(b);
 }
 const nearby=(x,z)=>bins[cell(z)*width+cell(x)];
 function collision(x,z){
  for(const b of nearby(x,z))if(sq(x-b.x,z-b.z)<b.r*b.r-epsilon)return b;
 }
 function project(o,b,x,z){
  const dx=x-b.x,dz=z-b.z,d=Math.sqrt(sq(dx,dz));
  o.x=b.x+(d?dx/d:0)*b.r;
  o.z=b.z+(d?dz/d:1)*b.r;
 }
 const rim={x:0,z:0,r:radius};
 // At a junction the nearest open point is either a radial projection
 // onto one exposed arc or an intersection of two of its boundary circles.
 function junction(o,first,x,z){
  let best=Infinity;
  const seen=new Set([first]);
  function consider(px,pz){
   const d=sq(px-x,pz-z);
   if(d>=best||sq(px,pz)>limit+epsilon||collision(px,pz))return;
   best=d;o.x=px;o.z=pz;
  }
  function cross(a,b){
   const dx=b.x-a.x,dz=b.z-a.z,d2=sq(dx,dz);
   if(!d2||d2>(a.r+b.r)**2||d2<(a.r-b.r)**2)return;
   const t=(d2+a.r*a.r-b.r*b.r)/(2*d2),h=Math.sqrt(Math.max(0,a.r*a.r/d2-t*t));
   const cx=a.x+t*dx,cz=a.z+t*dz;
   consider(cx-h*dz,cz+h*dx);consider(cx+h*dz,cz-h*dx);
  }
  const p=point(0,0);
  for(const a of seen){
   project(p,a,x,z);consider(p.x,p.z);cross(a,rim);
   for(const b of circles){
    if(b===a||sq(a.x-b.x,a.z-b.z)>(a.r+b.r)**2)continue;
    seen.add(b);cross(a,b);
   }
  }
 }
 function restrict(o){
  const {x,z}=o;
  if(sq(x,z)>limit)project(o,rim,x,z);
  const b=collision(o.x,o.z);
  if(b){
   project(o,b,x,z);
   if(sq(o.x,o.z)>limit+epsilon||collision(o.x,o.z))junction(o,b,x,z);
  }
  return o;
 }
 // The disk is convex. Test each relevant circle against the full segment,
 // including its endpoints, so even a diagonal cannot cut through a trunk.
 function clear(a,b){
  if(sq(a.x,a.z)>limit+epsilon||sq(b.x,b.z)>limit+epsilon)return false;
  const dx=b.x-a.x,dz=b.z-a.z,d2=sq(dx,dz);
  const x0=cell(Math.min(a.x,b.x)),x1=cell(Math.max(a.x,b.x)),
        z0=cell(Math.min(a.z,b.z)),z1=cell(Math.max(a.z,b.z));
  for(let row=z0;row<=z1;row++)for(let col=x0;col<=x1;col++){
   for(const obstacle of bins[row*width+col]){
    const ox=obstacle.x-a.x,oz=obstacle.z-a.z;
    const u=d2?Math.max(0,Math.min(1,(dx*ox+dz*oz)/d2)):0;
    if(sq(ox-u*dx,oz-u*dz)<obstacle.r*obstacle.r-epsilon)return false;
   }
  }
  return true;
 }

 // Allocate the navigation grid only for a blocked route. Cache edge tests
 // across trips on the same map. Most taps need no grid search at all.
 let search;
 function route(from,to){
  const start=restrict(point(from.x,from.z)),goal=restrict(point(to.x,to.z));
  if(clear(start,goal))return [goal];
  search??=grid(radius,clear);
  return search(start,goal);
 }
 return {restrict,route,clear};
}

function grid(radius,clear){
 const pitch=.75,mid=Math.ceil(radius/pitch),width=mid*2+1,size=width*width;
 const cost=new Float64Array(size),prev=new Int32Array(size),closed=new Uint8Array(size);
 const tested=new Uint8Array(size),open=new Uint8Array(size);
 const coords=Array.from({length:width},(_,i)=>(i-mid)*pitch);
 const node=i=>point(coords[i%width],coords[Math.floor(i/width)]);
 const offsets=[1,-1,width,-width,width+1,-width-1,width-1,1-width];
 const heap=[];
 function add(id,score){
  let i=heap.length;
  while(i){
   const parent=(i-1)>>1;
   if(heap[parent].score<=score)break;
   heap[i]=heap[parent];i=parent;
  }
  heap[i]={id,score};
 }
 function pop(){
  const id=heap[0].id,last=heap.pop();
  if(heap.length){
   let i=0;
   while(2*i+1<heap.length){
    let child=2*i+1;
    if(child+1<heap.length&&heap[child+1].score<heap[child].score)child++;
    if(heap[child].score>=last.score)break;
    heap[i]=heap[child];i=child;
   }
   heap[i]=last;
  }
  return id;
 }
 function smooth(id,start,goal){
  const path=[goal];
  while(id!==-1){path.push(node(id));id=prev[id]}
  let anchor=start;
  const result=[];
  for(let k=path.length-1;k>=0;k--){
   if(k>0&&clear(anchor,path[k-1]))continue;
   if(distance(anchor,path[k])>epsilon){anchor=path[k];result.push(anchor)}
  }
  return result;
 }
 return (start,goal)=>{
  cost.fill(Infinity);closed.fill(0);heap.length=0;
  // Connecting endpoints directly to several visible cells also works for
  // taps precisely on the rim or against a building.
  const cx=mid+Math.round(start.x/pitch),cz=mid+Math.round(start.z/pitch);
  for(let z=Math.max(0,cz-2);z<=Math.min(width-1,cz+2);z++){
   for(let x=Math.max(0,cx-2);x<=Math.min(width-1,cx+2);x++){
    const id=z*width+x,p=node(id);
    if(!clear(start,p))continue;
    cost[id]=distance(start,p);prev[id]=-1;add(id,cost[id]+distance(p,goal));
   }
  }
  while(heap.length){
   const id=pop();
   if(closed[id])continue;
   closed[id]=1;
   const p=node(id);
   if(distance(p,goal)<pitch*3&&clear(p,goal))return smooth(id,start,goal);
   for(let k=0;k<8;k++){
    const next=id+offsets[k],flag=1<<k;
    if(next<0||next>=size||closed[next])continue;
    const d=cost[id]+(k<4?pitch:pitch*Math.SQRT2);
    if(d>=cost[next])continue;
    const q=node(next);
    if(!(tested[id]&flag)){
     tested[id]|=flag;tested[next]|=1<<(k^1);
     if(Math.abs(q.x-p.x)<=pitch&&clear(p,q)){
      open[id]|=flag;open[next]|=1<<(k^1);
     }
    }
    if(!(open[id]&flag))continue;
    cost[next]=d;prev[next]=id;
    add(next,d+1.06*distance(q,goal));
   }
  }
  return [];
 };
}
