// Deliberately fictional support-bay rules for CHALK's destructible scenery.
// These are deterministic game balance values, not a structural simulation.
import { rayWallDistance } from './visibility.mjs';

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const finite=n=>Number.isFinite(n);
const baseWorlds=new WeakMap();
const CELL=120, MAX_COVER_RECORDS=512;
export const COLLAPSE_WARNING_SECONDS=1.6;
export const STRUCTURAL_MATERIALS=Object.freeze({
  timber:Object.freeze({label:'Timber',resistance:.7}),
  masonry:Object.freeze({label:'Masonry',resistance:1}),
  reinforced:Object.freeze({label:'Reinforced',resistance:1.6}),
});
const BUILDING_POWER=Object.freeze({rocket:32,'tank-cannon':45,artillery:52,airstrike:60,demolition:65});
const COVER_POWER=Object.freeze({frag:32,grenade:38,'40mm':38,rocket:65,'tank-cannon':78,artillery:90,airstrike:100,demolition:100});
const COVER_RESISTANCE=Object.freeze({wood:.55,timber:.55,rubber:.65,sandbag:.8,metal:1.1,stone:1.2,masonry:1.2,concrete:1.6,reinforced:1.8});
const pointInside=(b,p)=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h;
const copyRect=r=>({...r});
const validId=id=>typeof id==='string'&&id.length>0&&id.length<160;
const safeSource=id=>id==null||Number.isSafeInteger(id)||typeof id==='string'&&id.length<100;
const safeTeam=team=>team==null||typeof team==='string'&&team.length<32;

export function structuralOptions(raw={}) {
  return {enabled:raw?.enabled!==false,collapse:raw?.collapse!==false,
    durability:clamp(finite(raw?.durability)?raw.durability:1,.25,3)};
}
export function buildingMaterial(building) {
  const material=String(building?.material||'').toLowerCase();
  if(['wood','timber'].includes(material))return 'timber';
  if(['concrete','reinforced','steel'].includes(material))return 'reinforced';
  if(['masonry','stone','brick'].includes(material))return 'masonry';
  return ['barn','cabin','shed'].includes(building?.style)?'timber':'masonry';
}
export function buildingSupports(building) {
  const inset=Math.min(12,building.w/8,building.h/8);
  return [{x:building.x+inset,y:building.y+inset},
    {x:building.x+building.w-inset,y:building.y+inset},
    {x:building.x+building.w-inset,y:building.y+building.h-inset},
    {x:building.x+inset,y:building.y+building.h-inset}];
}
export const createStructuralState=()=>({version:1,revision:0,buildings:[],covers:[]});
export const structuralRevision=state=>state?.structural?.revision||0;

function baseFor(world) {
  let base=baseWorlds.get(world);if(base)return base;
  const street=(world.streetSolids||[]).map(copyRect),structure=(world.structuralSolids||[]).map(copyRect);
  const registry=new Map();
  for(const [collection,items] of [['street',street],['structure',structure]])for(const item of items){
    // Mission gates and bridges remain governed by their own objective rules.
    if(!validId(item.id)||item.destructible===false||['bridge','water','gate'].includes(item.kind)||
      ![item.x,item.y,item.w,item.h].every(finite)||item.w<=0||item.h<=0)continue;
    const material=item.material||(['hedge','fence','woodland'].includes(item.kind)?'wood':null);
    if(!COVER_RESISTANCE[material])continue;
    registry.set(`${collection}:${item.id}`,{...item,material,collection,cols:Math.ceil(item.w/CELL),rows:Math.ceil(item.h/CELL)});
  }
  base={street,structure,registry};baseWorlds.set(world,base);return base;
}
function coverCell(item,column,row){
  return {id:`${item.collection}:${item.id}@${column},${row}`,coverId:`${item.collection}:${item.id}`,column,row,
    x:item.x+column*CELL,y:item.y+row*CELL,w:Math.min(CELL,item.w-column*CELL),h:Math.min(CELL,item.h-row*CELL),
    material:item.material,propId:item.propId||null};
}
function validateBuildingRecord(world,record,seen){
  const b=world.buildings?.find(b=>b.id===record?.buildingId);
  if(!b?.enterable||!b.baseWalls||seen.has(b.id)||!Array.isArray(record.integrity)||record.integrity.length!==4||
    !record.integrity.every(n=>Number.isInteger(n)&&n>=0&&n<=100)||typeof record.collapsed!=='boolean'||
    !safeSource(record.sourceId)||!safeTeam(record.sourceTeam))return false;
  const unstable=record.integrity.filter(n=>n===0).length>=3;
  if((record.collapsed||record.collapseAt!=null)&&!unstable)return false;
  if(record.collapseAt!=null&&(!finite(record.collapseAt)||record.collapseAt<0||record.collapseAt>1e9))return false;
  if(record.collapsedAt!=null&&(!finite(record.collapsedAt)||record.collapsedAt<0||record.collapsedAt>1e9))return false;
  if(record.collapsed&&(!finite(record.collapsedAt)||record.collapseAt!=null))return false;
  seen.add(b.id);return true;
}
/** Validate the entire extension before either ordinary breaches or structures
 * are mutated. Clients only reconstruct canonical cells from the seed world. */
export function validStructuralState(world,raw) {
  if(raw===undefined)return true;
  if(raw?.version!==1||!Number.isSafeInteger(raw.revision)||raw.revision<0||raw.revision>1e7||
    !Array.isArray(raw.buildings)||raw.buildings.length>(world.buildings?.length||0)||
    !Array.isArray(raw.covers)||raw.covers.length>MAX_COVER_RECORDS)return false;
  if(raw.revision<raw.buildings.length+raw.covers.length)return false;
  const seen=new Set();for(const b of raw.buildings)if(!validateBuildingRecord(world,b,seen))return false;
  const base=baseFor(world);seen.clear();
  for(const record of raw.covers){
    const item=base.registry.get(record?.coverId);
    if(!item||!Number.isInteger(record.column)||record.column<0||record.column>=item.cols||
      !Number.isInteger(record.row)||record.row<0||record.row>=item.rows||
      !Number.isInteger(record.integrity)||record.integrity<0||record.integrity>100)return false;
    const canonical=coverCell(item,record.column,record.row);
    if(record.id!==canonical.id||seen.has(record.id))return false;
    seen.add(record.id);
  }
  return true;
}
function subtractRect(rect,cut){
  const x=Math.max(rect.x,cut.x),y=Math.max(rect.y,cut.y),right=Math.min(rect.x+rect.w,cut.x+cut.w),bottom=Math.min(rect.y+rect.h,cut.y+cut.h);
  if(x>=right||y>=bottom)return [rect];
  return [
    {...rect,h:y-rect.y},
    {...rect,y:bottom,h:rect.y+rect.h-bottom},
    {...rect,y,w:x-rect.x,h:bottom-y},
    {...rect,x:right,y,w:rect.x+rect.w-right,h:bottom-y},
  ].filter(r=>r.w>.001&&r.h>.001);
}
/** Apply validated, compact state; no per-frame geometry construction. */
export function syncStructuralState(world,raw) {
  const state=raw||createStructuralState(),base=baseFor(world),changedBuildings=[];
  for(const b of world.buildings||[]){
    if(!b.enterable||!b.baseWalls)continue;
    const record=state.buildings.find(record=>record.buildingId===b.id);
    const signature=record?`${record.integrity.join(',')}:${record.collapsed}:${record.collapseAt??''}:${record.collapsedAt??''}`:'';
    if((b.structureSignature||'')!==signature)changedBuildings.push(b.id);
    b.structureSignature=signature;b.collapsed=record?.collapsed===true;
    b.structuralDamage={material:buildingMaterial(b),integrity:record?.integrity.slice()||[100,100,100,100],
      condition:b.collapsed?'collapsed':record?.collapseAt!=null?'unstable':record?'damaged':'intact',
      collapseAt:record?.collapseAt??null,collapsedAt:record?.collapsedAt??null};
  }
  const destroyed=state.covers.filter(record=>record.integrity===0);
  const signature=destroyed.map(record=>record.id).join('|'),coverChanged=(world.coverDamageSignature||'')!==signature;
  if(coverChanged){
    for(const [key,items] of [['street',base.street],['structure',base.structure]]){
      const rebuilt=[];
      for(const item of items){
        const id=`${key}:${item.id}`,cuts=destroyed.filter(record=>record.coverId===id),registered=base.registry.get(id);
        let pieces=[copyRect(item)];
        if(registered)for(const cut of cuts)pieces=pieces.flatMap(piece=>subtractRect(piece,coverCell(registered,cut.column,cut.row)));
        rebuilt.push(...pieces);
      }
      const property=key==='street'?'streetSolids':'structuralSolids';
      world[property]||=[];world[property].splice(0,world[property].length,...rebuilt);
    }
    world.coverDamageSignature=signature;
  }
  world.destroyedCover=destroyed.map(record=>coverCell(base.registry.get(record.coverId),record.column,record.row));
  const removedPropIds=new Set(world.destroyedCover.map(cell=>cell.propId).filter(Boolean));
  const destructiblePropIds=new Set([...base.registry.values()].map(item=>item.propId).filter(Boolean));
  for(const p of [...(world.props||[]),...(world.streetProps||[])])if(destructiblePropIds.has(p.id))p.destroyed=removedPropIds.has(p.id);
  return {changedBuildings,coverChanged};
}
function blockedByForeignWall(world,from,to,buildingId,ignoredCover){
  const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);if(length<.001)return false;
  const walls=[...(world.walls||[]),...(world.streetSolids||[]),...(world.structuralSolids||[])];
  for(const wall of walls){
    if(buildingId&&wall.buildingId===buildingId||ignoredCover&&wall.id===ignoredCover)continue;
    if(rayWallDistance(from.x,from.y,dx/length,dy/length,wall,length+.001)<length-.5)return true;
  }
  return false;
}
/** One blast damages at most one support bay per building and four nearby
 * scenery cells. Repeated fire at one ruined bay never removes the others. */
export function damageStructures(world,destruction,impact,rawOptions={}){
  const options=structuralOptions(rawOptions),result={changed:false,pendingCollapses:[],coverDestroyed:[],damagedBuildings:[]};
  if(!options.enabled||![impact?.x,impact?.y].every(finite))return result;
  const scale=finite(impact.powerScale)?clamp(impact.powerScale,0,4):1;
  const power=BUILDING_POWER[impact.weapon]*scale,coverPower=COVER_POWER[impact.weapon]*scale;
  if(!power&&!coverPower)return result;
  destruction.structural||=createStructuralState();const state=destruction.structural;
  if(!validStructuralState(world,state))return result;
  const time=finite(impact.time)?Math.max(0,impact.time):0,radius=finite(impact.radius)?Math.max(0,impact.radius):76;
  if(radius<=0)return result;
  if(power&&options.collapse){
    const reach=Math.min(92,radius*.85);
    for(const b of world.buildings||[]){
      if(!b.enterable||!b.baseWalls||b.collapsed)continue;
      if(impact.wallId&&!b.baseWalls.some(w=>w.id===impact.wallId))continue;
      const supports=buildingSupports(b).map((p,index)=>({...p,index,d:Math.hypot(p.x-impact.x,p.y-impact.y)})).sort((a,b)=>a.d-b.d);
      const support=supports[0];
      if(support.d>reach||blockedByForeignWall(world,impact,support,b.id))continue;
      let record=state.buildings.find(record=>record.buildingId===b.id);
      if(record?.collapseAt!=null||record?.integrity[support.index]===0)continue;
      if(!record){record={buildingId:b.id,integrity:[100,100,100,100],collapsed:false,collapseAt:null,collapsedAt:null,sourceId:null,sourceTeam:null};state.buildings.push(record);}
      record.integrity[support.index]=Math.max(0,record.integrity[support.index]-Math.max(1,Math.round(power/STRUCTURAL_MATERIALS[buildingMaterial(b)].resistance/options.durability)));
      record.sourceId=safeSource(impact.sourceId)?impact.sourceId??null:null;
      record.sourceTeam=safeTeam(impact.sourceTeam)?impact.sourceTeam??null:null;
      if(record.integrity.filter(n=>n===0).length>=3){record.collapseAt=time+COLLAPSE_WARNING_SECONDS;result.pendingCollapses.push({buildingId:b.id,x:b.x+b.w/2,y:b.y+b.h/2,collapseAt:record.collapseAt});}
      state.revision++;result.changed=true;result.damagedBuildings.push(b.id);
    }
  }
  if(coverPower){
    const candidates=[],base=baseFor(world),reach=Math.min(115,radius);
    for(const item of base.registry.values()){
      const px=clamp(impact.x,item.x,item.x+item.w-.001),py=clamp(impact.y,item.y,item.y+item.h-.001);
      if(Math.hypot(impact.x-px,impact.y-py)>reach||blockedByForeignWall(world,impact,{x:px,y:py},null,item.id))continue;
      const cell=coverCell(item,clamp(Math.floor((px-item.x)/CELL),0,item.cols-1),clamp(Math.floor((py-item.y)/CELL),0,item.rows-1));
      candidates.push({item,cell,d:Math.hypot(impact.x-px,impact.y-py)});
    }
    candidates.sort((a,b)=>a.d-b.d||a.cell.id.localeCompare(b.cell.id));
    for(const {item,cell} of candidates.slice(0,4)){
      let record=state.covers.find(record=>record.id===cell.id);if(record?.integrity===0)continue;
      if(!record){if(state.covers.length>=MAX_COVER_RECORDS)break;record={id:cell.id,coverId:cell.coverId,column:cell.column,row:cell.row,integrity:100};state.covers.push(record);}
      record.integrity=Math.max(0,record.integrity-Math.max(1,Math.round(coverPower/COVER_RESISTANCE[item.material]/options.durability)));
      if(record.integrity===0)result.coverDestroyed.push(cell);
      state.revision++;result.changed=true;
    }
  }
  return result;
}
/** Commit due collapses and kill everybody whose feet remain in the footprint.
 * Actors outside are safe; a short warning makes evacuation possible. */
export function advanceStructuralCollapses(world,destruction,time,actors=[]){
  const result={changed:false,collapsed:[],killed:[]},state=destruction?.structural;
  if(!state||!finite(time)||!Array.isArray(state.buildings)||!state.buildings.some(record=>!record.collapsed&&record.collapseAt!=null&&time>=record.collapseAt)||!validStructuralState(world,state))return result;
  const seen=new Set();
  for(const record of state.buildings){
    if(record.collapsed||record.collapseAt==null||time<record.collapseAt)continue;
    const b=world.buildings.find(b=>b.id===record.buildingId);if(!b)continue;
    record.collapsed=true;record.collapsedAt=record.collapseAt;record.collapseAt=null;state.revision++;result.changed=true;
    const collapsed={buildingId:b.id,x:b.x,y:b.y,w:b.w,h:b.h,sourceId:record.sourceId,sourceTeam:record.sourceTeam,at:record.collapsedAt};
    result.collapsed.push(collapsed);
    for(const actor of actors){
      if(!actor||actor.alive===false||actor.evacuated||!finite(actor.x)||!finite(actor.y)||!pointInside(b,actor)||seen.has(actor))continue;
      seen.add(actor);actor.hp=0;actor.alive=false;actor.downed=false;actor.deathTime=record.collapsedAt;
      actor.deathCause='collapse';actor.deathSourceId=record.sourceId;actor.path=[];actor.pathTarget=null;
      actor.target=null;actor.perceivedTargetId=null;actor.moving=false;actor.observing=false;actor.nightVision=false;
      result.killed.push(actor);
    }
  }
  return result;
}

/** A completed objective interaction plants a scripted demolition charge.
 * It enters the same warning, evacuation, geometry and casualty pipeline as
 * ordinary damage. Only the authority selects the objective's building ID. */
export function primeStructuralDemolition(world,destruction,buildingId,impact={},rawOptions=world?.destructionOptions||{}){
  const result={changed:false,pendingCollapses:[]},options=structuralOptions(rawOptions);
  if(!options.enabled||!options.collapse||!finite(impact.time)||impact.time<0||!validStructuralState(world,destruction?.structural))return result;
  const building=world?.buildings?.find(b=>b.id===buildingId&&b.enterable&&b.baseWalls&&!b.collapsed);
  if(!building)return result;
  destruction.structural||=createStructuralState();const state=destruction.structural;
  let record=state.buildings.find(record=>record.buildingId===buildingId);
  if(record?.collapsed||record?.collapseAt!=null)return result;
  if(!record){record={buildingId,integrity:[100,100,100,100],collapsed:false,collapseAt:null,collapsedAt:null,sourceId:null,sourceTeam:null};state.buildings.push(record);}
  record.integrity=[0,0,0,0];record.collapseAt=impact.time+COLLAPSE_WARNING_SECONDS;
  record.sourceId=safeSource(impact.sourceId)?impact.sourceId??null:null;record.sourceTeam=safeTeam(impact.sourceTeam)?impact.sourceTeam??null:null;
  state.revision++;result.changed=true;result.pendingCollapses.push({buildingId,x:building.x+building.w/2,y:building.y+building.h/2,collapseAt:record.collapseAt});
  return result;
}
