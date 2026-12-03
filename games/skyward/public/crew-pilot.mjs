import { terrainHeight } from './terrain.mjs';
import { aircraftPerformance } from './aircraft-systems.mjs';

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
const angle=value=>((value+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
const alive=entity=>entity&&entity.health>0&&entity.alive!==false&&entity.active!==false&&!entity.escaped;
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const point=value=>value&&Number.isFinite(value.x)&&Number.isFinite(value.z);

// Fictional handling preferences, independent of mission difficulty. Every
// choice uses the same flight physics, terrain and release limits as a player.
export const CREW_AI_HANDLING=Object.freeze({
  safe:Object.freeze({label:'Safe',speed:.90,bank:.38,orbit:1.16,altitude:190,clearance:430,response:2.4,
    airThreatRange:2200,missileRange:3600,evasion:5.5,evasionCooldown:22,evasionAngle:.95,routeLookAhead:7.5}),
  balanced:Object.freeze({label:'Balanced',speed:1,bank:.58,orbit:1,altitude:0,clearance:350,response:4,
    airThreatRange:1250,missileRange:2400,evasion:3.2,evasionCooldown:25,evasionAngle:.75,routeLookAhead:6}),
  reckless:Object.freeze({label:'Reckless',speed:1.10,bank:.78,orbit:.86,altitude:-130,clearance:260,response:6,
    airThreatRange:620,missileRange:1300,evasion:1.8,evasionCooldown:30,evasionAngle:.6,routeLookAhead:4.5}),
});

function incomingThreat(sim,profile){
  const p=sim.player;
  let chosen=null,best=Infinity;
  for(const missile of sim.projectiles||[]){
    if(missile.type!=='missile'||missile.life<=0||missile.seekerLost||missile.owner!=='enemy')continue;
    if(missile.targetPlayerId&&missile.targetPlayerId!==p.id||missile.targetLifeId!==undefined&&missile.targetLifeId!==p.lifeId)continue;
    const distance=Math.hypot(missile.x-p.x,missile.y-p.y,missile.z-p.z);
    if(distance<=profile.missileRange&&distance<best){chosen=missile;best=distance;}
  }
  if(chosen)return {entity:chosen,kind:'missile'};
  for(const enemy of sim.enemies||[]){
    if(!alive(enemy)||enemy.friendly)continue;
    const distance=Math.hypot(enemy.x-p.x,enemy.y-p.y,enemy.z-p.z);
    if(distance<=profile.airThreatRange&&distance<best){chosen=enemy;best=distance;}
  }
  return chosen?{entity:chosen,kind:'fighter'}:null;
}

function navigation(sim,profile){
  const p=sim.player,m=sim.mission,crew=sim.crew,sortie=crew.sortie;
  const mode=sortie?.flightMode;
  if((mode==='route'||mode==='egress')&&point(sortie.nav))return {target:sortie.nav,altitude:finite(sortie.nav.y,m.start.y),
    kind:mode==='egress'?'egress':sortie.nav.kind||'route'};
  const orbit=mode==='orbit'?(sortie.orbit||m.orbit):!mode?m.orbit:null;
  if(orbit){
    const radius=orbit.radius*profile.orbit,theta=Math.atan2(p.x-orbit.x,p.z-orbit.z)+.25;
    return {target:{x:orbit.x+Math.sin(theta)*radius,z:orbit.z+Math.cos(theta)*radius},
      altitude:orbit.altitude,kind:'orbit',radius};
  }
  if((mode==='intercept'||!mode&&m.aircraft==='f14')&&(sim.enemies||[]).some(alive)){
    const selected=sim.selectedTarget;
    const enemy=alive(selected)&&!selected.friendly&&sim.enemies.includes(selected)?selected:sim.enemies.find(e=>alive(e)&&!e.friendly);
    if(enemy)return {target:{x:enemy.x+finite(enemy.vx)*1.4,z:enemy.z+finite(enemy.vz)*1.4},altitude:Math.max(1000,enemy.y),kind:'intercept'};
  }
  if(point(sortie?.nav))return {target:sortie.nav,altitude:finite(sortie.nav.y,m.start.y),kind:sortie.nav.kind||'route'};
  const route=m.crewRoute?.length?m.crewRoute:[{x:0,z:5000,y:m.start.y},{x:5000,z:-5000,y:m.start.y}];
  let leg=Number.isInteger(crew.ai.leg)&&crew.ai.leg>=0?crew.ai.leg%route.length:0;
  let target=route[leg];
  if(flat(p,target)<Math.max(600,p.speed*profile.routeLookAhead)){leg=(leg+1)%route.length;target=route[leg];}
  crew.ai.leg=leg;
  return {target,altitude:finite(target.y,m.start.y),kind:m.aircraft==='c47'&&leg===0?'drop':m.aircraft==='b17'&&leg===0?'bombing':'route'};
}

function releaseCourse(sim,nav){
  if(nav.kind!=='bombing'&&nav.kind!=='drop')return nav.target;
  const route=sim.crew.sortie?.route,leg=sim.crew.sortie?.routeLeg;
  if(!route?.length||!Number.isInteger(leg)||leg<1)return nav.target;
  const from=route[leg-1],to=nav.target,dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz);
  if(length<1)return to;
  // Follow the approach line, rather than aiming at its distant endpoint.
  // Otherwise a wide turn can cut the bomb/drop target by several hundred
  // metres even though the next waypoint is reached successfully.
  const along=clamp(((sim.player.x-from.x)*dx+(sim.player.z-from.z)*dz)/length,0,length);
  const ahead=Math.min(length,along+clamp(sim.player.speed*12,850,1900));
  return {x:from.x+dx/length*ahead,z:from.z+dz/length*ahead};
}

/** Only steering intentions are returned. The caller retains human-pilot
 * priority; this controller cannot fire, release stores, or move the airframe. */
export function crewAIPilotInput(sim,dt=1/60){
  const crew=sim.crew,p=sim.player,m=sim.mission,a=sim.aircraft;
  const style=Object.hasOwn(CREW_AI_HANDLING,crew.pilotStyle)?crew.pilotStyle:'balanced',profile=CREW_AI_HANDLING[style];
  const ai=crew.ai||= {leg:0},time=finite(sim.time),step=clamp(finite(dt,1/60),0,.05);
  const nav=navigation(sim,profile),releaseRun=nav.kind==='drop'||nav.kind==='bombing';
  const hp=clamp(p.health/Math.max(1,a.health),0,1),performance=aircraftPerformance(p,a);
  const damaged=hp<.4||finite(p.systems?.components?.controls,1)<.35;
  const course=releaseCourse(sim,nav);
  let altitude=nav.altitude+(nav.kind==='egress'?0:profile.altitude),desiredHeading=Math.atan2(course.x-p.x,course.z-p.z);
  let bankLimit=damaged?Math.min(.34,profile.bank):profile.bank;
  let cruise=a.cruise*profile.speed,status=nav.kind==='egress'?'returning to the exit gate':nav.kind==='orbit'?'holding the firing orbit':nav.kind==='intercept'?'holding the intercept':releaseRun?'lining up the release pass':'following the route';
  if(nav.kind==='drop'){
    const goal=m.goal||{},zone=(sim.targets||[]).find(target=>target.id===(crew.sortie?.zoneId||goal.zoneId));
    const ground=zone?terrainHeight(zone.x,zone.z,m):terrainHeight(p.x,p.z,m);
    const low=finite(goal.minimumAltitude,250)+70,high=Math.max(low,finite(goal.maximumAltitude,900)-70);
    altitude=ground+clamp(nav.altitude-ground+profile.altitude*.4,low,high);
    cruise=Math.min(cruise,finite(goal.maximumSpeed,105)-8);
    // A cargo run is useful only with a level platform. Aggressive still means
    // a faster, lower pass, never an impossible release envelope.
    if(Math.abs(angle(desiredHeading-p.heading))<.45)bankLimit=Math.min(bankLimit,.30);
  }else if(nav.kind==='bombing'&&Math.abs(angle(desiredHeading-p.heading))<.45)bankLimit=Math.min(bankLimit,.38);

  const threat=incomingThreat(sim,profile);
  if(time<finite(ai.lastInputTime,-Infinity)||time-finite(ai.lastInputTime,-Infinity)>.35){
    ai.rollInput=finite(p.controlInput?.roll);ai.pitchInput=finite(p.controlInput?.pitch);
    ai.evasionUntil=0;ai.evasionCooldownUntil=time;
  }
  if(threat&&time>=finite(ai.evasionCooldownUntil)&&!damaged){
    const side=Math.sign(angle(Math.atan2(threat.entity.x-p.x,threat.entity.z-p.z)-p.heading))||1;
    ai.evasionHeading=angle(p.heading-side*profile.evasionAngle);
    ai.evasionUntil=time+profile.evasion;ai.evasionCooldownUntil=time+profile.evasionCooldown;
    ai.evasionKind=threat.kind;
  }
  if(time<finite(ai.evasionUntil)&&(nav.kind!=='egress'||ai.evasionKind==='missile')){
    desiredHeading=ai.evasionHeading;status=ai.evasionKind==='missile'?'evading an incoming missile':'breaking the fighter approach';
    // Release passes retain their aircraft envelope during a short diversion;
    // players can see the lost sight line and decide whether to accept the risk.
    if(!releaseRun)altitude+=style==='safe'?100:45;
  }

  const clearance=nav.kind==='drop'?Math.min(profile.clearance,240):profile.clearance;
  const speed=Math.max(30,finite(p.speed,a.cruise)),ground=terrainHeight(p.x,p.z,m);
  let required=ground+clearance;
  for(const seconds of [3,6,10]){
    for(const heading of [p.heading,desiredHeading]){
      const x=p.x+Math.sin(heading)*speed*seconds,z=p.z+Math.cos(heading)*speed*seconds;
      required=Math.max(required,terrainHeight(x,z,m)+clearance);
    }
  }
  altitude=Math.max(altitude,required);
  const lowClearance=p.y-ground<Math.min(180,clearance*.65);
  if(required-p.y>Math.max(140,a.climbRate*6)||lowClearance){
    // Prefer the lower terrain flank while climbing. This overrides style;
    // recklessness changes exposure, not the obligation to avoid a hillside.
    const ahead=seconds=>({x:p.x+Math.sin(p.heading)*speed*seconds,z:p.z+Math.cos(p.heading)*speed*seconds});
    const next=ahead(3),height=terrainHeight(next.x,next.z,m);
    if(height+100>p.y){
      const flank=sign=>terrainHeight(p.x+Math.sin(p.heading+sign*.7)*speed*5,p.z+Math.cos(p.heading+sign*.7)*speed*5,m);
      desiredHeading=p.heading+(flank(-1)<=flank(1)?-.7:.7);bankLimit=Math.min(.58,Math.max(.38,bankLimit));
    }
    status='climbing clear of terrain';
  }
  if(damaged)status='stabilizing the damaged aircraft';
  const available=a.maxSpeed*performance.maxSpeed*(.72+hp*.28)*(p.gear&&!a.fixedGear?.86:1)*(p.flaps?.76:1);
  cruise=clamp(cruise,a.stallSpeed*1.65,Math.max(a.stallSpeed*1.65,available*.9));
  let desiredBank=clamp(angle(desiredHeading-p.heading)*1.6,-bankLimit,bankLimit);
  let climb=clamp((altitude-p.y)*.12,-Math.min(12,a.climbRate*.6),Math.min(a.climbRate*.78,damaged?12:22));
  if(lowClearance)climb=Math.max(climb,Math.min(a.climbRate*.85,22));
  let desiredPitch=Math.asin(clamp((climb-finite(p.settlingSpeed))/speed,-.32,.35));
  let throttle=clamp(Math.pow(cruise/Math.max(1,available),1/.68)+clamp((cruise-p.speed)*.006,-.12,.18),.35,.98);
  if(p.speed<a.stallSpeed*1.35){
    desiredBank=0;throttle=1;desiredPitch=lowClearance?Math.min(desiredPitch,.08):Math.min(desiredPitch,0);
    status='recovering airspeed';
  }
  const targetRoll=clamp((p.roll-desiredBank)*2.2,-.85,.85),targetPitch=clamp((desiredPitch-p.pitch)*4,-.8,.8);
  const response=1-Math.exp(-profile.response*step);
  ai.rollInput=finite(ai.rollInput)+(targetRoll-finite(ai.rollInput))*response;
  ai.pitchInput=finite(ai.pitchInput)+(targetPitch-finite(ai.pitchInput))*response;
  ai.lastInputTime=time;ai.style=style;ai.targetAltitude=altitude;ai.targetSpeed=cruise;ai.flightMode=nav.kind;
  const turnRate=a.turnRate*clamp(Math.pow(a.cruise/speed,.4),.65,1.25)*Math.sin(bankLimit);
  ai.turnRadius=clamp(speed/Math.max(.015,turnRate),300,5500);
  crew.pilotStatus=`AI pilot · ${profile.label.toLowerCase()} · ${status}${crew.pilotMode==='human'?' · holding for pilot':''}`;
  return {roll:clamp(ai.rollInput,-.85,.85),pitch:clamp(ai.pitchInput,-.8,.8),yaw:0,throttle,fire:false};
}
