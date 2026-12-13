// CHALK — deterministic, browser-independent solo and authoritative co-op simulation.
// Fictional squad and compressed mission geography inspired by October 1993.
import { getSolidWalls, getMovementSolids, prepareBuildingInteriors, buildingAt } from './building-geometry.mjs';
import { roleProfile, movementSpeed, AI_FIRE_DISCIPLINE, normalizeSquadRoles, isSquadCommander, canObserve, canUseNightVision, observationBlocksFire } from './squad-roles.mjs';
import { normalizeScopeZoom } from './specialist-optics.mjs';
import { varyWorldLayout } from './world-variation.mjs';
import { recordDeadActors, recordBloodHit } from './bodies.mjs';
import { initializeStory, updateStory, finalizeStory, chooseOption, storyInteraction } from './story.mjs';
import { WORLD_UNITS_PER_METRE, ballisticProfile, enemyProfile, encounterBudget, canAddEnemy, withInitialFieldReserve } from './combat-profiles.mjs';
import { canSpawnProjectile, infantryBallistics, projectileFlightFields, projectileDistance, projectileImpact, projectileStepTime, firstProjectilePass } from './projectile-ballistics.mjs';
import { solidContainsPoint, segmentSolidEntry } from './terrain-geometry.mjs';
import { wallCandidatesForSegment } from './world-spatial-index.mjs';
import { squadCanSeePoint, observerVisionRange, observerVisionScale } from './visibility.mjs';
import { createDestructionState, applyEnvironmentBlast, advanceEnvironmentDamage } from './destruction.mjs';
import { seedCivilianShelters, updateCivilianBehavior } from './civilian-behavior.mjs';
export { campaignOutcome, normalizeCampaignCarry } from './story.mjs';
export { getSolidWalls, buildingAt } from './building-geometry.mjs';
import { MISSIONS, stagesFor, getNextCampaignMission, nightMission } from './mission-definitions.mjs';
import { initializeOperations, updateOperations, operationWork, missionInteraction, missionActionTarget, operationItem, reconLookPoint } from './operations.mjs';
import { initializeEncounters, updateEncounters } from './encounters.mjs';
import { HAND_GRENADES, flashIntensity, flashExposure, applyFlashStatus } from './hand-grenades.mjs';
import { initializeIndependentSquads, updateIndependentOrders, moveOnAssignment, tryFieldGrenade } from './independent-squads.mjs';
import { beginFieldSupport, fieldSupportStatus, advanceFieldCasualties, treatFieldCasualty, fieldAidSafe, fieldCasualtyNeedsAid, knownFieldThreats, FIELD_AID } from './field-support.mjs';
import { buildMissionLayout } from './mission-layouts.mjs';
import { initializeArmoredVehicles, updateArmoredVehicles, damageVehicle, repairVehicle, vehicleRepairTarget, segmentVehicleEntry, pointBlockedByVehicle, vehiclesBlockLine, convoyVehicles, convoyLead, issueArmorOrder, moveVehicleToward } from './armored-vehicles.mjs';
import { updateHostileShouts } from './hostile-shouts.mjs';
import { requestVehicleAction as transitionVehicleCrew, vehicleForActor, syncVehicleCrew, applyVehicleCrewDamage, requestCrewRegroup, updateCrewRegroup, crewBoardTarget, updateTankCrewSafety } from './vehicle-crew.mjs';
import { TANK_COMPONENTS } from './tank-damage.mjs';
import { CASUALTY_RULES, casualtyEquipment, recordCasualtyInjury, advanceCasualtyBleeding, bleedRemaining, bleedFraction,
  finishCasualtyTreatment, canBeEvacuated, canUseDownedSidearm, spendDownedSidearmRound, beginCasualtyDrag, stopCasualtyDrag,
  releaseCasualtyLinks, moveCasualtyPair } from './casualties.mjs';
export { MISSIONS, getNextCampaignMission } from './mission-definitions.mjs';

export const DIFFICULTIES = { story:{enemyDamage:7,enemyHp:54,maxEnemies:13,spawnDelay:17,playerHp:140}, standard:{enemyDamage:10,enemyHp:72,maxEnemies:19,spawnDelay:18,playerHp:120}, veteran:{enemyDamage:15,enemyHp:92,maxEnemies:23,spawnDelay:14,playerHp:100} };
const W=2400,H=1900,CELL=40;
const worldWidth=s=>s.world?.width||W,worldHeight=s=>s.world?.height||H;
const TAU=Math.PI*2;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const sq=(x)=>x*x;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const finite=(n,f=0)=>Number.isFinite(n)?n:f;
const casualtyRoster=s=>[...s.squad,...(s.allies||[]),...s.enemies,...s.civilians,...s.survivors];
function random(s){s.rngState=(Math.imul(s.rngState,1664525)+1013904223)>>>0;return s.rngState/4294967296;}
function range(s,a,b){return a+(b-a)*random(s);}
function radio(s,speaker,text){const who=s.squad.find(a=>a.name.toUpperCase()===speaker);s.radio.push({id:++s.nextId,time:s.time,speaker,text,...(who?{actorId:who.id,x:who.x,y:who.y}:{})});if(s.radio.length>10)s.radio.shift();}
function effect(s,type,x,y,ttl=.2,angle=0,metadata={}){const visual={type,x,y,ttl,maxTtl:ttl,angle,...metadata};s.effects.push(visual);if(s.effects.length>220)s.effects.shift();return visual;}
function weaponFor(a){return a.team==='enemy'?enemyProfile(a).weapon:roleProfile(a).weapon;}
function soundEvent(s,type,a,extra={}){
  // Audio reads a separate event ring: a brief muzzle flash may expire between
  // render frames while catch-up simulation still needs to produce its sound.
  const event={id:++s.nextId,time:s.time,type,x:a.x,y:a.y,team:a.team,actorId:a.id,weapon:weaponFor(a),...extra};
  s.soundEvents.push(event);
  if(s.soundEvents.length>128)s.soundEvents.splice(0,s.soundEvents.length-128);
  return event;
}
function rectContains(r,x,y,pad=0){return x>=r.x-pad&&x<=r.x+r.w+pad&&y>=r.y-pad&&y<=r.y+r.h+pad;}
export function segmentRectEntry(a,b,r,pad=0){
  // Most rays are local. Reject distant rectangles before allocating clip pairs.
  if(Math.max(a.x,b.x)<r.x-pad||Math.min(a.x,b.x)>r.x+r.w+pad||Math.max(a.y,b.y)<r.y-pad||Math.min(a.y,b.y)>r.y+r.h+pad)return Infinity;
  let lo=0,hi=1;const dx=b.x-a.x,dy=b.y-a.y;
  for(const [p,q] of [[-dx,a.x-r.x+pad],[dx,r.x+r.w+pad-a.x],[-dy,a.y-r.y+pad],[dy,r.y+r.h+pad-a.y]]){
    if(Math.abs(p)<1e-8){if(q<0)return Infinity;}else{const t=q/p;if(p<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);if(lo>hi)return Infinity;}
  }return lo;
}
function segmentRect(a,b,r,pad=0){return Number.isFinite(segmentRectEntry(a,b,r,pad));}
// Capture the real surface before a breach rebuilds its wall. This small,
// optional presentation record carries no hidden actor or armor-controller data.
function explosiveImpact(point,wall,vehicle,dx,dy){
  if(!wall&&!vehicle)return null;
  const length=Math.max(.001,Math.hypot(dx,dy));
  const edges=wall?[[Math.abs(point.x-wall.x),-1,0],[Math.abs(point.x-wall.x-wall.w),1,0],
    [Math.abs(point.y-wall.y),0,-1],[Math.abs(point.y-wall.y-wall.h),0,1]].sort((a,b)=>a[0]-b[0]):[[0,-dx/length,-dy/length]];
  return {kind:vehicle?'vehicle':'wall',material:vehicle?'metal':wall.material||'concrete',
    x:point.x,y:point.y,normalX:edges[0][1]||0,normalY:edges[0][2]||0};
}
export function hasLineOfSight(s,a,b){return !wallCandidatesForSegment(s.world,a,b).some(r=>segmentRect(a,b,r))&&!vehiclesBlockLine(s,a,b,b?.id);}
function walkLine(s,a,b,r=15){return !getMovementSolids(s.world).some(ob=>Number.isFinite(segmentSolidEntry(a,b,ob,r)));}
function free(s,x,y,r=15){const p={x,y};return x>=r&&y>=r&&x<=worldWidth(s)-r&&y<=worldHeight(s)-r&&!getMovementSolids(s.world).some(b=>solidContainsPoint(b,p,r));}
function nearbyFree(s,x,y,radius=15){
  x=clamp(x,25,worldWidth(s)-25);y=clamp(y,25,worldHeight(s)-25);if(free(s,x,y,radius))return{x,y};
  for(let ring=1;ring<15;ring++)for(let i=0;i<ring*8;i++){const a=TAU*i/(ring*8),p={x:x+Math.cos(a)*ring*24,y:y+Math.sin(a)*ring*24};if(free(s,p.x,p.y,radius))return p;}
  const fallback=s.world.missionLayout?.insertion?.[0]||{x:200,y:1720};
  if(free(s,fallback.x,fallback.y,radius))return{...fallback};
  let best=null,bestDistance=Infinity;
  for(let py=20;py<worldHeight(s);py+=40)for(let px=20;px<worldWidth(s);px+=40){if(!free(s,px,py,radius))continue;const d=Math.hypot(px-x,py-y);if(d<bestDistance){best={x:px,y:py};bestDistance=d;}}
  if(best)return best;
  throw new Error('Mission layout has no reachable placement surface.');
}
function makeWorld(s){
  const authored=buildMissionLayout({seed:s.seed,missionIndex:s.missionIndex});
  if(authored){s.world=authored;prepareBuildingInteriors(authored);rebuildNavigationGrid(s);return;}
  const world={width:W,height:H,buildings:[],props:[],roads:[]};s.world=world;
  const xs=[200,680,1160,1640,2120],ys=[200,580,960,1340,1720];
  xs.forEach(x=>world.roads.push({x:x-69,y:0,w:138,h:H}));ys.forEach(y=>world.roads.push({x:0,y:y-65,w:W,h:130}));
  // Narrow alleys split city blocks without obstructing the main mission routes.
  for(let row=0;row<4;row++)for(let col=0;col<4;col++){
    const bx=xs[col]+90,by=ys[row]+86,bw=300,bh=205;
    if((row+col+s.missionIndex)%3===0){
      world.buildings.push({id:`b${row}${col}a`,x:bx,y:by,w:130+range(s,-8,8),h:bh,tone:random(s)});
      world.buildings.push({id:`b${row}${col}b`,x:bx+184,y:by+range(s,-5,8),w:116,h:bh-12,tone:random(s)});
    }else{
      world.buildings.push({id:`b${row}${col}`,x:bx,y:by,w:bw,h:bh,tone:random(s)});
    }
    const cx=xs[col]+80,cy=ys[row]+48;
    world.props.push({type:'rubble',x:cx,y:cy,w:22,h:15,angle:range(s,0,TAU)});
    if((row+col)%2===0)world.props.push({type:'car',x:xs[col]+43,y:ys[row]+140,w:27,h:55,angle:0});
    if(row===2&&col<3)for(let k=0;k<3;k++)world.props.push({type:'stall',x:xs[col]+95+k*61,y:ys[row+1]-48,w:48,h:28,angle:0});
  }
  varyWorldLayout(world,s.seed,s.missionIndex);
  prepareBuildingInteriors(world);
  for(let i=0;i<80;i++){const p=nearbyFree(s,range(s,70,W-70),range(s,70,H-70));world.props.push({type:i%3===0?'crate':'debris',x:p.x,y:p.y,w:range(s,5,16),h:range(s,5,13),angle:range(s,0,TAU)});}
  world.props.push({type:'stadium',x:2180,y:12,w:200,h:115});
  rebuildNavigationGrid(s);
}

/** Geometry changes are rare; rebuild this small grid once, never per frame. */
export function rebuildNavigationGrid(s){
  const cols=Math.ceil(worldWidth(s)/CELL),rows=Math.ceil(worldHeight(s)/CELL);
  s.gridCols=cols;s.gridRows=rows;
  if(!s.grid||s.grid.length!==cols*rows)s.grid=new Uint8Array(cols*rows);
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)s.grid[y*cols+x]=free(s,x*CELL+CELL/2,y*CELL+CELL/2,17)?0:1;
}
export function applyBreach(s,impact){
  s.destruction ||= createDestructionState();
  const result=applyEnvironmentBlast(s.world,s.destruction,{time:s.time,...impact},s.destructionOptions||s.world.destructionOptions);
  for(const pending of result.pendingCollapses){
    const b=s.world.buildings.find(b=>b.id===pending.buildingId);
    if(b&&s.squad.some(a=>a.alive&&rectContains(b,a.x,a.y,90)))radio(s,'RADIO','Structure failing! Get everyone out of that building.');
  }
  if(!result.changed)return result;
  refreshDamagedNavigation(s);
  for(const opening of result.created)effect(s,'breach',opening.x,opening.y,.7,opening.angle,{seen:squadCanSeePoint(s,opening)});
  return result;
}
function refreshDamagedNavigation(s){
  rebuildNavigationGrid(s);
  for(const a of [...s.squad,...(s.allies||[]),...s.enemies,...s.civilians,...s.survivors]){
    a.path=[];a.pathTarget=null;a.pathTimer=0;
    if(a.team==='enemy'){a.senseTimer=0;a.flankGoal=null;a.nextFlankAt=0;}
  }
  s.visibilityTimer=0;
}
function updateEnvironmentDamage(s){
  const result=advanceEnvironmentDamage(s.world,s.destruction,s.time,[...s.squad,...(s.allies||[]),...s.enemies,...s.civilians,...s.survivors]);
  if(!result.changed)return;
  refreshDamagedNavigation(s);
  for(const collapse of result.collapsed){
    const x=collapse.x+collapse.w/2,y=collapse.y+collapse.h/2;
    effect(s,'collapse',x,y,2.4,0,{buildingId:collapse.buildingId,w:collapse.w,h:collapse.h});
    soundEvent(s,'explosion',{id:collapse.sourceId,x,y,team:collapse.sourceTeam},{weapon:'tank-cannon',radius:Math.max(collapse.w,collapse.h)*.6,sourceTime:collapse.at,collapse:true,buildingId:collapse.buildingId});
  }
  for(const a of result.killed){
    releaseCasualtyLinks(a,casualtyRoster(s));
    if(a.team==='civilian'){
      a.harmed=true;
      if(!a.chalkHarmed&&s.squad.some(soldier=>soldier.id===a.deathSourceId)){a.chalkHarmed=true;s.stats.civilianHarm++;}
    }
    if(a.team==='squad')radio(s,'RADIO',`${a.name} was lost in the collapse.`);
  }
  if(!s.coop&&result.killed.some(a=>a.id===s.playerId)){const replacement=s.squad.find(a=>a.alive&&!a.downed);if(replacement)selectSquadMember(s,replacement.id);}
}

// Per-world edge clearance is cached outside snapshots. Thin walls may sit
// between two free grid centres, so node occupancy alone is insufficient.
const navigationEdges=new WeakMap();
function navigationEdge(s,from,to,dx,dy,radius=13){
  const walls=getSolidWalls(s.world),revision=s.world.geometryRevision||0;
  let cache=navigationEdges.get(s.world);
  if(!cache||cache.walls!==walls||cache.wallCount!==walls.length||cache.revision!==revision||cache.grid!==s.grid){
    cache={walls,wallCount:walls.length,revision,grid:s.grid,edges:new Map()};navigationEdges.set(s.world,cache);
  }
  if(!cache.edges.has(radius))cache.edges.set(radius,new Uint8Array(s.grid.length*9));
  const edges=cache.edges.get(radius),key=from*9+(dy+1)*3+dx+1;
  if(!edges[key]){
    const clear=walkLine(s,nodePoint(s,from),nodePoint(s,to),radius);edges[key]=clear?1:2;
    edges[to*9+(1-dy)*3+1-dx]=edges[key];
  }
  return edges[key]===1;
}
function nodeFor(s,p,radius=13){
  const COLS=s.gridCols,ROWS=s.gridRows;
  const gx=clamp(Math.floor(p.x/CELL),0,COLS-1),gy=clamp(Math.floor(p.y/CELL),0,ROWS-1);
  const reachable=id=>!s.grid[id]&&walkLine(s,p,nodePoint(s,id),radius);
  if(reachable(gy*COLS+gx))return gy*COLS+gx;
  for(let r=1;r<12;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
    if(Math.abs(dx)!==r&&Math.abs(dy)!==r)continue;const x=gx+dx,y=gy+dy;
    if(x>=0&&y>=0&&x<COLS&&y<ROWS&&reachable(y*COLS+x))return y*COLS+x;
  }return -1;
}
const nodePoint=(s,id)=>({x:(id%s.gridCols)*CELL+CELL/2,y:Math.floor(id/s.gridCols)*CELL+CELL/2});
// Bounded A*; coordinates are world pixels. Useful for AI and deterministic tests.
export function findPath(s,from,to){
  const COLS=s.gridCols,ROWS=s.gridRows;
  const radius=clamp(Math.ceil(from.radius||13),9,17),end=nearbyFree(s,to.x,to.y,radius);if(walkLine(s,from,end,radius))return[end];
  const start=nodeFor(s,from,radius),goal=nodeFor(s,end,radius);if(start<0||goal<0)return[];
  if(start===goal){const middle=nodePoint(s,start);return walkLine(s,from,middle,radius)&&walkLine(s,middle,end,radius)?[middle,end]:[];}
  const g=new Float32Array(s.grid.length).fill(Infinity),prev=new Int32Array(s.grid.length).fill(-1),closed=new Uint8Array(s.grid.length),heap=[];
  const goalX=goal%COLS,goalY=Math.floor(goal/COLS);
  function push(id,cost){const n={id,cost};heap.push(n);let i=heap.length-1;while(i>0){const p=(i-1)>>1;if(heap[p].cost<=cost)break;heap[i]=heap[p];i=p;}heap[i]=n;}
  function pop(){const out=heap[0],last=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let c=i*2+1;if(c+1<heap.length&&heap[c+1].cost<heap[c].cost)c++;if(heap[c].cost>=last.cost)break;heap[i]=heap[c];i=c;}heap[i]=last;}return out.id;}
  g[start]=0;push(start,0);let iterations=0;
  while(heap.length&&iterations++<Math.min(24000,Math.max(4000,s.grid.length*2))){const n=pop();if(closed[n])continue;if(n===goal)break;closed[n]=1;const x=n%COLS,y=Math.floor(n/COLS);
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(dx===0&&dy===0)continue;const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=COLS||ny>=ROWS)continue;const id=ny*COLS+nx;
      if(s.grid[id]||closed[id]||(dx&&dy&&(s.grid[y*COLS+nx]||s.grid[ny*COLS+x]))||!navigationEdge(s,n,id,dx,dy,radius))continue;
      const cost=g[n]+(dx&&dy?1.4142:1);if(cost<g[id]){g[id]=cost;prev[id]=n;push(id,cost+Math.hypot(nx-goalX,ny-goalY));}
    }
  }
  if(prev[goal]===-1)return[];
  const route=[];for(let n=goal;n!==start&&n!==-1;n=prev[n])route.push(nodePoint(s,n));route.push(nodePoint(s,start));route.reverse();route.push(end);
  // Keep the start attachment and every corner until a complete, radius-expanded
  // shortcut clears it. A skipped threshold must never turn into a wall crossing.
  const short=[];let at=from,index=0;
  while(index<route.length){let far=index;for(let j=index+1;j<route.length;j++){if(walkLine(s,at,route[j],radius))far=j;else break;}if(!walkLine(s,at,route[far],radius))return[];short.push(route[far]);at=route[far];index=far+1;}
  return short;
}
function move(s,a,dx,dy){
  if(a.vehicleId!=null)return;
  if(a.draggingId!=null){const dragged=casualtyRoster(s).find(b=>b.id===a.draggingId);
    if(dragged&&moveCasualtyPair(a,dragged,dx*CASUALTY_RULES.dragSpeed,dy*CASUALTY_RULES.dragSpeed,{free:(p,body)=>free(s,p.x,p.y,body.radius||13)&&!pointBlockedByVehicle(s,p.x,p.y,body.radius||13),clear:(p,q)=>hasLineOfSight(s,p,q)}))return;
    stopCasualtyDrag(a,casualtyRoster(s));}
  const r=a.radius||13;const nx=clamp(a.x+dx,r,worldWidth(s)-r),ny=clamp(a.y+dy,r,worldHeight(s)-r);
  if(free(s,nx,a.y,r)&&!pointBlockedByVehicle(s,nx,a.y,r))a.x=nx;
  if(free(s,a.x,ny,r)&&!pointBlockedByVehicle(s,a.x,ny,r))a.y=ny;
}
function separateSquadMember(s,a,dx,dy){
  if(controlled(s,a))return;
  // Two followers can share a narrow doorway approach. Cosmetic separation
  // must not repeatedly push either soldier behind its jamb after navigation
  // has lined up a clear route through it.
  const next=a.path?.[0],radius=a.radius||13;
  if(a.moving&&next&&walkLine(s,a,next,radius)&&!walkLine(s,{x:a.x+dx,y:a.y+dy},next,radius))return;
  move(s,a,dx,dy);
}

// Keep complete dynamic-hull detours outside actor snapshots. Static grids and
// their edge caches are unchanged; only an obstructed static path leg needs
// this small visibility graph. Keeping its route prevents rear-corner loops.
const vehicleDetourPaths=new WeakMap();
function vehicleDetour(s,a,dest,radius){
  const hulls=(s.vehicles||[]).filter(v=>v.collidable!==false&&['tank','apc','truck'].includes(v.kind));
  if(!hulls.length){vehicleDetourPaths.delete(a);return null;}
  const clearHullLine=(from,to)=>!hulls.some(v=>Number.isFinite(segmentVehicleEntry(v,from,to,radius)));
  const clearLine=(from,to)=>clearHullLine(from,to)&&walkLine(s,from,to,radius);
  const blocked=!clearHullLine(a,dest);
  if(!blocked&&walkLine(s,a,dest,radius)){vehicleDetourPaths.delete(a);return null;}
  const now=s.time||0,revision=s.world.geometryRevision||0;
  let cached=vehicleDetourPaths.get(a);
  if(cached&&(cached.world!==s.world||cached.revision!==revision||cached.radius!==radius||now<cached.plannedAt)){
    vehicleDetourPaths.delete(a);cached=null;
  }
  if(!blocked&&!cached)return null;
  const nextPoint=route=>{
    // Only skip a corner when the actor's whole body has a clear shortcut.
    // This also consumes reached waypoints without the old 12px dead zone.
    for(let i=route.length-1;i>=0;i--)if(clearLine(a,route[i])){
      if(i)route.splice(0,i);
      return route[0];
    }
    return null;
  };
  if(cached?.route.length){
    const goalShift=distance(cached.goal,dest),shifted=goalShift>36||goalShift>1&&cached.route.length===1&&distance(a,cached.route[0])<5;
    if(now>=cached.checkAt){
      let from=a;
      const valid=cached.route.every(point=>{const clear=clearLine(from,point);from=point;return clear;});
      cached.checkAt=now+.18+(a.id%5)*.018;
      if(!valid)cached.route=[];
    }
    if(cached.route.length&&(!shifted||now<cached.nextPlan)){
      const point=nextPoint(cached.route);if(point)return point;
      cached.route=[];
    }
  }
  // An obstructing moving hull may invalidate a route. Wait briefly for the
  // staggered replan instead of oscillating toward an unconnected local corner.
  if(cached&&now<cached.nextPlan)return{x:a.x,y:a.y};
  cached={world:s.world,revision,radius,goal:{x:dest.x,y:dest.y},route:[],plannedAt:now,
    nextPlan:now+.65+(a.id%7)*.045,checkAt:now+.18};
  vehicleDetourPaths.set(a,cached);
  const nodes=[{x:a.x,y:a.y},{x:dest.x,y:dest.y}],goals=new Set();
  const addNode=point=>{
    if(!free(s,point.x,point.y,radius)||!clearHullLine(point,point))return -1;
    let index=nodes.findIndex(p=>distance(p,point)<1);
    if(index<0){index=nodes.length;nodes.push(point);}
    return index;
  };
  const goalHulls=new Set(hulls.filter(vehicle=>Number.isFinite(segmentVehicleEntry(vehicle,dest,dest,radius))));
  if(!goalHulls.size)goals.add(1);
  // Missions have at most a small column plus two independent hulls. Bound the
  // graph even for imported state; every edge still checks ALL physical hulls.
  const nearby=hulls.slice().sort((v,w)=>Number(goalHulls.has(w))-Number(goalHulls.has(v))||Math.min(distance(a,v),distance(dest,v))-Math.min(distance(a,w),distance(dest,w))).slice(0,8);
  for(const vehicle of nearby){
    const angle=vehicle.angle||0,c=Math.cos(angle),sn=Math.sin(angle),approach=goalHulls.has(vehicle);
    // Kerbside cover can leave a narrow but physically legal lane. The tight
    // candidate only changes sampling; every point/edge still clears the
    // actor's complete radius and movement retains its exact collision checks.
    for(const clearance of [.5,3,16]){
      const hw=(vehicle.hullLength||vehicle.w||80)/2+radius+clearance,hh=(vehicle.hullWidth||vehicle.h||40)/2+radius+clearance;
      const corners=[[-hw,-hh],[-hw,hh],[hw,-hh],[hw,hh],[0,-hh],[0,hh],[-hw,0],[hw,0]];
      if(approach){
        // Rally, repair and loading orders may legitimately name a vehicle's
        // center. Find a complete route to its nearest clear edge without
        // moving the order or extending its interaction/arrival radius.
        const localX=(dest.x-vehicle.x)*c+(dest.y-vehicle.y)*sn,localY=-(dest.x-vehicle.x)*sn+(dest.y-vehicle.y)*c;
        corners.push([clamp(localX,-hw,hw),-hh],[clamp(localX,-hw,hw),hh],[-hw,clamp(localY,-hh,hh)],[hw,clamp(localY,-hh,hh)]);
      }
      for(const [x,y] of corners){
        const point={x:vehicle.x+x*c-y*sn,y:vehicle.y+x*sn+y*c};
        const index=addNode(point);if(approach&&index>=0)goals.add(index);
      }
    }
  }
  // Bounded A* over collision-checked segments, with complete destination
  // lookahead. A tempting first corner with no onward route is never selected.
  const count=nodes.length,cost=new Float64Array(count).fill(Infinity),previous=new Int16Array(count).fill(-1),closed=new Uint8Array(count),edges=new Uint8Array(count*count);
  const edge=(from,to)=>{
    const index=from*count+to;
    if(!edges[index])edges[index]=edges[to*count+from]=clearLine(nodes[from],nodes[to])?1:2;
    return edges[index]===1;
  };
  cost[0]=0;let finish=-1,finishCost=Infinity;
  for(let iteration=0;iteration<count;iteration++){
    let current=-1,best=Infinity;
    for(let i=0;i<count;i++)if(!closed[i]){const estimate=cost[i]+distance(nodes[i],dest);if(estimate<best){best=estimate;current=i;}}
    if(current<0||best>=finishCost)break;
    if(goals.has(current)){
      const score=cost[current]+distance(nodes[current],dest)*3;
      if(score<finishCost){finish=current;finishCost=score;}
      if(!goalHulls.size)break;
    }
    closed[current]=1;
    for(let next=1;next<count;next++){
      if(closed[next]||!edge(current,next))continue;
      const candidate=cost[current]+distance(nodes[current],nodes[next]);
      if(candidate<cost[next]){cost[next]=candidate;previous[next]=current;}
    }
  }
  if(finish>=0){
    if(finish===0)cached.route.push(nodes[0]);
    for(let i=finish;i>0;i=previous[i])cached.route.push(nodes[i]);
    cached.route.reverse();
    return nextPoint(cached.route)||{x:a.x,y:a.y};
  }
  // No body-clear route exists yet. Normal navigation can retry after traffic
  // moves, without changing the order, teleporting, or weakening collisions.
  return{x:a.x,y:a.y};
}

// A squadmate already at their formation slot still makes room for a vehicle
// using that lane. This changes neither their standing order nor a human's
// input, and uses the same physical clearance as normal infantry movement.
function yieldToFriendlyVehicle(s,a,dt){
  if(!a?.alive||a.downed||a.vehicleId!=null||controlled(s,a)||flashIntensity(a,s.time)>.25)return false;
  const radius=a.radius||13;
  for(const vehicle of s.vehicles||[]){
    if(vehicle.disabled||vehicle.wreck||vehicle.holdPosition||vehicle.repairLocked||distance(a,vehicle)>145)continue;
    if(a.team!=='civilian'&&(a.team==='enemy')!==(vehicle.team==='enemy'))continue;
    const control=s.armorControl?.units.find(unit=>unit.vehicleId===vehicle.id);
    let target=null;
    if(vehicle.crewEnabled)target=control?.driveTarget;
    else if((s.convoyVehicleIds||[]).includes(vehicle.id)&&phase(s)?.kind==='convoy'&&!vehicle.waiting){
      const column=convoyVehicles(s),index=column.indexOf(vehicle);
      if(index>0){
        const front=column[index-1],routeIndex=Math.min(vehicle.routeIndex??-1,s.convoyIndex),waypoint=s.convoyRoute?.[routeIndex+1];
        if(distance(vehicle,front)<=113)continue;
        target=waypoint&&routeIndex<s.convoyIndex?waypoint:front;
      }else target=s.convoyRoute?.[s.convoyIndex+1];
    }else if(control?.active&&!control.locked&&!control.convoy)target=control.route[control.routeIndex];
    if(!target||distance(vehicle,target)<5)continue;
    const desired=Math.atan2(target.y-vehicle.y,target.x-vehicle.x),angle=vehicle.angle||0,c=Math.cos(angle),sn=Math.sin(angle);
    const difference=Math.atan2(Math.sin(desired-angle),Math.cos(desired-angle));
    // The rear corner sweeps sideways before a turning vehicle moves forward.
    // Inspect the same incremental turn as vehicle movement, not only its final
    // heading, and step outward from the current hull to keep the whole walk clear.
    const turning={...vehicle,angle:angle+clamp(difference,-.72*dt,.72*dt)};
    const next={...turning,x:vehicle.x+Math.cos(desired)*26,y:vehicle.y+Math.sin(desired)*26};
    if(!Number.isFinite(segmentVehicleEntry(turning,a,a,radius+12))&&!Number.isFinite(segmentVehicleEntry(next,a,a,radius+12)))continue;
    const along=(a.x-vehicle.x)*c+(a.y-vehicle.y)*sn,across=-(a.x-vehicle.x)*sn+(a.y-vehicle.y)*c;
    const points=[];
    // Near a facade, a long retreat point may be blocked even though a short
    // outward step is legal and clears the next turning corner. Try bounded
    // shorter retreats, always beyond the actor's current hull-relative edge.
    for(const clearance of [30,16,8,3]){
      const side=(vehicle.hullWidth||vehicle.h||40)/2+radius+clearance;
      if(side>Math.abs(across)+.25)for(const sign of [across<0?-1:1,across<0?1:-1])points.push({x:vehicle.x+c*along-sn*sign*side,y:vehicle.y+sn*along+c*sign*side});
      const end=(vehicle.hullLength||vehicle.w||80)/2+radius+clearance,sign=along<0?-1:1;
      if(end>Math.abs(along)+.25)points.push({x:vehicle.x+c*sign*end-sn*across,y:vehicle.y+sn*sign*end+c*across});
    }
    for(const point of points){
      if(!free(s,point.x,point.y,radius)||pointBlockedByVehicle(s,point.x,point.y,radius)||!walkLine(s,a,point,radius))continue;
      if((s.vehicles||[]).some(v=>Number.isFinite(segmentVehicleEntry(v,a,point,radius))))continue;
      const length=distance(a,point);if(length<1)continue;
      const before={x:a.x,y:a.y},amount=Math.min(84*dt,length);
      move(s,a,(point.x-a.x)/length*amount,(point.y-a.y)/length*amount);
      if(distance(a,before)>.01){a.moving=true;a.tactic='clearing_vehicle';return true;}
    }
  }
  return false;
}

// Sparse, physical cover edges are shared by the whole district. Only nearby
// candidates are scored, and route searches run on a staggered planning clock.
// The cache stays outside authoritative snapshots and follows real breaches.
const coverCache=new WeakMap();
function coverCandidates(s){
  const walls=getSolidWalls(s.world),revision=s.world.geometryRevision||0;
  let cached=coverCache.get(s.world);
  if(cached&&cached.walls===walls&&cached.count===walls.length&&cached.revision===revision)return cached.points;
  const points=[],seen=new Set(),padding=24;
  for(const wall of walls){
    if(wall.w<3||wall.h<3)continue;
    const left=wall.x-padding,right=wall.x+wall.w+padding,top=wall.y-padding,bottom=wall.y+wall.h+padding;
    const middleX=wall.x+wall.w/2,middleY=wall.y+wall.h/2;
    for(const [x,y] of [[left,top],[right,top],[left,bottom],[right,bottom],[left,middleY],[right,middleY],[middleX,top],[middleX,bottom]]){
      if(x<25||y<25||x>worldWidth(s)-25||y>worldHeight(s)-25)continue;
      const key=`${Math.round(x/8)}:${Math.round(y/8)}`;if(seen.has(key))continue;seen.add(key);points.push({x,y});
    }
  }
  cached={walls,count:walls.length,revision,points};coverCache.set(s.world,cached);return points;
}
function approachPositions(s,base,kind){
  // Keep the authored sniper's long sightline. Other members begin beside a
  // real wall or parked vehicle overlooking their own approach, when possible.
  if(kind==='sniper')return [base];
  return coverCandidates(s).filter(p=>distance(p,base)<115&&free(s,p.x,p.y,15)&&!buildingAt(s.world,p)&&hasLineOfSight(s,p,base))
    .sort((a,b)=>distance(a,base)-distance(b,base)).slice(0,8);
}
function planCover(s,a,threat,anchor=a.home||a,maxTravel=170,leash=220){
  const revision=s.world.geometryRevision||0;
  if(s.time<(a.nextCoverPlanAt||0)&&a.coverRevision===revision&&a.coverAnchor&&distance(a.coverAnchor,anchor)<70)return;
  a.nextCoverPlanAt=s.time+2.5+(a.id%5)*.19;a.coverRevision=revision;a.coverAnchor={x:anchor.x,y:anchor.y};
  const allies=a.team==='enemy'?s.enemies:[...s.squad,...(s.allies||[])];
  const candidates=coverCandidates(s).filter(p=>distance(a,p)<=maxTravel&&distance(anchor,p)<=leash&&free(s,p.x,p.y,a.radius||13)&&
    (!a.defensive||distance(a.home,p)<(a.defenseRadius||310))&&
    !allies.some(other=>other!==a&&other.alive&&!other.downed&&(distance(other,p)<42||other.coverPoint&&distance(other.coverPoint,p)<46)))
    .sort((p,q)=>distance(a,p)+distance(anchor,p)*.3-distance(a,q)-distance(anchor,q)*.3).slice(0,22);
  const visible=[],sheltered=[];
  for(const point of candidates){
    const score=distance(a,point)*.65+distance(anchor,point)*.35-(a.coverPoint&&distance(point,a.coverPoint)<8?35:0);
    if(combatLOS(s,point,threat))visible.push({point,score});
    else{
      const len=Math.max(1,distance(point,threat)),dx=-(point.y-threat.y)/len*17,dy=(point.x-threat.x)/len*17;
      if(!hasLineOfSight(s,{x:point.x+dx,y:point.y+dy},threat)&&!hasLineOfSight(s,{x:point.x-dx,y:point.y-dy},threat))sheltered.push({point,score});
    }
  }
  const reachable=list=>{
    for(const {point} of list.sort((p,q)=>p.score-q.score).slice(0,3)){
      const path=findPath(s,a,point);if(!path.length)continue;
      let length=0,previous=a;for(const next of path){length+=distance(previous,next);previous=next;}
      if(length<=maxTravel*1.8)return{x:point.x,y:point.y};
    }return null;
  };
  a.coverPoint=reachable(visible);
  // A reload/suppression refuge must be a nearby step off the firing edge,
  // rather than a long unexplained retreat into a different building.
  a.coverShelter=reachable(sheltered.filter(({point})=>distance(point,a.coverPoint||a)<115));
}
function navigate(s,a,target,speed,dt,stop=12){
  if(flashIntensity(a,s.time)>.25){a.moving=false;return false;}
  const radius=a.radius||13,remaining=distance(a,target);
  // An exterior formation slot can be close to a doorway. Do not finish at
  // its usual arrival radius while the follower's body is still across that
  // threshold; clearing the footprint also leaves the door usable by others.
  if(remaining<=stop&&!buildingAt(s.world,target)&&(s.world.buildings||[]).some(b=>b.enterable&&rectContains(b,a.x,a.y,radius+1)))stop=Math.min(stop,6);
  // A nearby point may be in another room. Proximity only counts when the
  // actor can reach the target on its own side of the wall.
  if(remaining<=stop&&walkLine(s,a,target,radius)){a.moving=false;a.navStalled=0;return true;}
  a.pathTimer=(a.pathTimer||0)-dt;
  const shifted=!a.pathTarget||distance(target,a.pathTarget)>65;
  if(!a.path||a.pathTimer<=0||shifted){a.path=findPath(s,a,target);a.pathTarget={x:target.x,y:target.y};a.pathTimer=.9+(a.id%7)*.045;}
  // Once the final leg is clear, track a moving leader smoothly instead of
  // waiting at their old position for the next scheduled path refresh.
  if(a.path.length===1&&walkLine(s,a,target,radius)){a.path[0]={x:target.x,y:target.y};a.pathTarget={x:target.x,y:target.y};}
  // The old 18px pop radius could discard the final destination outside its
  // 12/15px completion radius, or skip a turn while still beside the door frame.
  while(a.path.length>1&&distance(a,a.path[0])<18&&walkLine(s,a,a.path[1],radius))a.path.shift();
  const dest=a.path[0];if(!dest){a.moving=false;return false;}
  const steering=vehicleDetour(s,a,dest,radius)||dest;
  const dx=steering.x-a.x,dy=steering.y-a.y,len=Math.hypot(dx,dy),amount=Math.min(speed*dt,len);
  const beforeX=a.x,beforeY=a.y;
  if(len){move(s,a,dx/len*amount,dy/len*amount);if(!a.target)a.angle=Math.atan2(dy,dx);}
  const moved=Math.hypot(a.x-beforeX,a.y-beforeY);a.moving=moved>.01;
  a.navStalled=moved<amount*.12?(a.navStalled||0)+dt:0;
  if(a.path.length>1&&distance(a,dest)<.6)a.path.shift();
  if(a.navStalled>.45){a.path=[];a.pathTimer=0;a.navStalled=0;}
  const finalDistance=distance(a,target);
  if(finalDistance>stop)return false;
  // A move can cross into the arrival band this tick. Flankers use the return
  // value to settle, so apply the same doorway rule after movement as before it.
  if(stop>6&&!buildingAt(s.world,target)&&(s.world.buildings||[]).some(b=>b.enterable&&rectContains(b,a.x,a.y,radius+1)))stop=6;
  return finalDistance<=stop&&walkLine(s,a,target,radius);
}
function actor(s,team,name,kind,x,y,extra={}){return{id:++s.nextId,team,name,kind,x,y,angle:-Math.PI/2,hp:100,maxHp:100,alive:true,downed:false,radius:13,cooldown:range(s,.1,.8),suppression:0,reloadTimer:0,ammo:30,magSize:30,reserve:180,path:[],pathTimer:0,reviveProgress:0,...casualtyEquipment({team,kind},{bleedDuration:team==='allied'?FIELD_AID.bleedDuration:CASUALTY_RULES.campaignBleedDuration}),visible:team!=='enemy',...extra};}
export function createGame({mission=0,role='leader',difficulty='standard',seed=19931003,campaign=null,squadRoles}={}){
  const missionIndex=clamp(Math.floor(finite(mission)),0,MISSIONS.length-1);if(!DIFFICULTIES[difficulty])difficulty='standard';role=role==='member'?'member':'leader';
  const s={missionIndex,mission:MISSIONS[missionIndex],role,difficulty,seed,rngState:(seed>>>0)||1,time:0,status:'playing',endReason:'',nextId:0,world:null,squad:[],enemies:[],civilians:[],survivors:[],vehicles:[],bullets:[],grenades:[],effects:[],soundEvents:[],smokes:[],bodies:[],bloodstains:[],objective:null,stageIndex:0,stageCount:0,progress:0,radio:[],stats:{shots:0,hits:0,squadDowns:0,rescued:0,civilianHarm:0,objectives:0,elapsed:0},order:{type:'follow',x:200,y:1720,label:'Regroup on you'},leaderOrder:'Move to the first rally point',playerId:null,waitUntil:0,spawnTimer:16,visibilityTimer:0,aidTimer:0,maxEnemies:DIFFICULTIES[difficulty].maxEnemies,convoyIndex:0,convoyClear:0,convoyCleared:[],lastLeaderState:'',lastCommand:-20,lastSniperAt:-100,lastFearAt:-100,phaseTime:0};
  s.pings=[];s.nextPingId=0;
  s.destruction=createDestructionState();
  makeWorld(s);
  const hp=DIFFICULTIES[difficulty].playerHp;
  s.squadRoles=normalizeSquadRoles(squadRoles);
  s.squad=[['Hale',200,1720],['Mercer',260,1768],['Ames',140,1768],['Webb',200,1824]].map(([name,x,y],slot)=>{
    const insertion=s.world.missionLayout?.insertion?.[slot];if(insertion){x=insertion.x;y=insertion.y;}
    const role=s.squadRoles[slot],loadout=roleProfile(role),health=Math.round(hp*loadout.healthScale);
    return actor(s,'squad',name,role,x,y,{role,slotId:name.toLowerCase(),commander:slot===0,hp:health,maxHp:health,smokes:loadout.smokes,medkits:loadout.medkits,ammo:loadout.magSize,magSize:loadout.magSize,reserve:loadout.reserve,grenades:loadout.grenades,grenadeCooldown:0,rockets:loadout.rockets,rocketCooldown:0,frags:2,flashbangs:2,handThrowCooldown:0,observing:false,scopeZoom:2,scopeStability:0,nightVision:false});
  });
  s.playerId=role==='leader'?s.squad[0].id:s.squad[1].id;
  s.order.x=s.squad[0].x;s.order.y=s.squad[0].y;
  player(s).cooldown=0;
  s.stages=stagesFor(missionIndex);s.stageCount=s.stages.length;
  if(missionIndex===1){
    s.vehicles.push({id:++s.nextId,x:1160,y:960,angle:.65,w:150,h:60,hp:0,maxHp:100,kind:'helicopter',active:false,name:'Downed helicopter'});
    s.survivors.push(actor(s,'survivor','Crew 1','crew',1110,950,{hp:40,maxHp:70,downed:true,stabilized:false,radius:12}),actor(s,'survivor','Crew 2','crew',1215,1020,{hp:40,maxHp:70,downed:true,stabilized:false,radius:12}));
  }
  if(missionIndex===0){s.convoyRoute=[{x:1160,y:960},{x:680,y:960},{x:680,y:580},{x:1160,y:580},{x:1640,y:580}];s.vehicles.push({id:++s.nextId,x:1160,y:960,angle:Math.PI,w:72,h:35,hp:180,maxHp:180,kind:'truck',active:false,name:'Collection transport'},{id:++s.nextId,x:1265,y:960,angle:Math.PI,w:72,h:35,hp:180,maxHp:180,kind:'truck',active:false,name:'Collection transport'});}
  if(missionIndex===2){
    s.convoyRoute=[{x:200,y:1340},{x:680,y:1340},{x:1160,y:1340,blocked:true},{x:1160,y:960},{x:1640,y:960,blocked:true,repair:true},{x:2120,y:960},{x:2120,y:580}];
    s.vehicles.push({id:++s.nextId,x:200,y:1340,angle:-Math.PI/2,w:80,h:41,hp:220,maxHp:220,kind:'apc',active:true,waiting:true,name:'Relief lead'},{id:++s.nextId,x:200,y:1455,angle:-Math.PI/2,w:80,h:41,hp:220,maxHp:220,kind:'apc',active:true,name:'Relief carrier'},{id:++s.nextId,x:200,y:1570,angle:-Math.PI/2,w:72,h:36,hp:180,maxHp:180,kind:'truck',active:true,name:'Casualty transport'});
    s.convoyRoute.filter(p=>p.blocked&&!p.repair).forEach(p=>s.world.props.push({type:'barricade',x:p.x,y:p.y,w:82,h:23,cleared:false}));
  }
  if(missionIndex===7){
    s.convoyRoute=[{x:680,y:1720},{x:740,y:1720,blocked:true,repair:true},{x:1160,y:1720},{x:1640,y:1720},{x:1640,y:1340,blocked:true},{x:2120,y:1340},{x:2120,y:960}];
    s.vehicles.push({id:++s.nextId,x:680,y:1720,angle:0,w:72,h:36,hp:180,maxHp:180,kind:'truck',active:true,waiting:true,name:'Stranded transport'},
      {id:++s.nextId,x:560,y:1720,angle:0,w:72,h:36,hp:180,maxHp:180,kind:'truck',active:true,waiting:true,name:'Following transport'});
    s.convoyRoute.filter(p=>p.blocked&&!p.repair).forEach(p=>s.world.props.push({type:'barricade',x:p.x,y:p.y,w:82,h:23,cleared:false}));
  }
  initializeArmoredVehicles(s);
  for(let i=0;i<10;i++){
    const authored=s.world.missionLayout?.civilianSpawns,anchor=authored?.[i%authored.length];
    const initial=anchor?nearbyFree(s,anchor.x+range(s,-12,12),anchor.y+range(s,-12,12),11):{x:[680,1160,1640,2120][i%4]+range(s,-45,45),y:[580,960,1340][i%3]+range(s,-40,40)};
    const {x,y}=initial;
    s.civilians.push(actor(s,'civilian',`Civilian ${i+1}`,'civilian',x,y,{hp:45,maxHp:45,radius:11,shelter:nearbyFree(s,x+range(s,-130,130),y+range(s,-130,130)),panicked:0}));
  }
  seedCivilianShelters(s,{free,hasLineOfSight,findPath,walkLine,navigate,soundEvent});
  initializeOperations(s,operationHooks);
  withInitialFieldReserve(s,()=>seedEnemies(s));
  initializeIndependentSquads(s,fieldHooks);
  initializeStory(s,campaign,storyHooks);
  updateObjective(s);
  radio(s,'RADIO','Chalk, stay together. Watch for civilians.');
  radio(s,'HALE',role==='member'?'On me, Mercer. I will call our route.':'Chalk ready. We are following your lead.');
  return s;
}

function seedEnemies(s){initializeEncounters(s,encounterHooks);}
const encounterHooks={nearbyFree,canAddEnemy,squadCanSeePoint,spawnEnemy,approachPositions,combatLOS};
const fieldHooks={nearbyFree,free,walkLine,findPath,squadCanSeePoint,spawnEnemy,actor,navigate,soundEvent,combatLOS,throwHandGrenade,throwFieldSmoke,coverCandidates,hasLineOfSight,radio,effect};
export function getFieldSupportStatus(s){return fieldSupportStatus(s);}
export function requestFieldSupport(s,point,actorId=s?.playerId){
  const caller=s?.squad?.find(a=>a.id===actorId);
  if(!caller?.alive||caller.downed||s.status!=='playing'||(s.coop&&!controlled(s,caller)))return false;
  return beginFieldSupport(s,point||caller,fieldHooks,{actorId});
}
function spawnEnemy(s,p,allowSniper=false,preferredKind=null){
  if(!canAddEnemy(s,'rifleman'))return false;
  const hp=DIFFICULTIES[s.difficulty].enemyHp,sniper=allowSniper&&s.time-s.lastSniperAt>90&&canAddEnemy(s,'sniper')&&random(s)<.08;
  let kind=preferredKind||(sniper?'sniper':null);
  if(!kind){const roll=random(s);kind=roll<.17?'gunner':roll<.36?'flanker':'rifleman';}
  if(!canAddEnemy(s,kind))kind='rifleman';
  const profile=enemyProfile(kind);
  if(kind==='sniper')s.lastSniperAt=s.time;
  s.enemies.push(actor(s,'enemy',profile.name,kind,p.x,p.y,{hp,maxHp:hp,home:{...p},ammo:profile.magazine,magSize:profile.magazine,reserve:profile.reserve,
    alert:false,accuracy:range(s,...profile.spread),aimCharge:0,aimTargetId:null,braceProgress:0,braced:false,
    senseTimer:(s.nextId%5)*.04,perceivedTargetId:null,lastKnown:null,lastSeenAt:-100,flankSide:random(s)<.5?-1:1,nextFlankAt:0,tactic:'watch'}));
  return true;
}
function aliveSquad(s){return s.squad.filter(a=>a.alive&&!a.downed);}
function player(s){return s.squad.find(a=>a.id===s.playerId);}
function controlled(s,a){return !!a&&(s.coop?(s.humanIds||[]).includes(a.id):a.id===s.playerId);}
function humans(s){return s.squad.filter(a=>controlled(s,a));}
function inputFor(s,a,inputs){
  if(!controlled(s,a))return{};
  const input=s.coop?(inputs instanceof Map?inputs.get(a.id):inputs?.[a.id]):inputs;
  return input&&typeof input==='object'?input:{};
}
function aiAidHelper(s,requiresSupplies=false){
  return s.squad.filter(a=>a.alive&&!a.downed&&a.vehicleId==null&&!controlled(s,a)&&(!requiresSupplies||a.medkits>0))
    .sort((a,b)=>roleProfile(b).aidRate-roleProfile(a).aidRate)[0];
}
function currentLeader(s){return s.squad.find(a=>isSquadCommander(a)&&a.alive&&!a.downed)||(s.coop?humans(s).find(a=>a.alive&&!a.downed):null)||s.squad.find(a=>a.alive&&!a.downed&&a.id!==s.playerId)||player(s);}
// Command identity stays with Hale. Infantry can follow the human working on
// foot while their commander is crewing armor; this never grants new orders.
const crewRendezvous=new WeakMap();
const tankEvacuations=new WeakMap();
function onTankEvacuate(s,a,vehicle){
  const bearing=Math.atan2(a.y-vehicle.y,a.x-vehicle.x),radius=a.radius||13;
  for(const reach of [220,170,280])for(const offset of [0,.4,-.4,.8,-.8,1.3,-1.3,Math.PI]){
    const target={x:vehicle.x+Math.cos(bearing+offset)*reach,y:vehicle.y+Math.sin(bearing+offset)*reach};
    if(!free(s,target.x,target.y,radius)||pointBlockedByVehicle(s,target.x,target.y,radius)||!findPath(s,a,target).length)continue;
    tankEvacuations.set(a,{vehicleId:vehicle.id,target});return;
  }
  // An enclosed exit is never a reason to move the actor through a wall.
  tankEvacuations.set(a,{vehicleId:vehicle.id,target:{x:a.x,y:a.y}});
}
function tankEvacuationTarget(s,a){
  const evacuation=tankEvacuations.get(a);if(!evacuation)return null;
  const vehicle=s.vehicles.find(item=>item.id===evacuation.vehicleId);
  if(!a.alive||a.downed||a.vehicleId!=null||controlled(s,a)||!vehicle||!['burning','cookoff'].includes(vehicle.tankDamage?.fire)){
    tankEvacuations.delete(a);return null;
  }
  const partner=activeFootHuman(s);
  return partner&&distance(partner,vehicle)>200?partner:evacuation.target;
}
function activeFootHuman(s,preferredId=s.playerId){
  const foot=humans(s).filter(a=>a.alive&&!a.downed&&a.vehicleId==null);
  return foot.find(a=>a.id===preferredId)||foot[0]||null;
}
function onCrewDismount(s,a,target){
  if(!target)return;
  let requests=crewRendezvous.get(s);if(!requests){requests=new Map();crewRendezvous.set(s,requests);}
  requests.set(a.id,{actorId:target.id});
}
function crewRendezvousTarget(s,a){
  const requests=crewRendezvous.get(s),request=requests?.get(a?.id);if(!request)return null;
  const target=activeFootHuman(s,request.actorId);
  // Keep the former crew with their foot partner through the return to the
  // vehicle. Ending this as soon as they catch up strands the driver again
  // when the human walks back to board. Boarding/control changes end the link.
  if(!a.alive||a.downed||a.vehicleId!=null||controlled(s,a)||!target){requests.delete(a.id);return null;}
  return target;
}
function infantryAnchor(s,leader=currentLeader(s)){
  return leader?.vehicleId!=null?activeFootHuman(s)||leader:crewRendezvousTarget(s,leader)||leader;
}
const storyHooks={radio,controlled,currentLeader,hasLineOfSight,combatLOS,nearbyFree,soundEvent,inputFor:(s,a,inputs)=>a?.vehicleId==null?inputFor(s,a,inputs):{}};
const operationHooks={...storyHooks,free,findPath,actor,advance};
export function getMissionInteraction(s,actorId=s.playerId){
  if(s.squad.find(a=>a.id===actorId)?.vehicleId!=null)return null;
  const action=missionInteraction(s,actorId,operationHooks);if(action)return action;
  const a=s.squad.find(a=>a.id===actorId),o=s.objective;
  if(o?.kind==='repair'&&a?.alive&&!a.downed&&controlled(s,a)&&distance(a,o)<85&&hasLineOfSight(s,a,convoyLead(s)||o))return{id:o.id,label:'Restart carrier',detail:'Hold to restart the stalled carrier · 8 seconds',progress:s.convoyClear/8,x:o.x,y:o.y,radius:85,available:true};
  const repair=vehicleRepairTarget(s,a);
  if(repair&&controlled(s,a)&&hasLineOfSight(s,a,repair)){
    const vehicle=s.vehicles.find(v=>v.id===repair.vehicleId);
    return{...repair,id:`vehicle-repair-${repair.vehicleId}-${repair.component||'mobility'}`,kind:'vehicle-repair',detail:`Hold to ${repair.component?repair.label.toLowerCase():'repair mobility'} · ${repair.duration} seconds`,progress:(vehicle?.repairProgress||0)/repair.duration};
  }
  return null;
}

export function requestArmorOrder(s,order,actorId=s?.playerId){
  const a=s?.squad?.find(actor=>actor.id===actorId);
  if(s?.status!=='playing'||!a?.alive||a.downed||!controlled(s,a)||!['hold','advance'].includes(order))return false;
  const vehicle=vehicleForActor(s,a),driver=vehicle&&s.squad.find(other=>other.id===vehicle.crew.driver);
  const crewOrder=vehicle&&a.vehicleSeat==='gunner'&&driver?.alive&&!driver.downed&&!controlled(s,driver);
  if(!crewOrder&&a!==currentLeader(s))return false;
  if(vehicle&&a.vehicleSeat==='gunner'&&driver&&controlled(s,driver))return false;
  if(!issueArmorOrder(s,order,crewOrder?vehicle.id:null))return false;
  radio(s,a.name.toUpperCase(),order==='hold'?'Armor, hold your position.':'Armor, continue your assigned route.');
  soundEvent(s,'command',a,{command:order==='hold'?'hold':'move'});
  return true;
}

export function requestVehicleAction(s,actorId,payload){
  const result=transitionVehicleCrew(s,actorId,payload);
  if(!result.ok)return result;
  const a=s.squad.find(actor=>actor.id===actorId),vehicle=s.vehicles.find(item=>item.id===result.vehicleId);
  syncVehicleCrew(s);s.visibilityTimer=0;
  const detail=payload.action==='exit'?`Dismounted from ${vehicle.name}.`:`${result.seat==='driver'?'Driving':'Gunning'} ${vehicle.name}.${result.companionId!=null?' Crew aboard.':''}`;
  radio(s,a.name.toUpperCase(),detail);
  if(result.pendingCompanionId!=null){const companion=s.squad.find(actor=>actor.id===result.pendingCompanionId);if(companion)radio(s,companion.name.toUpperCase(),'Coming to the vehicle. Hold position while I board.');}
  soundEvent(s,'command',a,{command:payload.action==='exit'?'move':'hold'});
  return result;
}

function updateVehicleRepairs(s,inputs,dt){
  const pending=new Map(),lead=convoyLead(s),next=s.convoyRoute?.[s.convoyIndex+1];
  const scripted=lead&&next?.repair&&!s.convoyCleared.includes(s.convoyIndex+1)&&distance(lead,next)<110;
  for(const a of s.squad){
    if(!a.alive||a.downed||a.vehicleId!=null)continue;
    const human=controlled(s,a),working=human?inputFor(s,a,inputs).interact:s.role==='member'&&a===currentLeader(s)&&humans(s).some(p=>p.alive&&!p.downed&&distance(p,a)<260);
    if(!working)continue;
    const target=vehicleRepairTarget(s,a);if(!target||scripted&&target.vehicleId===lead.id||!hasLineOfSight(s,a,target))continue;
    pending.set(target.vehicleId,target);
  }
  for(const vehicle of s.vehicles){
    const target=pending.get(vehicle.id);
    if(!target){vehicle.repairProgress=0;if(vehicle.tankDamage)vehicle.tankDamage.repairComponent=null;continue;}
    if(vehicle.tankDamage&&vehicle.tankDamage.repairComponent!==target.component){vehicle.repairProgress=0;vehicle.tankDamage.repairComponent=target.component;}
    vehicle.repairProgress=(vehicle.repairProgress||0)+dt;
    s.interactionPrompt=`${target.label} · ${Math.min(100,Math.round(vehicle.repairProgress/target.duration*100))}%`;
    if(vehicle.repairProgress>=target.duration&&repairVehicle(s,vehicle.id,target.component)){
      vehicle.repairProgress=0;
      radio(s,'CREW',target.component==='fire'?`${vehicle.name}: fire extinguished. Check the damaged components before boarding.`:target.component?`${vehicle.name}: ${TANK_COMPONENTS[target.component].toLowerCase()} repaired.`:`${vehicle.name} can move again.`);
    }
  }
}
/** A member recommends; the current human squad leader keeps the final order. */
export function chooseStoryOption(s,decisionId,optionId,actorId=s.playerId){
  const accepted=chooseOption(s,decisionId,optionId,actorId,storyHooks);
  if(accepted)updateObjective(s);
  return accepted;
}
export function getStoryInteraction(s,actorId=s.playerId){return s.squad.find(a=>a.id===actorId)?.vehicleId!=null?null:storyInteraction(s,actorId,storyHooks);}
export function getStoryLeaderId(s){return currentLeader(s)?.id??null;}
function syncCoopControl(s){
  const owned=humans(s);
  const canonical=owned.find(a=>isSquadCommander(a)&&a.alive)||owned.find(a=>a.alive)||owned[0]||s.squad.find(isSquadCommander)||s.squad[0];
  s.playerId=canonical.id;
  s.role=controlled(s,currentLeader(s))?'leader':'member';
}
/** Set server-owned human slots; any vacant soldier immediately returns to AI. */
export function setHumanPlayers(s,actorIds=[]){
  const previous=new Set(s.coop?s.humanIds:[]),previousRole=s.role;
  const allowed=new Set(s.squad.map(a=>a.id));
  s.coop=true;s.humanIds=[...new Set(Array.isArray(actorIds)?actorIds:[])].filter(id=>allowed.has(id)).slice(0,2);
  for(const a of s.squad){
    a.human=s.humanIds.includes(a.id);
    if(a.human!==previous.has(a.id)){a.path=[];a.pathTimer=0;a.moving=false;a.bandageProgress=0;a.observing=false;a.nightVision=false;a.scopeStability=0;}
  }
  syncCoopControl(s);
  if(previousRole!==s.role){s.waitUntil=0;s.order={type:'follow',x:player(s).x,y:player(s).y,label:'Regroup on the leader'};}
  return [...s.humanIds];
}
function describeLeader(s,text){if(s.leaderOrder===text)return;s.leaderOrder=text;}
function phase(s){return s.stages[s.stageIndex];}
function checkpointSupplies(s){if(s.difficulty==='story')for(const a of s.squad)if(a.alive&&!a.downed)a.hp=Math.min(a.maxHp,a.hp+12);}
function advance(s){
  s.stats.objectives++;s.stageIndex++;s.phaseTime=0;s.progress=0;checkpointSupplies(s);
  if(s.stageIndex>=s.stages.length){s.status='won';s.stats.rescued=s.survivors.filter(a=>a.alive&&a.stabilized).length;s.endReason='Chalk accounted for. Mission complete.';radio(s,'RADIO','You are inside the collection point. Stand down.');return;}
  const p=phase(s);radio(s,'HALE',`${p.title}. ${p.description}`);s.order={type:'follow',x:player(s).x,y:player(s).y,label:s.coop?'Regroup on the leader':'Regroup on you'};if(s.coop&&s.role==='leader')describeLeader(s,s.order.label);updateObjective(s);
}
export function getObjective(s){return s.objective;}
function updateObjective(s){
  const p=phase(s);if(!p)return;let x=p.x,y=p.y,kind=p.kind,interaction=['rescue','interact','deliver'].includes(kind),detail='',actionTarget=missionActionTarget(s);
  if(actionTarget){x=actionTarget.x;y=actionTarget.y;}
  if(kind==='convoy'){
    const lead=convoyLead(s),next=s.convoyRoute[s.convoyIndex+1];x=lead.x;y=lead.y;
    if(next?.blocked&&!s.convoyCleared.includes(s.convoyIndex+1)&&distance(lead,next)<110){x=next.repair?lead.x:next.x;y=next.repair?lead.y:next.y;interaction=true;kind=next.repair?'repair':'barricade';detail=`${next.repair?'Restart carrier':'Clear obstruction'} · ${Math.ceil(Math.max(0,(next.repair?8:6)-s.convoyClear))} sec`;}
    else detail=lead.disabled?'Convoy immobilized · hold Aid nearby to repair':lead.holdPosition?'Armor holding · use Squad to resume':lead.waiting?'Convoy waiting · stay near the lead vehicle':`Convoy moving · ${s.convoyIndex+1}/${s.convoyRoute.length}`;
  }else if(kind==='rescue'){const c=s.survivors[p.crew];x=c.x;y=c.y;detail=`Treatment · ${Math.round(s.phaseTime/p.duration*100)}%`;}
  else if(kind==='recon')detail=`Face the marked approach · ${Math.round(s.phaseTime/p.duration*100)}% observed`;
  else if(kind==='interact')detail=`${p.interior?'Enter the house · ':''}${p.interactionLabel} · hold Assist nearby`;
  else if(kind==='deliver'){
    const item=operationItem(s,p.itemId),carrier=s.squad.find(a=>a.id===item?.carrierId);
    detail=item?.status==='ground'?`Recover the dropped ${item.label.toLowerCase()} · hold Assist nearby`:`${carrier?.name||'Squad'} carries ${item?.label?.toLowerCase()||'the item'} · hand it over nearby`;
    if(carrier?.vehicleId!=null)detail=`${carrier.name} has ${item?.label?.toLowerCase()||'the item'} aboard · ${carrier.name} must dismount to deliver it`;
  }else if(kind==='hold'){
    detail=`${p.holdLabel||'Cover loading'} · ${Math.ceil(Math.max(0,p.duration-s.phaseTime))} sec`;
    if(s.stageIndex===s.stages.length-1){const living=s.squad.filter(a=>a.alive),present=living.filter(a=>canBeEvacuated(a)&&distance(a,p)<p.radius).length;detail+=` · Squad ${present}/${living.length}`;}
  }else if(kind==='extract'||kind==='escort'){
    const living=s.squad.filter(a=>a.alive),inZone=living.filter(a=>canBeEvacuated(a)&&distance(a,p)<p.radius).length,crew=s.survivors.filter(a=>a.alive&&a.stabilized&&!a.missionWait),crewIn=crew.filter(a=>canBeEvacuated(a)&&distance(a,p)<p.radius).length;
    detail=`Squad ${inZone}/${living.length}${crew.length?` · People ${crewIn}/${crew.length}`:''}`;
    if(p.requiresTransmission&&!s.operation?.transmission?.complete)detail+=` · Report ${Math.ceil(s.operation?.transmission?.remaining||0)} sec`;
  }else detail=s.phaseTime>0?'Account for the chalk':'Bring the chalk to this street';
  if(p.crewTask&&s.operation?.crewPrompt)detail=s.operation.crewPrompt;
  s.objective={id:p.id,x,y,radius:p.radius,title:kind==='repair'?'Restart the stalled carrier':kind==='barricade'?'Clear the obstruction':actionTarget?.recovery?actionTarget.label:p.title,description:kind==='repair'?'Hold Assist beside the stalled lead carrier to restart it.':kind==='barricade'?'Hold Assist near the barrier, or let your AI leader clear it.':p.description,kind,progress:kind==='repair'?s.convoyClear/8:kind==='barricade'?s.convoyClear/6:clamp(s.phaseTime/(actionTarget?.recovery?2:p.duration||1),0,1),detail,interaction,interactionLabel:kind==='repair'?'Restart carrier':actionTarget?.label||p.interactionLabel||null,actionTarget,lookAt:p.lookAt||null,...(p.crewTask?{crewTask:p.crewTask,vehicleId:p.vehicleId,vehicleKind:s.vehicles.find(v=>v.id===p.vehicleId||v.armorKey===p.vehicleId)?.kind||'apc',crewPrompt:s.operation?.crewPrompt||detail}:{})};
}
export const PING_DURATION = 8;
export const PING_COOLDOWN = .6;

/** A point of interest, never an order or a source of squad sight. */
export function placePing(s,point,actorId=s?.playerId){
  if(s?.status!=='playing'||!Number.isFinite(s.time)||!point||
    !Number.isFinite(point.x)||!Number.isFinite(point.y)||
    !Number.isFinite(s.world?.width)||!Number.isFinite(s.world?.height)||
    point.x<0||point.y<0||point.x>s.world.width||point.y>s.world.height)return false;
  const owner=s.squad.find(a=>a.id===actorId);
  if(!owner?.alive||owner.downed)return false;
  const pings=s.pings||[],previous=pings.find(p=>p.actorId===actorId);
  if(previous&&s.time-previous.createdAt<PING_COOLDOWN)return false;
  const ping={id:++s.nextPingId,actorId:owner.id,name:String(owner.name||'Squad').slice(0,24),
    x:point.x,y:point.y,createdAt:s.time,expiresAt:s.time+PING_DURATION};
  s.pings=[...pings.filter(p=>p.actorId!==actorId&&p.expiresAt>s.time).slice(-3),ping];
  return true;
}

export function issueOrder(s,type,point){
  if(s.status!=='playing')return false;const pl=player(s);
  if(s.role==='member'){
    if(type==='wait'){s.waitUntil=s.time+12;radio(s,pl.name.toUpperCase(),'Hold up. Give me a moment.');describeLeader(s,'Holding for you · 12 seconds');return true;}
    if(type==='ready'){s.waitUntil=0;const recall=!controlled(s,currentLeader(s))&&requestCrewRegroup(s,pl.id);radio(s,pl.name.toUpperCase(),recall?'Crew, regroup with us on foot.':'Ready. Moving with you.');return true;}
    if(type==='help'||type==='assist'){s.helpRequested=true;s.helpTargetId=pl.id;s.aidTimer=0;radio(s,pl.name.toUpperCase(),'Medic, I need help.');return true;}
    return false;
  }
  if(!['follow','move','hold','assist'].includes(type))return false;
  let dest=point&&Number.isFinite(point.x)&&Number.isFinite(point.y)?nearbyFree(s,point.x,point.y):{x:pl.x,y:pl.y};
  if(type==='assist'){const wounded=[...s.squad,...s.survivors.filter(a=>a.stabilized),...(s.allies||[]).filter(a=>squadCanSeePoint(s,a)&&distance(pl,a)<260)].find(a=>a.alive&&a.downed);if(wounded)dest={x:wounded.x,y:wounded.y};}
  const labels={follow:'Regroup on you',move:'Move to your marker',hold:'Hold this position',assist:'Help the wounded'};
  s.order={type,x:dest.x,y:dest.y,label:labels[type]};for(const a of s.squad){a.path=[];a.pathTimer=0;}
  if(type==='follow')requestCrewRegroup(s,pl.id);
  if(s.time-s.lastCommand>.7){radio(s,'HALE',labels[type]+'.');s.lastCommand=s.time;}return true;
}
/** A peer may command only its assigned actor; room ownership does not grant command. */
export function issueCoopOrder(s,actorId,type,point){
  const actor=s.squad.find(a=>a.id===actorId);
  if(!s.coop||s.status!=='playing'||!controlled(s,actor)||!actor.alive)return false;
  if(!isSquadCommander(actor)){
    if(type==='wait'){s.waitUntil=s.time+12;radio(s,actor.name.toUpperCase(),'Hold up. Give me a moment.');describeLeader(s,s.role==='member'?'Holding for the squad · 12 seconds':`${actor.name} requests a hold`);return true;}
    if(type==='ready'){s.waitUntil=0;const recall=!controlled(s,currentLeader(s))&&requestCrewRegroup(s,actor.id);radio(s,actor.name.toUpperCase(),recall?'Crew, regroup with us on foot.':'Ready. Moving with you.');if(s.role==='leader')describeLeader(s,s.order.label);return true;}
    if(type==='help'){s.helpRequested=true;s.helpTargetId=actor.id;s.aidTimer=0;radio(s,actor.name.toUpperCase(),'Medic, I need help.');return true;}
    return false;
  }
  if(!['follow','move','hold','assist'].includes(type))return false;
  let dest=point&&Number.isFinite(point.x)&&Number.isFinite(point.y)?nearbyFree(s,point.x,point.y):{x:actor.x,y:actor.y};
  if(type==='assist'){
    const wounded=[...s.squad,...s.survivors.filter(a=>a.stabilized),...(s.allies||[]).filter(a=>squadCanSeePoint(s,a)&&distance(actor,a)<260)].find(a=>a.alive&&a.downed);
    if(wounded)dest={x:wounded.x,y:wounded.y};
    else if(actor.hp<actor.maxHp){s.helpRequested=true;s.helpTargetId=actor.id;s.aidTimer=0;}
  }
  const labels={follow:'Regroup on the leader',move:'Move to the marker',hold:'Hold this position',assist:'Help the wounded'};
  s.order={type,x:dest.x,y:dest.y,label:labels[type]};
  if(type==='follow')requestCrewRegroup(s,actor.id);
  describeLeader(s,labels[type]);
  for(const a of s.squad)if(!controlled(s,a)){a.path=[];a.pathTimer=0;}
  if(s.time-s.lastCommand>.7){radio(s,actor.name.toUpperCase(),labels[type]+'.');s.lastCommand=s.time;}
  return true;
}
/** Transfer solo control without creating a new soldier or resetting the mission. */
export function selectSquadMember(s,actorId){
  if(s.coop||s.status!=='playing')return false;
  const desired=s.squad.find(a=>a.id===actorId&&a.alive&&!a.downed);
  if(!desired)return false;
  if(s.playerId===desired.id)return true;
  const previous=player(s);if(previous){previous.observing=false;previous.nightVision=false;previous.scopeStability=0;previous.bandageProgress=0;previous.moving=false;}
  s.playerId=desired.id;s.role=isSquadCommander(desired)?'leader':'member';s.waitUntil=0;
  s.order={type:'follow',x:desired.x,y:desired.y,label:s.role==='leader'?'Regroup on you':'Regroup on the leader'};
  for(const a of s.squad){a.path=[];a.pathTimer=0;a.target=null;}
  s.visibilityTimer=0;
  radio(s,'RADIO',s.role==='leader'?'Hale selected. You have command of the chalk.':`${desired.name} selected. ${currentLeader(s).name} has the chalk.`);
  return true;
}
export function setRole(s,role){
  if(role!=='leader'&&role!=='member')return false;
  const desired=role==='leader'?s.squad.find(a=>isSquadCommander(a)&&a.alive&&!a.downed):s.squad.find(a=>a.slotId==='mercer'&&a.alive&&!a.downed);
  return desired?selectSquadMember(s,desired.id):false;
}
export function combatLOS(s,a,b){
  if(a.vehicleId!=null&&observerVisionScale(s,a)<1&&distance(a,b)>observerVisionRange(s,a,b))return false;
  if(!hasLineOfSight(s,a,b))return false;
  for(const smoke of s.smokes){if(smoke.ttl<1)continue;const len=distance(a,b),steps=Math.ceil(len/40);let inside=0;for(let i=0;i<=steps;i++){const t=i/Math.max(1,steps);if(Math.hypot(a.x+(b.x-a.x)*t-smoke.x,a.y+(b.y-a.y)*t-smoke.y)<smoke.radius)inside++;}if(inside>2)return false;}
  return true;
}
function targetFor(s,a,targets,maxRange){
  let best=null,bestDist=maxRange;for(const t of targets){if(!t.alive||t.downed||t.vehicleId!=null)continue;const d=distance(a,t);if(d<bestDist&&combatLOS(s,a,t)){best=t;bestDist=d;}}return best;
}
function tryReload(s,a){if(!a.downed&&a.draggingId==null&&a.reloadTimer<=0&&a.ammo<a.magSize&&a.reserve>0){a.reloadTimer=a.team==='enemy'?enemyProfile(a).reload:roleProfile(a).reloadDuration;soundEvent(s,'reload_start',a);}}
export function squadShotSpread(a,isPlayer=false){
  const loadout=roleProfile(a);
  const scoped=a.observing&&loadout.observationMode==='scope';
  if(!isPlayer&&!scoped)return loadout.aiSpread+(a.moving?loadout.aiMovingSpread:0);
  const unsettled=1-clamp(finite(a.scopeStability),0,1);
  const aimed=scoped?loadout.scopedSpread+unsettled*(.016+normalizeScopeZoom(a.scopeZoom)*.005):loadout.spread;
  return aimed+.045*(a.suppression||0)+(a.moving?(isPlayer?loadout.movingSpread:loadout.aiMovingSpread):0);
}
function settleScope(a,dt,previousAngle,zoomChanged=false){
  if(roleProfile(a).observationMode!=='scope'||!a.observing||a.reloadTimer>0){a.scopeStability=0;return;}
  const turn=Math.abs(Math.atan2(Math.sin(a.angle-previousAngle),Math.cos(a.angle-previousAngle)));
  if(a.moving||zoomChanged||turn>Math.max(.025,dt*1.2)){a.scopeStability=0;return;}
  const ceiling=1-clamp(finite(a.suppression),0,1)*.55;
  a.scopeStability=clamp(Math.min(ceiling,finite(a.scopeStability)+dt/.85),0,1);
}
function shoot(s,a,angle,isPlayer=false,sourceTime=s.time){
  if(a.downed)return shootDownedSidearm(s,a,angle,isPlayer,sourceTime);
  if(a.draggingId!=null)return;
  if(a.downed||!a.alive||a.observing&&observationBlocksFire(a)||a.cooldown>0||a.reloadTimer>0)return;
  const dazzle=flashIntensity(a,s.time);if(!isPlayer&&dazzle>.25)return;
  if(a.ammo<=0){tryReload(s,a);return;}
  if(!canSpawnProjectile(s))return;
  a.ammo--;
  if(a.team==='enemy'&&a.kind==='sniper'){a.cooldown=range(s,...enemyProfile(a).recovery);a.aimCharge=0;}
  else if(a.team==='enemy'){const profile=enemyProfile(a);a.burst=(a.burst||0)+1;a.cooldown=a.burst%profile.burst===0?range(s,...profile.recovery):profile.interval;}
  else if(isPlayer)a.cooldown=roleProfile(a).fireInterval;
  else{const discipline=AI_FIRE_DISCIPLINE[roleProfile(a).id];a.burst=(a.burst||0)+1;a.cooldown=a.burst%discipline.burst===0?range(s,...discipline.recovery):roleProfile(a).fireInterval;}
  const spread=a.team==='enemy'?a.accuracy+(a.suppression||0)*.07+(a.moving?.04:0):squadShotSpread(a,isPlayer);
  const shotAngle=angle+range(s,-spread-dazzle*.13,spread+dazzle*.13);
  // Projectile dispersion should not pull a human's aim away from the cursor.
  // Preserve the same random draw and projectile trajectory as before.
  if(!isPlayer)a.angle=shotAngle;
  let x=a.x+Math.cos(shotAngle)*20,y=a.y+Math.sin(shotAngle)*20;
  // The visible barrel can overlap a wall when a soldier hugs cover. Keep
  // that shot on this side of the wall so a thin partition cannot be skipped.
  if(!hasLineOfSight(s,a,{x,y})){x=a.x;y=a.y;}
  const metadata={team:a.team,actorId:a.id,weapon:weaponFor(a)};
  const sniper=a.kind==='sniper',ballistics=infantryBallistics(metadata.weapon,a.team==='enemy'?null:roleProfile(a)),speed=ballistics.speedMps*WORLD_UNITS_PER_METRE,shotRange=ballistics.range;
  s.bullets.push({id:++s.nextId,x,y,px:x,py:y,vx:Math.cos(shotAngle)*speed,vy:Math.sin(shotAngle)*speed,team:a.team,owner:a.id,weapon:metadata.weapon,
    damage:a.team==='enemy'?DIFFICULTIES[s.difficulty].enemyDamage*(sniper?2.5:1):a.team==='allied'?16:roleProfile(a).damage,ttl:shotRange/speed,
    speedMps:ballistics.speedMps,rangeRemaining:shotRange,firedAt:sourceTime,originX:x,originY:y,...projectileFlightFields(ballistics),nearPassIds:[]});
  effect(s,'muzzle',x,y,.075,shotAngle,metadata);soundEvent(s,'shot',a,{x,y,sourceTime,sourceActorId:a.id,speedMps:ballistics.speedMps,angle:shotAngle});s.lastShot=s.time;if(isPlayer)s.stats.shots++;
  if(a.team==='squad'&&roleProfile(a).observationMode==='scope')a.scopeStability=Math.max(0,finite(a.scopeStability)-.65);
}
function shootDownedSidearm(s,a,angle,isPlayer=false,sourceTime=s.time){
  if(flashIntensity(a,s.time)>.25||!canSpawnProjectile(s)||!spendDownedSidearmRound(a))return false;
  const ballistics=ballisticProfile('pistol'),spread=.065+bleedFraction(a)*.12,shotAngle=angle+range(s,-spread,spread),speed=1400,shotRange=ballistics.range;
  s.bullets.push({id:++s.nextId,x:a.x,y:a.y,px:a.x,py:a.y,vx:Math.cos(shotAngle)*speed,vy:Math.sin(shotAngle)*speed,
    team:a.team,owner:a.id,weapon:'pistol',damage:CASUALTY_RULES.sidearmDamage,ttl:shotRange/speed,rangeRemaining:shotRange,
    speedMps:speed/WORLD_UNITS_PER_METRE,firedAt:sourceTime,originX:a.x,originY:a.y,...projectileFlightFields(ballistics),nearPassIds:[]});
  effect(s,'muzzle',a.x,a.y,.06,shotAngle,{team:a.team,actorId:a.id,weapon:'pistol'});
  soundEvent(s,'shot',a,{weapon:'pistol',angle:shotAngle,sourceTime,sourceActorId:a.id,speedMps:speed/WORLD_UNITS_PER_METRE});
  if(isPlayer)s.stats.shots++;return true;
}
function throwAim(a,input,type,reach){
  const point=input.throwTargets?.[type];
  if(Number.isFinite(point?.x)&&Number.isFinite(point?.y))return point;
  if(Number.isFinite(input.throwAimX)&&Number.isFinite(input.throwAimY))return{x:input.throwAimX,y:input.throwAimY};
  if(Number.isFinite(input.aimX)&&Number.isFinite(input.aimY))return{x:input.aimX,y:input.aimY};
  return{x:a.x+Math.cos(a.angle)*reach,y:a.y+Math.sin(a.angle)*reach};
}
function launchGrenade(s,a,input,sourceTime=s.time){
  if(roleProfile(a).grenades<=0||a.grenades<=0||a.grenadeCooldown>0||a.reloadTimer>0||a.observing)return false;
  // Manual launcher use only: the human chooses where a blast is safe.
  const aim=throwAim(a,input,'grenade',280);
  const direction=Math.atan2(aim.y-a.y,aim.x-a.x),reach=clamp(distance(a,aim),90,360);
  const targetX=clamp(a.x+Math.cos(direction)*reach,12,worldWidth(s)-12),targetY=clamp(a.y+Math.sin(direction)*reach,12,worldHeight(s)-12);
  a.grenades--;a.grenadeCooldown=3;a.cooldown=Math.max(a.cooldown,.45);
  s.grenades.push({id:++s.nextId,x:a.x,y:a.y,px:a.x,py:a.y,startX:a.x,startY:a.y,targetX,targetY,progress:0,duration:.55+reach/850,owner:a.id,team:a.team,weapon:'grenade',firedAt:sourceTime});
  soundEvent(s,'grenade_launch',a,{weapon:'grenade',sourceTime});s.stats.shots++;s.lastShot=s.time;
  return true;
}
function launchRocket(s,a,input,sourceTime=s.time){
  const loadout=roleProfile(a);
  if(!a.alive||a.downed||loadout.rockets<=0||!(a.rockets>0)||a.rocketCooldown>0||a.reloadTimer>0||a.cooldown>0||a.observing||!canSpawnProjectile(s))return false;
  const aim=throwAim(a,input,'rocket',760),direction=Math.atan2(aim.y-a.y,aim.x-a.x);
  const speed=720,shotRange=760;
  // Start at the soldier so a nearby wall or friendly hull cannot be skipped.
  a.rockets--;a.rocketCooldown=loadout.rocketCooldown;a.cooldown=Math.max(a.cooldown,.65);
  s.bullets.push({id:++s.nextId,x:a.x,y:a.y,px:a.x,py:a.y,vx:Math.cos(direction)*speed,vy:Math.sin(direction)*speed,
    team:a.team,owner:a.id,weapon:'rocket',damage:90,armorDamage:240,blastRadius:72,ttl:shotRange/speed,
    speedMps:speed/WORLD_UNITS_PER_METRE,rangeRemaining:shotRange,firedAt:sourceTime,originX:a.x,originY:a.y,travelled:0,nearPassIds:[]});
  effect(s,'muzzle',a.x,a.y,.12,direction,{team:a.team,actorId:a.id,weapon:'rocket'});
  soundEvent(s,'grenade_launch',a,{weapon:'rocket',sourceTime,sourceActorId:a.id,angle:direction});
  s.lastShot=s.time;if(controlled(s,a))s.stats.shots++;
  return true;
}
function safeArmorTarget(s,a){
  if(!(a.rockets>0)||a.rocketCooldown>0)return null;
  const protectedActors=[...s.squad,...(s.allies||[]),...s.survivors,...s.civilians].filter(other=>other.alive&&other.id!==a.id);
  return s.vehicles.filter(v=>v.team==='enemy'&&!v.wreck&&v.hp>0&&distance(a,v)>160&&distance(a,v)<680&&combatLOS(s,a,v))
    .sort((left,right)=>distance(a,left)-distance(a,right))
    .find(v=>!protectedActors.some(other=>distance(other,v)<145||segmentActor(a,v,other,30)))||null;
}
function throwHandGrenade(s,a,input,weapon,sourceTime=s.time){
  const config=HAND_GRENADES[weapon];
  if(!config||!(a[config.inventory]>0)||a.handThrowCooldown>0||a.reloadTimer>0||a.observing||!a.alive||a.downed)return false;
  const aim=throwAim(a,input,weapon,config.defaultRange);
  const direction=Math.atan2(aim.y-a.y,aim.x-a.x),reach=clamp(distance(a,aim),config.minimumRange,config.range);
  const targetX=clamp(a.x+Math.cos(direction)*reach,12,worldWidth(s)-12),targetY=clamp(a.y+Math.sin(direction)*reach,12,worldHeight(s)-12);
  a[config.inventory]--;a.handThrowCooldown=config.cooldown;a.cooldown=Math.max(a.cooldown,.45);
  s.grenades.push({id:++s.nextId,kind:'hand',weapon,x:a.x,y:a.y,px:a.x,py:a.y,startX:a.x,startY:a.y,targetX,targetY,
    progress:0,duration:.42+reach/700,owner:a.id,team:a.team,firedAt:sourceTime,fuseUntil:sourceTime+config.fuse,landed:false,detonated:false});
  soundEvent(s,'grenade_throw',a,{weapon,sourceTime});
  if(a.team==='squad')radio(s,a.name.toUpperCase(),weapon==='frag'?'Frag out.':'Flashbang out.');
  else if(a.team==='allied')soundEvent(s,'field_voice',a,{category:'frag',text:'Frag out. Keep clear.',sourceTime});
  if(controlled(s,a))s.stats.shots++;return true;
}
function throwFieldSmoke(s,a,point,sourceTime=s.time){
  if(a.team!=='allied'||!a.alive||a.downed||a.smokes<=0||a.handThrowCooldown>0||a.reloadTimer>0)return false;
  const reach=distance(a,point);if(reach>220||!hasLineOfSight(s,a,point))return false;
  a.smokes--;a.handThrowCooldown=1.05;a.cooldown=Math.max(a.cooldown,.45);
  s.grenades.push({id:++s.nextId,kind:'hand',weapon:'smoke',x:a.x,y:a.y,px:a.x,py:a.y,startX:a.x,startY:a.y,
    targetX:point.x,targetY:point.y,progress:0,duration:.42+reach/700,owner:a.id,team:a.team,
    firedAt:sourceTime,fuseUntil:sourceTime+1.25,landed:false,detonated:false});
  soundEvent(s,'grenade_throw',a,{weapon:'smoke',sourceTime});return true;
}
function explodeGrenade(s,g,sourceTime=s.time){
  const weapon=g.weapon||'grenade';
  if(weapon==='smoke'){
    s.smokes.push({x:g.x,y:g.y,radius:105,ttl:12});effect(s,'smoke',g.x,g.y,1);
    soundEvent(s,'smoke',{id:g.owner,x:g.x,y:g.y,team:g.team},{weapon:'smoke',sourceTime,sourceActorId:g.owner});return;
  }
  if(weapon==='flashbang'){
    const radius=HAND_GRENADES.flashbang.radius;
    for(const a of [...s.enemies,...s.squad,...(s.allies||[]),...s.civilians,...s.survivors]){
      if(!a.alive||a.evacuated||a.vehicleId!=null)continue;
      const strength=flashExposure(s.world,g,a);if(!applyFlashStatus(a,strength,sourceTime))continue;
      if(a.team==='civilian')a.lastDanger={x:g.x,y:g.y,type:'flashbang',time:s.time};
    }
    effect(s,'flashbang',g.x,g.y,.3,0,{radius,team:g.team,actorId:g.owner,weapon});
    soundEvent(s,'flashbang',{id:g.owner,x:g.x,y:g.y,team:g.team},{weapon,radius,sourceTime,sourceActorId:g.owner});
    return;
  }
  const radius=weapon==='frag'?HAND_GRENADES.frag.radius:weapon==='tank-cannon'?(g.radius||112):weapon==='rocket'?(g.radius||72):76;
  const visual=effect(s,'explosion',g.x,g.y,.6,0,{radius,team:g.team,actorId:g.owner,weapon});
  for(const a of [...s.enemies,...s.squad,...(s.allies||[]),...s.civilians,...s.survivors]){
    if(!a.alive||a.vehicleId!=null)continue;
    const d=distance(a,g);if(d>=radius||!hasLineOfSight(s,g,a))continue;
    damage(s,a,Math.round((weapon==='frag'?96:weapon==='tank-cannon'?(g.damage||145):weapon==='rocket'?(g.damage||90):74)*(1-d/radius)+14),g.owner,'blast',Math.atan2(a.y-g.y,a.x-g.x),sourceTime,weapon);
  }
  for(const vehicle of s.vehicles){
    const d=distance(vehicle,g);if(d>=radius+(vehicle.hullLength||vehicle.w||60)/2||!hasLineOfSight(s,g,vehicle))continue;
    const edgeDistance=Math.max(0,d-Math.min(vehicle.hullLength||vehicle.w||60,vehicle.hullWidth||vehicle.h||36)/2);
    const directRocket=weapon==='rocket'&&g.impactVehicleId===vehicle.id,directCannon=weapon==='tank-cannon'&&g.impactVehicleId===vehicle.id;
    const amount=directRocket?(g.armorDamage||240):directCannon?(g.damage||145):Math.max(0,(weapon==='frag'?96:weapon==='tank-cannon'?(g.damage||145):weapon==='rocket'?76:88)*(1-edgeDistance/radius));
    if(amount>0)applyVehicleDamage(s,vehicle,{kind:weapon==='frag'?'fragment':weapon==='tank-cannon'?'cannon':weapon==='rocket'?'rocket':'40mm',damage:amount,x:g.x,y:g.y,angle:g.impactAngle,direct:g.impactVehicleId===vehicle.id,sourceId:g.sourceActorId??g.owner,sourceTeam:g.team});
  }
  // The original wall shields this blast. The resulting opening changes only
  // subsequent sight, movement and projectiles.
  // Fragments harm exposed actors but do not punch new doors through masonry.
  // The existing 40 mm round retains CHALK's structural breaching behavior.
  const breach=applyBreach(s,{x:g.x,y:g.y,radius,wallId:g.impactWallId,weapon,time:sourceTime,sourceId:g.sourceActorId??g.owner,sourceTeam:g.team});
  let impact=g.impact;
  if(!impact&&breach.created.length){
    const opening=breach.created[0],dx=opening.outside.x-opening.x,dy=opening.outside.y-opening.y;
    const length=Math.max(.001,Math.hypot(dx,dy)),side=(g.x-opening.x)*dx+(g.y-opening.y)*dy<0?-1:1;
    impact={kind:'wall',material:'concrete',x:opening.x,y:opening.y,normalX:dx/length*side,normalY:dy/length*side};
  }
  const event=soundEvent(s,'explosion',{id:g.owner,x:g.x,y:g.y,team:g.team},{weapon,radius,sourceTime,sourceActorId:g.owner,breached:breach.changed,breachCount:breach.created.length,...(impact?{impact}:{})});
  visual.eventId=event.id;if(impact)visual.impact=impact;
}
function updateGrenades(s,dt,frameStart=s.time-dt){
  for(const g of s.grenades){
    if(g.kind==='hand'&&g.landed){
      if(s.time>=g.fuseUntil){explodeGrenade(s,g,g.fuseUntil);g.detonated=true;}
      continue;
    }
    const travelTime=Math.min(dt,(1-g.progress)*g.duration);
    g.px=g.x;g.py=g.y;g.progress=Math.min(1,g.progress+travelTime/g.duration);
    const origin={x:g.x,y:g.y},next={x:g.startX+(g.targetX-g.startX)*g.progress,y:g.startY+(g.targetY-g.startY)*g.progress};
    let collision=Infinity,hitWall=null,hitVehicle=null;for(const wall of getSolidWalls(s.world)){const entry=segmentRectEntry(origin,next,wall);if(entry<collision){collision=entry;g.impactWallId=wall.id;hitWall=wall;}}
    for(const vehicle of s.vehicles){const entry=segmentVehicleEntry(vehicle,origin,next,2);if(entry<collision){collision=entry;g.impactWallId=null;hitWall=null;hitVehicle=vehicle;}}
    if(Number.isFinite(collision)){
      // Stop before the obstruction so its far side remains shielded. Hand
      // grenades settle here until their fuse; 40 mm rounds explode on impact.
      const length=distance(origin,next),t=Math.max(0,collision-.75/Math.max(1,length));
      g.impact=explosiveImpact({x:origin.x+(next.x-origin.x)*collision,y:origin.y+(next.y-origin.y)*collision},hitWall,hitVehicle,next.x-origin.x,next.y-origin.y);
      g.impactVehicleId=hitVehicle?.id;g.impactAngle=Math.atan2(next.y-origin.y,next.x-origin.x);
      g.x=origin.x+(next.x-origin.x)*t;g.y=origin.y+(next.y-origin.y)*t;g.progress=1;
    }else{g.x=next.x;g.y=next.y;}
    if(g.progress>=1){
      if(g.kind==='hand'){
        g.landed=true;
        if(s.time>=g.fuseUntil){explodeGrenade(s,g,g.fuseUntil);g.detonated=true;}
      }else explodeGrenade(s,g,frameStart+travelTime*(Number.isFinite(collision)?collision:1));
    }
  }
  s.grenades=s.grenades.filter(g=>g.kind==='hand'?!g.detonated:g.progress<1);
}
function safeShot(s,a,t){
  const dx=t.x-a.x,dy=t.y-a.y,len2=dx*dx+dy*dy,spread=squadShotSpread(a)+flashIntensity(a,s.time)*.13;
  return !s.civilians.some(c=>{if(!c.alive||c.downed)return false;const f=((c.x-a.x)*dx+(c.y-a.y)*dy)/len2;if(f<=0||f>=1)return false;return Math.hypot(c.x-a.x-f*dx,c.y-a.y-f*dy)<24+f*Math.sqrt(len2)*spread;});
}
function damage(s,a,amount,source,cause='bullet',angle,sourceTime=s.time,weapon=''){
  if(!a.alive||!Number.isFinite(amount)||amount<=0)return;
  if(a.downed){
    if(cause==='blast')recordCasualtyInjury(a,{cause,damage:amount,weapon,time:sourceTime,angle,bleedDuration:a.bleedDuration});
    if(a.injury?.stabilized)a.injury={...a.injury,stabilized:false};a.bleed=(a.bleed||0)+amount*.22;
    if(cause!=='bullet'||amount>=30||bleedRemaining(a,CASUALTY_RULES.campaignBleedDuration)<=0){a.alive=false;a.deathTime=s.time;releaseCasualtyLinks(a,casualtyRoster(s));
      if(!s.coop&&a.id===s.playerId){const replacement=s.squad.find(other=>other.alive&&!other.downed);if(replacement)selectSquadMember(s,replacement.id);}}
    recordBloodHit(s,a,{cause,damage:amount,sourceId:source,angle});return;
  }
  // Infantry armor reduces bullets only; blasts remain dangerous. Record the
  // actual health lost below so hit sounds, blood and snapshots agree.
  if(a.team==='squad'&&cause==='bullet')amount*=roleProfile(a).bulletDamageScale;
  const applied=Math.min(a.hp,amount);a.hp=Math.max(0,a.hp-amount);a.suppression=clamp((a.suppression||0)+.3,0,1);
  if(a.team==='civilian'){
    a.harmed=true;
    // Independent fighting can harm the world, but only the playable chalk's
    // own fire belongs in its mission record and carried campaign consequences.
    if(!a.chalkHarmed&&s.squad.some(soldier=>soldier.id===source)){
      a.chalkHarmed=true;s.stats.civilianHarm++;radio(s,'RADIO','Civilian hurt. Check your fire.');
    }
  }
  if((s.coop?s.humanIds.includes(source):source===s.playerId)&&a.team==='enemy')s.stats.hits++;
  if(a.hp<=0){
    recordCasualtyInjury(a,{cause,damage:amount,weapon,time:sourceTime,angle,bleedDuration:a.team==='allied'?FIELD_AID.bleedDuration:CASUALTY_RULES.campaignBleedDuration});
    releaseCasualtyLinks(a,casualtyRoster(s));
    a.downed=true;a.bleed=0;a.reviveProgress=0;a.path=[];
    if(a.team==='squad'){s.stats.squadDowns++;radio(s,a.name.toUpperCase(),`${a.name} down. Need help here.`);}
    else if(a.team==='enemy'){a.alive=false;a.deathTime=s.time;}
    else if(a.team==='allied'){
      a.target=null;a.perceivedTargetId=null;a.moving=false;a.fieldAidTargetId=null;
      if(a.visible)radio(s,a.callsign?.split(' ')[0]?.toUpperCase()||'FIELD',`${a.name} down. Need aid under cover.`);
    }
    else if(a.team==='civilian'){a.alive=false;}
  }
  recordBloodHit(s,a,{cause,damage:applied,sourceId:source,angle});
  soundEvent(s,'victim_hit',a,{victimId:a.id,damage:applied,cause,alive:a.alive,downed:a.downed,sourceId:source,sourceActorId:source,sourceTime,...(Number.isFinite(angle)?{angle}:{})});
}
function segmentActor(a,b,p,r){const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy,f=len?clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/len,0,1):0;return Math.hypot(p.x-a.x-dx*f,p.y-a.y-dy*f)<=r;}
function segmentActorEntry(a,b,p,r){
  const dx=b.x-a.x,dy=b.y-a.y,ox=a.x-p.x,oy=a.y-p.y,c=ox*ox+oy*oy-r*r;
  if(c<=0)return 0;
  const len=dx*dx+dy*dy;if(len<1e-12)return Infinity;
  const projection=ox*dx+oy*dy,disc=projection*projection-len*c;
  if(disc<0)return Infinity;
  const t=(-projection-Math.sqrt(disc))/len;
  return t>=0&&t<=1?t:Infinity;
}
function nearPasses(s,b,origin,end,hitActor,sourceTime,speed){
  if(b.team!=='enemy'||speed/WORLD_UNITS_PER_METRE<=343)return;
  const dx=end.x-origin.x,dy=end.y-origin.y,length=Math.hypot(dx,dy);if(length<1e-8)return;
  b.nearPassIds ||= [];
  for(const listener of s.squad){
    if(!listener.alive||listener.downed||listener.vehicleId!=null||listener.id===hitActor?.id||b.nearPassIds.includes(listener.id))continue;
    // The actual projection must have been passed. A nearby stopped endpoint
    // is not a passing bullet, especially on the far side of a wall.
    const along=((listener.x-origin.x)*dx+(listener.y-origin.y)*dy)/length;
    if(along<0||along>length)continue;
    const closest={x:origin.x+dx/length*along,y:origin.y+dy/length*along},miss=distance(listener,closest);
    if(miss<=listener.radius+2||miss>34||!hasLineOfSight(s,closest,listener))continue;
    b.nearPassIds.push(listener.id);
    soundEvent(s,'near_pass',listener,{x:closest.x,y:closest.y,victimId:listener.id,sourceActorId:b.owner,sourceId:b.owner,bulletId:b.id,
      weapon:b.weapon||'hostile',speedMps:speed/WORLD_UNITS_PER_METRE,firedAt:b.firedAt??sourceTime,sourceTime:sourceTime+along/speed,
      originX:b.originX??origin.x,originY:b.originY??origin.y,directionX:b.vx/speed,directionY:b.vy/speed,
      closestX:closest.x,closestY:closest.y,missDistance:miss,segmentStart:{...origin},segmentEnd:{x:end.x,y:end.y}});
  }
}
function updateBullets(s,dt,frameStart=s.time-dt){
  const friendlyTargets=[...s.squad,...(s.allies||[]),...s.survivors],hostileTargets=[...s.enemies,...s.civilians],allTargets=[...friendlyTargets,...hostileTargets];
  for(const b of s.bullets){
    const speed=Math.hypot(b.vx,b.vy);if(!Number.isFinite(speed)||speed<=0){b.ttl=0;continue;}
    const travelTime=projectileStepTime(b,dt);if(travelTime<=0){b.ttl=0;continue;}
    const distanceBefore=projectileDistance(b);
    b.px=b.x;b.py=b.y;
    const origin={x:b.x,y:b.y},end={x:b.x+b.vx*travelTime,y:b.y+b.vy*travelTime};
    let hitTime=Infinity,hitActor=null,hitWall=null,hitVehicle=null;
    for(const wall of wallCandidatesForSegment(s.world,origin,end)){const entry=segmentRectEntry(origin,end,wall);if(entry<hitTime){hitTime=entry;hitWall=wall;}}
    const targets=b.weapon==='rocket'?allTargets:b.team==='enemy'?friendlyTargets:hostileTargets;
    for(const a of targets){
      if(!a.alive||a.id===b.owner||a.vehicleId!=null)continue;
      const t=segmentActorEntry(origin,end,a,a.radius+2);
      if(t<hitTime){hitTime=t;hitActor=a;hitWall=null;}
    }
    for(const v of s.vehicles){
      if(v.id===b.owner)continue;
      const t=segmentVehicleEntry(v,origin,end);
      if(t<hitTime){hitTime=t;hitActor=null;hitWall=null;hitVehicle=v;}
    }
    if(Number.isFinite(hitTime)){
      b.x=origin.x+(end.x-origin.x)*hitTime;b.y=origin.y+(end.y-origin.y)*hitTime;
      const sourceTime=frameStart+travelTime*hitTime,impact=projectileImpact(b,distanceBefore+distance(origin,b));
      if(b.blastRadius>0){
        explodeGrenade(s,{x:b.x-b.vx/speed*.75,y:b.y-b.vy/speed*.75,owner:b.owner,sourceActorId:b.sourceActorId,team:b.team,weapon:b.weapon,radius:b.blastRadius,damage:b.damage,armorDamage:b.armorDamage,impactVehicleId:hitVehicle?.id,impactWallId:hitWall?.id,impactAngle:Math.atan2(b.vy,b.vx),impact:explosiveImpact(b,hitWall,hitVehicle,b.vx,b.vy)},sourceTime);
      }else if(hitActor)damage(s,hitActor,impact.damage,b.sourceActorId??b.owner,'bullet',Math.atan2(b.vy,b.vx),sourceTime);
      else{
        if(hitVehicle)applyVehicleDamage(s,hitVehicle,{kind:'bullet',damage:impact.damage,x:b.x,y:b.y,angle:Math.atan2(b.vy,b.vx),direct:true,sourceId:b.sourceActorId??b.owner,sourceTeam:b.team});
        const edges=hitWall?[[Math.abs(b.x-hitWall.x),-1,0],[Math.abs(b.x-hitWall.x-hitWall.w),1,0],
          [Math.abs(b.y-hitWall.y),0,-1],[Math.abs(b.y-hitWall.y-hitWall.h),0,1]].sort((a,b)=>a[0]-b[0]):[[0,0,0]];
        effect(s,'dust',b.x,b.y,.25);
        soundEvent(s,'impact',{id:b.owner,x:b.x,y:b.y,team:b.team},{weapon:b.weapon||(b.team==='enemy'?'hostile':'rifle'),
          material:hitVehicle?'metal':hitWall?.material||'concrete',propId:hitVehicle?.id??hitWall?.propId,wallId:hitWall?.id,bulletId:b.id,
          normalX:edges[0][1],normalY:edges[0][2],angle:Math.atan2(b.vy,b.vx),segmentStart:{...origin},segmentEnd:{x:b.x,y:b.y},sourceActorId:b.owner,sourceTime});
      }
    }else{b.x=end.x;b.y=end.y;}
    nearPasses(s,b,origin,b,hitActor,frameStart,speed);
    const travelled=distance(origin,b);b.travelled=distanceBefore+travelled;
    if(Number.isFinite(b.rangeRemaining))b.rangeRemaining=Math.max(0,b.rangeRemaining-travelled);
    b.ttl=Number.isFinite(hitTime)||b.rangeRemaining<=1e-7?0:b.ttl-dt;
    if(!Number.isFinite(hitTime)&&b.blastRadius>0&&b.ttl<=0)explodeGrenade(s,{x:b.x,y:b.y,owner:b.owner,team:b.team,weapon:b.weapon,radius:b.blastRadius,damage:b.damage},frameStart+travelTime);
    for(const a of targets){
      if(a.alive&&!a.downed&&a.vehicleId==null&&segmentActor(origin,b,a,b.weapon==='support'||b.weapon==='hostile_support'?62:43)){
        const dx=b.x-origin.x,dy=b.y-origin.y,len=dx*dx+dy*dy,f=len?clamp(((a.x-origin.x)*dx+(a.y-origin.y)*dy)/len,0,1):0;
        const nearest={x:origin.x+dx*f,y:origin.y+dy*f};
        if(!hasLineOfSight(s,nearest,a)||!firstProjectilePass(b,a.id))continue;
        if(a.team==='squad'||a.team==='allied')a.suppression=Math.min(1,a.suppression+(b.weapon==='hostile_support'?.16:.1));
        else if(a.team==='enemy'&&b.weapon==='support')a.suppression=Math.min(1,a.suppression+.23);
      }
    }
  }s.bullets=s.bullets.filter(b=>b.ttl>0&&b.x>0&&b.y>0&&b.x<worldWidth(s)&&b.y<worldHeight(s));
}

// Secondary ammunition blasts are real radial damage. Starting inside the
// source hull lets its own wreck vent outward; other hulls and walls shield
// people normally. The origin cannot damage itself or schedule another burst.
function tankSecondaryBlast(s,vehicle,event){
  const blast=event.blast;if(!(blast?.radius>0)||!(blast.damage>0))return;
  const origin={x:vehicle.x,y:vehicle.y},source=event.sourceId??vehicle.id;
  for(const a of [...s.enemies,...s.squad,...(s.allies||[]),...s.civilians,...s.survivors]){
    if(!a.alive||a.evacuated||a.vehicleId!=null)continue;
    const d=distance(a,origin);if(d>=blast.radius||!hasLineOfSight(s,origin,a))continue;
    damage(s,a,Math.round(blast.damage*(1-d/blast.radius)),source,'blast',Math.atan2(a.y-origin.y,a.x-origin.x),event.at,'tank-cannon');
  }
  for(const other of s.vehicles){
    if(other===vehicle||other.wreck||!hasLineOfSight(s,origin,other))continue;
    const edge=Math.max(0,distance(other,origin)-Math.min(other.hullLength||other.w||60,other.hullWidth||other.h||36)/2);
    if(edge>=blast.radius)continue;
    applyVehicleDamage(s,other,{kind:'demolition',damage:blast.damage*(1-edge/blast.radius),x:origin.x,y:origin.y,direct:false,sourceId:source,sourceTeam:vehicle.team});
  }
}
function tankDamageEvent(s,vehicle,event,timed=true){
  if(!event?.id)return;
  const ttl=event.type==='ammo-detonation'?6:event.type==='cookoff-started'?8:event.type==='hull-destroyed'?4:event.type==='impact'?.65:2;
  const metadata={eventId:event.id,tankEventType:event.type,vehicleId:vehicle.id,actorId:vehicle.id,team:vehicle.team,at:event.at};
  for(const key of ['component','zone','penetrated','localX','localY','kind'])if(event[key]!==undefined)metadata[key]=event[key];
  effect(s,'tank-damage',event.x,event.y,ttl,event.angle??vehicle.angle??0,metadata);
  if(event.type!=='impact')soundEvent(s,'tank_damage',{id:vehicle.id,x:event.x,y:event.y,team:vehicle.team},{weapon:'tank-cannon',tankEventType:event.type,component:event.component,vehicleId:vehicle.id,tankEventId:event.id,sourceTime:event.at});
  if(timed&&event.destroyed)applyVehicleCrewDamage(s,vehicle,{kind:'demolition',sourceId:event.sourceId},{accepted:true,damage:event.damage||1,destroyed:true},{damage,radio});
  if(vehicle.team!=='enemy'){
    if(event.type==='component-failed'){
      const instruction=event.component==='gun'?'Cannon offline. Dismount and hold Aid nearby to repair.':event.component==='turret'?'Traverse jammed; turn the hull to aim once it can move.':event.component==='optics'?'Sight severely reduced. Dismount to observe or repair.':['engine','leftTrack','rightTrack'].includes(event.component)?'Mobility lost. Cover the crew while they repair.':'Ammunition stowage damaged.';
      radio(s,'CREW',`${vehicle.name}: ${TANK_COMPONENTS[event.component]||'component'} failed. ${instruction}`);
    }else if(event.type==='fire-started')radio(s,'CREW',`${vehicle.name} is burning! Bail out. Hold Aid outside to fight the fire before ammunition cooks off.`);
    else if(event.type==='cookoff-started')radio(s,'CREW',`${vehicle.name}: ammunition cooking off! Keep clear of the wreck.`);
  }
  if(event.destroyed&&(s.convoyVehicleIds||[]).includes(vehicle.id)){s.status='lost';s.endReason=`Required transport destroyed: ${vehicle.name}. Protect the convoy and repair damaged vehicles.`;}
  s.visibilityTimer=0;
  tankSecondaryBlast(s,vehicle,event);
}
function applyVehicleDamage(s,vehicle,hit){
  const beforeDisabled=vehicle.disabled,beforeDestroyed=vehicle.wreck,result=damageVehicle(s,vehicle,hit);
  // Mounted people take the single crew consequence for this direct hit.
  // Resolve its outward blast before ejecting survivors, so the same blast
  // does not strike them a second time at their freshly chosen hatch point.
  for(const event of result.events||[])tankDamageEvent(s,vehicle,event,false);
  applyVehicleCrewDamage(s,vehicle,hit,result,{damage,radio});
  if(!vehicle.tankDamage&&result.disabled&&!beforeDisabled&&vehicle.team!=='enemy')radio(s,'DRIVER',`${vehicle.name} immobilized. Cover the crew and hold Aid nearby to repair.`);
  if(!vehicle.tankDamage&&result.destroyed&&!beforeDestroyed){
    const visual=effect(s,'explosion',vehicle.x,vehicle.y,.65,0,{radius:90,team:vehicle.team,weapon:'tank-cannon'});
    visual.eventId=soundEvent(s,'explosion',vehicle,{weapon:'tank-cannon',radius:90}).id;
    if((s.convoyVehicleIds||[]).includes(vehicle.id)){s.status='lost';s.endReason=`Required transport destroyed: ${vehicle.name}. Protect the convoy and repair immobilized vehicles.`;}
  }
  return result;
}

function fireVehicle(s,vehicle,target,shot,sourceTime=s.time){
  if(!Number.isFinite(shot?.angle)||!(shot.speed>0)||!(shot.range>0)||!canSpawnProjectile(s))return;
  const id=++s.nextId;
  s.bullets.push({id,owner:vehicle.id,sourceActorId:shot.actorId??vehicle.id,team:vehicle.team,x:shot.x,y:shot.y,px:shot.x,py:shot.y,vx:Math.cos(shot.angle)*shot.speed,vy:Math.sin(shot.angle)*shot.speed,
    damage:shot.damage,ttl:shot.range/shot.speed,rangeRemaining:shot.range,weapon:shot.weapon,blastRadius:shot.blastRadius||0,
    ...projectileFlightFields(shot.weapon==='vehicle-mg'?ballisticProfile('vehicle-mg'):{range:shot.range}),originX:shot.x,originY:shot.y,firedAt:sourceTime});
  if(shot.actorId!=null)s.stats.shots++;
  soundEvent(s,'shot',vehicle,{weapon:shot.weapon,x:shot.x,y:shot.y,angle:shot.angle,bulletId:id,sourceTime,sourceActorId:shot.actorId??vehicle.id});
  effect(s,'muzzle',shot.x,shot.y,shot.blastRadius ? .16 : .09,shot.angle,{actorId:vehicle.id,team:vehicle.team,weapon:shot.weapon});
}
function revive(s,target,helper,dt){
  if(target.draggedById!=null||target.injury?.stabilized)return false;
  if(target.team==='allied')return treatFieldCasualty(s,target,helper,dt,fieldHooks);
  if(target.injury?.amputated&&helper.medkits<=0)return false;
  target.reviveProgress+=dt*4/roleProfile(helper).reviveDuration;if(target.reviveProgress>=4){if(target.injury?.amputated)helper.medkits--;finishCasualtyTreatment(target,{healthFraction:.65});radio(s,helper.name.toUpperCase(),target.downed?`${target.name} stabilized. Move them behind cover.`:`${target.name} is back up. Stay close.`);effect(s,'heal',target.x,target.y,1);}
}
const convoyEscortSides=new WeakMap();
const reconApproaches=new WeakMap();
function aiReconApproach(s,leader,p){
  const canInspect=point=>{
    const lookAt=reconLookPoint(s,p,point);
    return distance(point,lookAt)<(p.observeRange||520)-2&&combatLOS(s,point,lookAt);
  };
  if(canInspect(p))return{x:p.x,y:p.y};
  if(canInspect(leader))return{x:leader.x,y:leader.y};
  const cached=reconApproaches.get(s);
  if(cached?.stageId===p.id&&canInspect(cached.point)&&free(s,cached.point.x,cached.point.y,15)&&!pointBlockedByVehicle(s,cached.point.x,cached.point.y,15))return cached.point;
  // A new wreck can cover the original observation line. Try a small set of
  // nearby real viewpoints; normal clearance-aware navigation reaches the
  // chosen point. This neither sees through the hull nor moves the objective.
  const length=Math.max(1,distance(p,p.lookAt)),dx=(p.lookAt.x-p.x)/length,dy=(p.lookAt.y-p.y)/length;
  let best=null,bestCost=Infinity;
  for(const forward of [0,80,160,240,320])for(const side of [0,72,-72,120,-120,180,-180]){
    const point={x:p.x+dx*forward-dy*side,y:p.y+dy*forward+dx*side};
    if(!free(s,point.x,point.y,15)||pointBlockedByVehicle(s,point.x,point.y,15)||!canInspect(point))continue;
    const route=findPath(s,leader,point);if(!route.length)continue;
    let cost=0,previous=leader;for(const waypoint of route){cost+=distance(previous,waypoint);previous=waypoint;}
    if(cost<bestCost){best=point;bestCost=cost;}
  }
  if(best){reconApproaches.set(s,{stageId:p.id,point:best});return best;}
  return{x:p.x,y:p.y};
}
function aiTarget(s){
  const p=phase(s),leader=currentLeader(s);
  if(!p)return{x:leader.x,y:leader.y};
  const evacuation=tankEvacuationTarget(s,leader);
  if(evacuation){describeLeader(s,'Clearing the burning tank · keep away from the ammunition');return evacuation;}
  if(leader.vehicleId!=null){
    const foot=activeFootHuman(s);
    describeLeader(s,foot?`Infantry with ${foot.name} · ${leader.name} crews the vehicle`:p.crewTask?'Crew follows the marked vehicle route':'Vehicle stopped · use a soldier on foot for this task');
    return{x:leader.x,y:leader.y};
  }
  const down=[...s.squad,...s.survivors.filter(a=>a.stabilized)].find(a=>a.alive&&a.downed);
  if(down){describeLeader(s,`Helping ${down.name} · hold the squad together`);return{x:down.x,y:down.y};}
  const boarding=crewBoardTarget(s,leader);
  if(boarding){describeLeader(s,'Returning to the vehicle · boarding the requested station');return boarding;}
  if(s.waitUntil>s.time){describeLeader(s,`Holding for you · ${Math.ceil(s.waitUntil-s.time)} seconds`);return{x:leader.x,y:leader.y};}
  const regroup=crewRendezvousTarget(s,leader);
  if(regroup){describeLeader(s,`Regrouping on foot with ${regroup.name}`);return{x:regroup.x,y:regroup.y};}
  const lagging=s.survivors.find(c=>c.alive&&c.stabilized&&!c.downed&&!c.missionWait&&distance(leader,c)>210);
  if(lagging){describeLeader(s,`Waiting for ${lagging.name} · keep the escort together`);return{x:leader.x,y:leader.y};}
  if(humans(s).some(a=>a.alive&&!a.downed&&distance(leader,a)>290)){describeLeader(s,'Waiting for you · regroup on Hale');return{x:leader.x,y:leader.y};}
  if(['barricade','repair'].includes(s.objective.kind)){describeLeader(s,'Clearing the route · cover the convoy');return{x:s.objective.x,y:s.objective.y};}
  if(p.kind==='convoy'){
    const v=convoyLead(s);describeLeader(s,v.waiting?'Regroup on the lead vehicle':'Accompanying the relief convoy');
    const angle=v.angle||0,side=(v.hullWidth||v.h||40)/2+75;
    const choices=[-1,1].map(sign=>({...nearbyFree(s,v.x-Math.sin(angle)*side*sign,v.y+Math.cos(angle)*side*sign),sign}))
      .filter(point=>!pointBlockedByVehicle(s,point.x,point.y,leader.radius||13)).sort((a,b)=>distance(leader,a)-distance(leader,b));
    const previous=convoyEscortSides.get(leader),old=previous?.vehicleId===v.id&&choices.find(point=>point.sign===previous.sign);
    // Keep the nearer side of the column instead of repeatedly asking the
    // leader to cross moving hulls. A small preference margin avoids swapping
    // sides on every slight turn while still recovering from blocked cover.
    const point=old&&choices[0]&&distance(leader,old)<=distance(leader,choices[0])+45?old:choices[0];
    if(point){convoyEscortSides.set(leader,{vehicleId:v.id,sign:point.sign});return point;}
    return{x:leader.x,y:leader.y};
  }
  if(['interact','deliver'].includes(p.kind)){const target=missionActionTarget(s)||p;describeLeader(s,target.label||p.title);return{x:target.x,y:target.y};}
  if(p.kind==='recon'){describeLeader(s,'Checking the next approach');return aiReconApproach(s,leader,p);}
  if(p.kind==='rescue'){describeLeader(s,'Protect the medic · crew recovery in progress');return{x:s.objective.x,y:s.objective.y};}
  if(p.kind==='hold'&&distance(leader,p)<p.radius){describeLeader(s,'Hold this area · watch your squad');return{x:p.x,y:p.y};}
  describeLeader(s,`Moving · ${p.title}`);return{x:p.x,y:p.y};
}
function formationPoint(s,anchor,offset,heading=-Math.PI/2){
  // Open streets use a broad formation. Rooms and thresholds naturally compress
  // it so soldiers can take the same doorway without crowding its frame.
  const room=buildingAt(s.world,anchor),scale=room?.34:!anchor.team&&Number.isFinite(anchor.radius)?Math.min(1,Math.max(28,anchor.radius-28)/150):1;
  // Formation follows travel, never the player's mouse aim. In a room it
  // compresses to the same doorway-safe footprint as the previous formation.
  if(room)heading=-Math.PI/2;
  let x=anchor.x+(-Math.sin(heading)*offset[0]-Math.cos(heading)*offset[1])*scale;
  let y=anchor.y+(Math.cos(heading)*offset[0]-Math.sin(heading)*offset[1])*scale;
  if(room){x=clamp(x,room.interior.x+18,room.interior.x+room.interior.w-18);y=clamp(y,room.interior.y+18,room.interior.y+room.interior.h-18);}
  else{
    // A broad street slot must not send a follower through an unrelated house
    // just because its mathematical offset landed beyond the kerb. Compress at
    // narrow corners and parked cars, then open back out at the next junction.
    for(const compression of [1,.84,.68,.52,.36,.2]){
      const point={x:anchor.x+(x-anchor.x)*compression,y:anchor.y+(y-anchor.y)*compression};
      if(!buildingAt(s.world,point)&&free(s,point.x,point.y,15))return point;
    }
  }
  return nearbyFree(s,x,y);
}
function updateSquad(s,inputs,dt,frameStart=s.time-dt){
  const pl=player(s),leader=currentLeader(s),footLeader=infantryAnchor(s,leader),dest=s.role==='member'?aiTarget(s):null,anchorPlayer=s.coop?footLeader:pl;
  const followAnchor=s.role==='member'?footLeader:anchorPlayer,previous=s.formationAnchor;
  if(previous?.id===followAnchor.id&&distance(previous,followAnchor)>1){
    const direction=Math.atan2(followAnchor.y-previous.y,followAnchor.x-previous.x),old=s.formationHeading??-Math.PI/2;
    s.formationHeading=old+Math.atan2(Math.sin(direction-old),Math.cos(direction-old))*Math.min(1,dt*7);
  }
  s.formationAnchor={id:followAnchor.id,x:followAnchor.x,y:followAnchor.y};
  const following=s.squad.filter(a=>a.alive&&!a.downed&&a.vehicleId==null&&!controlled(s,a)&&a!==leader),covering=following[Math.floor(s.time/1.55)%Math.max(1,following.length)];
  const fieldCasualties=(s.allies||[]).filter(a=>a.alive&&a.downed&&squadCanSeePoint(s,a));
  const casualties=[...s.squad,...s.survivors.filter(a=>a.stabilized),...(s.order.type==='assist'?fieldCasualties.filter(a=>distance(a,followAnchor)<260):[])].filter(a=>a.alive&&a.downed&&a.vehicleId==null),helper=aiAidHelper(s),aidHelper=aiAidHelper(s,true);
  const aidTarget=s.squad.find(a=>a.id===s.helpTargetId&&a.alive&&!a.downed)||pl;
  for(const a of s.squad){
    if(!a.alive)continue;
    if(a.downed){
      a.observing=false;a.nightVision=false;a.scopeStability=0;
      if(advanceCasualtyBleeding(a,dt,CASUALTY_RULES.campaignBleedDuration)){a.alive=false;a.deathTime=s.time;releaseCasualtyLinks(a,casualtyRoster(s));radio(s,'RADIO',`${a.name} could not be recovered in time.`);if(!s.coop&&a.id===s.playerId){const replacement=s.squad.find(other=>other.alive&&!other.downed);if(replacement)selectSquadMember(s,replacement.id);}}
      else if(canUseDownedSidearm(a)){
        const input=controlled(s,a)?inputFor(s,a,inputs):null;
        if(input&&Number.isFinite(input.aimX)&&Number.isFinite(input.aimY))a.angle=Math.atan2(input.aimY-a.y,input.aimX-a.x);
        if(input?.fire)shootDownedSidearm(s,a,a.angle,true,frameStart);
        if(!controlled(s,a)){const target=targetFor(s,a,s.enemies,CASUALTY_RULES.sidearmRange);if(target&&safeShot(s,a,target)){a.angle=Math.atan2(target.y-a.y,target.x-a.x);shootDownedSidearm(s,a,a.angle,false,frameStart);}}
      }
      continue;
    }
    a.target=null;
    if(vehicleForActor(s,a)){if(a.draggingId!=null)stopCasualtyDrag(a,casualtyRoster(s));a.moving=false;a.observing=false;a.nightVision=false;a.bandageProgress=0;continue;}
    if(controlled(s,a)){
      const input=inputFor(s,a,inputs);
      const previousAngle=a.angle,previousZoom=normalizeScopeZoom(a.scopeZoom);
      a.scopeZoom=roleProfile(a).observationMode==='scope'?normalizeScopeZoom(input.scopeZoom??a.scopeZoom):2;
      a.observing=canObserve(a)&&input.observe===true;
      a.nightVision=canUseNightVision(a)&&input.nightVision===true;
      let mx=finite(input.moveX),my=finite(input.moveY);const len=Math.hypot(mx,my);if(len>1){mx/=len;my/=len;}
      if(input.interact&&len>.05){const casualty=[...casualties,...fieldCasualties].filter(c=>(c.draggedById==null||c.draggedById===a.id)&&distance(a,c)<CASUALTY_RULES.dragReach&&hasLineOfSight(s,a,c)).sort((x,y)=>distance(a,x)-distance(a,y))[0];if(casualty)beginCasualtyDrag(a,casualty,{clear:(p,q)=>hasLineOfSight(s,p,q)});}
      else if(a.draggingId!=null)stopCasualtyDrag(a,casualtyRoster(s));
      a.moving=len>.05;const speed=movementSpeed(a,input.sprint&&a.draggingId==null);move(s,a,mx*speed*dt,my*speed*dt);
      if(Number.isFinite(input.aimX)&&Number.isFinite(input.aimY)&&Math.hypot(input.aimX-a.x,input.aimY-a.y)>2)a.angle=Math.atan2(input.aimY-a.y,input.aimX-a.x);else if(len>.05&&!input.fire)a.angle=Math.atan2(my,mx);
      if(input.reload)tryReload(s,a);
      settleScope(a,dt,previousAngle,previousZoom!==a.scopeZoom);
      if(a.draggingId!=null){s.interactionPrompt='Dragging casualty · stop to treat, release Assist to let go';continue;}
      if(input.grenade&&!input.sprint)launchGrenade(s,a,input,frameStart);if(input.rocket&&!input.sprint)launchRocket(s,a,input,frameStart);if(input.fire&&!input.sprint)shoot(s,a,a.angle,true,frameStart);
      if(!input.sprint){if(input.frag)throwHandGrenade(s,a,input,'frag',frameStart);else if(input.flashbang)throwHandGrenade(s,a,input,'flashbang',frameStart);}
      if(input.smoke&&a.smokes>0){a.smokes--;const target=throwAim(a,input,'smoke',145),angle=Math.atan2(target.y-a.y,target.x-a.x),aim={x:a.x+Math.cos(angle)*145,y:a.y+Math.sin(angle)*145},p=nearbyFree(s,aim.x,aim.y);s.smokes.push({...p,radius:105,ttl:14});effect(s,'smoke',p.x,p.y,1);soundEvent(s,'smoke',a,{x:p.x,y:p.y});radio(s,a.name.toUpperCase(),'Smoke out. Keep moving.');}
      if(input.interact){const down=[...new Set([...casualties,...fieldCasualties])].filter(c=>distance(a,c)<70&&hasLineOfSight(s,a,c)).sort((c,d)=>distance(a,c)-distance(a,d))[0];if(down){revive(s,down,a,dt);s.interactionPrompt=down.team==='allied'&&a.medkits<=0?'Medical supplies needed':`Helping ${down.name} · ${Math.round(down.reviveProgress/4*100)}%`;}
        else if(a.hp<a.maxHp&&a.medkits>0&&!getStoryInteraction(s,a.id)&&s.objective?.kind!=='rescue'&&s.objective?.kind!=='barricade'&&s.objective?.kind!=='repair'&&!getMissionInteraction(s,a.id)){a.bandageProgress=(a.bandageProgress||0)+dt*roleProfile(a).aidRate;if(a.bandageProgress>=3){a.medkits--;a.hp=Math.min(a.maxHp,a.hp+55);a.bandageProgress=0;effect(s,'heal',a.x,a.y,1);radio(s,a.name.toUpperCase(),'Bandaged. Ready to move.');}s.interactionPrompt=`Bandaging · ${Math.round(a.bandageProgress/3*100)}%`;}}
      else a.bandageProgress=0;
      continue;
    }
    a.observing=false;
    a.nightVision=canUseNightVision(a)&&nightMission(s);
    if(a!==helper&&a.draggingId!=null)stopCasualtyDrag(a,casualtyRoster(s));
    const previousAngle=a.angle;
    const evacuation=tankEvacuationTarget(s,a);
    if(evacuation){navigate(s,a,evacuation,movementSpeed(a)*1.12,dt,18);a.tactic='evacuating';continue;}
    if(yieldToFriendlyVehicle(s,a,dt))continue;
    if(flashIntensity(a,s.time)>.25){a.moving=false;a.tactic='disoriented';continue;}
    const loadout=roleProfile(a),enemy=targetFor(s,a,s.enemies,nightMission(s)?loadout.aiNightRange:loadout.aiRange);a.target=enemy?.id||null;
    let work=false;const boarding=crewBoardTarget(s,a);
    if(a===helper&&casualties.some(c=>!c.injury?.stabilized&&(c.draggedById==null||c.draggedById===a.id))){
      const wounded=casualties.filter(c=>!c.injury?.stabilized&&(c.draggedById==null||c.draggedById===a.id)).sort((b,c)=>distance(a,b)-distance(a,c))[0];
      const exposed=enemy&&combatLOS(s,enemy,wounded);
      if(exposed&&distance(a,wounded)<CASUALTY_RULES.dragReach){planCover(s,a,enemy,wounded,150,200);}
      const dragGoal=exposed&&a.coverShelter&&!combatLOS(s,enemy,a.coverShelter)?a.coverShelter:null;
      if(dragGoal&&beginCasualtyDrag(a,wounded,{clear:(p,q)=>hasLineOfSight(s,p,q)})){
        navigate(s,a,dragGoal,movementSpeed(a),dt,8);a.tactic='drag';work=true;
      }else{
        stopCasualtyDrag(a,casualtyRoster(s));navigate(s,a,wounded,movementSpeed(a)*128/112,dt,40);
        if(distance(a,wounded)<65&&hasLineOfSight(s,a,wounded)){revive(s,wounded,a,dt);work=true;}
      }
      a.medicTarget=wounded.id;
    }
    else if(a===aidHelper&&s.helpRequested&&aidTarget.alive&&!aidTarget.downed&&aidTarget.vehicleId==null&&aidTarget.hp<aidTarget.maxHp){navigate(s,a,aidTarget,movementSpeed(a)*128/112,dt,55);if(distance(a,aidTarget)<72&&hasLineOfSight(s,a,aidTarget)){s.aidTimer+=dt*loadout.aidRate;work=true;if(s.aidTimer>3){aidTarget.hp=Math.min(aidTarget.maxHp,aidTarget.hp+55);a.medkits--;s.helpRequested=false;s.helpTargetId=null;s.aidTimer=0;radio(s,a.name.toUpperCase(),'You are patched. Stay with us.');}}}
    else if(phase(s)?.kind==='deliver'&&operationItem(s,phase(s).itemId)?.carrierId===a.id){navigate(s,a,phase(s),movementSpeed(a),dt,22);work=distance(a,phase(s))<phase(s).radius;}
    else if(a===helper&&phase(s)?.kind==='rescue'&&humanNear(s,s.survivors[phase(s).crew],220)){const crew=s.survivors[phase(s).crew];navigate(s,a,crew,movementSpeed(a)*122/112,dt,42);work=distance(a,crew)<70&&hasLineOfSight(s,a,crew);}
    else if(boarding){navigate(s,a,boarding,movementSpeed(a)*116/112,dt,12);a.tactic='boarding';}
    else{
      let target;
      const rendezvous=(s.role==='member'?s.waitUntil<=s.time:s.order.type==='follow')?crewRendezvousTarget(s,a):null;
      if(rendezvous)target=rendezvous;
      else if(s.role==='member'&&a===leader)target=dest;
      else if(s.role==='member'){const idx=s.squad.indexOf(a),off=[[0,0],[92,76],[-102,62],[12,148]][idx],p=phase(s),anchor=p&&p.kind!=='convoy'&&distance(footLeader,p)<p.radius+15?p:footLeader;target=formationPoint(s,anchor,off,s.formationHeading);}
      else if(s.order.type==='follow'){const idx=s.squad.indexOf(a),off=[[0,0],[92,76],[-102,62],[12,148]][idx],p=phase(s),anchor=p&&p.kind!=='convoy'&&distance(anchorPlayer,p)<p.radius+15?p:anchorPlayer;target=formationPoint(s,anchor,off,s.formationHeading);}
      else{const idx=s.squad.indexOf(a),off=[[-78,-70],[78,-70],[-78,70],[78,70]][idx];target=formationPoint(s,s.order,off);}
      if(a!==leader){
        // Each soldier reacts on a slightly different clock instead of tracing
        // the same moving point every frame. Fresh orders bypass that delay.
        const orderKey=`${s.role}:${s.order.type}:${s.order.x}:${s.order.y}:${s.playerId}:${s.stageIndex}`;
        if(!a.formationGoal||a.formationOrderKey!==orderKey||s.time>=(a.nextFormationAt||0)||distance(target,a.formationGoal)>70){
          a.formationGoal=target;a.formationOrderKey=orderKey;a.nextFormationAt=s.time+.28+(a.id%3)*.09;
        }
        target=a.formationGoal;
      }
      const mayCover=enemy&&a!==leader&&(s.role==='member'||s.order.type==='follow')&&distance(a,followAnchor)<235&&!buildingAt(s.world,a)&&!buildingAt(s.world,followAnchor);
      if(mayCover){
        planCover(s,a,enemy,target,145,105);
        const shelter=(a.reloadTimer>0||a.suppression>.72)&&a.coverShelter;
        const edge=shelter||a.coverPoint;if(edge&&distance(edge,followAnchor)<235)target=edge;
      }else{a.coverPoint=null;a.coverShelter=null;}
      const coveringNow=mayCover&&a===covering&&s.time%1.55<1.15&&distance(a,followAnchor)<190&&distance(a,target)>32&&a.reloadTimer<=0&&s.time-s.lastCommand>1&&safeShot(s,a,enemy);
      if(coveringNow){a.moving=false;a.tactic='covering';}
      else{
        const catchup=distance(a,followAnchor)>220?1.18:1,pace=a.role==='medic'?1.03:a.role==='grenadier'?.98:1;
        navigate(s,a,target,movementSpeed(a)*116/112*catchup*pace,dt,s.role==='member'&&a===leader?(['interact','deliver'].includes(phase(s)?.kind)?6:26):20);
        a.tactic=mayCover?(a.moving?'bound':'covering'):(a.moving?'follow':'watch');
      }
    }
    const armorTarget=loadout.rockets>0&&!work&&!a.moving?safeArmorTarget(s,a):null;
    if(armorTarget){a.angle=Math.atan2(armorTarget.y-a.y,armorTarget.x-a.x);launchRocket(s,a,{throwTargets:{rocket:{x:armorTarget.x,y:armorTarget.y}}},frameStart);}
    if(enemy&&!armorTarget){a.angle=Math.atan2(enemy.y-a.y,enemy.x-a.x);a.observing=!work&&!a.moving&&loadout.observationMode==='scope';}
    settleScope(a,dt,previousAngle);
    if(enemy&&!armorTarget&&!work&&combatLOS(s,a,enemy)&&safeShot(s,a,enemy))shoot(s,a,a.angle,false,frameStart);
    if(a.ammo<=0)tryReload(s,a);
  }
  // Gentle separation prevents identical stacked silhouettes without blocking paths.
  const units=s.squad.filter(a=>a.alive&&!a.downed&&a.vehicleId==null);
  for(let i=0;i<units.length;i++)for(let j=i+1;j<units.length;j++){
    const a=units[i],b=units[j],d=distance(a,b),gap=buildingAt(s.world,a)||buildingAt(s.world,b)?28:40;
    if(d>0&&d<gap){const n=(gap-d)*.25,dx=(a.x-b.x)/d*n,dy=(a.y-b.y)/d*n;separateSquadMember(s,a,dx,dy);separateSquadMember(s,b,-dx,-dy);}
  }
}
const fieldTransportPlans=new WeakMap();
function fieldCasualtyTransport(s,helper,casualty,members,dt){
  if(!casualty.injury?.stabilized)return false;
  if(distance(helper,casualty)>CASUALTY_RULES.dragReach-2){navigate(s,helper,casualty,movementSpeed(helper),dt,42);helper.tactic='aid';return true;}
  let plan=fieldTransportPlans.get(helper);
  if(plan&&plan.targetId===casualty.id&&plan.point){
    const remaining=distance(helper,plan.point);
    if(remaining<plan.remaining-.5){plan.remaining=remaining;plan.progressAt=s.time;}
  }
  if(!plan||plan.targetId!==casualty.id||plan.revision!==s.world.geometryRevision||s.time-plan.progressAt>4){
    const old=plan?.point,home=casualty.home||helper.fieldHome||helper.home||casualty,bearing=Math.atan2(home.y-casualty.y,home.x-casualty.x),threats=knownFieldThreats(s,members);
    const candidates=coverCandidates(s).filter(p=>distance(p,casualty)>=72&&distance(p,casualty)<=175).map(p=>({...p,cover:true}));
    for(const reach of [110,150])for(let i=0;i<8;i++){const angle=bearing+i*Math.PI/4;candidates.push({x:casualty.x+Math.cos(angle)*reach,y:casualty.y+Math.sin(angle)*reach});}
    const available=candidates.filter(p=>(!old||distance(old,p)>20)&&free(s,p.x,p.y,15)&&!pointBlockedByVehicle(s,p.x,p.y,15)&&
      walkLine(s,helper,p,helper.radius||13)&&walkLine(s,casualty,p,casualty.radius||13)&&
      !vehiclesBlockLine(s,helper,p)&&!vehiclesBlockLine(s,casualty,p)&&
      threats.every(threat=>[helper,casualty].every(from=>[.25,.5,.75,1].every(t=>!combatLOS(s,{x:from.x+(p.x-from.x)*t,y:from.y+(p.y-from.y)*t},threat)))));
    available.sort((p,q)=>(distance(helper,p)+distance(home,p)*.1-(p.cover?80:0))-(distance(helper,q)+distance(home,q)*.1-(q.cover?80:0)));
    const point=available[0];plan={targetId:casualty.id,point:point?{x:point.x,y:point.y}:null,revision:s.world.geometryRevision,progressAt:s.time,remaining:point?distance(helper,point):Infinity};fieldTransportPlans.set(helper,plan);
  }
  if(!plan.point){helper.moving=false;helper.tactic='aid';return true;}
  if(!beginCasualtyDrag(helper,casualty,{clear:(p,q)=>hasLineOfSight(s,p,q)})){helper.moving=false;return true;}
  navigate(s,helper,plan.point,movementSpeed(helper),dt,7);helper.tactic='drag';
  if(distance(helper,plan.point)<12&&distance(casualty,plan.point)<65){
    casualty.fieldTransportComplete=true;stopCasualtyDrag(helper,casualtyRoster(s));fieldTransportPlans.delete(helper);
    radio(s,helper.callsign?.split(' ')[0]?.toUpperCase()||'FIELD',`${casualty.name} moved to the recovery point. Keep the route clear.`);
  }
  return true;
}
function updateAllies(s,dt,frameStart=s.time-dt){
  const standing=(s.allies||[]).filter(a=>a.alive&&!a.downed);
  if(!s.fieldSquads?.enabled||s.maxEnemies<=0){for(const a of standing)yieldToFriendlyVehicle(s,a,dt);return;}
  for(const a of standing){
    if(yieldToFriendlyVehicle(s,a,dt))continue;
    if(flashIntensity(a,s.time)>.25){a.moving=false;a.target=null;a.perceivedTargetId=null;a.senseTimer=0;a.tactic='disoriented';continue;}
    a.senseTimer=(a.senseTimer||0)-dt;
    let target=s.enemies.find(other=>other.id===a.perceivedTargetId&&other.alive&&!other.downed)||null;
    if(a.senseTimer<=0||a.perceivedTargetId!=null&&!target){
      a.senseTimer=.2+(a.id%4)*.02;
      target=targetFor(s,a,s.enemies,nightMission(s)?350:430);a.perceivedTargetId=target?.id??null;
      if(target){a.lastKnown={x:target.x,y:target.y};a.lastSeenAt=s.time;}
      else{
        const heard=s.soundEvents.findLast(event=>['shot','explosion'].includes(event.type)&&event.team==='enemy'&&
          s.time-event.time<.3&&distance(a,event)<(hasLineOfSight(s,a,event)?650:300));
        if(heard){a.lastKnown={x:heard.x,y:heard.y};a.lastSeenAt=heard.time;}
        const report=standing.find(other=>other!==a&&other.fieldSquadId===a.fieldSquadId&&other.perceivedTargetId!=null&&
          other.lastKnown&&s.time-other.lastSeenAt<.3&&other.lastSeenAt>a.lastSeenAt&&distance(a,other)<420);
        if(report){a.lastKnown={...report.lastKnown};a.lastSeenAt=report.lastSeenAt;}
      }
    }
    a.target=target?.id??null;
    const members=standing.filter(other=>other.fieldSquadId===a.fieldSquadId);
    const casualty=(s.allies||[]).find(other=>other.id===a.fieldAidTargetId&&fieldCasualtyNeedsAid(other));
    if(casualty&&(a.medkits>0||casualty.injury?.stabilized)&&fieldAidSafe(s,a,casualty,members,fieldHooks)){
      if(fieldCasualtyTransport(s,a,casualty,members,dt))continue;
      navigate(s,a,casualty,78*(1-a.suppression*.2),dt,42);
      if(distance(a,casualty)<FIELD_AID.aidRange)treatFieldCasualty(s,casualty,a,dt,fieldHooks);
      a.tactic='aid';continue;
    }
    if(a.draggingId!=null)stopCasualtyDrag(a,casualtyRoster(s));
    const remembered=a.lastKnown&&s.time-a.lastSeenAt<6;
    const settled=a.fieldWaiting||a.fieldRetreat&&distance(a,a.fieldGoal)<145;
    if(!target&&!remembered&&settled&&a.suppression<.25&&a.hp<a.maxHp*.65&&a.medkits>0){
      a.fieldBandageProgress=(a.fieldBandageProgress||0)+dt;a.moving=false;a.tactic='recover';
      if(a.fieldBandageProgress>=3){a.medkits--;a.hp=Math.min(a.maxHp*.8,a.hp+55);a.fieldBandageProgress=0;effect(s,'heal',a.x,a.y,.8);}
      continue;
    }else a.fieldBandageProgress=0;
    if(a.fieldRetreat){
      // Maintain cover while breaking contact instead of bypassing the combat
      // shelter planner. A buddy with a useful firing angle briefly covers.
      if(remembered)planCover(s,a,a.lastKnown,a.fieldGoal||a,150,260);
      const pauseCover=target&&a.fieldCovering&&a.hp>a.maxHp*.45&&safeShot(s,a,target);
      const shelter=a.suppression>.65&&a.coverShelter&&distance(a.coverShelter,a.fieldGoal)<distance(a,a.fieldGoal)+15?a.coverShelter:null;
      if(pauseCover){a.moving=false;a.tactic='covering';}
      else if(shelter){navigate(s,a,shelter,78,dt,6);a.tactic='withdraw';}
      else moveOnAssignment(s,a,dt,78,fieldHooks);
      if(target){a.angle=Math.atan2(target.y-a.y,target.x-a.x);if(combatLOS(s,a,target)&&safeShot(s,a,target))shoot(s,a,a.angle,false,frameStart);}
      if(a.ammo<=0)tryReload(s,a);
      continue;
    }
    if(!target&&!remembered){
      a.coverPoint=null;a.coverShelter=null;
      moveOnAssignment(s,a,dt,a.role==='support'?68:74,fieldHooks);
      if(a.ammo<a.magSize*.35)tryReload(s,a);
      continue;
    }
    planCover(s,a,a.lastKnown,a,145,180);
    const shelter=(a.reloadTimer>0||a.suppression>.65)&&a.coverShelter;
    if(shelter){navigate(s,a,shelter,72*(1-a.suppression*.2),dt,6);a.tactic=a.reloadTimer>0?'reload':'cover';}
    else if(target&&a.fieldCovering&&safeShot(s,a,target)){a.moving=false;a.tactic='covering';}
    else if(a.coverPoint){navigate(s,a,a.coverPoint,68,dt,14);a.tactic=a.moving?'reposition':'covering';}
    else if(!target&&remembered&&a.fieldContactPoint&&distance(a,a.fieldContactPoint)>85){
      // A rear member who heard a buddy's report closes to a useful supporting
      // position rather than waiting indefinitely outside its own firing angle.
      navigate(s,a,a.fieldContactPoint,70,dt,75);a.tactic='support';
    }
    else{a.moving=false;a.tactic=target?'covering':'watch';}
    if(target){
      a.angle=Math.atan2(target.y-a.y,target.x-a.x);
      if(combatLOS(s,a,target)&&safeShot(s,a,target))shoot(s,a,a.angle,false,frameStart);
      tryFieldGrenade(s,a,target,fieldHooks,frameStart);
    }
    if(a.ammo<=0)tryReload(s,a);
  }
  // Independent troops share real space without becoming blockers in narrow
  // doors, and they never push or redirect the player's four soldiers.
  for(let i=0;i<standing.length;i++)for(let j=i+1;j<standing.length;j++){
    const a=standing[i],b=standing[j],d=distance(a,b);
    if(d>0&&d<32){const n=(32-d)*.22,dx=(a.x-b.x)/d*n,dy=(a.y-b.y)/d*n;move(s,a,dx,dy);move(s,b,-dx,-dy);}
  }
}
function perceiveEnemy(s,a,targets,dt){
  const profile=enemyProfile(a),limit=nightMission(s)?profile.nightRange:profile.range;
  a.senseTimer=(a.senseTimer||0)-dt;
  let target=targets.find(candidate=>candidate.id===a.perceivedTargetId)||null;
  if(a.senseTimer<=0||a.perceivedTargetId!=null&&!target){
    // Stagger the costly candidate/LOS search. A shot still checks current sight
    // immediately, so cached perception never permits firing through fresh cover.
    a.senseTimer=.18+(a.id%3)*.016;a.sensedAt=s.time;
    target=targetFor(s,a,targets,limit);a.perceivedTargetId=target?.id??null;
    if(target){a.lastKnown={x:target.x,y:target.y};a.lastSeenAt=s.time;}
    else{
      const heard=s.soundEvents.findLast(event=>(event.type==='shot'||event.type==='explosion')&&(event.team==='squad'||event.team==='allied')&&s.time-event.time<.3&&distance(a,event)<(hasLineOfSight(s,a,event)?700:320));
      if(heard){a.lastKnown={x:heard.x,y:heard.y};a.lastSeenAt=s.time;}
      // A nearby member can react to its own group's fresh contact. Copy the
      // original observation time: reports cannot refresh one another forever
      // or reveal a player's new position through a wall.
      const report=a.encounterId&&s.enemies.find(other=>other!==a&&other.alive&&other.encounterId===a.encounterId&&other.perceivedTargetId!=null&&
        other.lastKnown&&s.time-other.lastSeenAt<.3&&other.lastSeenAt>a.lastSeenAt&&distance(a,other)<(a.fieldCohesion?250+a.fieldCohesion*200:430));
      if(report){a.lastKnown={...report.lastKnown};a.lastSeenAt=report.lastSeenAt;}
    }
  }
  return target;
}
function chooseFlankGoal(s,a){
  const known=a.lastKnown;if(!known)return false;
  const dx=a.x-known.x,dy=a.y-known.y,len=Math.max(1,Math.hypot(dx,dy)),nx=dx/len,ny=dy/len,side=a.flankSide||1;
  const candidates=[side,-side].map(sign=>nearbyFree(s,known.x+nx*205-ny*sign*210,known.y+ny*205+nx*sign*210));
  // At most two bounded route searches per plan, never one per render frame.
  for(const goal of candidates){
    if(distance(a,goal)<60||distance(known,goal)<150||a.defensive&&distance(a.home,goal)>(a.defenseRadius||500))continue;
    const path=findPath(s,a,goal);if(!path.length)continue;
    a.flankGoal=goal;a.path=path;a.pathTarget={...goal};a.pathTimer=1.1;
    a.flankReached=false;a.flankHoldUntil=0;a.flankExpiresAt=s.time+8;
    a.nextFlankAt=s.time+enemyProfile(a).flankInterval;a.flankPlannedAt=s.time;
    return true;
  }
  a.nextFlankAt=s.time+enemyProfile(a).flankInterval;a.flankGoal=null;return false;
}
function updateFlanker(s,a,target,dt,frameStart){
  const profile=enemyProfile(a),remembered=a.lastKnown&&s.time-a.lastSeenAt<=profile.memorySeconds;
  if(!remembered){a.tactic='search';a.moving=false;a.flankGoal=null;a.settleTime=0;return;}
  if((!a.flankGoal||a.flankReached&&s.time>=a.flankHoldUntil||s.time>=a.flankExpiresAt)&&s.time>=(a.nextFlankAt||0))chooseFlankGoal(s,a);
  if(a.flankGoal&&a.suppression<.7){
    const arrived=navigate(s,a,a.flankGoal,profile.speed*(1-a.suppression*.25),dt,22);
    if(arrived&&!a.flankReached){a.flankReached=true;a.flankHoldUntil=s.time+1.2;}
    a.tactic=arrived?'watch':'flank';
  }else{a.tactic='cover';a.moving=false;}
  a.settleTime=a.moving?0:(a.settleTime||0)+dt;
  if(target){
    a.angle=Math.atan2(target.y-a.y,target.x-a.x);
    if(a.settleTime>=.25&&a.cooldown<=0&&distance(a,target)<(nightMission(s)?profile.nightRange:profile.range)&&combatLOS(s,a,target))shoot(s,a,a.angle,false,frameStart);
  }
}
function enemyAdvance(s,a,point,speed,dt,stop){
  if(!point){a.moving=false;return;}
  let goal=point;
  if(a.defensive&&a.home){const dx=point.x-a.home.x,dy=point.y-a.home.y,d=Math.hypot(dx,dy),r=a.defenseRadius||300;if(d>r)goal=nearbyFree(s,a.home.x+dx/d*r,a.home.y+dy/d*r);}
  navigate(s,a,goal,speed,dt,stop);
}
function updateEnemies(s,dt,frameStart=s.time-dt){
  const targets=[...aliveSquad(s).filter(a=>a.vehicleId==null),...(s.maxEnemies>0?(s.allies||[]).filter(a=>a.alive&&!a.downed):[])];
  for(const a of s.enemies){
    if(!a.alive)continue;
    if(yieldToFriendlyVehicle(s,a,dt))continue;
    if(flashIntensity(a,s.time)>.25){a.moving=false;a.alert=false;a.target=null;a.perceivedTargetId=null;a.senseTimer=0;a.tactic='disoriented';continue;}
    const profile=enemyProfile(a),target=perceiveEnemy(s,a,targets,dt),limit=nightMission(s)?profile.nightRange:profile.range;
    const remembered=a.lastKnown&&s.time-a.lastSeenAt<=6;
    a.alert=!!(target||remembered);a.target=target?.id||null;
    if(a.fieldRetreat){
      moveOnAssignment(s,a,dt,profile.speed*1.12,fieldHooks);
      if(target){a.angle=Math.atan2(target.y-a.y,target.x-a.x);if(combatLOS(s,a,target))shoot(s,a,a.angle,false,frameStart);}
      if(a.ammo<=0)tryReload(s,a);
      continue;
    }
    if(!a.alert){
      a.aimCharge=0;a.aimTargetId=null;a.braced=false;a.braceProgress=0;a.tactic=a.kind==='flanker'?'search':'watch';
      if(!moveOnAssignment(s,a,dt,profile.speed,fieldHooks)){
        if(a.defensive&&a.home&&distance(a,a.home)>35)enemyAdvance(s,a,a.home,profile.speed*.75,dt,25);else a.moving=false;
      }
      continue;
    }
    if((a.kind==='rifleman'||a.kind==='gunner')&&remembered)planCover(s,a,a.lastKnown,a.fieldSquadId?a:a.home||a);
    const shelter=(a.reloadTimer>0||a.suppression>.68)&&a.coverShelter;
    if(shelter&&a.kind!=='sniper'){
      navigate(s,a,shelter,profile.speed*(1-a.suppression*.15),dt,6);
      a.tactic=a.reloadTimer>0?'reload':'cover';a.braceProgress=0;a.braced=false;
      if(target)a.angle=Math.atan2(target.y-a.y,target.x-a.x);
    }else if(a.kind==='sniper'){
      a.moving=false;
      if(target&&distance(a,target)<limit&&combatLOS(s,a,target)){
        a.angle=Math.atan2(target.y-a.y,target.x-a.x);
        if(a.aimTargetId!==target.id){a.aimCharge=0;a.aimTargetId=target.id;}
        if(a.cooldown<=0&&a.reloadTimer<=0&&a.ammo>0){
          a.aimCharge=Math.min(1,(a.aimCharge||0)+dt/(profile.braceDuration+(a.suppression||0)*.9));
          if(a.aimCharge>=1){
            const ammo=a.ammo;shoot(s,a,a.angle,false,frameStart);
            if(a.ammo<ammo&&!a.reportedShot){
              a.reportedShot=true;const dx=a.x-target.x,dy=a.y-target.y,direction=Math.abs(dx)>Math.abs(dy)?dx>0?'east':'west':dy>0?'south':'north';
              radio(s,target.name.toUpperCase(),`Long rifle report from the ${direction}. Get off the open street and check the far approach.`);
            }
          }
        }else a.aimCharge=0;
      }else{a.aimCharge=0;a.aimTargetId=null;}
    }else if(a.kind==='gunner'){
      const sight=target&&distance(a,target)<limit&&combatLOS(s,a,target);
      if(sight){
        a.angle=Math.atan2(target.y-a.y,target.x-a.x);
        if(a.coverPoint)navigate(s,a,a.coverPoint,profile.speed,dt,18);
        else if(distance(a,target)>profile.stop+20)enemyAdvance(s,a,target,profile.advanceSpeed,dt,profile.stop);else a.moving=false;
        if(a.moving||a.reloadTimer>0||a.suppression>.65)a.braceProgress=0;
        else a.braceProgress=Math.min(1,(a.braceProgress||0)+dt/(profile.braceDuration*(1+a.suppression*.8)));
        a.braced=a.braceProgress>=1;a.tactic=a.braced?'support':'brace';
        if(a.braced&&a.cooldown<=0)shoot(s,a,a.angle,false,frameStart);
      }else{
        a.braceProgress=0;a.braced=false;a.tactic='search';
        if(remembered&&a.coverPoint)navigate(s,a,a.coverPoint,profile.speed,dt,18);
        else if(remembered)enemyAdvance(s,a,a.lastKnown,profile.speed,dt,profile.stop);else a.moving=false;
      }
    }else if(a.kind==='flanker')updateFlanker(s,a,target,dt,frameStart);
    else if(target){
      a.angle=Math.atan2(target.y-a.y,target.x-a.x);
      if(a.coverPoint)navigate(s,a,a.coverPoint,profile.speed,dt,18);
      else if(distance(a,target)>profile.stop+20)enemyAdvance(s,a,target,profile.advanceSpeed,dt,profile.stop);else a.moving=false;
      a.tactic=a.moving?'reposition':'fire';
      if(a.cooldown<=0&&distance(a,target)<limit&&combatLOS(s,a,target))shoot(s,a,a.angle,false,frameStart);
    }else if(remembered){a.tactic='search';if(a.coverPoint)navigate(s,a,a.coverPoint,profile.speed,dt,18);else enemyAdvance(s,a,a.lastKnown,profile.speed,dt,230);}else a.moving=false;
    tryFieldGrenade(s,a,target,fieldHooks,frameStart);
    if(a.ammo<=0)tryReload(s,a);
  }
  updateEncounters(s,dt,encounterHooks);
}

function survivorFollowPoint(s,c,lead,index){
  const p=phase(s),extracting=p&&['extract','escort'].includes(p.kind)&&distance(lead,p)<p.radius*.85;
  const anchor=extracting?p:lead,room=buildingAt(s.world,anchor),side=index%2===0?-1:1;
  const offsets=extracting?[[side*24,18],[side*18,-18],[0,0]]:[[side*30,68],[side*24,40],[0,32],[side*24,0],[0,0]];
  for(const [dx,dy] of offsets){
    const point={x:anchor.x+dx,y:anchor.y+dy};
    if(extracting&&distance(point,p)>Math.max(0,p.radius-38))continue;
    // Do not move a desired offset to the far side of the next wall. Staying
    // closer to the escort is better than assigning a room they cannot reach.
    if(buildingAt(s.world,point)!==room||!free(s,point.x,point.y,c.radius||12)||!walkLine(s,anchor,point,c.radius||12))continue;
    return point;
  }
  return{x:anchor.x,y:anchor.y};
}
function updateCivilians(s,dt){
  const yielding=new Set();for(const c of s.civilians)if(yieldToFriendlyVehicle(s,c,dt))yielding.add(c.id);
  updateCivilianBehavior(s,dt,{free,hasLineOfSight,findPath,walkLine,navigate:(state,c,...args)=>yielding.has(c.id)?false:navigate(state,c,...args),soundEvent});
  const lead=infantryAnchor(s),p=phase(s),extracting=p&&['extract','escort'].includes(p.kind)&&distance(lead,p)<p.radius*.85;
  for(let i=0;i<s.survivors.length;i++){const c=s.survivors[i];
    // Authored rescue actors wait for their scripted initial treatment. New
    // combat wounds after that use the same actual bleeding clock as soldiers.
    if(c.injury&&advanceCasualtyBleeding(c,dt,CASUALTY_RULES.campaignBleedDuration)){c.alive=false;c.deathTime=s.time;releaseCasualtyLinks(c,casualtyRoster(s));}
    if(c.alive&&c.stabilized&&!c.downed&&!c.missionWait){if(yieldToFriendlyVehicle(s,c,dt))continue;const target=survivorFollowPoint(s,c,lead,i);navigate(s,c,target,c.escortSpeed||119,dt,extracting?12:24);}}
}
function humanNear(s,p,range=p.radius){return humans(s).some(a=>a.alive&&!a.downed&&distance(a,p)<range);}
function allHumansNear(s,p,range=p.radius){
  const living=humans(s).filter(a=>a.alive);
  return living.length>0&&living.every(a=>canBeEvacuated(a)&&distance(a,p)<range);
}
function humanWorking(s,p,inputs,range=p.radius){return humans(s).some(a=>a.alive&&!a.downed&&a.vehicleId==null&&distance(a,p)<range&&hasLineOfSight(s,a,p)&&inputFor(s,a,inputs).interact);}
function squadIn(s,p){return aliveSquad(s).filter(a=>distance(a,p)<p.radius).length;}
function updateConvoy(s,inputs,dt){
  const column=convoyVehicles(s),v=column[0],next=s.convoyRoute[s.convoyIndex+1];
  if(!v||v.wreck)return;
  if(!next){advance(s);return;}
  const blocked=next.blocked&&!s.convoyCleared.includes(s.convoyIndex+1)&&distance(v,next)<110;
  if(blocked){
    v.waiting=true;const worker=currentLeader(s);
    const workPoint=next.repair?v:next,duration=next.repair?8:6;
    if(next.repair&&s.convoyTroubleAt!==s.convoyIndex){s.convoyTroubleAt=s.convoyIndex;v.mobility=0;v.disabled=true;radio(s,'DRIVER','Lead carrier stalled at the junction. Cover us and help restart it.');}
    const playerWorking=humanWorking(s,workPoint,inputs,85);
    const leaderWorking=s.role==='member'&&distance(worker,workPoint)<85&&worker.alive&&!worker.downed&&humanNear(s,workPoint,260)&&s.waitUntil<=s.time;
    const canWork=playerWorking||leaderWorking;
    if(canWork){s.convoyClear+=dt;s.interactionPrompt=`${next.repair?'Restarting carrier':'Clearing obstruction'} · ${Math.round(s.convoyClear/duration*100)}%`;}
    if(s.convoyClear>=duration){s.convoyCleared.push(s.convoyIndex+1);s.convoyClear=0;if(next.repair)repairVehicle(s,v.id);const prop=s.world.props.find(p=>p.type==='barricade'&&distance(p,next)<10);if(prop)prop.cleared=true;radio(s,'HALE',next.repair?'Carrier running. Stay with the vehicles.':'Route is open. Keep up with the vehicles.');}
  }else{
    const close=aliveSquad(s).filter(a=>distance(a,v)<265).length>=2&&allHumansNear(s,v,310)&&s.survivors.filter(c=>c.alive&&c.stabilized&&!c.missionWait).every(c=>canBeEvacuated(c)&&distance(c,v)<300);
    v.waiting=!close||v.disabled||v.holdPosition;
    if(close&&!v.disabled&&!v.holdPosition){moveVehicleToward(s,v,next,62,dt);if(distance(v,next)<8)s.convoyIndex++;}
  }
  for(let i=1;i<column.length;i++){
    const a=column[i],front=column[i-1];
    if(a.disabled||a.wreck||a.holdPosition)continue;
    if(distance(a,front)>113){
      // A lagging carrier visits the same junctions instead of cutting the
      // diagonal across a building when the front vehicle rounds a corner.
      // Trailing vehicles start behind the first route point. Visit that join
      // before turning after the lead, so they cannot cut the insertion corner.
      a.routeIndex=Math.min(a.routeIndex??-1,s.convoyIndex);
      const waypoint=s.convoyRoute[a.routeIndex+1];
      const target=waypoint&&a.routeIndex<s.convoyIndex?waypoint:front;
      moveVehicleToward(s,a,target,62,dt);
      if(waypoint&&distance(a,waypoint)<8)a.routeIndex++;
    }
  }
  s.progress=s.convoyIndex/(s.convoyRoute.length-1);
}
function updateMission(s,inputs,dt){
  const p=phase(s);if(!p)return;
  if(p.kind==='convoy'){updateConvoy(s,inputs,dt);return;}
  if(operationWork(s,inputs,dt,operationHooks))return;
  let work=false;
  if(p.kind==='rally')work=allHumansNear(s,p)&&squadIn(s,p)>=Math.min(3,aliveSquad(s).length);
  if(p.kind==='hold'){
    work=squadIn(s,p)>=Math.min(2,aliveSquad(s).length)&&allHumansNear(s,p,p.radius+100);
    if(s.stageIndex===s.stages.length-1)work=work&&s.squad.filter(a=>a.alive).every(a=>canBeEvacuated(a)&&distance(a,p)<p.radius);
  }
  if(p.kind==='rescue'){
    const c=s.survivors[p.crew],medic=aiAidHelper(s);
    if(medic&&humanNear(s,c,220)&&distance(medic,c)<70&&hasLineOfSight(s,medic,c))work=true;
    if(humanWorking(s,c,inputs,p.radius))work=true;
    if(work)s.interactionPrompt=`Stabilizing ${c.name} · ${Math.round(s.phaseTime/p.duration*100)}%`;
  }
  if(p.kind==='escort'||p.kind==='extract'){
    const alive=s.squad.filter(a=>a.alive),crew=s.survivors.filter(a=>a.alive&&!a.missionWait);
    work=alive.every(a=>canBeEvacuated(a)&&distance(a,p)<p.radius)&&crew.every(a=>a.stabilized&&canBeEvacuated(a)&&distance(a,p)<p.radius);
    if(p.requiresTransmission&&!s.operation?.transmission?.complete)work=false;
  }
  if(work)s.phaseTime+=dt;
  s.progress=clamp(s.phaseTime/(p.duration||1),0,1);
  if(s.phaseTime>=p.duration){
    if(p.kind==='rescue'){const c=s.survivors[p.crew];c.downed=false;c.stabilized=true;c.missionWait=false;c.hp=c.maxHp;const marker=s.operation?.objects.find(o=>o.id===p.id);if(marker)marker.completed=true;radio(s,'AMES',`${c.name} can move. Keep them with us.`);}
    if(p.id==='collection-hold')radio(s,'RADIO','A helicopter is down. All chalks, stand by for new orders.');
    advance(s);
  }
}
function updateVisibility(s,dt){
  s.visibilityTimer-=dt;if(s.visibilityTimer>0)return;s.visibilityTimer=.12;const eyes=aliveSquad(s).filter(a=>flashIntensity(a,s.time)<.8);
  for(const e of [...s.enemies,...(s.allies||[]),...s.vehicles.filter(v=>v.team==='enemy')])e.visible=eyes.some(a=>{
    const recovery=1-flashIntensity(a,s.time)*.8,range=observerVisionRange(s,a,e)*recovery,glint=e.kind==='sniper'&&e.aimCharge>0?(nightMission(s)?520:760)*recovery*observerVisionScale(s,a):0;
    return distance(a,e)<Math.max(range,glint)&&combatLOS(s,a,e);
  });
}
export function step(s,input={},dt=1/60){
  return advanceSimulation(s,input,dt);
}
/** Step one shared world once, applying both players' latest inputs independently. */
export function stepCoop(s,inputsByActorId={},dt=1/60){
  if(!s.coop)setHumanPlayers(s,[s.playerId]);
  return advanceSimulation(s,inputsByActorId,dt);
}
function advanceSimulation(s,input,dt){
  if(s.status!=='playing')return s;dt=clamp(finite(dt),0,.05);if(!dt)return s;const frameStart=s.time;s.time+=dt;s.stats.elapsed=s.time;s.interactionPrompt='';
  if(s.coop)syncCoopControl(s);
  syncVehicleCrew(s);
  updateTankCrewSafety(s,{radio,onEvacuate:onTankEvacuate});
  updateCrewRegroup(s,{radio,onDismount:onCrewDismount});
  for(const a of [...s.squad,...(s.allies||[]),...s.enemies]){a.sidearmCooldown=Math.max(0,(a.sidearmCooldown||0)-dt);a.cooldown=Math.max(0,(a.cooldown||0)-dt);a.grenadeCooldown=Math.max(0,(a.grenadeCooldown||0)-dt);a.rocketCooldown=Math.max(0,(a.rocketCooldown||0)-dt);a.handThrowCooldown=Math.max(0,(a.handThrowCooldown||0)-dt);a.suppression=Math.max(0,(a.suppression||0)-dt*.22);if(a.reloadTimer>0){a.reloadTimer-=dt;if(a.reloadTimer<=0){const add=Math.min(a.magSize-a.ammo,a.reserve);a.ammo+=add;a.reserve-=add;a.reloadTimer=0;soundEvent(s,'reload_end',a);}}}
  updateIndependentOrders(s,dt,fieldHooks);
  advanceFieldCasualties(s,dt,fieldHooks);
  updateSquad(s,input,dt,frameStart);updateAllies(s,dt,frameStart);updateEnemies(s,dt,frameStart);
  updateHostileShouts(s,dt,{soundEvent});
  updateArmoredVehicles(s,dt,{combatLOS,isControlled:controlled,inputFor:(state,actor)=>inputFor(state,actor,input),fire:(state,vehicle,target,shot)=>fireVehicle(state,vehicle,target,shot,frameStart),tankEvent:tankDamageEvent,radio});
  syncVehicleCrew(s);
  updateBullets(s,dt,frameStart);updateGrenades(s,dt,frameStart);updateCivilians(s,dt);
  updateEnvironmentDamage(s);
  updateVehicleRepairs(s,input,dt);
  if(!s.squad.some(a=>a.alive&&!a.downed)){s.status='lost';s.endReason='The entire chalk is down. Retry and keep the squad together.';}
  // A human may take over any standing AI squadmate. Losing the two initially
  // selected soldiers must not end a mission while another soldier can continue.
  if(s.status==='playing')updateOperations(s,dt,operationHooks);
  if(s.status==='playing')updateStory(s,input,dt,storyHooks);
  if(s.status==='playing')updateMission(s,input,dt);
  if(s.status==='playing')updateObjective(s);
  else finalizeStory(s,storyHooks);
  updateVisibility(s,dt);
  recordDeadActors(s);
  // Keep permanent bodies before retiring heavyweight enemy AI state.
  s.enemies=s.enemies.filter(a=>a.alive||s.time-(a.deathTime||0)<16);
  for(const e of s.effects)e.ttl-=dt;s.effects=s.effects.filter(e=>e.ttl>0);
  for(const smoke of s.smokes)smoke.ttl-=dt;s.smokes=s.smokes.filter(e=>e.ttl>0);
  s.soundEvents=s.soundEvents.filter(event=>s.time-event.time<=3);
  s.pings=(s.pings||[]).filter(p=>p.expiresAt>s.time);
  return s;
}
