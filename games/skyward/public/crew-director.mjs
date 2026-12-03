import { getCrewSeat } from './crew-aircraft.mjs';
import { CREW_DIFFICULTIES, normalizeCrewOptions } from './crew-config.mjs';
import { terrainHeight } from './terrain.mjs';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,f=0)=>Number.isFinite(v)?v:f;
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const alive=t=>t&&t.health>0&&t.alive!==false&&!t.escaped;
const copy=value=>JSON.parse(JSON.stringify(value));
const MAX_CREW_AIR=12,MAX_CREW_GROUND=24;
const clock=seconds=>`${Math.floor(Math.max(0,seconds)/60)}:${String(Math.floor(Math.max(0,seconds))%60).padStart(2,'0')}`;
const difficultyOf=sim=>CREW_DIFFICULTIES[normalizeCrewOptions(sim.mission).crewDifficulty];
const phases=sim=>sim.mission.crewPlan?.stages||[];

// Duty follows playable seats, not the person hosting the room. A solo observer
// is asked to identify contacts, never to operate a vacant bomb or gun station.
export function crewDutyFor(aircraft,seats=[],difficulty='standard'){
  const profile=CREW_DIFFICULTIES[difficulty]||CREW_DIFFICULTIES.standard;
  const roles=new Set(seats.map(value=>typeof value==='string'?getCrewSeat(aircraft,value)?.role:value?.role||getCrewSeat(aircraft,value?.seat)?.role));
  const has=role=>roles.has(role),scaled=n=>Math.max(1,Math.ceil(n*profile.taskFraction));
  let primary,optional=null;
  if(aircraft==='ac130'){
    primary=has('gunner')?{kind:'ground',goal:scaled(11),label:'Ground targets neutralized',requiredTargetPrefixes:['crew-column-'],description:'Clear installations and at least one vehicle in the later moving supply column with your occupied guns.'}
      :has('observer')?{kind:'marks',goal:scaled(5),label:'Mission contacts identified',requiredMarkPrefixes:['crew-column-'],description:'Identify separate hostile installations, including at least one vehicle from the later moving supply column.'}
      :{kind:'patrol',goal:8,label:'Survey gates crossed',description:'Cross four marked orbit gates over the basin and four over the eastern supply road, then extract. Keep the aircraft airborne near the indicated altitude.'};
    if(has('gunner'))optional=has('observer')?{kind:'marks',goal:3,label:'Contacts marked'}:{kind:'flak',goal:2,label:'Flak batteries silenced'};
  }else if(aircraft==='b17'){
    primary=has('bombardier')||has('pilot')?{kind:'ground',goal:scaled(3),label:'Strike installations destroyed',requiredTargetIds:['fortress-diversion'],description:'Bomb the strike installations, including the eastern rail junction assigned during the diversion.'}
      :has('gunner')?{kind:'air',goal:scaled(3),label:'Raiding aircraft destroyed',description:'Defend your firing arc through successive raider attacks.'}
      :{kind:'marks',goal:scaled(4),label:'Mission contacts identified',requiredMarkIds:['fortress-diversion'],description:'Identify hostile aircraft and strike installations, including the eastern rail junction when the diversion order arrives.'};
    if(primary.kind==='ground'&&has('gunner'))optional={kind:'air',goal:2,label:'Raiding aircraft destroyed'};
    else if(primary.kind!=='marks'&&(has('observer')||has('bombardier')))optional={kind:'marks',goal:3,label:'Contacts marked'};
  }else if(aircraft==='c47'){
    const zoneMinimum=scaled(12);
    primary=has('loadmaster')||has('pilot')?{kind:'drops',goal:zoneMinimum*2,zoneMinimum,label:'Troops delivered to both zones',description:`Land at least ${zoneMinimum} troops in Blue and ${zoneMinimum} in Amber. Reserve one stick for each zone.`}
      :{kind:'zones',goal:2,label:'Drop zones identified',description:'Mark Blue during its drop window and Amber during its own drop window, then navigate the return.'};
    if(has('loadmaster')||has('observer')&&primary.kind!=='zones')optional={kind:'zones',goal:2,label:'Drop zones identified'};
  }else{
    primary={kind:'air',goal:scaled(6),label:'Raiders intercepted',description:'Build genuine radar locks and defeat the successive hostile groups. Preserve missiles for the final raid.'};
    if(has('rio'))optional={kind:'marks',goal:3,label:'Contacts identified'};
  }
  return {...primary,primary,optional,dutyLabel:primary.label,dutyText:primary.description};
}

function dutyCount(sim,duty){
  if(!duty)return 0;
  if(duty.kind==='patrol')return sim.crew.sortie.patrolLeg;
  if(duty.kind==='air')return sim.enemies.filter(t=>!t.friendly&&!t.escaped&&t.health<=0).length;
  if(duty.kind==='ground'){
    const destroyed=sim.targets.filter(t=>sim.mission.goal.targetIds?.includes(t.id)&&t.health<=0).map(t=>t.id);
    const required=(duty.requiredTargetIds||[]).every(id=>destroyed.includes(id))&&(duty.requiredTargetPrefixes||[]).every(prefix=>destroyed.some(id=>id.startsWith(prefix)));
    return required?destroyed.length:Math.min(duty.goal-1,destroyed.length);
  }
  if(duty.kind==='flak')return sim.targets.filter(t=>t.type==='flak'&&!t.friendly&&t.health<=0).length;
  const zoneIds=sim.mission.crewPlan?.zoneIds||[];
  if(duty.kind==='zones')return zoneIds.filter(id=>sim.crew.sortie.zoneMarks.includes(id)).length;
  if(duty.kind==='drops')return zoneIds.reduce((total,id)=>total+Math.min(duty.zoneMinimum,sim.paratroopers.filter(t=>!t.pilotId&&t.crewZoneId===id&&t.landed&&t.safe).length),0);
  const marks=sim.crew.markedTargets;
  const required=(duty.requiredMarkIds||[]).every(id=>marks.includes(id))&&(duty.requiredMarkPrefixes||[]).every(prefix=>marks.some(id=>id.startsWith(prefix)));
  // Extra early contacts never replace identification of a later mission target.
  return required?marks.length:Math.min(duty.goal-1,marks.length);
}
function refreshDuties(sim){
  const state=sim.crew.sortie,duty=sim._crewSortieDuty;
  state.taskKind=duty.kind;state.taskCount=dutyCount(sim,duty);state.taskGoal=duty.goal;
  state.taskLabel=duty.label;state.dutyLabel=duty.label;state.dutyText=duty.description;
  state.optionalCount=dutyCount(sim,duty.optional);state.optionalGoal=duty.optional?.goal||0;state.optionalLabel=duty.optional?.label||'';
  state.dropZones=(sim.mission.crewPlan?.zoneIds||[]).map(id=>({id,label:sim.targets.find(t=>t.id===id)?.label||id,
    landed:sim.paratroopers.filter(t=>!t.pilotId&&t.crewZoneId===id&&t.landed&&t.safe).length,
    marked:state.zoneMarks.includes(id)}));
  sim.crew.taskComplete=state.taskCount>=state.taskGoal;
}
function report(sim,text,kind='mission'){sim._event?.(kind,text);}
function spawnWave(sim,definition,stageId){
  if(!definition)return;
  const d=difficultyOf(sim),count=clamp(d.enemyCount<1?Math.floor(definition.count*d.enemyCount):Math.ceil(definition.count*d.enemyCount),1,4),p=sim.player;
  const forward={x:Math.sin(p.heading),z:Math.cos(p.heading)},right={x:Math.cos(p.heading),z:-Math.sin(p.heading)};
  const direction=definition.approach==='front'?1:-1,range=definition.aircraft==='mig21'?4400:1700;
  for(let i=0;i<count&&sim.enemies.length<MAX_CREW_AIR;i++){
    const id=`${sim.mission.id}-${stageId}-air-${i}`;if(sim.enemies.some(t=>t.id===id))continue;
    const x=p.x+forward.x*range*direction+right.x*(i-(count-1)/2)*650;
    const z=p.z+forward.z*range*direction+right.z*(i-(count-1)/2)*650;
    const health=Math.round(definition.health*d.targetHealth);
    sim.enemies.push({id,type:'fighter',aircraft:definition.aircraft,label:`${definition.label} ${i+1}`,x,z,y:Math.max(p.y+80+i*70,terrainHeight(x,z,sim.mission)+400),
      heading:p.heading+(direction===1?Math.PI:0),speed:definition.speed,health,initialHealth:health,alive:true,active:true,pitch:0,roll:0,age:0,
      fireTimer:4+i,missileTimer:22+i*6,fireDamage:definition.damage*d.enemyDamage,fireInterval:definition.fireInterval*d.fireInterval,
      missiles:!!(definition.missileLeader&&i===0&&sim.mission.crewDifficulty!=='rookie'),crewRetireAt:sim.time+definition.life*d.deadline});
    sim.crew.sortie.spawned++;
  }
  sim._chooseTarget?.();
}
function spawnGround(sim,definitions){
  const d=difficultyOf(sim);
  for(const definition of (definitions||[]).slice(0,5)){
    if(sim.targets.length>=MAX_CREW_GROUND||sim.targets.some(t=>t.id===definition.id))continue;
    const health=Math.round(definition.health*d.targetHealth),unit={...copy(definition),health,initialHealth:health,alive:true,active:true,fireTimer:5,
      y:Math.max(0,terrainHeight(definition.x,definition.z,sim.mission))+5};
    if(Number.isFinite(unit.fireDamage))unit.fireDamage*=d.enemyDamage;
    if(Number.isFinite(unit.fireInterval))unit.fireInterval*=d.fireInterval;
    sim.targets.push(unit);sim.crew.sortie.spawned++;
  }
  sim._chooseTarget?.();
}
function updateNavigation(sim){
  const state=sim.crew.sortie,definition=phases(sim)[state.index],p=sim.player;
  if(state.flightMode==='egress'){
    state.distanceToExit=flat(p,state.nav);sim.navigationTarget={...state.nav};return;
  }
  if(state.flightMode==='orbit'){
    const orbit=state.orbit||sim.mission.orbit;state.nav={x:orbit.x,y:orbit.altitude,z:orbit.z,label:'ORBIT · targets to port',radius:1000,kind:'orbit'};
  }else{
    const route=state.route;
    if(route?.length){
      let target=route[state.routeLeg];
      const radius=clamp(finite(sim.crew.ai.turnRadius,Math.max(950,p.speed*7+500))*1.5,1000,3000);
      const previous=state.routeLeg>0?route[state.routeLeg-1]:state.routeOrigin;
      const dx=target.x-previous.x,dz=target.z-previous.z,length=Math.hypot(dx,dz);
      const passed=length>1&&((p.x-target.x)*dx+(p.z-target.z)*dz)>=0&&Math.abs((p.x-target.x)*dz-(p.z-target.z)*dx)/length<=radius;
      if(flat(p,target)<=radius||passed){
        state.routeLeg++;
        if(state.routeLeg>=route.length){state.routeCompleted=true;state.routeLeg=definition?.requireRoute?route.length-1:0;}
        target=route[state.routeLeg];
      }
      state.nav={...target,label:definition?.label||'CREW ROUTE',radius,kind:definition?.routeKind||'route'};
    }
  }
  if(state.taskKind==='patrol'&&state.patrolLeg<sim._crewPatrolGates.length){
    const gate=sim._crewPatrolGates[state.patrolLeg];state.nav={...gate,label:`SURVEY GATE ${state.patrolLeg+1}/8`,kind:'patrol',radius:950};
  }
  sim.navigationTarget=state.nav?{...state.nav}:null;
}
function enterStage(sim,index,{withdrawn=false}={}){
  const state=sim.crew.sortie,definition=phases(sim)[index];if(!definition)return false;
  state.index=index;state.stage=definition.id;state.stageTitle=definition.label;state.stageStartedAt=sim.time;
  state.stageDescription=definition.description;state.routeLeg=0;state.routeCompleted=false;state.routeOrigin={x:sim.player.x,z:sim.player.z};
  state.flightMode=definition.flightMode;state.route=copy(definition.route||sim.mission.crewRoute||[]);
  state.orbit=definition.orbit?copy(definition.orbit):sim.mission.orbit?copy(sim.mission.orbit):null;
  state.withdrawn||=withdrawn;
  if(definition.zoneId){state.zoneId=definition.zoneId;sim.mission.goal.zoneId=definition.zoneId;}
  if(definition.flightMode==='egress'){
    const p=sim.player,center=sim.mission.orbit||{x:0,z:0};
    let bearing=Math.atan2(p.x-center.x,p.z-center.z);if(flat(p,center)<500)bearing=p.heading;
    const distance=sim.mission.crewPlan.exitDistance||7500;
    const x=p.x+Math.sin(bearing)*distance,z=p.z+Math.cos(bearing)*distance;
    state.nav={x,y:Math.max(p.y,terrainHeight(x,z,sim.mission)+600),z,label:'EXTRACTION GATE',radius:1100,kind:'egress'};
    state.egressStartedAt=sim.time;state.egressOrigin={x:p.x,z:p.z};state.distanceToExit=distance;state.route=[];state.orbit=null;
  }else if(sim.worldAuthority!==false){
    spawnWave(sim,definition.enemyWave,definition.id);spawnGround(sim,definition.groundWave);
  }
  report(sim,withdrawn?'Withdrawal requested. Leave the engagement and cross the extraction gate; the completed work will determine the result.':definition.description);
  updateNavigation(sim);return true;
}

export function initializeCrewSortie(sim){
  if(!sim.crew?.profile||!phases(sim).length)return null;
  // The application supplies the final roster immediately after the simulation
  // constructor. Reconfiguring at t=0 changes duties, not waves or world state.
  const selected=normalizeCrewOptions(sim.mission);sim.crew.difficulty=selected.crewDifficulty;sim.crew.pilotStyle=selected.pilotStyle;
  sim._crewSortieDuty=crewDutyFor(sim.mission.aircraft,sim.crew.members,selected.crewDifficulty);
  if(!sim._crewPatrolGates){
    const orbits=[sim.mission.orbit,phases(sim).find(stage=>stage.orbit)?.orbit].filter(Boolean);
    sim._crewPatrolGates=orbits.flatMap(orbit=>[0,Math.PI/2,Math.PI,Math.PI*1.5].map(theta=>({x:orbit.x+Math.sin(theta)*orbit.radius,y:orbit.altitude,z:orbit.z+Math.cos(theta)*orbit.radius}))).slice(0,8);
  }
  if(sim._crewSortieState){sim.crew.sortie=sim._crewSortieState;refreshDuties(sim);return sim.crew.sortie;}
  const state={version:1,index:0,stage:'',stageTitle:'',stageCount:phases(sim).length,stageStartedAt:sim.time,
    stageDescription:'',completedStages:[],stageResults:[],taskKind:'',taskCount:0,taskGoal:0,taskLabel:'',dutyLabel:'',dutyText:'',
    optionalCount:0,optionalGoal:0,optionalLabel:'',patrolLeg:0,routeLeg:0,routeOrigin:{x:sim.player.x,z:sim.player.z},routeCompleted:false,spawned:0,flightMode:'route',nav:null,route:[],orbit:null,
    zoneId:sim.mission.goal.zoneId||null,zoneMarks:[],dropZones:[],egressStartedAt:null,egressOrigin:null,distanceToExit:null,withdrawn:false,
    outcome:null,summary:'',remaining:0,stageProgress:0};
  sim.crew.sortie=state;sim._crewSortieState=state;enterStage(sim,0);refreshDuties(sim);return state;
}

export function requestCrewWithdrawal(sim){
  if(sim.worldAuthority===false||sim.status!=='flying'||!sim.crew?.sortie||sim.crew.sortie.flightMode==='egress')return false;
  enterStage(sim,phases(sim).length-1,{withdrawn:true});updateCrewSortieObjective(sim,0);return true;
}
function moveWorld(sim,dt){
  let retired=false;
  for(const unit of sim.enemies){
    if(alive(unit)&&Number.isFinite(unit.crewRetireAt)&&sim.time>=unit.crewRetireAt){unit.escaped=true;unit.active=false;retired=true;}
  }
  if(retired)sim._chooseTarget?.();
  for(const unit of sim.targets){
    if(!alive(unit)||!unit.crewRoute?.length)continue;
    const index=finite(unit.crewRouteIndex),target=unit.crewRoute[index];if(!target)continue;
    const dx=target.x-unit.x,dz=target.z-unit.z,distance=Math.hypot(dx,dz),step=Math.min(distance,finite(unit.crewSpeed,7)*dt);
    if(distance>.001){unit.x+=dx/distance*step;unit.z+=dz/distance*step;unit.heading=Math.atan2(dx,dz);unit.y=Math.max(0,terrainHeight(unit.x,unit.z,sim.mission))+5;}
    if(distance<=step+.01){unit.crewRouteIndex=index+1;if(unit.crewRouteIndex>=unit.crewRoute.length){unit.escaped=true;unit.active=false;report(sim,`${unit.label} escaped the engagement area.`,'warning');}}
  }
  // Record where a real drop was made. Never change the active zone while a
  // parachute is descending, because the base parachute simulation uses it.
  for(const trooper of sim.paratroopers)if(!trooper.pilotId&&!trooper.crewZoneId)trooper.crewZoneId=sim.mission.goal.zoneId;
  const state=sim.crew.sortie,mark=sim.crew.mark;
  const gate=state.taskKind==='patrol'&&sim._crewPatrolGates[state.patrolLeg];
  if(gate&&sim.player.onGround!==true&&flat(sim.player,gate)<=950&&Math.abs(sim.player.y-gate.y)<=500)state.patrolLeg++;
  if(mark&&mark.targetId===state.zoneId&&mark.at>=state.stageStartedAt&&!state.zoneMarks.includes(mark.targetId))state.zoneMarks.push(mark.targetId);
}
function finish(sim,recovered){
  const state=sim.crew.sortie;if(state.outcome)return;
  const full=state.taskCount>=state.taskGoal;
  const partial=state.taskCount>0;
  state.outcome=recovered?(full?'full':partial?'partial':'failed'):'failed';
  const title=state.outcome==='full'?'Crew mission complete':state.outcome==='partial'?'Crew recovered · partial mission':'Crew mission incomplete';
  const health=Math.max(0,Math.round(sim.player.health/sim.aircraft.health*100));
  const task=`${state.taskLabel}: ${state.taskCount}/${state.taskGoal}`;
  const optional=state.optionalGoal?` · ${state.optionalLabel}: ${state.optionalCount}/${state.optionalGoal}`:'';
  state.summary=`${title} · ${task}${optional} · airframe ${health}% · ${clock(sim.time)}${recovered?'':' · extraction missed'}`;
  if(state.outcome==='full')sim.score+=500+Math.min(state.optionalCount,state.optionalGoal)*75;
  else if(state.outcome==='partial')sim.score+=150;
  sim.progress=recovered?1:sim.progress;sim._finish(state.outcome!=='failed',state.summary);
}

export function updateCrewSortieObjective(sim,dt=0){
  const state=sim.crew?.sortie||initializeCrewSortie(sim);if(!state||sim.worldAuthority===false||sim.status!=='flying')return false;
  dt=clamp(finite(dt),0,.05);moveWorld(sim,dt);refreshDuties(sim);
  const d=difficultyOf(sim);let definition=phases(sim)[state.index];
  if(!definition)return false;
  const age=Math.max(0,sim.time-state.stageStartedAt),deadline=definition.duration*d.deadline;
  updateNavigation(sim);
  if(state.flightMode==='egress'){
    state.remaining=Math.max(0,Math.ceil(deadline-age));state.stageProgress=clamp(1-state.distanceToExit/(sim.mission.crewPlan.exitDistance||7500),0,1);
    sim.phase='egress';sim.objective=`${state.stageTitle} · ${(state.distanceToExit/1000).toFixed(1)} km to extraction`;
    sim.hint=`${sim.crew.pilotStatus}. ${state.taskLabel}: ${state.taskCount}/${state.taskGoal}. Cross the gate to record the result.`;
    sim.progress=.8+.19*state.stageProgress;
    if(age>=definition.minDuration&&state.distanceToExit<=state.nav.radius&&Math.abs(sim.player.y-state.nav.y)<=700&&!sim.player.onGround&&flat(sim.player,state.egressOrigin)>=2500)finish(sim,true);
    else if(age>=deadline)finish(sim,false);
    return true;
  }
  const threshold=Math.ceil(state.taskGoal*(definition.fraction||1));
  const ready=state.taskCount>=threshold&&(!definition.requireRoute||state.routeCompleted);
  const pendingDrop=sim.paratroopers.some(t=>!t.pilotId&&!t.landed&&t.life>0);
  if(!pendingDrop&&((age>=definition.minDuration&&ready)||(age>=deadline)||sim.time>=sim.mission.goal.duration)){
    state.completedStages.push(definition.id);state.stageResults.push({id:definition.id,met:ready});
    if(state.completedStages.length>5)state.completedStages.shift();if(state.stageResults.length>5)state.stageResults.shift();
    const next=sim.time>=sim.mission.goal.duration?phases(sim).length-1:state.index+1;
    enterStage(sim,next);definition=phases(sim)[state.index];
    if(state.flightMode==='egress')return updateCrewSortieObjective(sim,0);
  }
  const currentAge=Math.max(0,sim.time-state.stageStartedAt);
  state.remaining=Math.max(0,Math.ceil(definition.duration*d.deadline-currentAge));state.stageProgress=clamp(currentAge/(definition.duration*d.deadline),0,1);
  sim.phase='crew';sim.progress=Math.min(.79,(state.index+state.stageProgress)/state.stageCount);
  sim.objective=`${state.index+1}/${state.stageCount} · ${state.stageTitle} · ${state.taskCount}/${state.taskGoal} ${state.taskLabel.toLowerCase()}`;
  const zone=state.zoneId&&sim.targets.find(t=>t.id===state.zoneId);
  sim.hint=`${sim.crew.pilotStatus}. ${state.dutyText}${zone?` Active zone: ${zone.label}.`:''} Task window ${clock(state.remaining)}.`;
  return true;
}
