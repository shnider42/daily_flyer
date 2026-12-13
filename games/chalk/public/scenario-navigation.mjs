// Persistent, incrementally scheduled infantry navigation for Random Operations.
// All jobs, routes and counters stay outside the replicated game state. Geometry
// is known terrain; dynamic hulls and hazards must be supplied observations.
import { getMovementSolids } from './building-geometry.mjs';
import { segmentVehicleEntry } from './armored-vehicles.mjs';
import { scenarioRoutePreferenceCost } from './scenario-squad-plans.mjs';

export const SCENARIO_NAVIGATION_LIMITS=Object.freeze({expanded:512,work:4608,quantum:64,initializations:4,localChecks:192,actors:96,cell:40,bin:160});
const stores=new WeakMap(),geometryStores=new WeakMap();
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const copy=p=>({x:p.x,y:p.y});
const point=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);
const live=a=>a&&a.active!==false&&a.alive!==false&&!a.downed&&a.vehicleId==null;
const hash=n=>((Math.imul((Number(n)||1),2654435761)>>>0)%997)/997;
const inside=(p,r,pad)=>p.x>=r.x-pad&&p.x<=r.x+r.w+pad&&p.y>=r.y-pad&&p.y<=r.y+r.h+pad;
const key=(x,y)=>`${x},${y}`;
function intersects(a,b,r,pad=0){
  if(Math.max(a.x,b.x)<r.x-pad||Math.min(a.x,b.x)>r.x+r.w+pad||Math.max(a.y,b.y)<r.y-pad||Math.min(a.y,b.y)>r.y+r.h+pad)return false;
  let low=0,high=1;
  for(const[v,d,min,max]of[[a.x,b.x-a.x,r.x-pad,r.x+r.w+pad],[a.y,b.y-a.y,r.y-pad,r.y+r.h+pad]]){
    if(Math.abs(d)<1e-9){if(v<min||v>max)return false;continue;}
    const p=(min-v)/d,q=(max-v)/d;low=Math.max(low,Math.min(p,q));high=Math.min(high,Math.max(p,q));if(low>high)return false;
  }return true;
}
function terrain(world){
  const solids=getMovementSolids(world),previous=geometryStores.get(world);
  if(previous&&previous.revision===world.geometryRevision&&previous.solids===solids&&previous.width===world.width&&previous.height===world.height)return previous;
  const g={world,width:world.width,height:world.height,solids,revision:world.geometryRevision,version:(previous?.version||0)+1,
    cols:Math.ceil(world.width/40),rows:Math.ceil(world.height/40),bins:new Map(),radii:new Map(),marks:new Uint32Array(solids.length),serial:0};
  for(let id=0;id<solids.length;id++){const r=solids[id];for(let x=Math.floor(r.x/160);x<=Math.floor((r.x+r.w)/160);x++)for(let y=Math.floor(r.y/160);y<=Math.floor((r.y+r.h)/160);y++){
    const k=key(x,y);if(!g.bins.has(k))g.bins.set(k,[]);g.bins.get(k).push(id);
  }}
  geometryStores.set(world,g);return g;
}
function candidates(g,a,b,pad,visit){
  // Sampling the segment at <= half a bin and visiting neighboring bins avoids
  // scanning an entire diagonal bounding box on the largest maps.
  const n=Math.max(1,Math.ceil(Math.max(Math.abs(b.x-a.x),Math.abs(b.y-a.y))/80)),seen=++g.serial;
  if(g.serial>=0xfffffffe){g.marks.fill(0);g.serial=1;}
  for(let i=0;i<=n;i++){const x=Math.floor((a.x+(b.x-a.x)*i/n)/160),y=Math.floor((a.y+(b.y-a.y)*i/n)/160);
    for(let bx=x-1;bx<=x+1;bx++)for(let by=y-1;by<=y+1;by++)for(const id of g.bins.get(key(bx,by))||[]){
      if(g.marks[id]===seen)continue;g.marks[id]=seen;const r=g.solids[id];if(visit(r))return true;
    }
  }return false;
}
function free(g,p,r=13){return p.x>=r&&p.y>=r&&p.x<=g.width-r&&p.y<=g.height-r&&!candidates(g,p,p,r,rect=>inside(p,rect,r));}
function clear(g,a,b,r=13){return freeBounds(g,a,r)&&freeBounds(g,b,r)&&!candidates(g,a,b,r,rect=>intersects(a,b,rect,r));}
function freeBounds(g,p,r){return p.x>=r&&p.y>=r&&p.x<=g.width-r&&p.y<=g.height-r;}
function hullClear(hulls,a,b,r){return !(hulls||[]).some(v=>v.collidable!==false&&Number.isFinite(segmentVehicleEntry(v,a,b,r)));}
function snapshotHulls(hulls){return(hulls||[]).filter(v=>point(v)&&v.collidable!==false).slice(0,12).map(v=>({id:v.id,kind:v.kind,x:v.x,y:v.y,angle:v.angle||0,hullLength:v.hullLength,hullWidth:v.hullWidth,collidable:true}));}
function cells(g,r){if(!g.radii.has(r))g.radii.set(r,{free:new Uint8Array(g.cols*g.rows),edges:new Uint8Array(g.cols*g.rows*9)});return g.radii.get(r);}
const nodePoint=(g,id)=>({x:(id%g.cols)*40+20,y:Math.floor(id/g.cols)*40+20});
function nodeFree(g,id,r){if(id<0||id>=g.cols*g.rows)return false;const cache=cells(g,r).free;if(!cache[id])cache[id]=free(g,nodePoint(g,id),r)?1:2;return cache[id]===1;}
function edgeClear(g,from,to,dx,dy,r){
  const cache=cells(g,r).edges,k=from*9+(dy+1)*3+dx+1;
  if(!cache[k]){cache[k]=clear(g,nodePoint(g,from),nodePoint(g,to),r)?1:2;cache[to*9+(1-dy)*3+1-dx]=cache[k];}return cache[k]===1;
}
function store(s){
  let db=stores.get(s);
  if(!db||db.world!==s.world||s.time<db.time-.01){db={world:s.world,time:s.time,geometry:terrain(s.world),actors:new Map(),jobs:[],cursor:0,serial:0,
    budget:{...SCENARIO_NAVIGATION_LIMITS},tick:{expanded:0,work:0,localChecks:0,initializations:0},maxExpanded:0,maxWork:0,
    totals:{started:0,completed:0,failed:0,reused:0,restored:0,invalidated:0,stalled:0,retries:0,direct:0,cancelled:0,hullWaits:0}};stores.set(s,db);}return db;
}
function actorRecord(db,a){
  let r=db.actors.get(a.id);if(!r||r.actor!==a||r.life!==(a.life||0)){if(r)for(const ch of r.channels.values())if(ch.job)ch.job.cancelled=true;
    r={actor:a,life:a.life||0,channels:new Map(),activeChannel:null,touched:db.time};db.actors.set(a.id,r);
  }r.touched=db.time;return r;
}
function consume(db,amount=1){if(db.tick.work+amount>db.budget.work)return false;db.tick.work+=amount;db.maxWork=Math.max(db.maxWork,db.tick.work);return true;}
function localCheck(db,g,a,b,r,hulls=[]){if(db.tick.localChecks>=db.budget.localChecks)return null;db.tick.localChecks++;return clear(g,a,b,r)&&hullClear(hulls,a,b,r);}
function resetRoute(db,r,reason,{keep=false}={}){
  if(r.job){r.job.cancelled=true;r.job=null;db.totals.cancelled++;}
  if(!keep){r.path=[];r.index=0;r.detour=null;}r.status=keep?'replanning':'idle';
  r.routeId=++db.serial;r.retryAt=0;r.failures=0;r.reason=reason;r.nextCheck=0;r.lastProgressAt=db.time;r.bestDistance=Infinity;
  if(reason!=='initial')db.totals.invalidated++;
}
function channel(db,a,goal,options){
  const ar=actorRecord(db,a),name=options.channel||'mission';let r=ar.channels.get(name);
  if(!r){r={channel:name,path:[],index:0,detour:null,goal:copy(goal),arrival:options.arrival??26,exact:!!options.exact,radius:clamp(Math.ceil(a.radius||13),9,17),
    profile:options.profile||null,origin:copy(options.origin||a),anchor:copy(options.anchor||goal),hazards:[],vehicles:[],routeId:++db.serial,searches:0,
    status:'idle',retryAt:0,failures:0,nextCheck:0,lastProgressAt:db.time,bestDistance:Infinity,lastRequestAt:-100,job:null};ar.channels.set(name,r);
  }else{
    const tolerance=options.goalTolerance??(name==='tactical'?14:72),changed=distance(r.goal,goal)>tolerance||r.exact!==!!options.exact||
      r.status==='arrived'&&distance(r.goal,goal)>2&&distance(a,goal)>r.arrival+2;
    if(changed){const useful=r.path.length>r.index&&distance(a,r.path[r.index])+distance(r.path[r.index],goal)<distance(a,goal)+240;resetRoute(db,r,'goal',{keep:useful});r.goal=copy(goal);r.origin=copy(options.origin||a);r.anchor=copy(options.anchor||goal);r.profile=options.profile||null;}
  }
  r.arrival=options.arrival??r.arrival;r.exact=!!options.exact;r.vehicles=options.vehicles||[];r.hazards=options.hazards||[];r.crowded=!!options.crowded;r.touched=db.time;
  return{ar,r};
}
function queue(db,a,r,kind='route',destination=r.goal){
  if(r.job||db.time<r.retryAt)return;
  if(r.failures)db.totals.retries++;
  const job={actor:a,life:a.life||0,record:r,kind,goal:copy(destination),from:copy(a),radius:r.radius,arrival:r.arrival,exact:r.exact,
    profile:kind==='route'?r.profile:null,origin:copy(r.origin),anchor:copy(r.anchor),hazards:r.hazards.map(h=>({x:h.x,y:h.y,radius:h.radius,weight:h.weight})).slice(0,20),
    hulls:snapshotHulls(r.vehicles),geometry:db.geometry,phase:'initialize',cancelled:false,expansions:0};
  if(kind==='route'){
    r.hazardLevels||=new Map();for(const h of job.hazards){const cell=key(Math.floor(h.x/128),Math.floor(h.y/128));r.hazardLevels.set(cell,Math.max(r.hazardLevels.get(cell)||0,Math.floor(h.weight*2)));}
    while(r.hazardLevels.size>24)r.hazardLevels.delete(r.hazardLevels.keys().next().value);
  }
  r.job=job;r.status=r.path.length>r.index?'replanning':'queued';r.searches++;db.jobs.push(job);db.totals.started++;
}
function fail(db,j){
  const r=j.record;j.cancelled=true;r.job=null;db.totals.failed++;
  r.failures=Math.min(5,r.failures+1);r.retryAt=db.time+(j.geometry.version!==db.geometry.version?.12:Math.min(8,.65*2**(r.failures-1))+.2*hash(j.actor.id));
  r.status=r.path.length>r.index?'replanning':'failed';r.failedGeometry=db.geometry.version;
}
function complete(db,j,path){
  const r=j.record;j.cancelled=true;r.job=null;r.failures=0;r.retryAt=0;r.lastProgressAt=db.time;r.bestDistance=Infinity;r.nextCheck=0;
  if(j.kind==='route'){r.path=path;r.index=0;r.detour=null;r.geometryVersion=j.geometry.version;r.resumeNeeded=true;}
  else{r.detour={path,index:0,geometryVersion:j.geometry.version};r.resumeNeeded=false;}
  r.status='ready';db.totals.completed++;
}
function push(heap,id,cost){let i=heap.length;heap.push({id,cost});while(i>0){const p=(i-1)>>1;if(heap[p].cost<=cost)break;heap[i]=heap[p];i=p;}heap[i]={id,cost};}
function pop(heap){const first=heap[0],last=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let c=i*2+1;if(c+1<heap.length&&heap[c+1].cost<heap[c].cost)c++;if(heap[c].cost>=last.cost)break;heap[i]=heap[c];i=c;}heap[i]=last;}return first.id;}
function heuristic(g,id,goal){const dx=Math.abs(id%g.cols-goal%g.cols),dy=Math.abs(Math.floor(id/g.cols)-Math.floor(goal/g.cols));return Math.max(dx,dy)+.41421356237*Math.min(dx,dy);}
function* nearbyNodes(g,p){
  const cx=clamp(Math.floor(p.x/40),0,g.cols-1),cy=clamp(Math.floor(p.y/40),0,g.rows-1);
  yield cy*g.cols+cx;
  for(let ring=1;ring<=6;ring++)for(let y=-ring;y<=ring;y++)for(let x=-ring;x<=ring;x++)if(Math.abs(x)===ring||Math.abs(y)===ring){const px=cx+x,py=cy+y;if(px>=0&&py>=0&&px<g.cols&&py<g.rows)yield py*g.cols+px;}
}
function* nearbyGoals(j){yield j.goal;const reach=j.exact?Math.max(0,j.arrival-3):96;
  for(let ring=12;ring<=reach;ring+=12)for(let i=0;i<8;i++){const angle=i/8*Math.PI*2;yield{x:j.goal.x+Math.cos(angle)*ring,y:j.goal.y+Math.sin(angle)*ring};}
}
function coverAt(g,p){let proximity=96;candidates(g,p,p,0,r=>{const dx=Math.max(r.x-p.x,0,p.x-r.x-r.w),dy=Math.max(r.y-p.y,0,p.y-r.y-r.h);proximity=Math.min(proximity,Math.hypot(dx,dy));return false;});return clamp(1-proximity/96,0,1);}
function pointCost(j,p){
  if(!j.profile&&!j.hazards.length)return 1;let danger=0;
  for(const h of j.hazards){const d=distance(p,h);if(d<h.radius)danger+=h.weight*(1-d/h.radius);}
  return j.profile?scenarioRoutePreferenceCost(j.profile,j.origin,j.anchor,p,{cover:j.profile.strategy==='cautious'?coverAt(j.geometry,p):0,hazard:clamp(danger,0,3)}):1+clamp(danger,0,3)*.06;
}
function edgeCost(j,id){if(!j.costs[id])j.costs[id]=pointCost(j,nodePoint(j.geometry,id));return j.costs[id];}
function hazardOnSegment(hazards,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;let highest=0;
  for(const h of hazards){const t=len?clamp(((h.x-a.x)*dx+(h.y-a.y)*dy)/len,0,1):0,d=Math.hypot(a.x+dx*t-h.x,a.y+dy*t-h.y);
    if(h.radius>0&&d<h.radius)highest=Math.max(highest,h.weight*(1-d/h.radius));}
  return highest;
}
function shortcutResult(db,j,accepted){
  if(accepted){j.smoothFar=j.smoothIndex++;j.phase='smooth';}
  else if(j.smoothFar>=0){const last=j.raw[j.smoothFar];j.path.push(last);j.smoothFrom=last;j.smoothFromCost=last.cost;j.smoothIndex=j.smoothFar+1;j.smoothFar=-1;j.phase='smooth';}
  else{ // A grid edge is already a certified weighted connection; numerical
    // quadrature must not reject that edge and turn a solved route into failure.
    const next=j.raw[j.smoothIndex];if(clear(j.geometry,j.smoothFrom,next,j.radius)&&hullClear(j.hulls,j.smoothFrom,next,j.radius)){
      j.path.push(next);j.smoothFrom=next;j.smoothFromCost=next.cost;j.smoothIndex++;j.smoothFar=-1;j.phase='smooth';
    }else fail(db,j);
  }
}
function workJob(db,j,quota){
  const startWork=db.tick.work,g=j.geometry,r=j.radius;
  while(!j.cancelled&&db.tick.work-startWork<quota&&db.tick.work<db.budget.work){
    if(j.phase==='initialize'){
      if(db.tick.initializations>=db.budget.initializations)return;db.tick.initializations++;consume(db);j.goalCandidates=nearbyGoals(j);j.phase='goal';
    }else if(j.phase==='goal'){
      if(!consume(db))return;const candidate=j.goalCandidates.next();if(candidate.done){fail(db,j);break;}
      if(free(g,candidate.value,r)&&hullClear(j.hulls,candidate.value,candidate.value,r)){j.end=copy(candidate.value);j.phase='direct';}
    }else if(j.phase==='direct'){
      if(!consume(db))return;
      if(clear(g,j.from,j.end,r)&&hullClear(j.hulls,j.from,j.end,r)&&hazardOnSegment(j.hazards,j.from,j.end)<.35){complete(db,j,[j.end]);break;}
      j.attach=nearbyNodes(g,j.from);j.phase='start';
    }else if(j.phase==='start'||j.phase==='end'){
      if(!consume(db))return;const next=j.attach.next();if(next.done){fail(db,j);break;}
      const p=nodePoint(g,next.value),origin=j.phase==='start'?j.from:j.end;
      if(!nodeFree(g,next.value,r)||!clear(g,origin,p,r)||!hullClear(j.hulls,origin,p,r))continue;
      if(j.phase==='start'){j.start=next.value;j.attach=nearbyNodes(g,j.end);j.phase='end';}
      else{j.goalNode=next.value;const count=g.cols*g.rows;j.scores=new Float32Array(count).fill(Infinity);j.previous=new Int32Array(count).fill(-1);j.closed=new Uint8Array(count);j.costs=new Float32Array(count);j.heap=[];j.scores[j.start]=0;j.attachCost=distance(j.from,nodePoint(g,j.start))/40;push(j.heap,j.start,heuristic(g,j.start,j.goalNode));j.phase='search';}
    }else if(j.phase==='search'){
      if(db.tick.expanded>=db.budget.expanded||db.tick.work+9>db.budget.work||db.tick.work-startWork+9>quota)return;
      if(!j.heap.length){fail(db,j);break;}consume(db,9);const n=pop(j.heap);if(j.closed[n])continue;
      j.closed[n]=1;j.expansions++;db.tick.expanded++;db.maxExpanded=Math.max(db.maxExpanded,db.tick.expanded);
      if(n===j.goalNode){j.trace=n;j.reverse=[];j.phase='trace';continue;}
      const x=n%g.cols,y=Math.floor(n/g.cols),from=nodePoint(g,n);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if(dx===0&&dy===0)continue;const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=g.cols||ny>=g.rows)continue;
        const id=ny*g.cols+nx;if(j.closed[id]||!nodeFree(g,id,r)||dx&&dy&&(!nodeFree(g,y*g.cols+nx,r)||!nodeFree(g,ny*g.cols+x,r)))continue;
        if(!edgeClear(g,n,id,dx,dy,r)||!hullClear(j.hulls,from,nodePoint(g,id),r))continue;
        const cost=j.scores[n]+(dx&&dy?Math.SQRT2:1)*edgeCost(j,id);
        if(cost+1e-5<j.scores[id]){j.scores[id]=cost;j.previous[id]=n;push(j.heap,id,cost+heuristic(g,id,j.goalNode));}
      }
    }else if(j.phase==='trace'){
      if(!consume(db))return;j.reverse.push({...nodePoint(g,j.trace),cost:j.scores[j.trace]+j.attachCost});if(j.trace===j.start){j.cursor=j.reverse.length-1;j.raw=[];j.phase='compress';}
      else{j.trace=j.previous[j.trace];if(j.trace<0||j.reverse.length>g.cols*g.rows){fail(db,j);break;}}
    }else if(j.phase==='compress'){
      if(!consume(db))return;
      if(j.cursor>=0){const p=j.reverse[j.cursor--],n=j.raw.length;
        if(n>=2){const a=j.raw[n-2],b=j.raw[n-1];if(Math.abs((b.x-a.x)*(p.y-b.y)-(b.y-a.y)*(p.x-b.x))<.01){j.raw[n-1]=p;continue;}}
        j.raw.push(p);
      }else{j.raw.push({...j.end,cost:j.scores[j.goalNode]+j.attachCost+distance(nodePoint(g,j.goalNode),j.end)/40});j.path=[];j.smoothFrom=j.from;j.smoothFromCost=0;j.smoothIndex=0;j.smoothFar=-1;j.phase='smooth';}
    }else if(j.phase==='smooth'){
      if(!consume(db))return;
      if(j.smoothIndex>=j.raw.length){if(j.smoothFar>=0)j.path.push(j.raw[j.smoothFar]);complete(db,j,j.path);break;}
      const p=j.raw[j.smoothIndex],valid=clear(g,j.smoothFrom,p,r)&&hullClear(j.hulls,j.smoothFrom,p,r);
      if(!valid){shortcutResult(db,j,false);continue;}
      if(!j.profile&&!j.hazards.length){shortcutResult(db,j,true);continue;}
      const length=distance(j.smoothFrom,p);j.shortcut={end:p,length,samples:Math.max(1,Math.ceil(length/40)),index:0,cost:0,allowed:Math.max(0,p.cost-j.smoothFromCost)*1.001+.01};j.phase='shortcut';
    }else if(j.phase==='shortcut'){
      if(!consume(db))return;const check=j.shortcut,t=(check.index+.5)/check.samples,p={x:j.smoothFrom.x+(check.end.x-j.smoothFrom.x)*t,y:j.smoothFrom.y+(check.end.y-j.smoothFrom.y)*t};
      check.cost+=check.length/40/check.samples*pointCost(j,p);check.index++;
      if(check.cost>check.allowed)shortcutResult(db,j,false);else if(check.index>=check.samples)shortcutResult(db,j,true);
    }
  }
}

/** Advance only a bounded slice of pending work. New requests may still take a
 * verified short direct leg immediately; they never invoke synchronous A*. */
export function beginScenarioNavigation(s,limits={}){
  const db=store(s);db.time=s.time;db.geometry=terrain(s.world);
  db.budget={...SCENARIO_NAVIGATION_LIMITS,...limits};db.tick={expanded:0,work:0,localChecks:0,initializations:0};
  for(const[id,a]of db.actors)if(!live(a.actor)||a.actor.human||(a.actor.life||0)!==a.life||db.time-a.touched>30){for(const r of a.channels.values())if(r.job)r.job.cancelled=true;db.actors.delete(id);}
  db.jobs=db.jobs.filter(j=>!j.cancelled&&live(j.actor)&&(j.actor.life||0)===j.life);if(!db.jobs.length)return;
  let idle=0;
  while(db.tick.work+9<=db.budget.work&&db.tick.expanded<db.budget.expanded&&idle<db.jobs.length){
    const j=db.jobs[db.cursor%db.jobs.length];db.cursor=(db.cursor+1)%db.jobs.length;
    if(j.cancelled){idle++;continue;}
    const before=db.tick.work;workJob(db,j,db.budget.quantum);if(before===db.tick.work)idle++;else idle=0;
  }
  db.jobs=db.jobs.filter(j=>!j.cancelled);
}
export function retainScenarioMission(s,a,goal,options={}){
  if(!point(goal)||!live(a)||a.human)return;
  const db=store(s);db.time=s.time;const{r}=channel(db,a,goal,{...options,channel:'mission'});
  if(r.failedGeometry!==undefined&&r.failedGeometry!==db.geometry.version){r.retryAt=0;r.failures=0;r.failedGeometry=undefined;r.routeId=++db.serial;db.totals.invalidated++;}
  if(!r.job&&(!r.path.length||r.status==='replanning')&&r.status!=='arrived')queue(db,a,r);
}
function rejoin(db,a,r,path){
  // Resume at a visible forward point. Never send the actor back to the stale
  // start of the route after a cover or casualty interruption.
  let best=path.index,bestDistance=Infinity;
  for(let i=path.index;i<Math.min(path.path.length,path.index+8);i++){
    const p=path.path[i],d=distance(a,p);if(d>bestDistance+60)continue;
    const clear=localCheck(db,db.geometry,a,p,r.radius,r.vehicles);if(clear===null)break;if(clear){best=i;bestDistance=d;}
  }
  if(bestDistance<Infinity){path.index=best;return true;}return false;
}
function activePath(r){return r.detour||r;}
export function scenarioNavigationTarget(s,a,goal,options={}){
  if(!point(goal)||!live(a)||a.human)return null;
  const db=store(s);db.time=s.time;db.geometry=terrain(s.world);const{ar,r}=channel(db,a,goal,options),now=s.time;
  const switched=ar.activeChannel!==r.channel;if(switched&&r.path.length>r.index){db.totals.restored++;r.resumeNeeded=true;}
  ar.activeChannel=r.channel;
  if(switched&&r.status==='arrived'&&distance(a,goal)>r.arrival)resetRoute(db,r,'resume');
  if(distance(a,goal)<r.arrival){r.status='arrived';r.lastRequestAt=now;return null;}
  if(now-r.lastRequestAt>.25){r.lastProgressAt=now;r.bestDistance=Infinity;}r.lastRequestAt=now;
  if(r.failedGeometry!==undefined&&r.failedGeometry!==db.geometry.version){r.retryAt=0;r.failures=0;r.failedGeometry=undefined;r.routeId=++db.serial;db.totals.invalidated++;}
  if(r.status==='replanning'&&!r.job)queue(db,a,r);
  if(now<r.retryAt&&!r.path.length)return null;
  // Nearby survival/interaction movement cannot wait behind a long map search.
  if(distance(a,goal)<=300&&(!r.profile||r.channel!=='mission'||distance(a,goal)<180)&&(r.channel==='tactical'||hazardOnSegment(r.hazards,a,goal)<.35)){
    const direct=localCheck(db,db.geometry,a,goal,r.radius,r.vehicles);
    if(direct){if(r.job){r.job.cancelled=true;r.job=null;db.totals.cancelled++;}if(r.path.length===0)db.totals.direct++;
      r.path=[copy(goal)];r.index=0;r.detour=null;r.geometryVersion=db.geometry.version;r.status='ready';r.resumeNeeded=false;
    }
  }
  if(!r.path.length||r.index>=r.path.length){if(!r.job&&r.status!=='arrived')queue(db,a,r);return null;}
  let path=activePath(r);
  if(r.resumeNeeded){if(r.job?.kind==='join')return null;if(!rejoin(db,a,r,path)){if(!r.job)queue(db,a,r,'join',path.path[path.index]);return null;}r.resumeNeeded=false;}
  while(path.index<path.path.length){const next=path.path[path.index],last=path.index===path.path.length-1,reach=last?r.arrival:18;if(distance(a,next)>=reach)break;
    if(!last&&distance(a,next)>5){const cut=localCheck(db,db.geometry,a,path.path[path.index+1],r.radius,r.vehicles);if(cut!==true)break;}
    path.index++;r.bestDistance=Infinity;r.lastProgressAt=now;
  }
  if(path.index>=path.path.length){
    if(r.detour){r.detour=null;r.resumeNeeded=true;return null;}
    if(r.job){r.status='replanning';return null;}
    if(distance(r.goal,goal)>2&&distance(a,goal)>r.arrival+2){resetRoute(db,r,'goal');r.goal=copy(goal);queue(db,a,r);return null;}
    r.status='arrived';return null;
  }
  const next=path.path[path.index],d=distance(a,next);
  if(d+10<r.bestDistance){r.bestDistance=d;r.lastProgressAt=now;}
  if(r.channel==='mission'&&!r.job&&now>=(r.nextHazardReplan||0)){
    const ahead={x:a.x+(next.x-a.x)*Math.min(1,320/Math.max(d,.01)),y:a.y+(next.y-a.y)*Math.min(1,320/Math.max(d,.01))};
    const fresh=r.hazards.find(h=>h.weight>=1.2&&distance(a,h)>55&&Math.floor(h.weight*2)>(r.hazardLevels?.get(key(Math.floor(h.x/128),Math.floor(h.y/128)))||0)&&hazardOnSegment([h],a,ahead)>.9);
    if(fresh){resetRoute(db,r,'observed-danger',{keep:true});r.nextHazardReplan=now+12;queue(db,a,r);}
  }
  const near={x:a.x+(next.x-a.x)*Math.min(1,140/Math.max(d,.01)),y:a.y+(next.y-a.y)*Math.min(1,140/Math.max(d,.01))};
  if(!hullClear(r.vehicles,a,near,r.radius)){
    if(r.hullBlockedAt==null){r.hullBlockedAt=now;db.totals.hullWaits++;}r.lastProgressAt=now;
    if(now-r.hullBlockedAt>.45&&!r.job){const end={x:a.x+(next.x-a.x)*Math.min(1,320/Math.max(d,.01)),y:a.y+(next.y-a.y)*Math.min(1,320/Math.max(d,.01))};queue(db,a,r,'detour',end);}
    return null;
  }r.hullBlockedAt=null;
  if(path.geometryVersion!==db.geometry.version||now>=r.nextCheck){
    const valid=localCheck(db,db.geometry,a,next,r.radius);if(valid===null)return null;
    r.nextCheck=now+.35+hash(a.id)*.15;path.geometryVersion=db.geometry.version;
    if(!valid){resetRoute(db,r,'blocked');queue(db,a,r);return null;}
  }
  if(r.crowded)r.lastProgressAt=now;
  if(now-r.lastProgressAt>2.6&&!r.job){resetRoute(db,r,'stalled');db.totals.stalled++;r.retryAt=now+.15+hash(a.id)*.2;return null;}
  db.totals.reused++;return copy(next);
}
export function resetScenarioNavigation(s,a=null){
  const db=stores.get(s);if(!db)return;if(!a){stores.delete(s);return;}
  const id=typeof a==='object'?a.id:a,record=db.actors.get(id);if(record)for(const r of record.channels.values())if(r.job)r.job.cancelled=true;db.actors.delete(id);
}
/** Diagnostic copies for tests/profiling only. Never included by scenarioView. */
export function getScenarioNavigationDiagnostics(s,{actors=false}={}){
  const db=stores.get(s),empty={started:0,completed:0,failed:0,reused:0,restored:0,invalidated:0,stalled:0,retries:0,direct:0,cancelled:0,hullWaits:0};
  const result={totals:{...(db?.totals||empty)},tick:{...(db?.tick||{expanded:0,work:0,localChecks:0,initializations:0})},budget:{...(db?.budget||SCENARIO_NAVIGATION_LIMITS)},maxExpanded:db?.maxExpanded||0,maxWork:db?.maxWork||0,queue:db?.jobs.filter(j=>!j.cancelled).length||0};
  if(actors)result.actors=db?[...db.actors.entries()].map(([id,a])=>({id,life:a.life,activeChannel:a.activeChannel,channels:[...a.channels.values()].map(r=>({channel:r.channel,status:r.status,goal:copy(r.goal),next:r.path[r.index]?copy(r.path[r.index]):null,remaining:Math.max(0,r.path.length-r.index),routeId:r.routeId,searches:r.searches,detour:!!r.detour}))})):[];
  return result;
}
