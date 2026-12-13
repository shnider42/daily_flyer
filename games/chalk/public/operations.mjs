// Small, authoritative field tasks shared by the campaign and standalone operations.
import { canObserve } from './squad-roles.mjs';
import { findArmoredVehicle, repairVehicle, releaseVehicle, segmentVehicleEntry } from './armored-vehicles.mjs';
import { buildingAt } from './building-geometry.mjs';
import { canBeEvacuated } from './casualties.mjs';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const standing=a=>a&&a.alive&&!a.downed;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const angularDifference=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
const current=s=>{const stage=s.stages?.[s.stageIndex],object=stage&&s.operation?.objects.find(o=>o.stageId===stage.id);return object&&['interact','deliver'].includes(stage.kind)?{...stage,x:object.x,y:object.y}:stage;};
function insidePoint(s,near,hooks){
  const buildings=[...s.world.buildings].filter(b=>b.enterable).sort((a,b)=>distance({x:a.x+a.w/2,y:a.y+a.h/2},near)-distance({x:b.x+b.w/2,y:b.y+b.h/2},near));
  for(const b of buildings)for(const room of b.rooms||[b.interior]){
    const p={x:b.doors[0].x,y:room.y+room.h/2};
    if(hooks.free(s,p.x,p.y,17)&&hooks.findPath(s,s.squad[0],p).length)return {...p,buildingId:b.id};
  }
  return hooks.nearbyFree(s,near.x,near.y);
}
export function initializeOperations(s,hooks){
  s.operation={version:1,items:[],objects:[],completed:[],observed:[],transmission:null,crewPrompt:null};
  for(const stage of s.stages){
    if(stage.interior)Object.assign(stage,insidePoint(s,stage,hooks));
    if(stage.kind==='interact'||stage.kind==='deliver'){
      const object={id:stage.id,kind:stage.objectKind||stage.itemKind||'radio',label:stage.title,x:stage.x,y:stage.y,stageId:stage.id,completed:false};
      s.operation.objects.push(object);
      if(stage.action==='pickup')s.operation.items.push({id:stage.itemId,kind:stage.itemKind,label:stage.itemLabel,x:stage.x,y:stage.y,status:'ground',carrierId:null});
    }
  }
  if(s.missionIndex===3)for(let i=0;i<2;i++)s.survivors.push(hooks.actor(s,'survivor',`Straggler ${i+1}`,'crew',160+i*70,1830,{hp:45,maxHp:70,downed:false,stabilized:true,radius:12,escortSpeed:42}));
  if(s.missionIndex===1)for(const c of s.survivors)c.escortSpeed=42;
  for(const stage of s.stages.filter(p=>p.kind==='rescue'&&(s.missionIndex===5||p.spawnSurvivor))){
    s.survivors[stage.crew]=hooks.actor(s,'survivor',stage.survivorName||`Resident ${stage.crew+1}`,stage.survivorKind||'resident',stage.x,stage.y,{hp:35,maxHp:65,downed:true,stabilized:false,radius:11,missionWait:true,escortSpeed:stage.escortSpeed||38});
    s.operation.objects.push({id:stage.id,kind:'evac',label:stage.title,x:stage.x,y:stage.y,stageId:stage.id,completed:false});
  }
  // Walking residents stay sheltered until the active gather task is completed.
  // They are real vulnerable actors, not inventory or an automatic escort credit.
  for(const stage of s.stages.filter(p=>p.waitingGroup))for(const [index,name] of stage.waitingGroup.names.entries()){
    const offset=(index-(stage.waitingGroup.names.length-1)/2)*18;
    const point=hooks.free(s,stage.x,stage.y+offset,12)?{x:stage.x,y:stage.y+offset}:stage;
    s.survivors.push(hooks.actor(s,'survivor',name,'resident',point.x,point.y,{hp:65,maxHp:65,downed:false,stabilized:true,radius:11,missionWait:true,releaseStageId:stage.id,escortSpeed:stage.waitingGroup.escortSpeed||40}));
  }
}
export function operationItem(s,id){return s.operation?.items.find(item=>item.id===id)||null;}
export function missionActionTarget(s){
  const p=current(s);if(!p)return null;
  if(p.crewTask==='board'){
    const vehicle=findArmoredVehicle(s,p.vehicleId);
    if(vehicle)return {id:p.id,kind:'vehicle-crew',label:vehicle.kind==='tank'?'Crew tank':'Crew carrier',x:vehicle.x,y:vehicle.y,vehicleId:vehicle.id};
  }
  const item=operationItem(s,p.itemId);
  if(p.kind==='deliver'&&item?.status==='ground')return {id:item.id,kind:item.kind,label:`Recover ${item.label.toLowerCase()}`,x:item.x,y:item.y,recovery:true};
  if(['interact','deliver'].includes(p.kind))return {id:p.id,kind:p.objectKind||p.itemKind||'radio',label:p.interactionLabel||p.title,x:p.x,y:p.y};
  return null;
}
export function updateOperations(s,dt,hooks){
  if(!s.operation)return;
  for(const id of s.mission?.requiredVehicleIds||[]){
    const vehicle=findArmoredVehicle(s,id);
    if(!vehicle||vehicle.wreck||vehicle.hp<=0){
      s.status='lost';s.endReason=`Required vehicle destroyed: ${vehicle?.name||'mission vehicle'}. Keep the vehicle behind cover; field repairs only restore mobility.`;
      return;
    }
  }
  if(s.mission.requiredSurvivors){
    const lost=s.survivors.find(actor=>!actor.alive);
    if(lost){s.status='lost';s.endReason=`${lost.name||'The escorted person'} could not be brought to safety. Keep the escort together and use cover for the return route.`;return;}
  }
  // A repair item follows the real vehicle, including one parked somewhere
  // other than the suggested cover point. The receiving marker stays outside
  // the opaque hull, where a dismounted soldier can actually work.
  for(const stage of s.stages.filter(stage=>stage.followVehicle)){
    const vehicle=findArmoredVehicle(s,stage.vehicleId);if(!vehicle)continue;
    const angle=vehicle.angle||0,offset=(vehicle.hullWidth||vehicle.h||44)/2+44;
    stage.x=vehicle.x-Math.sin(angle)*offset;stage.y=vehicle.y+Math.cos(angle)*offset;
    const object=s.operation.objects.find(object=>object.stageId===stage.id);
    if(object){object.x=stage.x;object.y=stage.y;}
  }
  for(const item of s.operation.items){
    if(item.status!=='carried')continue;
    const carrier=s.squad.find(a=>a.id===item.carrierId);
    if(carrier){item.x=carrier.x;item.y=carrier.y;}
    if(!standing(carrier)){
      item.status='ground';item.carrierId=null;
      hooks.radio(s,'RADIO',`${item.label} is down at the casualty position. Another standing soldier can recover it.`);
    }
  }
  const transmission=s.operation.transmission;
  if(transmission&&!transmission.complete){
    transmission.remaining=Math.max(0,transmission.remaining-dt);
    if(!transmission.remaining){transmission.complete=true;hooks.radio(s,'RADIO','Route report received. The chalk can withdraw to the pickup street.');}
  }
}
function hasPriorityCasualty(s,a,hooks){return [...s.squad,...s.survivors.filter(c=>c.stabilized)].some(c=>c.alive&&c.downed&&distance(a,c)<70&&hooks.hasLineOfSight(s,a,c));}
function reachable(s,a,target,radius,hooks){return standing(a)&&!a.vehicleId&&distance(a,target)<radius&&hooks.hasLineOfSight(s,a,target)&&!hasPriorityCasualty(s,a,hooks);}
export function reconLookPoint(s,p,observer){
  const point=p.lookAt;
  if(!point)return point;
  const hull=(s.vehicles||[]).find(vehicle=>segmentVehicleEntry(vehicle,point,point)===0);
  if(!hull)return point;
  // A parked vehicle or wreck occupying the marked approach is itself useful
  // reconnaissance. Observe its near face, not an impossible ground point
  // inside opaque armor. Ordinary walls, other hulls and smoke still gate it.
  const length=Math.max(1,distance(observer,point)),entry=segmentVehicleEntry(hull,observer,point);
  if(!Number.isFinite(entry))return point;
  const t=Math.max(0,entry-2/length);
  return{x:observer.x+(point.x-observer.x)*t,y:observer.y+(point.y-observer.y)*t};
}
export function missionInteraction(s,actorId,hooks){
  const a=s.squad.find(a=>a.id===actorId),p=current(s);
  if(s.status!=='playing'||!p||!standing(a)||a.vehicleId||!hooks.controlled(s,a))return null;
  if(p.kind==='recon'){
    const target=reconLookPoint(s,p,a);
    if(!reachable(s,a,target,p.observeRange||520,hooks)||!hooks.combatLOS(s,a,target))return null;
    return {id:p.id,label:'Observe approach',detail:'Hold to observe the marked approach while facing it · binoculars also work',progress:clamp(s.phaseTime/p.duration,0,1),x:target.x,y:target.y,radius:p.observeRange,available:true};
  }
  if(!['interact','deliver'].includes(p.kind))return null;
  if(p.requireInterior&&buildingAt(s.world,a)?.id!==p.buildingId)return null;
  const target=missionActionTarget(s),item=operationItem(s,p.itemId);
  if(!target)return null;
  if(p.kind==='deliver'&&!target.recovery&&item?.carrierId!==a.id){
    const carrier=s.squad.find(c=>c.id===item?.carrierId);
    if(!standing(carrier)||hooks.controlled(s,carrier)||!reachable(s,carrier,target,p.radius||65,hooks)||!reachable(s,a,target,160,hooks))return null;
    return {id:target.id,label:target.label,detail:`Hold to signal ${carrier.name} to hand over ${item.label.toLowerCase()} · ${p.duration} seconds`,progress:clamp(s.phaseTime/p.duration,0,1),x:target.x,y:target.y,radius:160,available:true,helperCarrierId:carrier.id};
  }
  if(!reachable(s,a,target,p.radius||65,hooks))return null;
  return {id:target.id,label:target.label,detail:`Hold to ${target.recovery?'recover the dropped item':(p.interactionLabel||'work').toLowerCase()} · ${target.recovery?'2':p.duration} seconds`,progress:clamp(s.phaseTime/(target.recovery?2:p.duration),0,1),x:target.x,y:target.y,radius:p.radius,available:true};
}
function humanWorker(s,p,inputs,hooks){
  for(const actor of s.squad){
    if(!hooks.controlled(s,actor)||!hooks.inputFor(s,actor,inputs).interact)continue;
    const action=missionInteraction(s,actor.id,hooks);if(!action)continue;
    return action.helperCarrierId?s.squad.find(a=>a.id===action.helperCarrierId):actor;
  }
  return null;
}
function crewOperationWork(s,p,dt,hooks){
  const vehicle=findArmoredVehicle(s,p.vehicleId);
  if(!vehicle||vehicle.wreck)return true;
  const occupant=seat=>s.squad.find(actor=>standing(actor)&&actor.id===vehicle.crew?.[seat]&&actor.vehicleId===vehicle.id&&actor.vehicleSeat===seat);
  const driver=occupant('driver'),gunner=occupant('gunner'),crewed=!!driver&&!!gunner&&driver.id!==gunner.id;
  const seats=Number(!!driver)+Number(!!gunner),vehicleLabel=vehicle.kind==='tank'?'Tank':'APC';
  const atDestination=distance(vehicle,p)<(p.vehicleRadius||p.radius);
  const living=s.squad.filter(actor=>actor.alive);
  const survivors=p.requiresSurvivors?s.survivors.filter(actor=>!actor.missionWait):[];
  const evacuees=survivors.filter(actor=>actor.stabilized&&canBeEvacuated(actor)&&distance(actor,p)<p.radius);
  let work=false;
  if(p.crewTask==='board'){
    work=crewed;
    s.operation.crewPrompt=`Crew ${seats}/2 · Board with a nearby squadmate`;
  }else if(p.crewTask==='drive'){
    work=crewed&&atDestination;
    s.operation.crewPrompt=!driver?'Driver seat empty · board or call a companion':!gunner?'Gunner seat empty · bring a nearby squadmate':`Crew 2/2 · Bring the ${vehicleLabel.toLowerCase()} to its marker`;
  }else if(p.crewTask==='cover'){
    work=crewed&&atDestination&&Math.abs(vehicle.speed||0)<5&&evacuees.length===survivors.length;
    s.operation.crewPrompt=!crewed?`Crew ${seats}/2 · Keep both stations occupied`:!atDestination?`${vehicleLabel} must reach the cover point`:Math.abs(vehicle.speed||0)>=5?`Stop the ${vehicleLabel.toLowerCase()} to cover the position`:`Crew 2/2 · ${p.holdLabel||'Cover the position'} · ${Math.ceil(Math.max(0,p.duration-s.phaseTime))} sec${p.requiresSurvivors?` · People ${evacuees.length}/${survivors.length}`:''}`;
  }else if(p.crewTask==='extract'){
    const present=living.filter(actor=>canBeEvacuated(actor)&&distance(actor,p)<p.radius);
    const aboard=present.filter(actor=>actor.vehicleId!=null).length;
    const missing=living.filter(actor=>!present.includes(actor)).map(actor=>`${actor.name}${actor.downed?' (down)':''}`);
    // Surviving infantry must physically arrive too. Empty seats never grant
    // a free escort credit, and a parked carrier cannot remotely extract.
    work=atDestination&&present.length===living.length&&evacuees.length===survivors.length;
    s.operation.crewPrompt=`${vehicleLabel} ${atDestination?'at pickup':'must move closer to pickup'} · Squad ${present.length}/${living.length}${aboard?` · ${aboard} counted aboard`:''}${missing.length?` · Waiting: ${missing.join(', ')}`:''}${p.requiresSurvivors?` · People ${evacuees.length}/${survivors.length}`:''}`;
  }
  if(work)s.phaseTime+=dt;
  s.progress=clamp(s.phaseTime/(p.duration||1),0,1);
  if(s.phaseTime>=p.duration){s.operation.completed.push(p.id);s.operation.crewPrompt=null;hooks.advance(s);}
  return true;
}
export function operationWork(s,inputs,dt,hooks){
  const p=current(s);if(!p)return false;
  if(p.crewTask)return crewOperationWork(s,p,dt,hooks);
  if(!['interact','deliver','recon'].includes(p.kind))return false;
  let worker=humanWorker(s,p,inputs,hooks);
  const leader=hooks.currentLeader(s),target=missionActionTarget(s)||p.lookAt||p;
  const aiAllowed=standing(leader)&&!leader.vehicleId&&(!p.requireInterior||buildingAt(s.world,leader)?.id===p.buildingId)&&!hooks.controlled(s,leader)&&s.waitUntil<=s.time&&s.squad.some(a=>hooks.controlled(s,a)&&standing(a)&&distance(a,leader)<260);
  if(p.kind==='recon'){
    worker=s.squad.find(a=>{
      const lookAt=reconLookPoint(s,p,a);
      return standing(a)&&hooks.controlled(s,a)&&reachable(s,a,lookAt,p.observeRange||520,hooks)&&hooks.combatLOS(s,a,lookAt)&&
        angularDifference(a.angle,Math.atan2(lookAt.y-a.y,lookAt.x-a.x))<.62&&
        (hooks.inputFor(s,a,inputs).interact||canObserve(a)&&hooks.inputFor(s,a,inputs).observe);
    });
    const lookAt=reconLookPoint(s,p,leader);
    if(!worker&&aiAllowed&&reachable(s,leader,lookAt,p.observeRange||520,hooks)&&hooks.combatLOS(s,leader,lookAt)){worker=leader;leader.angle=Math.atan2(lookAt.y-leader.y,lookAt.x-leader.x);}
  }else if(!worker&&aiAllowed&&reachable(s,leader,target,p.radius||65,hooks)){
    const item=operationItem(s,p.itemId);
    if(p.kind!=='deliver'||target.recovery||item?.carrierId===leader.id)worker=leader;
  }
  // An AI soldier carrying the item can hand it over while the human holds
  // Assist nearby. The item still has to reach the receiving point physically.
  if(!worker&&p.kind==='deliver'&&!target.recovery){
    const item=operationItem(s,p.itemId),carrier=s.squad.find(a=>a.id===item?.carrierId);
    if(standing(carrier)&&!hooks.controlled(s,carrier)&&reachable(s,carrier,p,p.radius,hooks)&&
      s.squad.some(a=>standing(a)&&hooks.controlled(s,a)&&distance(a,p)<160&&hooks.inputFor(s,a,inputs).interact))worker=carrier;
  }
  if(!worker)return true;
  s.phaseTime+=dt;const duration=target.recovery?2:p.duration;
  s.progress=clamp(s.phaseTime/duration,0,1);s.interactionPrompt=`${p.kind==='recon'?'Observing approach':target.label} · ${Math.round(s.progress*100)}%`;
  if(s.phaseTime<duration)return true;
  const item=operationItem(s,p.itemId);
  if(target.recovery){item.status='carried';item.carrierId=worker.id;s.phaseTime=0;hooks.radio(s,worker.name.toUpperCase(),`${item.label} recovered. Moving it to the receiving point.`);return true;}
  if(p.vehicleAction){
    const vehicle=findArmoredVehicle(s,p.vehicleId);
    if(p.requiresVehicle&&(!vehicle||vehicle.wreck)){
      s.interactionPrompt='The required carrier has been destroyed.';return true;
    }
    if(vehicle&&!vehicle.wreck){
      if(['repair','repair-release'].includes(p.vehicleAction))repairVehicle(s,vehicle.id);
      if(p.vehicleAction!=='repair')releaseVehicle(s,vehicle.id);
    }else hooks.radio(s,'RADIO','The armored guard is no longer available. The chalk must bring the group out on foot.');
  }
  if(p.action==='pickup'&&item){item.status='carried';item.carrierId=worker.id;hooks.radio(s,worker.name.toUpperCase(),`${item.label} secured. I am carrying it.`);}
  if(p.kind==='deliver'&&item){if(item.kind==='medical')for(const c of s.survivors)if(standing(c)&&distance(c,p)<220)c.hp=Math.min(c.maxHp,c.hp+25);item.status='delivered';item.carrierId=null;item.x=p.x;item.y=p.y;hooks.radio(s,worker.name.toUpperCase(),p.transmission?'Battery connected. The report is transmitting; move toward pickup.':`${item.label} handed over.`);}
  if(p.kind==='recon'){
    s.operation.observed.push(p.id);hooks.radio(s,worker.name.toUpperCase(),'Approach checked from here. Blind corners remain; move together.');
  }
  if(p.action==='gather'){
    const group=s.survivors.filter(c=>c.releaseStageId===p.id&&c.alive);
    for(const resident of group)resident.missionWait=false;
    hooks.radio(s,worker.name.toUpperCase(),`${group.length} ${group.length===1?'resident is':'residents are'} accounted for. Help anyone who cannot walk, and keep everyone close.`);
  }else if(p.completedMessage)hooks.radio(s,worker.name.toUpperCase(),p.completedMessage);
  if(p.transmission)s.operation.transmission={remaining:p.transmission,complete:false};
  const object=s.operation.objects.find(o=>o.id===p.id);if(object)object.completed=true;
  s.operation.completed.push(p.id);hooks.advance(s);return true;
}
