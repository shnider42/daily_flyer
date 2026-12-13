// Random Operations decisions consume observed contact records, never opponents.
// Plans, reservations and weapon timing remain private to this authority instance.
import { getSolidWalls, getMovementSolids } from './building-geometry.mjs';
import { segmentVehicleEntry } from './armored-vehicles.mjs';
import { roleProfile, AI_FIRE_DISCIPLINE } from './squad-roles.mjs';
import { scenarioDisciplineProfile } from './scenario-fire-discipline.mjs';
import { weaponEngagementRange } from './projectile-ballistics.mjs';
import { solidContainsPoint, segmentSolidEntry } from './terrain-geometry.mjs';

export const SCENARIO_TACTICS = Object.freeze(['advance','cover','pinned','overwatch','flank','search','reload','recover','drag','withdraw','hold','regroup']);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const standing = a => a?.active !== false && a.alive && !a.downed && a.vehicleId == null;
const point = p => ({ x: p.x, y: p.y });
const CELL = 180, COVER_REACH = 265, SPACING = 48;
const geometry = new WeakMap(), plans = new WeakMap(), reservations = new WeakMap();
const noise = (id, salt = 0) => ((Math.imul((Number(id) || 1) + salt, 2654435761) >>> 0) % 1009) / 1009;
const inRect = (p, r, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;

function entry(a, b, r, padding = 0) {
  let lo = 0, hi = 1;
  for (const [v, d, min, max] of [[a.x, b.x-a.x, r.x-padding, r.x+r.w+padding], [a.y, b.y-a.y, r.y-padding, r.y+r.h+padding]]) {
    if (Math.abs(d) < 1e-9) { if (v < min || v > max) return Infinity; continue; }
    const u = (min-v)/d, w = (max-v)/d;
    lo = Math.max(lo, Math.min(u,w)); hi = Math.min(hi, Math.max(u,w));
    if (lo > hi) return Infinity;
  }
  return lo;
}
function bin(index, x, y, value) {
  const key = `${x},${y}`;
  if (!index.has(key)) index.set(key, []);
  index.get(key).push(value);
}
function query(index, from, to = from, pad = 0) {
  const found = new Set();
  for (let x=Math.floor((Math.min(from.x,to.x)-pad)/CELL);x<=Math.floor((Math.max(from.x,to.x)+pad)/CELL);x++)
    for (let y=Math.floor((Math.min(from.y,to.y)-pad)/CELL);y<=Math.floor((Math.max(from.y,to.y)+pad)/CELL);y++)
      for (const item of index.get(`${x},${y}`)||[]) found.add(item);
  return [...found];
}
function terrain(world) {
  const walls = getSolidWalls(world), movement = getMovementSolids(world), old = geometry.get(world);
  if (old?.revision === world.geometryRevision && old.walls === walls && old.movement === movement) return old;
  const result = { revision:world.geometryRevision, walls, movement, wallBins:new Map(), moveBins:new Map(), coverBins:new Map() };
  const indexRects = (rects,index) => { for (const r of rects) for(let x=Math.floor(r.x/CELL);x<=Math.floor((r.x+r.w)/CELL);x++)
    for(let y=Math.floor(r.y/CELL);y<=Math.floor((r.y+r.h)/CELL);y++)bin(index,x,y,r); };
  indexRects(walls,result.wallBins); indexRects(movement,result.moveBins);
  const used = new Set(), add = (x,y) => {
    const key=`${Math.round(x/12)},${Math.round(y/12)}`;if(used.has(key))return;used.add(key);
    bin(result.coverBins,Math.floor(x/CELL),Math.floor(y/CELL),{x,y});
  };
  for (const r of walls) {
    // The body clears a 13-unit radius. Edge samples include corners so a
    // sheltered soldier can step around the end of a wall to look and fire.
    for (let i=0,n=Math.max(1,Math.ceil(r.h/72));i<=n;i++) { const y=r.y+r.h*i/n;add(r.x-23,y);add(r.x+r.w+23,y); }
    for (let i=0,n=Math.max(1,Math.ceil(r.w/72));i<=n;i++) { const x=r.x+r.w*i/n;add(x,r.y-23);add(x,r.y+r.h+23); }
  }
  geometry.set(world,result);return result;
}
function hulls(ctx) { return (ctx.vehicles||[]).filter(v=>v.collidable!==false); }
function valid(ctx,p,r=14) {
  if (p.x<r||p.y<r||p.x>ctx.world.width-r||p.y>ctx.world.height-r) return false;
  if ((ctx.forbidden||[]).some(rect=>inRect(p,rect,rect.padding??24))) return false;
  if (query(terrain(ctx.world).moveBins,p,p,r).some(rect=>solidContainsPoint(rect,p,r))) return false;
  return !hulls(ctx).some(v=>segmentVehicleEntry(v,p,p,r)===0);
}
function walkClear(ctx,a,b) {
  if (query(terrain(ctx.world).moveBins,a,b,14).some(r=>Number.isFinite(segmentSolidEntry(a,b,r,14)))) return false;
  return !hulls(ctx).some(v=>Number.isFinite(segmentVehicleEntry(v,a,b,14)));
}
function blocked(ctx,a,b) {
  if(query(terrain(ctx.world).wallBins,a,b).some(r=>Number.isFinite(entry(a,b,r))))return true;
  return hulls(ctx).some(v=>v.id!==a.id&&v.id!==b.id&&segmentVehicleEntry(v,a,a)!==0&&Number.isFinite(segmentVehicleEntry(v,a,b)));
}
/** Real obstruction, including body-width rays, rather than proximity to a prop. */
export function scenarioCoverQuality(ctx,p,threat) {
  if(!threat)return 0;
  const angle=Math.atan2(p.y-threat.y,p.x-threat.x),ox=Math.sin(angle)*11,oy=-Math.cos(angle)*11;
  return [p,{x:p.x+ox,y:p.y+oy},{x:p.x-ox,y:p.y-oy}].reduce((n,q)=>n+Number(blocked(ctx,threat,q)),0)/3;
}
function board(ctx) {
  let b=reservations.get(ctx.world);if(!b){b=new Map();reservations.set(ctx.world,b);}
  if(b.size>80||ctx.time-(b.cleanedAt||-1)>.8){for(const [id,r]of b)if(r.until<ctx.time)b.delete(id);b.cleanedAt=ctx.time;}
  return b;
}
function unoccupied(ctx,p) {
  for(const [id,r]of board(ctx))if(id!==ctx.actor.id&&r.faction===ctx.actor.faction&&r.until>=ctx.time&&distance(p,r)<SPACING)return false;
  return !(ctx.friends||[]).some(a=>a.id!==ctx.actor.id&&standing(a)&&!a.moving&&distance(a,p)<35);
}
function reserve(ctx,p) {if(p)board(ctx).set(ctx.actor.id,{...p,faction:ctx.actor.faction,until:ctx.time+2});}
function nearCover(ctx) {
  const local=query(terrain(ctx.world).coverBins,ctx.actor,ctx.actor,COVER_REACH).filter(p=>distance(p,ctx.actor)<=COVER_REACH);
  for(const v of hulls(ctx))if(distance(v,ctx.actor)<COVER_REACH+80){
    const c=Math.cos(v.angle||0),s=Math.sin(v.angle||0),w=(v.hullLength||v.w||90)/2,h=(v.hullWidth||v.h||50)/2;
    for(const [x,y]of [[-w-24,-h],[-w-24,0],[-w-24,h],[w+24,-h],[w+24,0],[w+24,h],[-w,-h-24],[0,-h-24],[w,-h-24],[-w,h+24],[0,h+24],[w,h+24]])local.push({x:v.x+x*c-y*s,y:v.y+x*s+y*c});
  }
  return local.sort((a,b)=>distance(ctx.actor,a)-distance(ctx.actor,b)).slice(0,64);
}
function peekFrom(ctx,shelter,threat) {
  const angle=Math.atan2(threat.y-shelter.y,threat.x-shelter.x),side=(ctx.actor.squadSlot??ctx.actor.slot??0)%2?1:-1;
  let best=null;
  for(const span of [38,65,94])for(const sign of [side,-side])for(const forward of [0,22]){
    const p={x:shelter.x+Math.cos(angle+Math.PI/2)*span*sign+Math.cos(angle)*forward,
      y:shelter.y+Math.sin(angle+Math.PI/2)*span*sign+Math.sin(angle)*forward};
    if(!valid(ctx,p)||!unoccupied(ctx,p)||!walkClear(ctx,shelter,p)||blocked(ctx,p,threat))continue;
    const score=distance(shelter,p)+(ctx.dangerAt?.(p)||0)*36;
    if(!best||score<best.score)best={...p,score};
  }
  return best?point(best):null;
}
function findCover(ctx,threat,{advance=false,emergency=false}={}) {
  let best=null;const currentGoalDistance=distance(ctx.actor,ctx.goal||ctx.actor);
  for(const p of nearCover(ctx)) {
    if(!valid(ctx,p)||!unoccupied(ctx,p)||!walkClear(ctx,ctx.actor,p)||scenarioCoverQuality(ctx,p,threat)<.99)continue;
    const gain=currentGoalDistance-distance(p,ctx.goal||ctx.actor),travel=distance(p,ctx.actor);
    if(advance&&(gain<28||travel<45||travel>190))continue;
    const danger=ctx.dangerAt?.(p)||0,closeToThreat=distance(p,threat)<135?90:0;
    const score=travel*.8-gain*(advance?1.1:.18)+danger*85+closeToThreat;
    if(!best||score<best.score)best={...p,score};
  }
  if(!best)return null;
  const cover=point(best);return{cover,peek:emergency?null:peekFrom(ctx,cover,threat)};
}
function state(a) {
  let p=plans.get(a);if(!p||p.life!==a.life){p={life:a.life,nextThink:0,cover:null,peek:null,peekUntil:0,nextPeek:0,nextBound:0,contactId:null,
    acquiredAt:0,lastVisibleAt:-100,lastMoveAt:-100,shots:0,pauseUntil:0,burstNumber:0,lastShotAt:-100,lastPosition:point(a),decision:null};plans.set(a,p);}return p;
}
export function resetScenarioTactics(a) {plans.delete(a);}
/** New squad instructions replace movement intent immediately. Keep acquired
 * contacts, reaction delays and burst recovery so orders cannot reset a gun. */
export function resetScenarioOrderIntent(a) {
  const p=plans.get(a);if(!p)return;
  Object.assign(p,{decision:null,nextThink:0,cover:null,peek:null,peekUntil:0,nextBound:0,searchPoint:null,searchUntil:0,orderBound:null});
}
/** Called only after a real shot consumes a round. Pauses cannot be skipped by
 * target switches, lost sight or a failed friendly firing-lane check. */
export function recordScenarioShot(a,time) {
  const p=state(a),discipline=AI_FIRE_DISCIPLINE[roleProfile(a).id],individual=scenarioDisciplineProfile(a);
  p.shots++;p.lastShotAt=time;
  const burst=Math.max(1,Math.min(roleProfile(a).weapon==='support'?8:discipline.burst+1,Math.round(discipline.burst*individual.burst)));
  if(p.shots>=burst){p.shots=0;p.burstNumber++;p.pauseUntil=time+discipline.recovery[0]+noise(a.id,p.burstNumber)*
    (discipline.recovery[1]-discipline.recovery[0]);p.pauseUntil=time+(p.pauseUntil-time)*individual.recovery;p.peekUntil=0;p.nextPeek=Math.max(p.nextPeek,p.pauseUntil-.15);}
}
/** Check the physical lane even when the operation disables friendly damage. */
export function scenarioFriendlyLaneClear(a,target,friends) {
  if(!target)return false;
  const dx=target.x-a.x,dy=target.y-a.y,length=dx*dx+dy*dy;if(length<1)return false;
  return !(friends||[]).some(friend=>{
    if(friend.id===a.id||friend.active===false||!friend.alive||friend.vehicleId!=null)return false;
    const t=((friend.x-a.x)*dx+(friend.y-a.y)*dy)/length;if(t<=0||t>=1)return false;
    return Math.hypot(friend.x-a.x-dx*t,friend.y-a.y-dy*t)<(friend.radius||13)+12;
  });
}
function contact(ctx,p) {
  const visible=ctx.perception?.visible||[],old=visible.find(c=>c.id===p.contactId&&!c.vehicle);
  return old||visible.filter(c=>!c.vehicle).sort((a,b)=>distance(ctx.actor,a)-distance(ctx.actor,b))[0]||visible[0]||null;
}
function knownThreat(ctx,target) {
  if(target)return target;
  const memories=(ctx.perception?.remembered||[]).filter(c=>c.confidence>.25&&ctx.time-c.lastSeenAt<8);
  memories.sort((a,b)=>(distance(ctx.actor,a)+(ctx.time-a.lastSeenAt)*24)-(distance(ctx.actor,b)+(ctx.time-b.lastSeenAt)*24));
  return memories[0]||ctx.perception?.threat||null;
}
function supporting(ctx,threat) {
  return (ctx.squadmates||[]).some(friend=>{
    if(friend.id===ctx.actor.id||!standing(friend)||friend.moving||friend.reloadTimer>0||friend.ammo<=0||friend.suppression>.65)return false;
    const p=plans.get(friend);return p&&ctx.time-p.lastVisibleAt<1.2&&distance(friend,ctx.actor)<410&&
      (!threat||scenarioFriendlyLaneClear(friend,threat,ctx.friends))&&['overwatch','cover','hold'].includes(friend.tactic);
  });
}
function bound(ctx,threat,p) {
  const goal=ctx.goal||ctx.actor,dx=goal.x-ctx.actor.x,dy=goal.y-ctx.actor.y,d=Math.hypot(dx,dy);if(d<40)return null;
  const bearing=Math.atan2(dy,dx),side=(ctx.actor.squadSlot??ctx.actor.slot??0)%2?1:-1;
  let best=null;
  // Short lateral bounds avoid an entire squad following the same center line.
  for(const angle of [bearing+side*.65,bearing-side*.65,bearing])for(const step of [108,72]){
    const q={x:ctx.actor.x+Math.cos(angle)*Math.min(d,step),y:ctx.actor.y+Math.sin(angle)*Math.min(d,step)};
    if(!valid(ctx,q)||!unoccupied(ctx,q)||!walkClear(ctx,ctx.actor,q))continue;
    const risk=ctx.dangerAt?.(q)||0;if(risk>1.6)continue;
    const score=distance(q,goal)+risk*100+(threat&&distance(q,threat)<150?150:0);
    if(!best||score<best.score)best={...q,score};
  }
  if(best){p.nextBound=ctx.time+3.3+noise(ctx.actor.id)*.8;return point(best);}return null;
}
function screened(ctx,from,to) {
  const dx=to.x-from.x,dy=to.y-from.y,len=dx*dx+dy*dy;
  return (ctx.smokes||[]).some(smoke=>{
    const f=len?clamp(((smoke.x-from.x)*dx+(smoke.y-from.y)*dy)/len,0,1):0;
    return smoke.ttl>0&&Math.hypot(from.x+dx*f-smoke.x,from.y+dy*f-smoke.y)<smoke.radius*.8;
  });
}
function plan(ctx,p,target,threat) {
  const a=ctx.actor,time=ctx.time,goal=ctx.goal||a,pinned=a.suppression>.58,
    reload=a.reloadTimer>0||a.reserve>0&&(a.ammo<=0||a.ammo<Math.max(2,a.magSize*.16)),
    hurt=a.hp<a.maxHp*.42,age=threat?time-(threat.lastSeenAt??threat.lastHeardAt??time):Infinity,
    commandMove=ctx.commanded&&['move','follow','assist'].includes(ctx.order);
  const result={moveTarget:null,arrival:7,target,fire:false,reload:false,interact:true,smokeTarget:null,tactic:'hold'};
  if(ctx.urgentWithdrawal){p.cover=null;p.peek=null;return{...result,moveTarget:goal,arrival:18,tactic:'withdraw'};}
  if(pinned&&!threat){
    result.tactic='pinned';result.reload=reload;
    if(a.smokes>0&&time>(p.nextSmoke||0)){result.smokeTarget=point(a);p.nextSmoke=time+9;}
    return result;
  }
  if(!threat||age>6&&!pinned){
    p.cover=null;p.peek=null;p.peekUntil=0;p.orderBound=null;
    result.reload=reload;
    if(ctx.casualty){result.moveTarget=goal;result.arrival=44;result.tactic='recover';return result;}
    // Search a copied last-seen vicinity once, with a short local bound, when
    // the mission permits it. It never follows a hidden enemy's live pose.
    const searchAllowed=ctx.order==='advance'&&(ctx.objectiveMode==='elimination'||distance(a,goal)<140),searchKey=threat&&`${threat.id}:${threat.lastSeenAt}`;
    if(searchAllowed&&threat?.id!=null&&age>6&&age<8&&distance(a,threat)<400&&p.searchKey!==searchKey){
      p.searchKey=searchKey;p.searchPoint=bound({...ctx,goal:threat},threat,p);p.searchUntil=time+2.1;
    }
    if(searchAllowed&&p.searchPoint&&time<p.searchUntil&&distance(a,p.searchPoint)>10){result.moveTarget=p.searchPoint;result.tactic='search';return result;}
    const spread=(ctx.squadmates||[]).filter(b=>standing(b)&&!b.human),center=spread.reduce((sum,b)=>({x:sum.x+b.x/spread.length,y:sum.y+b.y/spread.length}),{x:0,y:0});
    // Cohesion paces autonomous patrols. A commander who sent the squad ahead
    // must not become the stationary anchor that prevents completing Move.
    const separated=ctx.order==='advance'&&!ctx.commanded&&spread.length>1&&distance(a,center)>210&&distance(a,goal)+100<distance(center,goal);
    if(separated){result.tactic='hold';return result;}
    result.moveTarget=goal;result.arrival=ctx.order==='hold'?7:23;result.tactic=distance(a,goal)<26?'hold':ctx.order==='follow'?'regroup':'advance';return result;
  }
  const protectedNow=scenarioCoverQuality(ctx,a,threat)>.99,emergency=pinned||hurt||reload||a.ammo<=0&&!ctx.casualty;
  if(emergency)p.orderBound=null;
  if(p.cover&&(!valid(ctx,p.cover)||scenarioCoverQuality(ctx,p.cover,threat)<.99||!unoccupied(ctx,p.cover)||distance(p.cover,a)>COVER_REACH+50||
    commandMove&&!emergency&&distance(p.cover,goal)>distance(a,goal)+12)){
    p.cover=null;p.peek=null;p.peekUntil=0;
  }
  if(!p.cover&&!p.orderBound){const selected=findCover(ctx,threat,{emergency,advance:commandMove&&!emergency&&distance(a,goal)>80});if(selected){p.cover=selected.cover;p.peek=selected.peek;p.nextPeek=time+.55+noise(a.id)*.4;}}
  if(p.cover)reserve(ctx,p.cover);
  if(emergency){
    p.orderBound=null;
    result.moveTarget=p.cover;result.tactic=pinned?'pinned':reload?'reload':'cover';
    result.reload=reload&&(protectedNow||!p.cover||distance(a,p.cover)<12);
    if(!p.cover&&pinned&&a.smokes>0&&time>(p.nextSmoke||0)){result.smokeTarget={x:a.x+(threat.x-a.x)*.28,y:a.y+(threat.y-a.y)*.28};p.nextSmoke=time+9;}
    if(p.cover&&distance(a,p.cover)<12)result.moveTarget=null;
    return result;
  }
  if(ctx.casualty){
    const safe=scenarioCoverQuality(ctx,ctx.casualty,threat)>.66||screened(ctx,threat,ctx.casualty)||age>3.5;
    if(safe){result.moveTarget=goal;result.arrival=44;result.tactic='recover';return result;}
    // A helper already beside the casualty can pull them into nearby shelter.
    // Both bodies require a clear local route; no path through a wall is a rescue.
    if(distance(a,ctx.casualty)<65&&!blocked(ctx,a,ctx.casualty)){
      const shelter=findCover(ctx,threat,{emergency:true});
      if(shelter){
        const angle=Math.atan2(shelter.cover.y-threat.y,shelter.cover.x-threat.x),
          deeper={x:shelter.cover.x+Math.cos(angle)*38,y:shelter.cover.y+Math.sin(angle)*38};
        if(valid(ctx,deeper)&&walkClear(ctx,a,deeper)&&walkClear(ctx,ctx.casualty,deeper)&&distance(a,deeper)>12)
          return{...result,moveTarget:deeper,arrival:10,tactic:'drag',drag:true,fire:false,reload:false};
      }
    }
    if(a.smokes>0&&time>(p.nextSmoke||0)){result.smokeTarget={x:ctx.casualty.x+(threat.x-ctx.casualty.x)*.3,y:ctx.casualty.y+(threat.y-ctx.casualty.y)*.3};p.nextSmoke=time+10;}
    result.moveTarget=p.cover;result.tactic='cover';return result;
  }
  // Finish a short accepted command bound before choosing another position.
  // Otherwise the next 3 Hz replan can send the soldier back to old cover.
  if(p.orderBound){
    if(commandMove&&time<p.orderBoundUntil&&distance(a,p.orderBound)>9&&valid(ctx,p.orderBound)&&walkClear(ctx,a,p.orderBound)&&
      (ctx.dangerAt?.(p.orderBound)||0)<1.6)return{...result,moveTarget:p.orderBound,tactic:'flank'};
    p.orderBound=null;
  }
  const squad=(ctx.squadmates||[a]).filter(standing).sort((x,y)=>(x.squadSlot??x.slot)-(y.squadSlot??y.slot)||x.id-y.id),index=Math.max(0,squad.findIndex(b=>b.id===a.id));
  const phase=Math.floor((time+noise(a.squadIndex??a.id)*2)/3.6)%2,moveTurn=index%2===phase,
    quietBound=commandMove&&a.suppression<.2&&(ctx.dangerAt?.(a)||0)<.65,
    support=supporting(ctx,threat),atObjective=distance(a,goal)<80,canAdvance=ctx.order!=='hold'&&!atObjective&&!pinned&&(support||quietBound||!target&&age>2.2)&&moveTurn;
  if(canAdvance&&time>=p.nextBound&&time-p.acquiredAt>1.2){
    const next=findCover(ctx,threat,{advance:true});
    if(next){p.cover=next.cover;p.peek=next.peek;p.peekUntil=0;p.nextPeek=time+1.5;p.nextBound=time+3.6;reserve(ctx,p.cover);}
    else if(commandMove||!p.cover||age>2.8){const nextPoint=bound(ctx,threat,p);if(nextPoint){if(commandMove){p.cover=null;p.peek=null;p.peekUntil=0;p.orderBound=nextPoint;p.orderBoundUntil=time+2.4;}return{...result,moveTarget:nextPoint,tactic:'flank'};}}
  }
  if(p.cover){
    if(distance(a,p.cover)>13&&(!p.peekUntil||distance(a,p.peek||p.cover)>130))return{...result,moveTarget:p.cover,tactic:'cover'};
    if(!p.peek)p.peek=peekFrom(ctx,p.cover,threat);
    if(p.peek&&time>=p.nextPeek&&time>=p.pauseUntil&&time>=p.peekUntil){p.peekUntil=time+2.6;p.nextPeek=p.peekUntil+.8+noise(a.id,p.burstNumber)*.6;}
    if(p.peek&&time<p.peekUntil){reserve(ctx,p.peek);return{...result,moveTarget:p.peek,tactic:'overwatch'};}
    if(!p.peek&&time>=p.nextBound&&canAdvance){const q=bound(ctx,threat,p);if(q)return{...result,moveTarget:q,tactic:'flank'};}
    return{...result,moveTarget:distance(a,p.cover)>10?p.cover:null,tactic:'cover'};
  }
  // Without a reachable barrier, one element covers while the other makes a
  // short bound. Suppression or an empty magazine never triggers a rush.
  if(canAdvance&&time>=p.nextBound){const q=bound(ctx,threat,p);if(q){if(commandMove){p.orderBound=q;p.orderBoundUntil=time+2.4;}return{...result,moveTarget:q,tactic:'flank'};}}
  if(!scenarioFriendlyLaneClear(a,target,ctx.friends)&&time>=p.nextBound&&ctx.order!=='hold'){
    const q=bound({...ctx,goal:{x:a.x+Math.sin(a.angle)*85,y:a.y-Math.cos(a.angle)*85}},threat,p);if(q)return{...result,moveTarget:q,tactic:'flank'};
  }
  result.tactic=target?'overwatch':'search';return result;
}
/** Bounded planning at ~3 Hz; contact/fire safety is checked every simulation
 * step. Context contains own units and sanitized observation records only. */
export function planScenarioTactics(ctx) {
  const a=ctx.actor,p=state(a),target=contact(ctx,p),threat=knownThreat(ctx,target),time=ctx.time,individual=scenarioDisciplineProfile(a,ctx.seed);
  if(distance(a,p.lastPosition)>.25){p.lastMoveAt=time;p.lastPosition=point(a);}
  if(target){
    if(p.contactId!==target.id||time-p.lastVisibleAt>3){p.contactId=target.id;p.acquiredAt=time;p.reactionUntil=time+individual.reaction+clamp(a.suppression||0,0,1)*.12;}
    p.lastVisibleAt=time;
  }
  if(!p.decision||time>=p.nextThink||ctx.urgentWithdrawal||a.suppression>.58&&p.decision.tactic!=='pinned'){
    p.decision=plan(ctx,p,target,threat);p.nextThink=time+.26+noise(a.id)*.12;
  }
  const result={...p.decision,target,lookAt:target||threat};
  if(result.moveTarget&&distance(a,result.moveTarget)<result.arrival){result.moveTarget=null;if(result.tactic==='flank')p.nextThink=0;}
  const kit=roleProfile(a),settle=(kit.weapon==='sniper'?.65:kit.weapon==='support'?.32:.2)*individual.settle;
  const stationary=!result.moveTarget&&time-p.lastMoveAt>=settle;
  result.fire=!!target&&stationary&&time>=(p.reactionUntil||0)&&time>=p.pauseUntil&&a.suppression<.76&&
    !ctx.urgentWithdrawal&&!['recover','drag','pinned','reload'].includes(result.tactic)&&distance(a,target)<weaponEngagementRange(kit)&&
    !blocked(ctx,a,target)&&scenarioFriendlyLaneClear(a,target,ctx.friends);
  // At a reached peek location, this is the supporting half of the squad.
  if(result.fire)result.tactic='overwatch';
  if(!target&&result.tactic==='overwatch'&&!result.moveTarget)result.tactic='search';
  if(result.smokeTarget){p.decision.smokeTarget=null;}
  return result;
}

/** Separation changes voluntary walking direction; it never displaces another
 * actor. Collision still runs in the simulation for every movement sub-step. */
export function scenarioMoveVector(actor,input,friends,clear) {
  if(Math.hypot(input.moveX,input.moveY)<.001)return input;
  let x=input.moveX,y=input.moveY;
  for(const friend of friends||[]){
    if(friend.id===actor.id||!standing(friend))continue;
    const d=distance(actor,friend);if(d>58||!clear(actor,friend))continue;
    const angle=d>.1?Math.atan2(actor.y-friend.y,actor.x-friend.x):noise(actor.id,friend.id)*Math.PI*2;
    const weight=Math.max(0,(52-d)/36);x+=Math.cos(angle)*weight;y+=Math.sin(angle)*weight;
  }
  const length=Math.hypot(x,y);return{...input,moveX:length>1?x/length:x,moveY:length>1?y/length:y};
}
