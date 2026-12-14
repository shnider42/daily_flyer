// Random Operations: two symmetric, explicitly owned four-person teams.
// Campaign simulation remains separate; terrain, roles, vehicles and destruction
// use CHALK's existing shared modules. All combat outcomes run on one authority.
import { generateScenario, normalizeScenarioConfig, scenarioVehicleRoute } from './scenario-generator.mjs';
import { roleProfile, movementSpeed, normalizeSquadRoles, canObserve, canUseNightVision, observationBlocksFire } from './squad-roles.mjs';
import { getMovementSolids, prepareBuildingInteriors } from './building-geometry.mjs';
import { WORLD_UNITS_PER_METRE, ballisticProfile } from './combat-profiles.mjs';
import { canSpawnProjectile, infantryBallistics, projectileFlightFields, projectileDistance, projectileImpact, projectileStepTime, firstProjectilePass, publicProjectileView } from './projectile-ballistics.mjs';
import { solidContainsPoint } from './terrain-geometry.mjs';
import { wallCandidatesForSegment } from './world-spatial-index.mjs';
import { publicCombatSoundView } from './combat-network-view.mjs';
import { personAppearanceKey } from './person-appearance.mjs';
import { createDestructionState, applyEnvironmentBlast, advanceEnvironmentDamage, armBuildingDemolition } from './destruction.mjs';
import { rebuildNavigationGrid, segmentRectEntry } from './sim.mjs';
import { squadCanSeePoint } from './visibility.mjs';
import { damageVehicle, publicVehicleView, pointBlockedByVehicle, segmentVehicleEntry, vehiclesBlockLine } from './armored-vehicles.mjs';
import { initializeTankDamage, tankRepairPlan, repairTankComponent } from './tank-damage.mjs';
import { cleanInput } from './coop-protocol.mjs';
import { updateScenarioPerception, scenarioPerception, scenarioContactVisible, scenarioDangerAt, resetScenarioPerception } from './scenario-awareness.mjs';
import { SCENARIO_TACTICS, planScenarioTactics, recordScenarioShot, resetScenarioTactics, resetScenarioOrderIntent, scenarioFriendlyLaneClear, scenarioMoveVector } from './scenario-tactics.mjs';
import { beginScenarioNavigation, retainScenarioMission, scenarioNavigationTarget, resetScenarioNavigation } from './scenario-navigation.mjs';
import { scenarioRouteProfile } from './scenario-squad-plans.mjs';
import { scenarioDisciplineProfile, scenarioCivilianFireClear } from './scenario-fire-discipline.mjs';
import { updateScenarioCivilianControl } from './scenario-civilian-observer.mjs';
import { applyVehicleProfile, profileForTeam, vehicleSeats, getVehicleProfile } from './vehicle-profiles.mjs';
import { initializeVehicleOperation } from './vehicle-operation.mjs';
import { requestVehicleAction as transitionVehicleCrew, syncVehicleCrew, applyVehicleCrewDamage, updateCrewRegroup, updateTankCrewSafety, crewBoardTarget } from './vehicle-crew.mjs';
import { initializeVehicleLogistics, updateVehicleLogistics, requestVehicleService, publicVehicleLogistics, tryFieldVehicleRepair } from './vehicle-logistics.mjs';
import { deployVehicleFlare, updateVehicleRecon, publicVehicleRecon } from './vehicle-recon.mjs';
import { vehicleImpactEnvironment, ramVehicleWall } from './vehicle-breaching.mjs';
import { updateScenarioVehicles } from './scenario-vehicle-control.mjs';
import { CASUALTY_RULES, casualtyEquipment, recordCasualtyInjury, advanceCasualtyBleeding, bleedRemaining, bleedFraction,
  finishCasualtyTreatment, canRecoverCasualty, canUseDownedSidearm, spendDownedSidearmRound,
  beginCasualtyDrag, stopCasualtyDrag, releaseCasualtyLinks, moveCasualtyPair } from './casualties.mjs';

export const SCENARIO_TEAMS = Object.freeze(['blue','red']);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const finite=(n,f=0)=>Number.isFinite(n)?n:f;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const standing=a=>a?.active!==false&&a?.alive&&!a.downed;
const living=a=>a?.active!==false&&a?.alive;
const opponent=team=>team==='red'?'blue':'red';
const actors=s=>[...s.squad,...s.allies,...s.civilians];
const fighters=s=>[...s.squad,...s.allies];
const friendlies=(s,faction)=>fighters(s).filter(a=>a.faction===faction);
const autonomousOrder=Object.freeze({type:'advance',label:'Advance on the objective'});
const mainLeader=(s,faction)=>s.squad.find(a=>a.faction===faction&&a.commander&&living(a));
function actorOrder(s,a){
  const team=s.teams[a.faction],order=team.order;
  if(order.scope==='main'&&(a.independent||!a.squadId))return autonomousOrder;
  if(!a.independent&&a.squadId&&team.waitUntil>s.time&&!mainLeader(s,a.faction)?.human)return{type:'hold',label:'Holding for a teammate'};
  return order;
}
function refreshMainOrder(s,faction){
  for(const soldier of s.squad.filter(a=>a.faction===faction)){
    soldier.path=[];soldier.pathTimer=0;soldier.holdPoint={x:soldier.x,y:soldier.y};
    resetScenarioNavigation(s,soldier);resetScenarioOrderIntent(soldier);
  }
}
const random=s=>((s.rngState=(Math.imul(s.rngState,1664525)+1013904223)>>>0)/4294967296);
const choose=(s,array)=>array[Math.floor(random(s)*array.length)];
const validPoint=(s,p)=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&p.x>=0&&p.y>=0&&p.x<=s.world.width&&p.y<=s.world.height;
const clone=value=>structuredClone(value);
const contains=(b,p,pad=0)=>p.x>=b.x-pad&&p.x<=b.x+b.w+pad&&p.y>=b.y-pad&&p.y<=b.y+b.h+pad;
const los=(s,a,b)=>!wallCandidatesForSegment(s.world,a,b).some(w=>Number.isFinite(segmentRectEntry(a,b,w)))&&!vehiclesBlockLine(s,a,b,b.vehicleId??b.id);
function free(s,p,r=13,ignoreVehicle=null){return p.x>=r&&p.y>=r&&p.x<=s.world.width-r&&p.y<=s.world.height-r&&!getMovementSolids(s.world).some(w=>solidContainsPoint(w,p,r))&&!pointBlockedByVehicle(s,p.x,p.y,r,ignoreVehicle);}
function safePoint(s,p,r=13,ignoreVehicle=null){
  if(free(s,p,r,ignoreVehicle))return{x:p.x,y:p.y};
  for(let ring=1;ring<18;ring++)for(let i=0;i<ring*8;i++){const a=i/(ring*8)*Math.PI*2,q={x:p.x+Math.cos(a)*ring*20,y:p.y+Math.sin(a)*ring*20};if(free(s,q,r,ignoreVehicle))return q;}
  return {x:s.spawns.blue[0].x,y:s.spawns.blue[0].y};
}
function clearDeploymentHulls(s){
  const roster=fighters(s);
  for(const a of roster){
    if(a.vehicleId!=null)continue;
    if(!pointBlockedByVehicle(s,a.x,a.y,a.radius))continue;
    const heading=Math.atan2(s.world.height/2-a.y,s.world.width/2-a.x);let selected=null;
    for(let ring=1;ring<=24&&!selected;ring++)for(let i=0;i<ring*8;i++){
      const angle=heading+i/(ring*8)*Math.PI*2,p={x:a.x+Math.cos(angle)*ring*20,y:a.y+Math.sin(angle)*ring*20},
        exit={x:p.x+Math.cos(heading)*85,y:p.y+Math.sin(heading)*85};
      if(!free(s,p,a.radius)||roster.some(b=>b.id!==a.id&&distance(p,b)<a.radius+(b.radius||13)+10))continue;
      if(s.vehicles.some(v=>Number.isFinite(segmentVehicleEntry(v,p,exit,a.radius+2))))continue;
      selected=p;break;
    }
    if(selected)Object.assign(a,selected);
  }
}
function effect(s,type,p,ttl=.3,extra={}){s.effects.push({type,x:p.x,y:p.y,angle:p.angle||0,ttl,maxTtl:ttl,seen:true,...extra});if(s.effects.length>180)s.effects.shift();}
function sound(s,type,a,extra={}){s.soundEvents.push({id:++s.nextId,time:s.time,sourceTime:s.time,type,x:a.x,y:a.y,team:a.team||'squad',faction:a.faction,actorId:a.id,sourceActorId:a.id,weapon:roleProfile(a).weapon,...extra});if(s.soundEvents.length>96)s.soundEvents.shift();}
function radio(s,faction,text){s.radio.push({id:++s.nextId,time:s.time,speaker:'COMMAND',text,faction});if(s.radio.length>20)s.radio.shift();}
function actor(s,faction,slot,point,role,independent=false,group={}){
  const kit=roleProfile(role),hp=Math.round(120*kit.healthScale);
  return {id:++s.nextId,name:`${faction==='blue'?'Blue':'Red'} ${independent?'Support ':''}${slot+1}`,faction,team:independent?'allied':'squad',role:kit.id,kind:kit.id,
    slot,slotId:`${faction}-${slot}`,commander:!independent&&slot===0,independent,
    squadId:group.squadId||`${faction}:${independent?`field:${Math.floor(slot/3)}`:'main'}`,squadIndex:group.squadIndex??(independent?1+Math.floor(slot/3):0),squadSlot:group.squadSlot??(independent?slot%3:slot),
    x:point.x,y:point.y,angle:faction==='blue'?0:Math.PI,
    hp,maxHp:hp,alive:true,active:true,downed:false,radius:13,ammo:kit.magSize,magSize:kit.magSize,reserve:kit.reserve,smokes:kit.smokes,
    medkits:kit.medkits,grenades:kit.grenades,rockets:kit.rockets,frags:2,flashbangs:2,cooldown:0,reloadTimer:0,suppression:0,
    grenadeCooldown:0,rocketCooldown:0,handThrowCooldown:0,observing:false,scopeZoom:2,scopeStability:0,nightVision:false,
    reviveProgress:0,...casualtyEquipment({team:'squad'}),visible:true,path:[],pathTimer:0,moveReadyAt:s.time+random(s)*.3,human:false,moving:false,life:0};
}
function vehicle(s,faction,point,index){
  const type=point.kind||point.type||(s.scenarioConfig.vehicleType==='mixed'?(index%2?'apc':'tank'):s.scenarioConfig.vehicleType),tank=type==='tank';
  const v={id:++s.nextId,faction,team:'ally',kind:tank?'tank':'apc',name:`${faction==='blue'?'Blue':'Red'} ${tank?'tank':'carrier'} ${index+1}`,
    x:point.x,y:point.y,angle:faction==='blue'?0:Math.PI,turretAngle:faction==='blue'?0:Math.PI,w:tank?94:82,h:tank?56:44,
    hullLength:tank?94:82,hullWidth:tank?56:44,hp:tank?420:260,maxHp:tank?420:260,mobility:100,maxMobility:100,
    armored:true,active:true,wreck:false,destroyed:false,disabled:false,collidable:true,visible:true,crewEnabled:true,crew:{driver:null,gunner:null},
    ammo:{cannon:tank?12:8,mg:180},speed:0,moving:false,engineRunning:false,directionalArmor:tank,cannonReload:0,fireCooldown:3,holdPosition:false};
  const profile = profileForTeam(faction,point.vehicleClass || (tank?'medium':'apc'));
  applyVehicleProfile(v,profile.id);v.name=`${faction==='blue'?'Blue':'Red'} ${profile.name}`;
  v.crew=Object.fromEntries(vehicleSeats(v).map(seat=>[seat,null]));
  initializeTankDamage(v);initializeVehicleOperation(v,{difficulty:s.scenarioConfig.vehicleDifficulty});
  v.fleetIndex=index;
  return v;
}
function spawnList(raw,team){return Array.isArray(raw)?raw.filter(p=>p.faction===team||p.team===team):raw?.[team]||[];}

export function createScenarioGame({config={},seed,humanCombatantFactions}={}){
  const generated=generateScenario(config,seed),c=generated.config||normalizeScenarioConfig(config),world=generated.world;
  if(!Array.isArray(world.walls))prepareBuildingInteriors(world);
  world.destructionOptions={enabled:c.destruction,collapse:c.buildingCollapse,durability:c.buildingDurability};
  const s={scenario:true,scenarioConfig:c,seed:generated.seed??c.seed,rngState:(generated.seed??c.seed)>>>0,time:0,status:'playing',endReason:'',winner:null,
    nextId:0,nextSquadId:0,world,spawns:generated.spawns,missionIndex:c.timeOfDay==='night'?2:0,mission:generated.mission||{id:'random-operation',title:'Random Operation',lighting:c.timeOfDay,category:'scenario'},
    squad:[],allies:[],enemies:[],civilians:[],survivors:[],vehicles:[],bullets:[],grenades:[],effects:[],soundEvents:[],smokes:[],bodies:[],bloodstains:[],
    destruction:createDestructionState(),stageIndex:0,stageCount:1,stages:[],objective:null,progress:0,phaseTime:0,pings:[],radio:[],humanIds:[],reservedHumanIds:[],
    role:'leader',playerId:null,coop:true,squadRoles:normalizeSquadRoles(c.loadouts?.blue),order:{type:'advance',label:'Move on the objective'},leaderOrder:'Complete your team objective.',
    stats:{shots:0,hits:0,squadDowns:0,rescued:0,civilianHarm:0,objectives:0,elapsed:0},teams:{},objectives:[],pendingSupport:[],nextEventAt:45,viewVersion:1};
  rebuildNavigationGrid(s);
  for(const faction of SCENARIO_TEAMS){
    s.teams[faction]={score:0,kills:0,tickets:c.tickets,revives:c.revives?6:0,civilianHarm:0,artillery:c.artilleryBudget,airstrikes:c.airSupport?2:0,
      supply:2,smoke:3,reinforcements:c.reinforcementLimit,callinReady:0,order:{type:'advance',label:'Advance on the objective',scope:'main',automatic:true},stats:{shots:0,hits:0,squadDowns:0,rescued:0,civilianHarm:0,objectives:0,elapsed:0}};
    const roles=normalizeSquadRoles(c.loadouts?.[faction]);
    for(let slot=0;slot<4;slot++)s.squad.push(actor(s,faction,slot,safePoint(s,s.spawns[faction][slot]),roles[slot]));
    const squads=faction==='blue'?c.alliedSquads:c.enemySquads;
    for(let n=0;n<squads*3;n++){const base=s.spawns[faction][n%4],p=safePoint(s,generated.fieldSquadSpawns?.[faction]?.[n]||{x:base.x+(faction==='blue'?70:-70),y:base.y+(n%3-1)*48});s.allies.push(actor(s,faction,n,p,['rifleman','support','medic'][n%3],true));}
    if(c.vehicles)for(const [index,p] of spawnList(generated.vehicleSpawns,faction).slice(0,c.vehicleCount).entries())s.vehicles.push(vehicle(s,faction,p,index));
  }
  // Only the room authority supplies participant factions; this is deliberately
  // outside the shareable scenario config. An explicit empty list means that
  // everyone is a civilian/spectator. Omission retains solo/direct-call pickup
  // defaults. Crew are created once here, never replenished after a death or
  // connection change during the operation.
  const playableFactions=c.playMode==='spectate'?[]:c.playMode==='versus'?SCENARIO_TEAMS:[c.team];
  const pickupFactions=new Set(Array.isArray(humanCombatantFactions)?
    humanCombatantFactions.filter(faction=>playableFactions.includes(faction)):playableFactions);
  for(const v of s.vehicles){
    const reservedForHumans=v.fleetIndex===0&&pickupFactions.has(v.faction);
    if(reservedForHumans){v.holdPosition=true;continue;}
    for(const [index,seat] of ['driver','gunner'].entries()){
      const crew=actor(s,v.faction,s.allies.length,{x:v.x,y:v.y},'rifleman',true,{squadId:`${v.faction}:crew:${v.id}`,squadIndex:10+v.fleetIndex,squadSlot:index});
      crew.name=`${v.name} ${seat}`;crew.vehicleId=v.id;crew.vehicleSeat=seat;crew.dedicatedCrew=true;
      v.crew[seat]=crew.id;s.allies.push(crew);
    }
  }
  if(c.vehicles)initializeVehicleLogistics(s);
  // Vehicle IDs remain stable, but their complete hulls must exist before final
  // foot placement. A displaced soldier also needs a clear first step outward.
  clearDeploymentHulls(s);
  if(c.civilians)for(const [i,p] of (generated.civilianSpawns||[]).slice(0,c.civilianCount).entries()){
    const pos=safePoint(s,p,11);s.civilians.push({id:++s.nextId,name:`Civilian ${i+1}`,team:'civilian',kind:'civilian',...pos,home:{...pos},shelter:p.shelter?{...p.shelter}:{...pos},path:[],pathTimer:0,angle:random(s)*Math.PI*2,radius:11,hp:45,maxHp:45,alive:true,active:true,downed:false,moving:false,panic:0,visible:true});
  }
  s.objectives=(generated.objectives||[]).map((p,i)=>({id:p.id||`point-${i}`,x:p.x,y:p.y,radius:p.radius||120,...p,owner:null,capture:0,progress:0}));
  if(!s.objectives.length)s.objectives=[{id:'center',...safePoint(s,{x:world.width/2,y:world.height/2}),radius:125,owner:null,capture:0,progress:0}];
  const center=s.objectives[Math.floor(s.objectives.length/2)];
  s.case={id:'recovery-case',x:center.x,y:center.y,carrierId:null,progress:0,extraction:0,atHome:false};
  s.demolition={buildingId:center.buildingId||s.objectives.find(p=>p.buildingId)?.buildingId||null,x:center.x,y:center.y,progress:0,planted:false,detonateAt:null,defuse:0};
  s.playerId=s.squad.find(a=>a.faction===c.team)?.id||s.squad[0].id;
  if(c.playMode==='solo')setScenarioHumans(s,[s.playerId]);else setScenarioHumans(s,[]);
  for(const faction of SCENARIO_TEAMS)radio(s,faction,scenarioGoal(c.gameType,faction));
  updateScenarioPerception(s,0);updateObjectives(s,{},0);return s;
}

export function setScenarioHumans(s,ids=[]){
  const allowed=new Set(s.squad.map(a=>a.id));s.humanIds=[...new Set(ids)].filter(id=>allowed.has(id)).slice(0,8);
  for(const a of s.squad){const was=a.human;a.human=s.humanIds.includes(a.id);if(was!==a.human){a.path=[];a.pathTimer=0;delete a.tactic;resetScenarioTactics(a);resetScenarioNavigation(s,a);if(!a.human){a.observing=false;a.scopeStability=0;}}
    if(a.human&&a.active===false&&a.hp>0&&!a.deathTime&&a.life===0){a.active=true;a.alive=true;}
    if(s.time===0){a.active=s.scenarioConfig.aiFill||s.scenarioConfig.playMode==='spectate'||a.human||['solo','coop'].includes(s.scenarioConfig.playMode)&&a.faction!==s.scenarioConfig.team;if(!a.active)a.alive=false;else if(a.hp>0)a.alive=true;}}
  for(const faction of SCENARIO_TEAMS){const team=s.teams[faction];if(team.order.automatic!==true)continue;
    const type=mainLeader(s,faction)?.human?'follow':'advance';
    if(team.order.type!==type){team.order={type,label:type==='follow'?'Regroup on the squad leader':'Advance on the objective',scope:'main',automatic:true};refreshMainOrder(s,faction);}}
  return [...s.humanIds];
}
export function scenarioGoal(type,team='blue'){
  if(type==='sectors')return 'Control the marked sectors. Uncontested sectors score points for your team.';
  if(type==='recovery')return 'Recover the central case, carry it to your deployment zone, and hold Assist to extract.';
  if(type==='survival')return team==='blue'?'Hold the defense sector until the survival clock ends.':'Break the Blue defense before their survival clock ends.';
  if(type==='demolition')return team==='blue'?'Destroy the marked structure with heavy ordnance or plant a charge with Assist.':'Protect the marked structure. Hold Assist at a planted charge to defuse it.';
  return 'Eliminate the opposing playable squad. Casualty recovery and finite reserve lives still count.';
}
function canSee(s,faction,p){
  if(!s.scenarioConfig.fogOfWar)return true;
  return squadCanSeePoint({...s,squad:s.squad.filter(a=>a.faction===faction&&a.active!==false)},p);
}
function personalSight(s,a,p){return squadCanSeePoint({...s,squad:[a]},p);}
const caseKnowledge=new WeakMap();
function caseMemory(s){
  let memory=caseKnowledge.get(s);if(!memory){const initial=s.objectives[Math.floor(s.objectives.length/2)];memory={initial:{x:initial.x,y:initial.y,carried:false,carrierTeam:null,carrierId:null},observers:new Map(),teams:new Map()};caseKnowledge.set(s,memory);}return memory;
}
function knownCaseFor(s,a){
  const memory=caseMemory(s),key=`${a.id}:${a.life||0}`,old=memory.observers.get(key)||memory.initial,
    carrier=friendlies(s,a.faction).find(b=>b.id===s.case.carrierId);
  let known=old;
  if(carrier)known={x:carrier.x,y:carrier.y,carried:true,carrierId:carrier.id,carrierTeam:a.faction};
  else if(s.case.carrierId){const perception=scenarioPerception(s,a),contact=perception.visible.find(c=>c.id===s.case.carrierId)||
      (old.carrierId===s.case.carrierId?perception.remembered.find(c=>c.id===s.case.carrierId):null);
    if(contact)known={x:contact.x,y:contact.y,carried:true,carrierId:contact.id,carrierTeam:opponent(a.faction)};
  }else if(personalSight(s,a,s.case))known={x:s.case.x,y:s.case.y,carried:false,carrierId:null,carrierTeam:null};
  memory.observers.set(key,known);while(memory.observers.size>80)memory.observers.delete(memory.observers.keys().next().value);
  return{x:known.x,y:known.y,id:'recovery-case'};
}
function publicCaseKnowledge(s,faction){
  const memory=caseMemory(s),carrier=friendlies(s,faction).find(a=>a.id===s.case.carrierId),visible=!!carrier||canSee(s,faction,s.case);
  let known=memory.teams.get(faction)||memory.initial;
  if(visible){const observedCarrier=carrier||fighters(s).find(a=>a.id===s.case.carrierId);known={x:s.case.x,y:s.case.y,carried:!!s.case.carrierId,carrierTeam:observedCarrier?.faction||null,carrierId:observedCarrier?.id||null};memory.teams.set(faction,known);}
  return{x:known.x,y:known.y,carried:known.carried,carrierTeam:known.carrierTeam,lastKnown:!visible};
}
function move(s,a,input,dt){
  const nearby=!a.human&&a.faction?friendlies(s,a.faction).filter(b=>b.id!==a.id&&standing(b)&&b.vehicleId==null&&distance(a,b)<65):[];
  if(nearby.length)input=scenarioMoveVector(a,input,nearby,(p,q)=>los(s,p,q));
  const dragged=a.draggingId==null?null:actors(s).find(b=>b.id===a.draggingId),speed=movementSpeed(a,input.sprint&&!dragged)*(s.case.carrierId===a.id?.76:1)*(dragged?CASUALTY_RULES.dragSpeed:1),dx=input.moveX*speed*dt,dy=input.moveY*speed*dt;
  if(dragged){if(moveCasualtyPair(a,dragged,dx,dy,{free:(p,body)=>free(s,p,body.radius||13),clear:(p,q)=>los(s,p,q)}))return;stopCasualtyDrag(a,actors(s));}
  const start={x:a.x,y:a.y};
  const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/6));
  const clear=p=>free(s,p,a.radius)&&nearby.every(b=>distance(p,b)>=(a.radius||13)+(b.radius||13)+1||distance(p,b)>distance(a,b)+.001);
  for(let i=0;i<steps;i++){if(clear({x:a.x+dx/steps,y:a.y}))a.x+=dx/steps;if(clear({x:a.x,y:a.y+dy/steps}))a.y+=dy/steps;}
  a.moving=distance(start,a)>.01;
}
function navigate(s,a,target,dt,arrival=26,options={}){
  const point=scenarioNavigationTarget(s,a,target,{arrival,...options});if(!point){a.moving=false;return;}
  const d=distance(a,point);if(d<.01){a.moving=false;return;}move(s,a,{moveX:(point.x-a.x)/d,moveY:(point.y-a.y)/d,sprint:false},dt);
}
function knownNavigationHulls(s,a,perception){
  const own=s.vehicles.filter(v=>v.faction===a.faction),seen=(perception?.visible||[]).filter(c=>c.vehicle).map(c=>({id:c.id,kind:c.kind,x:c.x,y:c.y,angle:c.angle||0,
    hullLength:c.kind==='tank'?94:82,hullWidth:c.kind==='tank'?56:44,collidable:true})),wrecks=s.vehicles.filter(v=>v.faction!==a.faction&&v.wreck&&v.collidable!==false&&personalSight(s,a,v)).map(v=>({
      id:v.id,kind:v.kind,x:v.x,y:v.y,angle:v.angle||0,hullLength:v.hullLength,hullWidth:v.hullWidth,collidable:true}));return[...own,...seen,...wrecks];
}
function reload(s,a){if(a.downed||a.draggingId!=null||a.reloadTimer>0||a.ammo>=a.magSize||a.reserve<=0)return false;a.reloadTimer=roleProfile(a).reloadDuration;sound(s,'reload_start',a);return true;}
function shoot(s,a,input){
  if(a.downed)return shootSidearm(s,a,input);
  const kit=roleProfile(a);if(!standing(a)||a.cooldown>0||a.reloadTimer>0||a.observing&&observationBlocksFire(a)||a.flashUntil>s.time)return false;
  if(a.draggingId!=null)return false;
  if(a.ammo<=0){reload(s,a);return false;}if(!canSpawnProjectile(s))return false;a.ammo--;a.cooldown=kit.fireInterval;
  const accuracy=a.human?(a.observing&&kit.scopedSpread?kit.scopedSpread:kit.spread):kit.aiSpread*scenarioDisciplineProfile(a,s.seed).spread;
  const spread=accuracy+(a.moving?kit.movingSpread:0)+(s.scenarioConfig.suppression?a.suppression*.07:0),angle=a.angle+(random(s)*2-1)*spread;
  const ballistics=infantryBallistics(kit.weapon,kit),speed=kit.weapon==='sniper'?2500:2200,range=ballistics.range;
  s.bullets.push({id:++s.nextId,x:a.x,y:a.y,px:a.x,py:a.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,team:a.team,faction:a.faction,owner:a.id,weapon:kit.weapon,damage:kit.damage,
    ttl:range/speed,rangeRemaining:range,...projectileFlightFields(ballistics),originX:a.x,originY:a.y,firedAt:s.time,speedMps:speed/WORLD_UNITS_PER_METRE});
  effect(s,'muzzle',a,.07,{angle,faction:a.faction,actorId:a.id,team:a.team,weapon:kit.weapon});sound(s,'shot',a,{angle,speedMps:speed/WORLD_UNITS_PER_METRE});
  s.teams[a.faction].stats.shots++;if(!a.human)recordScenarioShot(a,s.time);return true;
}
function shootSidearm(s,a,input){
  if(a.flashUntil>s.time||!canSpawnProjectile(s)||!spendDownedSidearmRound(a))return false;
  const ballistics=ballisticProfile('pistol'),angle=a.angle+(random(s)*2-1)*(.065+bleedFraction(a)*.12),speed=1400,range=ballistics.range;
  s.bullets.push({id:++s.nextId,x:a.x,y:a.y,px:a.x,py:a.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,team:a.team,faction:a.faction,
    owner:a.id,weapon:'pistol',damage:CASUALTY_RULES.sidearmDamage,ttl:range/speed,rangeRemaining:range,...projectileFlightFields(ballistics),originX:a.x,originY:a.y,firedAt:s.time,speedMps:speed/WORLD_UNITS_PER_METRE});
  effect(s,'muzzle',a,.06,{angle,faction:a.faction,actorId:a.id,team:a.team,weapon:'pistol'});sound(s,'shot',a,{angle,weapon:'pistol',speedMps:speed/WORLD_UNITS_PER_METRE});
  if(a.faction)s.teams[a.faction].stats.shots++;return true;
}
function throwOrLaunch(s,a,input,type){
  if(!standing(a)||a.draggingId!=null||a.handThrowCooldown>0||a.reloadTimer>0||a.observing)return false;
  const inventory={frag:'frags',flashbang:'flashbangs',smoke:'smokes',grenade:'grenades',rocket:'rockets'}[type];
  if(!(a[inventory]>0)||type==='rocket'&&(a.rocketCooldown>0||!canSpawnProjectile(s))||type==='grenade'&&a.grenadeCooldown>0)return false;
  const point=input.throwTargets?.[type]||{x:input.throwAimX??input.aimX??a.x+Math.cos(a.angle)*200,y:input.throwAimY??input.aimY??a.y+Math.sin(a.angle)*200};
  const angle=Math.atan2(point.y-a.y,point.x-a.x),reach=clamp(distance(a,point),type==='smoke'&&input.dropSmoke?0:45,type==='rocket'?1000:type==='grenade'?380:250);
  a[inventory]--;a.handThrowCooldown=1;a.cooldown=Math.max(a.cooldown,.35);
  if(type==='rocket'){a.rocketCooldown=4.6;s.bullets.push({id:++s.nextId,x:a.x,y:a.y,px:a.x,py:a.y,vx:Math.cos(angle)*720,vy:Math.sin(angle)*720,team:a.team,faction:a.faction,owner:a.id,weapon:'rocket',damage:100,ttl:1000/720,rangeRemaining:1000,blastRadius:90});}
  else{s.grenades.push({id:++s.nextId,kind:'hand',weapon:type,owner:a.id,faction:a.faction,team:a.team,x:a.x,y:a.y,px:a.x,py:a.y,startX:a.x,startY:a.y,targetX:clamp(a.x+Math.cos(angle)*reach,12,s.world.width-12),targetY:clamp(a.y+Math.sin(angle)*reach,12,s.world.height-12),progress:0,duration:.5+reach/700,fuseUntil:s.time+(type==='grenade'?.65+reach/700:2),landed:false});if(type==='grenade')a.grenadeCooldown=3;}
  sound(s,type==='rocket'||type==='grenade'?'grenade_launch':'grenade_throw',a,{weapon:type});return true;
}
function kill(s,a,source,alreadyDead=false){
  const bodyId=`body:${a.id}:${a.life||0}`;if((!a.alive&&!alreadyDead)||s.bodies.some(b=>b.id===bodyId))return;
  const mounted=s.vehicles.find(v=>v.id===a.vehicleId);if(mounted&&mounted.crew?.[a.vehicleSeat]===a.id)mounted.crew[a.vehicleSeat]=null;
  if(a.team==='civilian'&&!a.harmed&&source?.faction){a.harmed=true;s.teams[source.faction].civilianHarm++;s.teams[source.faction].stats.civilianHarm++;s.teams[source.faction].score=Math.max(0,s.teams[source.faction].score-5);radio(s,source.faction,'Civilian casualty in the collapse. Five objective points lost.');}
  releaseCasualtyLinks(a,actors(s));a.alive=false;a.downed=false;a.hp=0;a.deathTime=s.time;a.moving=false;a.vehicleId=null;a.vehicleSeat=null;
  s.bodies.push({id:`body:${a.id}:${a.life||0}`,actorId:a.id,team:a.team,faction:a.faction,kind:a.kind,role:a.role,appearanceKey:personAppearanceKey(a),x:a.x,y:a.y,angle:a.angle,pose:(a.id+(a.life||0))%6,diedAt:s.time,seen:true,
    ...(typeof a.commander==='boolean'?{commander:a.commander}:{}),...(typeof a.nightVision==='boolean'?{nightVision:a.nightVision}:{}),
    ...(a.injury?{injury:{...a.injury}}:{})});if(s.bodies.length>180)s.bodies.shift();
  if(a.faction){const enemy=source&&source.faction!==a.faction?source.faction:null;if(enemy)s.teams[enemy].kills++;
    if(!a.independent&&s.teams[a.faction].tickets>0){s.teams[a.faction].tickets--;a.respawnAt=s.time+12;}}
  if(s.case.carrierId===a.id){s.case.carrierId=null;s.case.x=a.x;s.case.y=a.y;s.case.extraction=0;}
}
function hit(s,a,amount,source,kind='bullet',impact={}){
  if(!a.alive||a.active===false||!Number.isFinite(amount)||amount<=0)return;
  if(a.faction&&source?.faction===a.faction&&!s.scenarioConfig.friendlyFire)return;
  if(a.downed){
    // Further hits worsen real wounds; a downed body is never invulnerable.
    if(kind==='blast')recordCasualtyInjury(a,{cause:kind,damage:amount,time:s.time,bleedDuration:a.bleedDuration,...impact});
    if(a.injury?.stabilized)a.injury={...a.injury,stabilized:false};a.bleed=(a.bleed||0)+amount*.22;
    if(kind!=='bullet'||amount>=30||bleedRemaining(a)<=0)kill(s,a,source);return;
  }
  if(kind==='bullet'&&a.faction)amount*=roleProfile(a).bulletDamageScale;
  a.hp=Math.max(0,a.hp-amount);if(s.scenarioConfig.suppression)a.suppression=clamp(a.suppression+.3,0,1);
  if(source?.faction)s.teams[source.faction].stats.hits++;
  if(a.team==='civilian'&&!a.harmed){a.harmed=true;if(source?.faction){s.teams[source.faction].civilianHarm++;s.teams[source.faction].stats.civilianHarm++;s.teams[source.faction].score=Math.max(0,s.teams[source.faction].score-5);radio(s,source.faction,'Civilian casualty. Five objective points lost.');}}
  effect(s,'blood',a,.24,{amount:clamp(amount/65,.35,1),seed:a.id,angle:source?Math.atan2(a.y-source.y,a.x-source.x):a.angle,faction:a.faction});
  if(a.hp<=0){
    recordCasualtyInjury(a,{cause:kind,damage:amount,time:s.time,bleedDuration:a.team==='civilian'?CASUALTY_RULES.civilianBleedDuration:CASUALTY_RULES.scenarioBleedDuration,...impact});
    releaseCasualtyLinks(a,actors(s));
    if(a.faction&&s.scenarioConfig.revives||a.civilianObserver===true){a.downed=true;a.bleed=0;a.reviveProgress=0;a.moving=false;a.path=[];if(a.faction)s.teams[a.faction].stats.squadDowns++;}
    else kill(s,a,source);}
  sound(s,'victim_hit',a,{damage:amount,cause:kind,alive:a.alive,downed:a.downed,sourceId:source?.id});
}
function circleEntry(a,b,p,r){const dx=b.x-a.x,dy=b.y-a.y,ox=a.x-p.x,oy=a.y-p.y,c=ox*ox+oy*oy-r*r;if(c<=0)return 0;const l=dx*dx+dy*dy;if(l<1e-12)return Infinity;const d=ox*dx+oy*dy,disc=d*d-l*c;if(disc<0)return Infinity;const t=(-d-Math.sqrt(disc))/l;return t>=0&&t<=1?t:Infinity;}
function blast(s,p,{radius=90,damage=100,weapon='grenade',faction=null,owner=null,excludeVehicleId=null,excludeActorIds=null,ammoType,caliber,penetration,structuralDamage,wallId,environment=true}={}){
  const source=fighters(s).find(a=>a.id===owner)||{id:owner,faction,x:p.x,y:p.y};
  const impacted=actors(s).filter(a=>a.alive&&a.vehicleId==null&&!excludeActorIds?.has(a.id)&&distance(a,p)<=radius&&los(s,p,a));
  for(const a of impacted)hit(s,a,damage*(1-distance(a,p)/radius*.65),source,'blast',{weapon,angle:Math.atan2(a.y-p.y,a.x-p.x)});
  for(const v of s.vehicles)if(v.id!==excludeVehicleId&&!v.wreck&&distance(v,p)<radius+v.hullLength/2&&(s.scenarioConfig.friendlyFire||v.faction!==faction)&&los(s,p,v)){
    const falloff=clamp(1-Math.max(0,distance(v,p)-v.hullLength/2)/Math.max(1,radius),.05,1);
    applyScenarioVehicleDamage(s,v,{damage:(weapon==='rocket'?240:damage)*falloff,weapon,kind:weapon==='rocket'?'rocket':['tank-cannon','artillery','airstrike'].includes(weapon)?'cannon':'40mm',x:p.x,y:p.y,direct:false,ammoType,caliber,penetration,sourceId:owner,sourceTeam:faction});
  }
  const impact={x:p.x,y:p.y,radius,weapon,time:s.time,sourceId:owner,sourceTeam:faction,wallId,structuralDamage};
  const result=!environment?{changed:false}:Number.isFinite(structuralDamage)?vehicleImpactEnvironment(s,impact):applyEnvironmentBlast(s.world,s.destruction,impact,s.world.destructionOptions);
  if(result.changed){rebuildNavigationGrid(s);for(const a of fighters(s)){a.path=[];a.pathTimer=0;}}
  effect(s,'explosion',p,.85,{weapon,faction,blastRadius:radius,radius,seen:true});sound(s,'explosion',{...p,id:owner,faction},{weapon,radius});
}

function crewDamageHooks(s,sourceId,sourceFaction){
  return {damage:(state,person,amount,id,cause)=>hit(state,person,amount,fighters(state).find(a=>a.id===id)||state.vehicles.find(v=>v.id===id)||{id:sourceId,faction:sourceFaction},cause),
    radio:(state,speaker,text)=>radio(state,null,text)};
}
function scenarioTankEvent(s,v,event,timed=true){
  effect(s,'tank-damage',event,event.type==='fire-started'?1:.5,{vehicleId:v.id,tankEventType:event.type,eventId:event.id,faction:v.faction});
  if(event.type!=='impact')sound(s,'tank_damage',v,{weapon:'tank-cannon',vehicleId:v.id,tankEventType:event.type,tankEventId:event.id,component:event.component});
  if(event.type==='fire-started')radio(s,v.faction,`${v.name}: fire aboard! Use the extinguisher or stop and bail out before the ammunition cooks off.`);
  if(event.type==='component-failed')radio(s,v.faction,`${v.name}: ${event.component} disabled. Dismount and repair, or return to service.`);
  if(timed&&event.destroyed&&!v.crewWreckHandled){
    applyVehicleCrewDamage(s,v,{kind:'demolition',sourceId:event.sourceId},{accepted:true,damage:event.damage||180,destroyed:true},crewDamageHooks(s,event.sourceId,opponent(v.faction)));
    v.crewWreckHandled=true;
  }
  if(event.blast)blast(s,event,{radius:event.blast.radius,damage:event.blast.damage,weapon:'tank-cannon',faction:v.faction,owner:v.id,excludeVehicleId:v.id,environment:false});
}
function applyScenarioVehicleDamage(s,v,impact){
  const result=damageVehicle(s,v,impact);
  for(const event of result.events||[])scenarioTankEvent(s,v,event,false);
  if(!v.crewWreckHandled)applyVehicleCrewDamage(s,v,impact,result,crewDamageHooks(s,impact.sourceId,impact.sourceTeam));
  if(result.destroyed)v.crewWreckHandled=true;
  return result;
}
function fireScenarioVehicle(s,v,target,shot){
  if(!canSpawnProjectile(s))return;
  const origin={x:shot.x??v.x+Math.cos(shot.angle??v.turretAngle)*(v.hullLength/2+14),y:shot.y??v.y+Math.sin(shot.angle??v.turretAngle)*(v.hullLength/2+14)};
  const angle=shot.angle??v.turretAngle,utility=['SMOKE','FLARE'].includes(shot.ammoType);
  // A barrel poking through a wall cannot create a projectile on its far side.
  let obstruction=Infinity;
  for(const wall of wallCandidatesForSegment(s.world,v,origin))obstruction=Math.min(obstruction,segmentRectEntry(v,origin,wall));
  if(Number.isFinite(obstruction)){origin.x=v.x+(origin.x-v.x)*Math.max(0,obstruction-.001);origin.y=v.y+(origin.y-v.y)*Math.max(0,obstruction-.001);}
  const range=utility?Math.min(shot.range,Math.max(30,distance(origin,target))):shot.range;
  s.bullets.push({id:++s.nextId,...shot,...origin,px:origin.x,py:origin.y,angle,
    vx:Math.cos(angle)*shot.speed,vy:Math.sin(angle)*shot.speed,ttl:range/shot.speed,rangeRemaining:range,
    faction:v.faction,team:'ally',owner:v.id,sourceActorId:shot.actorId,originX:origin.x,originY:origin.y,travelled:0,firedAt:s.time,speedMps:shot.speed/WORLD_UNITS_PER_METRE});
  effect(s,'muzzle',origin,.15,{angle,actorId:v.id,faction:v.faction,weapon:'tank-cannon'});
  sound(s,'shot',v,{weapon:'tank-cannon',ammoType:shot.ammoType,angle,sourceActorId:shot.actorId});
}
function detonateVehicleUtility(s,b){
  if(b.ammoType==='SMOKE'){
    s.smokes.push({id:++s.nextId,x:b.x,y:b.y,radius:160,ttl:22,faction:b.faction});sound(s,'smoke',b,{weapon:'smoke'});
  }else if(b.ammoType==='FLARE'){
    deployVehicleFlare(s,b,{faction:b.faction,owner:b.owner});effect(s,'flare',b,2,{faction:b.faction,radius:35});sound(s,'smoke',b,{weapon:'flare'});
  }
}
function updateProjectiles(s,dt){
  const soldiers=fighters(s),targets=[...soldiers,...s.civilians];
  for(const b of s.bullets){
    const travelTime=projectileStepTime(b,dt);if(travelTime<=0){b.ttl=0;continue;}
    const distanceBefore=projectileDistance(b),old={x:b.x,y:b.y},end={x:b.x+b.vx*travelTime,y:b.y+b.vy*travelTime};let t=Infinity,target=null,wall=null,hull=null;
    for(const w of wallCandidatesForSegment(s.world,old,end)){const q=segmentRectEntry(old,end,w);if(q<t){t=q;wall=w;target=null;hull=null;}}
    for(const v of s.vehicles){if(v.id===b.owner||v.wreck&&v.collidable===false||segmentVehicleEntry(v,old,old)===0)continue;const q=segmentVehicleEntry(v,old,end);if(q<t){t=q;hull=v;wall=null;target=null;}}
    for(const a of targets){if(['SMOKE','FLARE'].includes(b.ammoType)||!a.alive||a.active===false||a.id===b.owner||a.vehicleId!=null||a.faction===b.faction&&!s.scenarioConfig.friendlyFire)continue;const q=circleEntry(old,end,a,a.radius+2);if(q<t){t=q;target=a;wall=null;hull=null;}}
    b.px=b.x;b.py=b.y;b.x=Number.isFinite(t)?old.x+(end.x-old.x)*t:end.x;b.y=Number.isFinite(t)?old.y+(end.y-old.y)*t:end.y;
    const travelled=distance(old,b);b.travelled=distanceBefore+travelled;b.ttl-=dt;
    if(Number.isFinite(b.rangeRemaining))b.rangeRemaining=Math.max(0,b.rangeRemaining-travelled);
    if(b.rangeRemaining<=1e-7)b.ttl=0;
    if(s.scenarioConfig.suppression&&!b.blastRadius)for(const a of soldiers){if(!standing(a)||a.faction===b.faction||a===target||a.vehicleId!=null||!Number.isFinite(circleEntry(old,b,a,38)))continue;
      const dx=b.x-old.x,dy=b.y-old.y,len=dx*dx+dy*dy,f=len?clamp(((a.x-old.x)*dx+(a.y-old.y)*dy)/len,0,1):0,near={x:old.x+dx*f,y:old.y+dy*f};
      if(los(s,near,a)&&firstProjectilePass(b,a.id))a.suppression=clamp(a.suppression+(b.weapon==='support'?.22:.12),0,1);
    }
    if(Number.isFinite(t)||b.ammoType&&(b.ttl<=0||b.rangeRemaining<=0)){b.ttl=0;const source=soldiers.find(a=>a.id===(b.sourceActorId??b.owner))||{id:b.owner,faction:b.faction,x:old.x,y:old.y},impact=projectileImpact(b);
      if(['SMOKE','FLARE'].includes(b.ammoType)){detonateVehicleUtility(s,b);continue;}
      // The direct penetration already injures these occupants. If it also
      // opens the hatches, the same shell must not count a second hit on them.
      // Later ammunition cookoffs remain independent explosions.
      const directOccupants=hull?new Set(Object.values(hull.crew||{}).filter(id=>id!=null)):null;
      if(hull&&(s.scenarioConfig.friendlyFire||hull.faction!==b.faction))applyScenarioVehicleDamage(s,hull,{damage:b.weapon==='rocket'?240:impact.damage,weapon:b.weapon,
        kind:b.weapon==='rocket'?'rocket':b.blastRadius?'cannon':'bullet',x:b.x,y:b.y,direct:true,angle:Math.atan2(b.vy,b.vx),
        ammoType:b.ammoType,caliber:b.caliber,penetration:impact.penetration,sourceId:b.sourceActorId??b.owner,sourceTeam:b.faction});
      if(b.blastRadius)blast(s,b,{radius:b.blastRadius,damage:b.damage,weapon:b.weapon,faction:b.faction,owner:b.owner,excludeVehicleId:hull?.id,excludeActorIds:directOccupants,
        ammoType:b.ammoType,caliber:b.caliber,penetration:impact.penetration,structuralDamage:b.structuralDamage,wallId:wall?.id});
      else if(target)hit(s,target,impact.damage,source);
      else if(wall)effect(s,'impact',b,.16,{material:wall.material||'concrete',faction:b.faction});
    }
  }
  s.bullets=s.bullets.filter(b=>b.ttl>0&&(!Number.isFinite(b.rangeRemaining)||b.rangeRemaining>0)&&b.x>=0&&b.y>=0&&b.x<=s.world.width&&b.y<=s.world.height);
  for(const g of s.grenades){g.px=g.x;g.py=g.y;g.progress=Math.min(1,g.progress+dt/g.duration);g.x=g.startX+(g.targetX-g.startX)*g.progress;g.y=g.startY+(g.targetY-g.startY)*g.progress;g.landed=g.progress>=1;
    if(s.time<g.fuseUntil)continue;g.detonated=true;
    if(g.weapon==='smoke'){s.smokes.push({id:++s.nextId,x:g.x,y:g.y,radius:110,ttl:14,faction:g.faction});sound(s,'smoke',g,{weapon:'smoke'});}
    else if(g.weapon==='flashbang'){for(const a of actors(s))if(living(a)&&distance(a,g)<200&&los(s,g,a)&&(s.scenarioConfig.friendlyFire||a.faction!==g.faction)){a.flashStartedAt=s.time;a.flashStrength=clamp(1-distance(a,g)/260,.2,1);a.flashUntil=s.time+2.5*a.flashStrength;}effect(s,'flashbang',g,.3,{faction:g.faction});sound(s,'explosion',g,{weapon:'flashbang'});}
    else blast(s,g,{radius:g.weapon==='grenade'?90:105,damage:g.weapon==='grenade'?110:95,weapon:g.weapon,faction:g.faction,owner:g.owner});
  }s.grenades=s.grenades.filter(g=>!g.detonated);
}
const approachPlans=new WeakMap(),squadGoals=new WeakMap();
/** Stable local approach slots keep the worker's doorway clear and the rest of
 * the team spread around an objective. All slots remain on the same reachable
 * side of nearby walls; no actor is pushed, teleported or moved through cover. */
function approachGoal(s,a,goal,{workerId=null,holding=false,minimumRadius=0}={}){
  if(!a.id||!goal)return goal;
  const roster=friendlies(s,a.faction).filter(member=>standing(member)&&member.vehicleId==null&&(!a.squadId||member.squadId===a.squadId)).sort((x,y)=>(x.squadSlot??x.slot)-(y.squadSlot??y.slot)||x.id-y.id);
  let plans=approachPlans.get(s);if(!plans){plans=new Map();approachPlans.set(s,plans);}
  const key=`${a.squadId||a.faction}:${goal.id||''}:${Math.round(goal.x/24)}:${Math.round(goal.y/24)}:${workerId||0}:${holding}:${minimumRadius}:${s.world.geometryRevision}:${roster.map(member=>member.id).join(',')}`;
  let plan=plans.get(key);
  if(!plan){plan=new Map();const reserved=[];
    if(workerId){plan.set(workerId,{x:goal.x,y:goal.y});reserved.push(plan.get(workerId));}
    for(const member of roster){if(member.id===workerId)continue;
      const index=member.squadSlot??member.slot,groupAngle=(member.squadIndex||0)*.48;
      const base=Math.max(minimumRadius,holding?Math.min(goal.radius||110,125)*.64:100+Math.floor(index/4)*28);
      const angle=(holding?Math.PI/4+(index%4)*Math.PI/2:Math.PI/2+(index%4)*Math.PI/2)+groupAngle;
      let selected=null;
      for(const scale of [1,.8,1.15]){if(selected)break;
        for(let attempt=0;attempt<16;attempt++){const theta=angle+attempt*Math.PI/8,radius=base*scale;
          if(radius<minimumRadius||holding&&radius>(goal.radius||110)-18)continue;
          const point={x:goal.x+Math.cos(theta)*radius,y:goal.y+Math.sin(theta)*radius};
          const demolitionTarget=s.scenarioConfig.gameType==='demolition'&&s.world.buildings.find(building=>building.id===s.demolition.buildingId);
          if(demolitionTarget&&contains(demolitionTarget,point,26))continue;
          if(free(s,point,member.radius||13)&&los(s,goal,point)&&reserved.every(other=>distance(point,other)>=58)){selected=point;break;}
        }
      }
      // A very tight room can have fewer legal cover slots than soldiers. Let
      // that soldier wait on a clear approach rather than forcing a wall crossing.
      selected ||= free(s,member,member.radius||13)&&distance(member,goal)<220?{x:member.x,y:member.y}:goal;
      plan.set(member.id,selected);reserved.push(selected);
    }
    plans.set(key,plan);while(plans.size>48)plans.delete(plans.keys().next().value);
  }
  return plan.get(a.id)||goal;
}
function aiGoal(s,a){
  const order=actorOrder(s,a);if(order.type==='hold')return a.holdPoint||a;
  if(order.type==='move'&&order.point)return approachGoal(s,a,order.point);
  if(['follow','assist'].includes(order.type)){const lead=mainLeader(s,a.faction);if(lead&&lead.id!==a.id)return approachGoal(s,a,lead,{workerId:lead.id});}
  const c=s.scenarioConfig,worker=s.squad.find(member=>member.faction===a.faction&&standing(member)&&member.vehicleId==null);
  if(c.gameType==='recovery'){
    if(s.case.carrierId===a.id)return s.spawns[a.faction][0];
    const carrier=friendlies(s,a.faction).find(b=>b.id===s.case.carrierId);
    if(carrier)return approachGoal(s,a,carrier,{workerId:carrier.id});
    return approachGoal(s,a,knownCaseFor(s,a),{workerId:worker?.id});
  }
  if(c.gameType==='demolition'){const armed=s.demolition.planted,withdraw=armed&&(a.faction==='blue'||s.demolition.detonated);return approachGoal(s,a,s.demolition,{workerId:withdraw?null:worker?.id,minimumRadius:armed?240:0});}
  if(c.gameType==='survival')return approachGoal(s,a,s.objectives[0],{holding:true});
  if(c.gameType==='sectors'){
    let assigned=squadGoals.get(s);if(!assigned){assigned=new Map();squadGoals.set(s,assigned);}
    const key=a.squadId||`${a.faction}:armor`,ranked=[...s.objectives].sort((x,y)=>distance(s.spawns[a.faction][0],x)-distance(s.spawns[a.faction][0],y)),index=a.squadIndex??0;
    let choice=assigned.get(key),goal=s.objectives.find(p=>p.id===choice?.id);
    if(!goal){goal=ranked[index%ranked.length];choice={id:goal.id,at:s.time};assigned.set(key,choice);}
    if(goal.owner===a.faction&&s.time-choice.at>18){const remaining=ranked.filter(p=>p.owner!==a.faction);if(remaining.length){goal=remaining[index%remaining.length];assigned.set(key,{id:goal.id,at:s.time});}}
    return approachGoal(s,a,goal,{holding:true});
  }
  // Sweep known lanes after reaching the center, rather than tracking hidden opponents.
  const phase=Math.floor(s.time/35)%4,index=a.squadIndex??0;return phase===0?approachGoal(s,a,s.objectives[index%s.objectives.length]):phase===1?approachGoal(s,a,s.spawns[opponent(a.faction)][0]):phase===2?approachGoal(s,a,s.objectives[(index+1)%s.objectives.length]):approachGoal(s,a,s.spawns[a.faction][0]);
}
function nearbyCasualty(s,a){return [...friendlies(s,a.faction),...s.civilians].filter(b=>b.alive&&b.downed&&
  (b.draggedById==null||b.draggedById===a.id)&&distance(a,b)<CASUALTY_RULES.dragReach&&los(s,a,b)).sort((x,y)=>distance(a,x)-distance(a,y))[0];}
function humanDragIntent(s,a,input){
  if(!input.interact||Math.hypot(input.moveX||0,input.moveY||0)<.05){if(a.draggingId!=null)stopCasualtyDrag(a,actors(s));return;}
  const casualty=nearbyCasualty(s,a);if(casualty)beginCasualtyDrag(a,casualty,{clear:(p,q)=>los(s,p,q)});
}
function aid(s,a,input,dt){
  if(!input.interact||a.vehicleId!=null)return false;
  if(a.draggingId!=null&&(input.drag||Math.hypot(input.moveX||0,input.moveY||0)>.05)){s.interactionPrompts[a.id]='Dragging casualty · stop to treat, release Assist to let go';return true;}
  if(a.draggingId!=null)stopCasualtyDrag(a,actors(s));const casualty=nearbyCasualty(s,a);
  if(casualty&&!casualty.injury?.stabilized&&a.medkits>0&&s.teams[a.faction].revives>0){casualty.reviveProgress+=dt/roleProfile(a).reviveDuration;s.interactionPrompts[a.id]=`${casualty.injury?.amputated?'Stabilizing':'Reviving'} ${casualty.name}`;if(casualty.reviveProgress>=1){finishCasualtyTreatment(casualty);a.medkits--;s.teams[a.faction].revives--;s.teams[a.faction].stats.rescued++;}return true;}
  const repair=s.vehicles.find(v=>v.faction===a.faction&&!v.wreck&&(v.disabled||tankRepairPlan(v))&&distance(a,v)<112&&!v.moving&&los(s,a,v));
  if(repair){
    const plan=tankRepairPlan(repair);
    if(repair.operation&&plan?.component!=='fire'&&repair.operation.repairParts<=0){s.interactionPrompts[a.id]='No field parts · return to your service bay';return false;}
    if(repair.repairActorId!==a.id||repair.repairComponent!==plan?.component){repair.repairProgress=0;repair.repairActorId=a.id;repair.repairComponent=plan?.component;}
    repair.repairProgress=(repair.repairProgress||0)+dt;repair.repairWorkedAt=s.time;
    s.interactionPrompts[a.id]=`${plan?.label||'Repairing vehicle'} · ${Math.min(100,Math.floor(repair.repairProgress/(plan?.duration||6)*100))}%`;
    if(repair.repairProgress>=(plan?.duration||6)){
      if(repair.operation)tryFieldVehicleRepair(s,repair,plan?.component);else if(repair.kind==='tank')repairTankComponent(s,repair);else{repair.disabled=false;repair.mobility=100;}
      repair.repairProgress=0;
    }return true;
  }
  return false;
}
function updateFighters(s,inputs,dt){
  const c=s.scenarioConfig,roster=fighters(s),teams=Object.fromEntries(SCENARIO_TEAMS.map(faction=>[faction,roster.filter(a=>a.faction===faction)])),healers=new Map();
  // One voluntary helper per casualty. Other soldiers keep their objective or
  // cover task instead of gathering in the same exposed rescue location.
  for(const faction of SCENARIO_TEAMS){if(s.teams[faction].revives<=0)continue;
    const helpers=teams[faction].filter(a=>standing(a)&&!a.human&&a.vehicleId==null&&a.medkits>0&&s.case.carrierId!==a.id);
    for(const casualty of teams[faction].filter(a=>a.alive&&a.downed&&!a.injury?.stabilized).sort((a,b)=>bleedRemaining(a)-bleedRemaining(b))){
      const available=helpers.filter(a=>{const order=actorOrder(s,a),direct=order.scope==='main'&&!order.automatic;
        return !healers.has(a.id)&&(casualty.draggedById==null||casualty.draggedById===a.id)&&(!direct||order.type==='assist'||order.type==='advance'||
          casualty.squadId===a.squadId&&distance(a,casualty)<(order.type==='hold'?65:180))&&
          distance(a,casualty)/Math.max(1,movementSpeed(a))+roleProfile(a).reviveDuration<bleedRemaining(casualty);});
      available.sort((a,b)=>(distance(a,casualty)/100+roleProfile(a).reviveDuration)-(distance(b,casualty)/100+roleProfile(b).reviveDuration));
      if(available.length)healers.set(available[0].id,casualty);
    }
  }
  for(const a of roster){
    if(a.active===false)continue;
    if(!a.alive){if(a.respawnAt!=null&&s.time>=a.respawnAt){const fresh=actor(s,a.faction,a.slot,safePoint(s,s.spawns[a.faction][a.slot%4]),a.role,a.independent,a);const id=a.id,human=a.human,life=a.life+1;Object.assign(a,fresh,{id,human,life,respawnAt:null});resetScenarioTactics(a);resetScenarioPerception(s,a.id);resetScenarioNavigation(s,a);}continue;}
    if(a.downed){
      a.observing=false;a.nightVision=false;a.sidearmCooldown=Math.max(0,(a.sidearmCooldown||0)-dt);
      if(advanceCasualtyBleeding(a,dt)){kill(s,a,null);continue;}
      const input=a.human?cleanInput(inputs[a.id]):null;
      if(input&&input.aimX!=null&&input.aimY!=null)a.angle=Math.atan2(input.aimY-a.y,input.aimX-a.x);
      if(input?.fire)shootSidearm(s,a,input);
      // A last-resort shot needs actual personal sight and a clear friendly
      // lane. The normal memory system never becomes a downed wallhack.
      if(!a.human&&canUseDownedSidearm(a)){
        const target=scenarioPerception(s,a).visible.find(p=>!p.vehicle&&distance(a,p)<CASUALTY_RULES.sidearmRange&&
          s.time-(p.lastSeenAt??s.time)<1&&personalSight(s,{...a,downed:false},p));
        if(target&&scenarioFriendlyLaneClear(a,target,[...teams[a.faction],...s.civilians])){a.angle=Math.atan2(target.y-a.y,target.x-a.x);shootSidearm(s,a,{});}
      }
      continue;
    }
    for(const key of ['cooldown','rocketCooldown','grenadeCooldown','handThrowCooldown'])a[key]=Math.max(0,a[key]-dt);
    a.suppression=c.suppression?Math.max(0,a.suppression-dt*.22):0;
    if(a.reloadTimer>0){a.reloadTimer-=dt;if(a.reloadTimer<=0){const n=Math.min(a.magSize-a.ammo,a.reserve);a.ammo+=n;a.reserve-=n;a.reloadTimer=0;sound(s,'reload_end',a);}}
    if(a.vehicleId!=null){if(a.draggingId!=null)stopCasualtyDrag(a,actors(s));continue;}
    let input=a.human?cleanInput(inputs[a.id]):null;
    if(!a.human){
      const friends=teams[a.faction],perception=scenarioPerception(s,a),casualty=healers.get(a.id),missionGoal=crewBoardTarget(s,a)||aiGoal(s,a),
        withdrawing=c.gameType==='demolition'&&s.demolition.planted&&(a.faction==='blue'||s.demolition.detonated),
        urgentWithdrawal=withdrawing&&distance(a,s.demolition)<232,goal=urgentWithdrawal?missionGoal:casualty||missionGoal,
        demolitionTarget=c.gameType==='demolition'&&s.world.buildings.find(b=>b.id===s.demolition.buildingId);
      const instruction=actorOrder(s,a),order=instruction.type,worker=s.squad.find(b=>b.faction===a.faction&&standing(b)&&b.vehicleId==null),
        exactWorker=['recovery','demolition'].includes(c.gameType)&&(worker?.id===a.id||s.case.carrierId===a.id),
        hulls=knownNavigationHulls(s,a,perception),anchor=order==='move'?instruction.point:c.gameType==='sectors'?s.objectives.find(p=>p.id===squadGoals.get(s)?.get(a.squadId)?.id):c.gameType==='survival'?s.objectives[0]:null,
        navigation={profile:order==='advance'&&!exactWorker&&!withdrawing?scenarioRouteProfile(s,a):null,anchor:anchor||missionGoal,
          hazards:perception.hazards,vehicles:hulls,exact:exactWorker,crowded:friends.some(b=>b.id!==a.id&&standing(b)&&b.vehicleId==null&&distance(a,b)<38&&(b.x-a.x)*(missionGoal.x-a.x)+(b.y-a.y)*(missionGoal.y-a.y)>0)};
      retainScenarioMission(s,a,missionGoal,{...navigation,arrival:23});
      const decision=planScenarioTactics({time:s.time,dt,seed:s.seed,world:s.world,actor:a,goal,casualty:urgentWithdrawal?null:casualty,
        friends,squadmates:friends.filter(b=>b.squadId===a.squadId),perception,vehicles:s.vehicles.filter(v=>v.faction===a.faction),smokes:s.smokes.filter(smoke=>smoke.faction===a.faction||personalSight(s,a,smoke)),
        order,commanded:instruction.scope==='main'&&(!instruction.automatic||mainLeader(s,a.faction)?.human),objectiveMode:c.gameType,urgentWithdrawal,forbidden:demolitionTarget?[demolitionTarget]:[],dangerAt:p=>scenarioDangerAt(s,a,p)});
      a.tactic=decision.tactic;input={...cleanInput(),interact:decision.interact,reload:decision.reload,drag:decision.drag===true};
      if(decision.drag&&casualty)beginCasualtyDrag(a,casualty,{clear:(p,q)=>los(s,p,q)});else if(a.draggingId!=null)stopCasualtyDrag(a,actors(s));
      if(decision.moveTarget&&s.time>=a.moveReadyAt){const missionLeg=!casualty&&!urgentWithdrawal&&distance(decision.moveTarget,missionGoal)<8;
        navigate(s,a,decision.moveTarget,dt,decision.arrival,{...navigation,channel:missionLeg?'mission':'tactical',profile:missionLeg?navigation.profile:null,exact:missionLeg?exactWorker:true});}
      else a.moving=false;
      const target=decision.target;
      if(target){a.angle=Math.atan2(target.y-a.y,target.x-a.x);input.aimX=target.x;input.aimY=target.y;
        input.fire=decision.fire&&!a.moving&&scenarioContactVisible(s,a,target)&&scenarioFriendlyLaneClear(a,target,friends)&&
          scenarioCivilianFireClear(a,target,{time:s.time,seed:s.seed,civilians:s.civilians,canSee:civilian=>personalSight(s,a,civilian)});}
      else if(decision.lookAt)a.angle=Math.atan2(decision.lookAt.y-a.y,decision.lookAt.x-a.x);
      else if(a.moving&&decision.moveTarget)a.angle=Math.atan2(decision.moveTarget.y-a.y,decision.moveTarget.x-a.x);
      if(decision.smokeTarget)throwOrLaunch(s,a,{aimX:decision.smokeTarget.x,aimY:decision.smokeTarget.y,dropSmoke:distance(a,decision.smokeTarget)<1},'smoke');
      const armor=perception.visible.find(contact=>contact.vehicle&&distance(a,contact)<700&&scenarioContactVisible(s,a,contact));
      if(armor&&decision.fire&&!a.moving&&a.rockets>0&&scenarioFriendlyLaneClear(a,armor,friends)&&!friends.some(b=>living(b)&&distance(b,armor)<130))throwOrLaunch(s,a,{aimX:armor.x,aimY:armor.y},'rocket');
    }else{a.observing=canObserve(a)&&input.observe;a.nightVision=canUseNightVision(a)&&input.nightVision;a.scopeZoom=input.scopeZoom||a.scopeZoom;humanDragIntent(s,a,input);move(s,a,input,dt);if(input.aimX!=null&&input.aimY!=null)a.angle=Math.atan2(input.aimY-a.y,input.aimX-a.x);}
    if(input.reload)reload(s,a);if(input.fire)shoot(s,a,input);if(a.human&&a.ammo<=0)reload(s,a);
    for(const type of ['frag','flashbang','smoke','grenade','rocket'])if(input[type])throwOrLaunch(s,a,input,type);
    aid(s,a,input,dt);
    a.interacting=!!input.interact;
  }
}
function updateVehicles(s,inputs,dt){
  updateScenarioVehicles(s,inputs,dt,{
    goal:v=>aiGoal(s,v),
    onTankEvent:(v,event)=>scenarioTankEvent(s,v,event),
    fire:(v,target,shot)=>fireScenarioVehicle(s,v,target,shot),
    ram:(v,pose)=>{const changed=ramVehicleWall(s,v,pose);if(changed){rebuildNavigationGrid(s);sound(s,'explosion',v,{weapon:'tank-cannon',radius:55});effect(s,'impact',v,.4,{material:'masonry'});}return changed;},
    sound:(type,v,extra)=>sound(s,type,v,extra),radio:(faction,text)=>radio(s,faction,text),
  });
  for(const v of s.vehicles)if(v.operation?.extinguishRemaining>0){
    v.operation.extinguishRemaining=Math.max(0,v.operation.extinguishRemaining-dt);
    if(!v.operation.extinguishRemaining&&!v.wreck&&v.tankDamage?.fire==='burning'){
      repairTankComponent(s,v,'fire');radio(s,v.faction,`${v.name}: fire suppressed. Inspect the engine and ammunition before restarting.`);
    }
  }
  syncVehicleCrew(s);
}
function completed(s,winner,reason){if(s.status!=='playing')return;s.winner=winner;s.status=winner===null?'draw':'won';s.endReason=reason;for(const faction of SCENARIO_TEAMS)radio(s,faction,reason);}
function updateObjectives(s,inputs,dt){
  const c=s.scenarioConfig,mode=c.gameType;
  const usable=team=>s.squad.filter(a=>a.faction===team&&a.active!==false);
  const wiped=SCENARIO_TEAMS.filter(faction=>{const roster=usable(faction),casualties=roster.filter(canRecoverCasualty),aid=friendlies(s,faction).filter(a=>standing(a)&&a.medkits>0);
    const recoverable=s.teams[faction].revives>0&&casualties.some(casualty=>aid.some(helper=>distance(helper,casualty)/Math.max(1,movementSpeed(helper))+roleProfile(helper).reviveDuration<bleedRemaining(casualty))||s.pendingSupport.some(item=>item.kind==='reinforcement'&&item.faction===faction&&item.at-s.time+distance(s.spawns[faction][0],casualty)/100+4<bleedRemaining(casualty)));
    return s.time>2&&roster.length&&roster.every(a=>!standing(a))&&!roster.some(a=>a.respawnAt!=null)&&!recoverable;});
  if(wiped.length){completed(s,wiped.length===2?null:opponent(wiped[0]),wiped.length===2?'Both teams were eliminated in the same step.':`${wiped[0]==='blue'?'Blue':'Red'} has no standing soldier or reserve arrival.`);return;}
  if(mode==='sectors')for(const p of s.objectives){const counts=Object.fromEntries(SCENARIO_TEAMS.map(team=>[team,fighters(s).filter(a=>standing(a)&&a.vehicleId==null&&a.faction===team&&distance(a,p)<p.radius).length]));
    if(counts.blue&&!counts.red){p.capture=clamp(p.capture+dt/8,-1,1);if(p.capture>=1)p.owner='blue';}
    else if(counts.red&&!counts.blue){p.capture=clamp(p.capture-dt/8,-1,1);if(p.capture<=-1)p.owner='red';}
    if(p.owner&&!counts[opponent(p.owner)])s.teams[p.owner].score+=dt;
    for(const team of SCENARIO_TEAMS)if(s.teams[team].score>=c.scoreLimit)completed(s,team,`${team==='blue'?'Blue':'Red'} reached ${c.scoreLimit} sector points.`);
  }
  if(mode==='recovery'){
    const box=s.case,carrier=s.squad.find(a=>a.id===box.carrierId&&standing(a));
    if(box.carrierId&&!carrier){box.carrierId=null;box.extraction=0;}
    if(carrier){box.x=carrier.x;box.y=carrier.y;const near=distance(carrier,s.spawns[carrier.faction][0])<130,working=!carrier.human||inputs[carrier.id]?.interact;
      box.extraction=near&&working&&carrier.vehicleId==null?box.extraction+dt:0;if(box.extraction>=4){s.teams[carrier.faction].score++;completed(s,carrier.faction,`${carrier.faction==='blue'?'Blue':'Red'} extracted the case.`);}}
    else {const workers=s.squad.filter(a=>standing(a)&&a.vehicleId==null&&distance(a,box)<62&&los(s,a,box)&&(!a.human||inputs[a.id]?.interact));
      const side=new Set(workers.map(a=>a.faction));if(workers.length&&side.size===1){box.progress+=dt;if(box.progress>=2){box.carrierId=workers[0].id;box.progress=0;}}else box.progress=0;}
  }
  if(mode==='survival'){
    const p=s.objectives[0],blue=fighters(s).some(a=>standing(a)&&a.faction==='blue'&&distance(a,p)<p.radius),red=fighters(s).some(a=>standing(a)&&a.faction==='red'&&distance(a,p)<p.radius);
    p.progress=red&&!blue?p.progress+dt:Math.max(0,p.progress-dt*.3);if(p.progress>=20)completed(s,'red','Red overran the defense sector.');
    if(s.time>=(c.timeLimit||300))completed(s,'blue','Blue held the position through the survival clock.');
  }
  if(mode==='demolition'){
    const d=s.demolition,structure=s.world.buildings.find(b=>b.id===d.buildingId);
    if(structure?.collapsed)completed(s,'blue','The marked structure has collapsed.');
    const working=team=>s.squad.filter(a=>standing(a)&&a.faction===team&&a.vehicleId==null&&distance(a,d)<75&&(!a.human||inputs[a.id]?.interact));
    if(!d.planted){if(working('blue').length)d.progress+=dt;else d.progress=Math.max(0,d.progress-dt*.5);if(d.progress>=6){d.planted=true;d.detonateAt=s.time+25;radio(s,null,'Demolition charge armed. Twenty-five seconds.');}}
    else if(!d.detonated){d.defuse=working('red').length?d.defuse+dt:0;if(d.defuse>=6){d.planted=false;d.progress=0;d.defuse=0;d.detonateAt=null;radio(s,null,'Demolition charge defused.');}
      else if(s.time>=d.detonateAt&&!d.detonated){d.detonated=true;const result=armBuildingDemolition(s.world,s.destruction,d.buildingId,{time:s.time,sourceTeam:'blue'});if(result.changed)rebuildNavigationGrid(s);blast(s,d,{radius:180,damage:280,weapon:'demolition',faction:'blue'});radio(s,null,'Demolition charge detonated. The marked structure is collapsing.');}}
  }
  if(c.timeLimit>0&&s.time>=c.timeLimit&&s.status==='playing'){
    if(['survival','demolition'].includes(mode))completed(s,mode==='survival'?'blue':'red',mode==='survival'?'Blue held through the time limit.':'Red protected the demolition objective.');
    else if(mode==='sectors'){const diff=s.teams.blue.score-s.teams.red.score;completed(s,diff===0?null:diff>0?'blue':'red',diff===0?'Time limit: sector score tied.':'Time limit: the higher sector score wins.');}
    else completed(s,null,'Time limit reached without a completed objective.');
  }
  for(const team of SCENARIO_TEAMS)s.teams[team].stats.elapsed=s.time;
}
function updateSupport(s,dt){
  for(const item of s.pendingSupport){if(item.at>s.time||item.done)continue;item.done=true;
    if(item.kind==='artillery'||item.kind==='airstrike')blast(s,item.point,{radius:item.kind==='airstrike'?150:115,damage:item.kind==='airstrike'?200:150,weapon:item.kind,faction:item.faction,owner:item.owner});
    if(item.kind==='smoke'){s.smokes.push({id:++s.nextId,...item.point,radius:170,ttl:22,faction:item.faction});sound(s,'smoke',{...item.point,faction:item.faction},{weapon:'smoke'});}
    if(item.kind==='supply'){s.world.props.push({type:'supply',...item.point,w:24,h:24,id:++s.nextId,faction:item.faction,charges:8});radio(s,item.faction,'Supply drop landed. Hold Assist beside the crate.');}
    if(item.kind==='reinforcement'){const groupId=++s.nextSquadId,index=1+Math.max(0,...friendlies(s,item.faction).map(a=>a.squadIndex||0));
      for(let i=0;i<3;i++){const p=safePoint(s,{x:s.spawns[item.faction][i].x,y:s.spawns[item.faction][i].y+80});s.allies.push(actor(s,item.faction,s.allies.length,p,['rifleman','support','medic'][i],true,{squadId:`${item.faction}:reserve:${groupId}`,squadIndex:index,squadSlot:i}));}radio(s,item.faction,'Reserve fireteam entered from your deployment zone.');}
  }s.pendingSupport=s.pendingSupport.filter(p=>!p.done).slice(-32);
  for(const p of s.world.props.filter(p=>p.type==='supply'&&p.charges>0))for(const a of friendlies(s,p.faction)){if(p.charges>0&&standing(a)&&a.interacting&&distance(a,p)<65&&a.resuppliedAt!==p.id){a.reserve=Math.min(roleProfile(a).reserve,a.reserve+60);a.medkits=Math.min(roleProfile(a).medkits,a.medkits+1);a.resuppliedAt=p.id;p.charges--;}}
  if(s.scenarioConfig.dynamicEvents&&s.time>=s.nextEventAt){s.nextEventAt=s.time+45+random(s)*25;
    const autonomous=SCENARIO_TEAMS.filter(faction=>!s.squad.some(a=>a.faction===faction&&a.human)&&s.squad.some(a=>a.faction===faction&&standing(a)));
    if(autonomous.length){const faction=choose(s,autonomous),team=s.teams[faction],caller=s.squad.find(a=>a.faction===faction&&standing(a));
      const target=s.squad.filter(eye=>eye.faction===faction&&standing(eye)).flatMap(eye=>scenarioPerception(s,eye).visible).find(contact=>!friendlies(s,faction).some(ally=>living(ally)&&distance(ally,contact)<165)&&!s.civilians.some(civilian=>civilian.alive&&distance(civilian,contact)<165));
      let requested=false;
      if(target&&s.scenarioConfig.artillery&&team.artillery>0)requested=scenarioCommand(s,caller.id,{type:'callin',kind:'artillery',point:target}).ok;
      else if(target&&s.scenarioConfig.airSupport&&team.airstrikes>0)requested=scenarioCommand(s,caller.id,{type:'callin',kind:'airstrike',point:target}).ok;
      if(!requested&&s.scenarioConfig.reinforcements&&team.reinforcements>0&&s.allies.filter(a=>a.faction===faction&&a.alive).length<12)requested=scenarioCommand(s,caller.id,{type:'callin',kind:'reinforcement',point:s.spawns[faction][0]}).ok;
      if(!requested&&team.supply>0&&friendlies(s,faction).some(a=>standing(a)&&a.reserve<30))scenarioCommand(s,caller.id,{type:'callin',kind:'supply',point:caller});
    }}
}
function updateCivilians(s,dt){for(const a of s.civilians){if(!a.alive)continue;if(updateScenarioCivilianControl(s,a,dt,move))continue;if(a.downed){a.moving=false;continue;}const threat=fighters(s).find(b=>standing(b)&&b.cooldown>0&&distance(a,b)<240);if(threat)a.panicked=5;else a.panicked=Math.max(0,(a.panicked||0)-dt);
  if(a.panicked>0&&a.shelter){navigate(s,a,a.shelter,dt,26,{channel:'civilian',vehicles:s.vehicles.filter(v=>distance(a,v)<600&&personalSight(s,a,v))});a.angle=Math.atan2(a.shelter.y-a.y,a.shelter.x-a.x);}else a.moving=false;}}

export function stepScenario(s,inputsByActorId={},dt=1/60){
  if(!s?.scenario||s.status!=='playing')return s;dt=clamp(finite(dt),0,.05);if(!dt)return s;
  s.time+=dt;s.stats.elapsed=s.time;s.interactionPrompts={};
  for(const a of s.civilians)if(advanceCasualtyBleeding(a,dt,CASUALTY_RULES.civilianBleedDuration))kill(s,a,null);
  syncVehicleCrew(s);updateCrewRegroup(s);
  updateTankCrewSafety(s,{radio:(state,speaker,text)=>radio(state,null,text)});
  beginScenarioNavigation(s);updateScenarioPerception(s,dt);updateFighters(s,inputsByActorId,dt);updateVehicles(s,inputsByActorId,dt);updateProjectiles(s,dt);updateSupport(s,dt);updateCivilians(s,dt);
  if(s.scenarioConfig.vehicles)updateVehicleLogistics(s,dt);updateVehicleRecon(s,dt);
  for(const v of s.vehicles)if(v.repairWorkedAt!==s.time){v.repairProgress=0;v.repairActorId=null;}
  const environmental=advanceEnvironmentDamage(s.world,s.destruction,s.time,actors(s));
  if(environmental.changed){rebuildNavigationGrid(s);for(const a of fighters(s)){a.path=[];a.pathTimer=0;}}
  for(const a of environmental.killed||[]){const collapse=(environmental.collapsed||[]).find(item=>contains(item,a)),source=fighters(s).find(b=>b.id===a.deathSourceId)||s.vehicles.find(v=>v.id===a.deathSourceId)||{id:a.deathSourceId,faction:collapse?.sourceTeam};kill(s,a,source,true);}
  for(const collapse of environmental.collapsed||[]){effect(s,'explosion',{x:collapse.x+collapse.w/2,y:collapse.y+collapse.h/2},1.4,{weapon:'collapse',radius:Math.max(collapse.w,collapse.h)/2});sound(s,'explosion',{x:collapse.x+collapse.w/2,y:collapse.y+collapse.h/2},{weapon:'collapse'});}
  updateObjectives(s,inputsByActorId,dt);
  if(s.scenarioConfig.gameType==='recovery')for(const faction of SCENARIO_TEAMS)publicCaseKnowledge(s,faction);
  for(const e of s.effects)e.ttl-=dt;s.effects=s.effects.filter(e=>e.ttl>0).slice(-180);
  for(const smoke of s.smokes)smoke.ttl-=dt;s.smokes=s.smokes.filter(p=>p.ttl>0).slice(-20);
  s.pings=s.pings.filter(p=>p.expiresAt>s.time);s.soundEvents=s.soundEvents.filter(event=>s.time-finite(event.time,event.sourceTime)<=3);return s;
}

export function getScenarioInteraction(s,actorId){
  if(!s?.teams)return s?.scenarioInteraction||null;
  const a=s.squad.find(a=>a.id===actorId);if(!standing(a)||a.vehicleId!=null)return null;
  const casualty=nearbyCasualty(s,a);
  if(casualty)return{label:`${casualty.injury?.stabilized?'Move':casualty.injury?.amputated?'Stabilize':'Revive'} ${casualty.name}`,detail:'Hold Assist to treat · hold + move to drag',progress:casualty.reviveProgress||0,available:true,target:casualty,x:casualty.x,y:casualty.y,radius:65};
  if(s.scenarioConfig.gameType==='recovery'){const item=s.case,home=s.spawns[a.faction][0],carrying=item.carrierId===a.id,target=carrying?home:item;
    if(distance(a,target)<(carrying?130:62)&&(carrying||!item.carrierId&&personalSight(s,a,item)))return{label:carrying?'Extract case':'Recover case',detail:'Hold Assist',progress:(carrying?item.extraction/4:item.progress/2),available:true,target,x:target.x,y:target.y,radius:carrying?130:62};}
  if(s.scenarioConfig.gameType==='demolition'&&distance(a,s.demolition)<75){const d=s.demolition,defuse=a.faction==='red';return{label:defuse?'Defuse charge':'Plant charge',detail:'Hold Assist',progress:(defuse?d.defuse:d.progress)/6,available:!d.detonated&&(defuse?d.planted:!d.planted),target:d,x:d.x,y:d.y,radius:75};}
  const repair=s.vehicles.find(v=>v.faction===a.faction&&!v.wreck&&(v.disabled||tankRepairPlan(v))&&distance(a,v)<112);
  if(repair){const plan=tankRepairPlan(repair),outOfParts=repair.operation&&plan?.component!=='fire'&&repair.operation.repairParts<=0;
    return{label:plan?.label||'Repair vehicle',detail:outOfParts?'No field parts · return to your service bay':`Hold Assist · ${plan?.component==='fire'?'no spare part needed':`${repair.operation?.repairParts??'—'} field parts`}`,progress:(repair.repairProgress||0)/(plan?.duration||6),available:!repair.moving&&!outOfParts&&los(s,a,repair),target:repair,x:repair.x,y:repair.y,radius:112};}
  const supply=s.world.props.find(p=>p.type==='supply'&&p.faction===a.faction&&p.charges>0&&distance(a,p)<65);
  return supply?{label:'Collect supplies',detail:'Hold Assist',progress:0,available:true,target:supply,x:supply.x,y:supply.y,radius:65}:null;
}
export function scenarioCommand(s,actorId,command={}){
  const a=s.squad.find(a=>a.id===actorId);if(s.status!=='playing'||!standing(a))return{ok:false,reason:'A standing soldier is required.'};
  const team=s.teams[a.faction],type=command.type,point=command.point;
  if(['tactical_ping','callin'].includes(type)&&!validPoint(s,point))return{ok:false,reason:'Choose a point inside the map.'};
  if(type==='order'){
    if(!['move','follow','hold','assist','advance','ready','wait','help'].includes(command.order))return{ok:false,reason:'Unknown order.'};
    if(!a.commander){
      if(!['ready','wait','help'].includes(command.order))return{ok:false,reason:'The squad leader gives movement orders.'};
      const humanLeader=!!mainLeader(s,a.faction)?.human;
      if(command.order==='wait'&&!humanLeader){team.waitUntil=s.time+12;refreshMainOrder(s,a.faction);}
      if(command.order==='ready'&&!humanLeader){team.waitUntil=0;refreshMainOrder(s,a.faction);}
      const reason=command.order==='wait'?(humanLeader?'Hold request sent to your squad leader.':'Squad holding for 12 seconds.'):
        command.order==='ready'?(humanLeader?'Ready reported to your squad leader.':'Squad ready to continue.'):'Medical help requested.';
      radio(s,a.faction,`${a.name}: ${reason}`);return{ok:true,reason};
    }
    const order={ready:'follow',wait:'hold',help:'assist'}[command.order]||command.order;
    if(order==='move'&&!validPoint(s,point))return{ok:false,reason:'Choose a destination inside the map.'};
    const label={move:'Move to the marked position',follow:'Regroup on the squad leader',hold:'Hold your positions',assist:'Help the wounded',advance:'Advance on the objective'}[order];
    team.waitUntil=0;team.order={type:order,point:point?{x:point.x,y:point.y}:null,label,scope:'main',automatic:false};
    refreshMainOrder(s,a.faction);return{ok:true,reason:label};
  }
  if(type==='tactical_ping'){if(s.time-(a.lastPingAt??-10)<.6)return{ok:false,reason:'Wait before placing another ping.'};a.lastPingAt=s.time;s.pings.push({id:++s.nextId,actorId:a.id,faction:a.faction,x:point.x,y:point.y,createdAt:s.time,expiresAt:s.time+8});return{ok:true};}
  if(type==='armor_order'){
    if(!['hold','advance'].includes(command.order))return{ok:false,reason:'Choose hold or advance.'};
    if(!a.commander&&!['gunner','spotter'].includes(a.vehicleSeat))return{ok:false,reason:'The squad leader or mounted gunner/spotter directs AI drivers.'};
    let count=0;
    for(const v of s.vehicles.filter(v=>v.faction===a.faction&&(a.commander||v.id===a.vehicleId))){
      const driver=fighters(s).find(person=>person.id===v.crew.driver);
      if(driver?.human||(s.reservedHumanIds||[]).includes(driver?.id))continue;
      v.holdPosition=command.order==='hold';count++;
    }return{ok:count>0,reason:count?'AI armor order updated.':'The human driver controls this vehicle.'};
  }
  if(type==='vehicle_action'){
    const v=s.vehicles.find(v=>v.id===(command.vehicleId??a.vehicleId));
    if(command.action==='service')return requestVehicleService(s,v,a);
    if(command.action==='extinguish'){
      if(!v||v.faction!==a.faction||a.vehicleId!==v.id||v.crew?.[a.vehicleSeat]!==a.id)return{ok:false,reason:'Operate the extinguisher from a station in your vehicle.'};
      if(v.wreck||v.tankDamage?.fire!=='burning')return{ok:false,reason:'There is no recoverable fire aboard.'};
      if(v.operation.extinguishRemaining>0)return{ok:false,reason:'Fire suppression is already in progress.'};
      if(!(v.operation.extinguisherCharges>0))return{ok:false,reason:'Extinguisher empty. Dismount and hold Assist beside the hull to fight the fire.'};
      v.operation.extinguisherCharges--;v.operation.extinguishRemaining=2.5;v.engineRunning=false;v.operation.engineStartRemaining=0;
      sound(s,'smoke',v,{weapon:'smoke'});return{ok:true,reason:'Fire suppression started. Keep clear if the ammunition begins cooking off.'};
    }
    const result=transitionVehicleCrew(s,actorId,command);
    if(result.ok){
      stopCasualtyDrag(a,actors(s));syncVehicleCrew(s);
      if(['board','seat'].includes(command.action)){
        const hull=s.vehicles.find(item=>item.id===result.vehicleId);
        if(hull&&a.vehicleSeat==='gunner'&&hull.crew.driver!=null)hull.holdPosition=false;
      }
    }
    return result;
  }
  if(type==='field_support')return scenarioCommand(s,actorId,{type:'callin',kind:'reinforcement',point});
  if(type==='callin'){
    if(s.time<team.callinReady)return{ok:false,reason:`Support radio ready in ${Math.ceil(team.callinReady-s.time)} seconds.`};
    const kind=command.kind,key={artillery:'artillery',airstrike:'airstrikes',reinforcement:'reinforcements',smoke:'smoke',supply:'supply'}[kind];
    if(!key)return{ok:false,reason:'Choose an available support request.'};
    if(kind==='artillery'&&!s.scenarioConfig.artillery||kind==='airstrike'&&!s.scenarioConfig.airSupport||kind==='reinforcement'&&!s.scenarioConfig.reinforcements)return{ok:false,reason:'That support type is disabled for this operation.'};
    if(team[key]<=0)return{ok:false,reason:'No support commitments remain.'};
    if(kind==='reinforcement'&&s.allies.filter(b=>b.alive&&b.faction===a.faction).length>=15)return{ok:false,reason:'All reserve fireteam positions are occupied.'};
    if(['artillery','airstrike'].includes(kind)&&!canSee(s,a.faction,point))return{ok:false,reason:'Your team must observe the strike location.'};
    team[key]--;team.callinReady=s.time+12;const rounds=kind==='artillery'?3:1;
    for(let i=0;i<rounds;i++)s.pendingSupport.push({kind,faction:a.faction,owner:a.id,at:s.time+(kind==='reinforcement'?8:kind==='supply'?6:4)+i*.65,
      point:{x:clamp(point.x+(i?(random(s)*2-1)*55:0),0,s.world.width),y:clamp(point.y+(i?(random(s)*2-1)*55:0),0,s.world.height)}});
    radio(s,a.faction,`${kind==='airstrike'?'Air strike':kind[0].toUpperCase()+kind.slice(1)} accepted. Keep the area clear.`);return{ok:true,reason:'Support request accepted.'};
  }
  return{ok:false,reason:'That command is unavailable in Random Operations.'};
}

const publicActor=(a,team,s=null)=>{
  const out={};for(const key of ['id','name','role','kind','slot','slotId','commander','independent','x','y','angle','hp','maxHp','alive','active','downed','radius','ammo','magSize','reserve','smokes','medkits','grenades','rockets','frags','flashbangs','cooldown','reloadTimer','suppression','grenadeCooldown','rocketCooldown','handThrowCooldown','observing','scopeZoom','scopeStability','nightVision','reviveProgress','bleed','bleedDuration','draggingId','draggedById','sidearmAmmo','sidearmCooldown','visible','human','moving','vehicleId','vehicleSeat','vehicleReadyAt','flashStartedAt','flashStrength','flashUntil','deathTime'])if(a[key]!==undefined)out[key]=a[key];
  if(a.injury)out.injury={...a.injury};
  if((team==='squad'||team==='allied')&&SCENARIO_TACTICS.includes(a.tactic))out.tactic=a.tactic;
  if(s&&(team==='squad'||team==='allied')&&!a.human&&a.vehicleId==null)out.routeApproach=scenarioRouteProfile(s,a).strategy;
  // Team is relative to the recipient. Keep cosmetic identity anchored to
  // the same real person so a faction projection or death cannot reroll it.
  out.appearanceKey=personAppearanceKey(a);
  out.team=team;out.visible=true;return out;
};
function objectiveView(s,faction){
  const c=s.scenarioConfig,mode=c.gameType;let p=s.objectives[0],detail='',progress=0,title='Eliminate the opposing squad',kind='hold';
  if(mode==='sectors'){p=s.objectives.find(p=>p.owner!==faction)||p;title='Secure the sectors';detail=`Blue ${Math.floor(s.teams.blue.score)} · Red ${Math.floor(s.teams.red.score)} / ${c.scoreLimit}`;progress=s.teams[faction].score/c.scoreLimit;}
  if(mode==='recovery'){const carrier=s.squad.find(a=>a.id===s.case.carrierId&&a.faction===faction),known=publicCaseKnowledge(s,faction);p=carrier?s.spawns[faction][0]:known;
    title=carrier?'Bring the case home':'Recover the central case';detail=known.lastKnown?'Last confirmed case position · search the area':known.carried?`${known.carrierTeam==='blue'?'Blue':'Red'} carries the case`:'Hold Assist near the case';progress=carrier?s.case.extraction/4:known.lastKnown?0:s.case.progress/2;kind='interact';}
  if(mode==='survival'){title=faction==='blue'?'Hold the defense sector':'Overrun the defense sector';detail=`${Math.max(0,Math.ceil((c.timeLimit||300)-s.time))} seconds remaining`;progress=s.objectives[0].progress/20;}
  if(mode==='demolition'){p=s.demolition;title=faction==='blue'?'Destroy the marked structure':'Protect the marked structure';detail=p.detonated?'Charge detonated · structure collapsing':p.planted?`Charge armed · ${Math.max(0,Math.ceil(p.detonateAt-s.time))} seconds`:'Heavy ordnance or a planted charge';progress=(faction==='blue'?p.progress:p.defuse)/6;kind='interact';}
  return{id:'random-objective',x:p.x,y:p.y,radius:p.radius||100,title,description:scenarioGoal(mode,faction),detail,kind,progress:clamp(progress,0,1),interaction:kind==='interact',interactionLabel:'Hold Assist'};
}
/** A complete team projection, including events. Hidden opposing actors and
 * controller routes/targets never enter packets; unseen sounds use coarse cells. */
export function scenarioView(s,faction='blue',actorId=null,{spectator=false}={}){
  faction=SCENARIO_TEAMS.includes(faction)?faction:'blue';const own=s.squad.filter(a=>a.faction===faction),selected=own.find(a=>a.id===actorId)||own.find(standing)||own[0];
  const vehicle=selected?.vehicleId==null?null:s.vehicles.find(v=>v.id===selected.vehicleId);
  const personalVehicleSight=!spectator&&!!vehicle?.operation&&vehicle.operation.difficulty!=='basic';
  const visible=p=>spectator||(personalVehicleSight?personalSight(s,selected,p):canSee(s,faction,p)),ownedIds=new Set(own.map(a=>a.id)),known=new Set(ownedIds);
  const enemies=fighters(s).filter(a=>a.faction!==faction&&a.active!==false&&visible(a));for(const a of enemies)known.add(a.id);
  const allies=s.allies.filter(a=>a.faction===faction&&a.active!==false&&visible(a));for(const a of allies)known.add(a.id);
  const mapTeam=team=>team===faction?'squad':'enemy';
  const destruction=clone(s.destruction);for(const record of destruction.structural?.buildings||[]){if(!known.has(record.sourceId))delete record.sourceId;delete record.sourceTeam;}
  const eventView=e=>{const out={...e};if(e.injury)out.injury={...e.injury};out.team=e.faction?mapTeam(e.faction):e.team;delete out.faction;for(const key of ['owner','actorId','sourceActorId','sourceId','victimId'])if(out[key]!=null&&!known.has(out[key]))delete out[key];delete out.targetId;delete out.nearPassIds;return out;};
  const view={scenario:true,personalVehicleSight,scenarioConfig:{...clone(s.scenarioConfig),team:faction},seed:s.seed,time:s.time,status:s.status==='playing'?'playing':s.winner===null?'draw':s.winner===faction?'won':'lost',endReason:s.endReason,winner:s.winner,
    world:s.world,grid:s.grid,gridCols:s.gridCols,gridRows:s.gridRows,missionIndex:s.missionIndex,mission:s.mission,difficulty:'standard',role:selected?.commander?'leader':'member',playerId:selected?.id,
    squad:own.map(a=>publicActor(a,'squad',s)),allies:allies.map(a=>publicActor(a,'allied',s)),enemies:enemies.map(a=>publicActor(a,'enemy')),civilians:s.civilians.filter(visible).map(a=>publicActor(a,'civilian')),survivors:[],
    vehicles:s.vehicles.filter(v=>v.faction===faction||visible(v)).map(v=>({...publicVehicleView(v),team:v.faction===faction?'ally':'enemy',visible:true})),
    bullets:s.bullets.filter(b=>b.faction===faction||visible(b)).map(b=>eventView(publicProjectileView(b,{owned:b.faction===faction,visible:true,knownSourceIds:known}))),
    grenades:s.grenades.filter(b=>b.faction===faction||visible(b)).map(b=>{const out=eventView(b);if(b.faction!==faction){delete out.startX;delete out.startY;delete out.targetX;delete out.targetY;delete out.owner;}return out;}),effects:s.effects.filter(visible).map(eventView),smokes:s.smokes.filter(visible).map(eventView),
    bodies:s.bodies.filter(visible).map(b=>({...eventView(b),seen:true})),bloodstains:s.bloodstains.filter(visible).map(b=>({...b,seen:true})),
    soundEvents:s.soundEvents.flatMap(e=>{const owned=ownedIds.has(e.actorId)||ownedIds.has(e.sourceActorId),seen=visible(e);
      if(!owned&&!seen&&!(personalVehicleSight?[selected]:own).some(a=>standing(a)&&distance(a,e)<850))return[];
      const out=publicCombatSoundView(e,{owned,visible:seen,knownSourceIds:known,ownedIds});return out?[eventView(out)]:[];}),
    destruction,radio:s.radio.filter(r=>r.faction==null||r.faction===faction).map(({faction,...r})=>({...r})),pings:s.pings.filter(p=>p.faction===faction).map(({faction,...p})=>({...p})),
    objective:objectiveView(s,faction),stageIndex:0,stageCount:1,progress:0,phaseTime:s.time,stages:[],stats:clone(s.teams[faction].stats),order:clone(s.teams[faction].order),leaderOrder:scenarioGoal(s.scenarioConfig.gameType,faction),
    squadRoles:normalizeSquadRoles(s.scenarioConfig.loadouts?.[faction]),humanIds:s.humanIds.filter(id=>own.some(a=>a.id===id)),coop:true,
    interactionPrompt:s.interactionPrompts?.[selected?.id]||'',interactionPrompts:Object.fromEntries(own.map(a=>[a.id,s.interactionPrompts?.[a.id]||''])),
    scenarioState:{team:faction,vehicleRecon:publicVehicleRecon(s,faction,personalVehicleSight?selected:null),vehicleLogistics:publicVehicleLogistics(s,faction),deployments:{blue:{...s.spawns.blue[0]},red:{...s.spawns.red[0]}},extraction:{...s.spawns[faction][0]},
      recoveryCase:s.scenarioConfig.gameType==='recovery'?publicCaseKnowledge(s,faction):null,scores:{blue:Math.floor(s.teams.blue.score),red:Math.floor(s.teams.red.score)},timeLimit:s.scenarioConfig.timeLimit,
      tickets:s.teams[faction].tickets,revives:s.teams[faction].revives,support:{artillery:s.teams[faction].artillery,airstrike:s.teams[faction].airstrikes,reinforcement:s.teams[faction].reinforcements,supply:s.teams[faction].supply,smoke:s.teams[faction].smoke,readyAt:s.teams[faction].callinReady},
      sectors:s.scenarioConfig.gameType==='sectors'?s.objectives.map(p=>({id:p.id,x:p.x,y:p.y,radius:p.radius,owner:p.owner,capture:p.capture})):[],
      pendingSupport:s.pendingSupport.filter(p=>p.faction===faction).map(p=>({kind:p.kind,x:p.point.x,y:p.point.y,at:p.at}))},support:{available:s.scenarioConfig.reinforcements&&s.teams[faction].reinforcements>0,text:'Use the support radio to request a finite reserve team.'}};
  view.scenarioSupport=view.scenarioState.support;const interaction=getScenarioInteraction(s,selected?.id);view.scenarioInteraction=interaction?{label:interaction.label,detail:interaction.detail,progress:interaction.progress,available:interaction.available,x:interaction.x,y:interaction.y,radius:interaction.radius}:null;
  view.progress=view.objective.progress;return view;
}
