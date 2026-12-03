import { getCrewAircraft, getCrewSeat, getCrewStations, validateCrewInput, validateCrewAction } from './crew-aircraft.mjs';
import { createGunshipCrewState, gunshipStationPose, GUNSHIP_INPUT_TIMEOUT } from './gunship.mjs';
import { terrainHeight, lineOfSight, segmentTerrainTime } from './terrain.mjs';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const angle=v=>((v+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
const alive=t=>t&&t.health>0&&t.alive!==false&&!t.escaped;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export function configureSharedCrew(sim,{players=[],playerId,hostId,pilotMode}={}){
  const profile=getCrewAircraft(sim.mission.crewAircraft||sim.mission.aircraft);if(!profile)return sim;
  const localId=playerId||sim.player.id,authorityId=hostId||localId;
  const mode=pilotMode==='human'?'human':pilotMode==='ai'?'ai':sim.mission.crewPilotMode==='human'?'human':'ai';
  const used=new Set(),identities=new Set(),members=[];
  for(const player of players.slice(0,profile.maxPlayers)){
    const seat=getCrewSeat(profile.id,player.seat);
    if(typeof player.id!=='string'||identities.has(player.id)||!seat||used.has(seat.id)||(mode==='ai'&&seat.id==='pilot'))continue;
    used.add(seat.id);identities.add(player.id);members.push({id:player.id,name:String(player.name||seat.label).slice(0,32),seat:seat.id,role:seat.role,connected:player.connected!==false});
  }
  if(!members.length){const seat=mode==='human'?profile.seats[0]:profile.seats[1];members.push({id:localId,name:'You',seat:seat.id,role:seat.role,connected:true});}
  sim.worldAuthority=localId===authorityId;sim.localCrewId=localId;
  sim.crew={...createGunshipCrewState(profile.id),profile:profile.id,pilotMode:mode,pilotId:members.find(m=>m.seat==='pilot')?.id||null,
    members,seats:{},mark:null,markedTargets:[],marks:0,ai:{leg:0},pilotStatus:mode==='ai'?'AI pilot':'Human pilot',taskComplete:false};
  for(const member of members)sim.crew.seats[member.seat]={seat:member.seat,yaw:0,pitch:0,fire:false,memberId:member.id};
  sim._sharedCrewInputs=new Map();sim._sharedCrewPresses=new Map();
  // Aircraft identity follows the world authority, never the selected seat. A
  // radar operator hosting the room still owns exactly one shared airframe.
  sim.player.id=authorityId;
  return sim;
}

export function syncSharedCrewRoster(sim,players=[]){
  if(!sim.crew?.profile)return;
  for(const member of sim.crew.members){
    const source=players.find(p=>p.id===member.id);member.connected=!!source&&source.connected!==false;
    if(!member.connected)clearSharedCrewInputs(sim,member.id);
  }
}

export function clearSharedCrewInputs(sim,playerId=null){
  if(!sim.crew?.profile)return;
  for(const [id,entry] of sim._sharedCrewInputs||[]){
    if(playerId!==null&&id!==playerId)continue;
    entry.input.fire=false;entry.at=-Infinity;
    const seat=sim.crew.seats[entry.input.seat];if(seat)seat.fire=false;
  }
  if(playerId===null)sim._sharedCrewPresses?.clear();else sim._sharedCrewPresses?.delete(playerId);
  sim.crew.fire=false;
}

export function applySharedCrewInput(sim,input,playerId,{reset=false}={}){
  if(!sim.worldAuthority||sim.status!=='flying'||!sim.crew?.profile)return false;
  const member=sim.crew.members.find(m=>m.id===playerId&&m.connected);if(!member)return false;
  const clean=validateCrewInput(input,sim.crew.profile,member.seat);if(!clean)return false;
  if(reset){clearSharedCrewInputs(sim,playerId);clean.fire=false;}
  const previous=sim._sharedCrewInputs.get(playerId);
  if(clean.fire&&!previous?.input.fire&&!sim._sharedCrewPresses.has(playerId))sim._sharedCrewPresses.set(playerId,{...clean,at:sim.time});
  sim._sharedCrewInputs.set(playerId,{input:clean,at:sim.time});
  Object.assign(sim.crew.seats[clean.seat],clean,{memberId:playerId});
  if(member.role!=='pilot')Object.assign(sim.crew,{seat:clean.seat,yaw:clean.yaw,pitch:clean.pitch,fire:clean.fire,gunnerId:playerId});
  return true;
}

function aimMark(sim,member,input){
  const pose=gunshipStationPose(sim.player,member.seat,input),range=pose.station.range||8500;
  let chosen=null,best=Infinity;
  for(const target of [...sim.enemies,...sim.targets]){
    if(!alive(target)||target.narrative||target.friendly&&target.type!=='dropzone')continue;
    const d=distance(pose.eye,target);if(d>range||d<1)continue;
    const dot=((target.x-pose.eye.x)*pose.direction.x+(target.y-pose.eye.y)*pose.direction.y+(target.z-pose.eye.z)*pose.direction.z)/d;
    if(dot<Math.cos(.09)||!lineOfSight(pose.eye,target,sim.mission,2))continue;
    const score=(1-dot)*100000+d;if(score<best){best=score;chosen=target;}
  }
  let point=chosen;
  if(!point){
    let before=pose.eye;
    for(let d=100;d<=range;d+=100){
      const next={x:pose.eye.x+pose.direction.x*d,y:pose.eye.y+pose.direction.y*d,z:pose.eye.z+pose.direction.z*d};
      const hit=segmentTerrainTime(before,next,sim.mission,2,true);
      if(hit!==null){point={x:before.x+(next.x-before.x)*hit,y:before.y+(next.y-before.y)*hit,z:before.z+(next.z-before.z)*hit};break;}
      before=next;
    }
  }
  if(!point){sim._event('info','No contact under the sight. Aim at an aircraft, ground target, or terrain.');return false;}
  sim.crew.mark={x:point.x,y:point.y,z:point.z,targetId:chosen?.id||null,label:chosen?.label||'Crew observation',by:member.id,seat:member.seat,at:sim.time,expiresAt:sim.time+25};
  if(chosen){
    sim.targetId=chosen.id;sim.player.targetId=chosen.id;sim.lockProgress=0;
    if(!sim.crew.markedTargets.includes(chosen.id)){sim.crew.markedTargets.push(chosen.id);sim.crew.marks++;sim.score+=75;}
  }
  sim._event('mark',`${member.name}: ${sim.crew.mark.label} marked for the crew`);
  return true;
}

export function applySharedCrewAction(sim,action,playerId){
  if(!sim.worldAuthority||sim.status!=='flying'||!sim.crew?.profile)return false;
  const member=sim.crew.members.find(m=>m.id===playerId&&m.connected);if(!member)return false;
  const clean=validateCrewAction(action,sim.crew.profile,member.seat);if(!clean)return false;
  const {name}=clean;
  if(member.role==='pilot'){
    const delegated=name==='payload'?sim.crew.members.some(m=>m.connected&&['bombardier','loadmaster'].includes(m.role))
      :name==='missile'?sim.crew.members.some(m=>m.connected&&m.role==='rio'):false;
    if(delegated){sim._event('info',name==='payload'?'Payload release belongs to the occupied crew station.':'The radar officer controls missile release.');return false;}
  }
  if(name==='mark')return aimMark(sim,member,sim.crew.seats[member.seat]||{});
  if(name==='target'){
    if(clean.targetId){
      const target=[...sim.enemies,...sim.targets].find(t=>t.id===clean.targetId&&alive(t));
      if(!target||target.detected===false||distance(sim.player,target)>12000||!lineOfSight(sim.player,target,sim.mission))return false;
      sim.targetId=target.id;sim.player.targetId=target.id;sim.lockProgress=0;return true;
    }
    sim._chooseTarget(true);return true;
  }
  if(name==='fire'&&member.role==='gunner')return sim._shootCrew(sim.crew.seats[member.seat]);
  if(name==='payload')return sim._payload(sim.player,false);
  if(name==='missile')return sim._launchMissile(sim.player,sim.selectedTarget,false);
  // Calling the existing action machinery preserves inventory, component and
  // pause behavior. This internal flag is scoped to the already-validated call.
  sim._crewActionAuthority=true;
  try{return sim.action(name);}finally{sim._crewActionAuthority=false;}
}

export function sharedCrewPilotInput(sim){
  const crew=sim.crew,p=sim.player;
  const pilot=crew.members.find(m=>m.id===crew.pilotId&&m.connected),entry=pilot&&sim._sharedCrewInputs.get(pilot.id);
  if(crew.pilotMode==='human'&&entry&&sim.time-entry.at<=GUNSHIP_INPUT_TIMEOUT){crew.pilotStatus=`${pilot.name} piloting`;return entry.input;}
  crew.pilotStatus=crew.pilotMode==='ai'?'AI pilot · steady circuit':'AI pilot · holding for pilot';
  const m=sim.mission,a=sim.aircraft;
  let target,altitude=m.start.y;
  if(m.orbit){
    const orbit=m.orbit,theta=Math.atan2(p.x-orbit.x,p.z-orbit.z)+.25;
    target={x:orbit.x+Math.sin(theta)*orbit.radius,z:orbit.z+Math.cos(theta)*orbit.radius};altitude=orbit.altitude;
  }else if(m.aircraft==='f14'&&sim.enemies.some(alive)){
    const enemy=sim.selectedTarget&&sim.enemies.includes(sim.selectedTarget)?sim.selectedTarget:sim.enemies.find(alive);
    target={x:enemy.x+(enemy.vx||0)*1.4,z:enemy.z+(enemy.vz||0)*1.4};altitude=Math.max(1000,enemy.y);
  }else{
    const route=m.crewRoute||[{x:0,z:5000,y:altitude},{x:5000,z:-5000,y:altitude}];
    target=route[crew.ai.leg%route.length];
    if(flat(p,target)<Math.max(600,p.speed*6)){crew.ai.leg=(crew.ai.leg+1)%route.length;target=route[crew.ai.leg];}
    altitude=target.y;
  }
  const ahead={x:p.x+Math.sin(p.heading)*p.speed*5,z:p.z+Math.cos(p.heading)*p.speed*5};
  altitude=Math.max(altitude,terrainHeight(p.x,p.z,m)+350,terrainHeight(ahead.x,ahead.z,m)+350);
  const desiredHeading=Math.atan2(target.x-p.x,target.z-p.z);
  const desiredBank=clamp(angle(desiredHeading-p.heading)*1.6,-.58,.58);
  const climb=clamp((altitude-p.y)*.12,-12,16);
  const desiredPitch=Math.asin(clamp((climb-(p.settlingSpeed||0))/Math.max(30,p.speed),-.32,.32));
  const cruise=m.aircraft==='c47'?81:a.cruise;
  const throttle=clamp(Math.pow(cruise/a.maxSpeed,1/.68)+clamp((cruise-p.speed)*.006,-.12,.18),.35,.95);
  return {roll:clamp((p.roll-desiredBank)*2.2,-.8,.8),pitch:clamp((desiredPitch-p.pitch)*4,-.75,.75),yaw:0,throttle,fire:false};
}

export function advanceSharedCrewWeapons(sim,dt){
  for(const state of Object.values(sim.crew.stations))state.cooldown=Math.max(0,state.cooldown-dt);
  for(const member of sim.crew.members){
    const entry=sim._sharedCrewInputs.get(member.id),press=sim._sharedCrewPresses.get(member.id);sim._sharedCrewPresses.delete(member.id);
    if(!entry||member.role==='pilot')continue;
    if(!member.connected||sim.time-entry.at>GUNSHIP_INPUT_TIMEOUT){entry.input.fire=false;sim.crew.seats[member.seat].fire=false;continue;}
    const freshPress=press&&sim.time-press.at<=GUNSHIP_INPUT_TIMEOUT;
    if(member.role==='gunner'){
      const fired=freshPress&&sim._shootCrew(press);
      if(entry.input.fire&&!fired)sim._shootCrew(entry.input);
    }else if(freshPress){
      const duty=member.role==='bombardier'||member.role==='loadmaster'?'payload':member.role==='rio'?'missile':'mark';
      const accepted=applySharedCrewAction(sim,{name:duty},member.id);
      if(accepted){const state=sim.crew.stations[member.seat];state.shots++;sim.crew.lastShot={id:`crew-duty-${member.seat}-${state.shots}`,seat:member.seat,at:sim.time};}
    }
  }
  sim.crew.fire=Object.values(sim.crew.seats).some(s=>s.fire);
  for(const station of getCrewStations(sim.crew.profile)){
    const state=sim.crew.stations[station.id];
    if(station.kind==='bombardier'){state.ammo=sim.player.bombs;state.cooldown=sim.payloadCooldown;}
    if(station.kind==='loadmaster'){state.ammo=sim.player.troopers;state.cooldown=sim.payloadCooldown;}
    if(station.kind==='rio'){state.ammo=sim.player.missiles;state.cooldown=sim.missileCooldown||0;}
  }
  const zone=sim.targets.find(t=>t.id===sim.mission.goal?.zoneId),g=sim.mission.goal,p=sim.player;
  const impactRadius=Math.min(250,(sim.aircraft.bombRadius||0)*.6);
  const alignedObjective=sim.bombAim&&sim.targets.some(target=>alive(target)&&!target.friendly&&!target.narrative
    &&g.targetIds?.includes(target.id)&&flat(sim.bombAim,target)<=impactRadius);
  sim.crew.releaseReady=g?.task==='drop'?!!zone&&flat(p,zone)<=g.dropRadius&&p.agl>=g.minimumAltitude&&p.agl<=g.maximumAltitude&&p.speed<=g.maximumSpeed&&Math.abs(p.roll)<=.32&&p.troopers>0&&sim.payloadCooldown<=0
    :g?.task==='bombing'&&!!alignedObjective&&!p.onGround&&p.bombs>0&&sim.payloadCooldown<=0;
  sim.crew.bombAim=sim.bombAim?{...sim.bombAim}:null;
  sim.crew.lockProgress=sim.lockProgress;sim.crew.targetId=sim.targetId;
  if(sim.crew.mark&&sim.time>sim.crew.mark.expiresAt)sim.crew.mark=null;
}

export function updateSharedCrewObjective(sim,dt){
  const g=sim.mission.goal,crew=sim.crew;
  const destroyed=sim.targets.filter(t=>g.targetIds?.includes(t.id)&&t.health<=0).length;
  const air=sim.enemies.filter(t=>!t.friendly&&t.health<=0).length;
  const count=g.task==='drop'?sim.dropsLanded:g.task==='air'?air:destroyed;
  const optional=g.task==='drop'?`${count}/${g.count} paratroopers delivered`:g.task==='air'?`${count}/${g.count} raiders down`:`${count}/${g.count} ground objectives`;
  crew.taskComplete=count>=g.count;
  if(crew.taskComplete)sim.egressTime+=dt;
  const remaining=Math.max(0,Math.ceil(g.duration-sim.time));
  sim.phase=crew.taskComplete?'egress':'crew';
  sim.objective=crew.taskComplete?'Crew objective complete · clear the area':`Keep the crew airborne · ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')} · ${optional}`;
  sim.progress=Math.min(.95,Math.max(sim.time/g.duration,count/g.count*.85));
  sim.hint=`${crew.pilotStatus}. Optional crew objective: ${optional}. ${crew.marks} contacts marked.`;
  if(crew.mark)sim.navigationTarget={...crew.mark,label:`CREW MARK · ${crew.mark.label}`};
  else if(g.task==='drop'){
    const zone=sim.targets.find(t=>t.id===g.zoneId);sim.navigationTarget={x:zone.x,y:620,z:zone.z,label:'DROP ZONE'};
  }else if(sim.mission.orbit)sim.navigationTarget={x:sim.mission.orbit.x,y:sim.mission.orbit.altitude,z:sim.mission.orbit.z,label:'ORBIT · targets to port'};
  else if(sim.selectedTarget)sim.navigationTarget={x:sim.selectedTarget.x,y:sim.selectedTarget.y,z:sim.selectedTarget.z,label:'CREW OBJECTIVE'};
  if(crew.taskComplete&&sim.egressTime>=g.egress){sim.score+=300;sim._finish(true,'Crew objective complete · shared aircraft returned safely');}
  else if(sim.time>=g.duration)sim._finish(true,`Crew circuit complete · ${optional} · ${crew.marks} contacts marked`);
}

export function validSharedCrewSnapshot(sim,snapshot){
  const crew=snapshot?.crew,profile=getCrewAircraft(sim.mission.aircraft);
  if(!crew||crew.profile!==profile?.id||!['human','ai'].includes(crew.pilotMode)||!Array.isArray(crew.members)||crew.members.length>profile.maxPlayers)return false;
  const used=new Set();
  if(!crew.members.every(m=>typeof m.id==='string'&&getCrewSeat(profile.id,m.seat)&&!used.has(m.seat)&&used.add(m.seat)))return false;
  return getCrewStations(profile.id).every(station=>{
    const state=crew.stations?.[station.id];return state&&['ammo','cooldown','shots'].every(k=>Number.isFinite(state[k])&&state[k]>=0);
  });
}
