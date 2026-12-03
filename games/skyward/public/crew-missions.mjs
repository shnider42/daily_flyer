import { getAircraft, getMission } from './campaign.mjs';
import { getCrewAircraft } from './crew-aircraft.mjs';
import { CREW_DIFFICULTIES, normalizeCrewOptions } from './crew-config.mjs';

const weather={wind:{x:1,z:0},cloudBase:2300,cloudTop:3100,fog:.000018,timeOfDay:'day'};
const start=(id,y,z)=>({x:0,y,z,heading:0,speed:getAircraft(id).cruise,airborne:true});
const route=altitude=>[{x:0,z:6200,y:altitude},{x:6500,z:8500,y:altitude},{x:6500,z:-6000,y:altitude},{x:0,z:-6200,y:altitude}];
const enemy=(id,x,y,z,heading=0)=>({id,type:'fighter',aircraft:'spitfire',x,y,z,heading,speed:105,health:75,label:'Raider',fireInterval:3.2,fireDamage:2,crewRetireAt:220});
const stage=(id,label,description,duration,minDuration,options={})=>({id,label,description,duration,minDuration,...options});
const base=(aircraft,title,description,task)=>({id:`crew-${aircraft}`,aircraft,title,description,
  year:'Fictional crew operation',era:'Shared aircraft',location:'Crew operations',kind:'crew',biome:'countryside',duration:'8–12 min',
  crewAircraft:aircraft,crewPilotMode:'ai',crewDifficulty:'standard',pilotStyle:'balanced',weather:{...weather,wind:{...weather.wind}},runways:[],waypoints:[],enemies:[],targets:[],
  goal:{type:'crew',task,duration:840,egress:25},lesson:'One aircraft · distinct duties · shared outcome',
  briefing:[description,'Your primary duty adapts to the occupied stations. Empty stations stay unmanned; specialist work is never performed automatically.',
    'Complete the successive task windows, then fly through the extraction gate. Time alone cannot complete the sortie.',
    'If ammunition or airframe condition becomes a problem, choose Withdraw from mission in the flight menu. You must still reach extraction; incomplete duties receive a partial or failed result.'],
  historicalNote:'These crew positions, encounters, weapon values and operating procedures are simplified fictional game mechanics.',sources:[]});

const night=structuredClone(getMission('gunship-nightwatch'));
const ac130={...base('ac130','Nightwatch Crew','Locate the batteries, suppress the basin, intercept a moving supply column, and survive the counterattack before extraction.','ground'),
  biome:night.biome,weather:night.weather,start:night.start,orbit:night.orbit,
  targets:night.targets.map(t=>({...t,...(t.hazard?{fireInterval:5.6,fireDamage:3}: {})})),
  goal:{type:'crew',task:'ground',duration:840,count:11,targetIds:[...night.goal.targetIds,'crew-column-1','crew-column-2','crew-column-3'],egress:25},
  crewPlan:{exitDistance:8500,stages:[
    stage('identify','Find the batteries','Nightwatch is on station. Identify the two flak batteries before committing to the basin.',85,65,{flightMode:'orbit',fraction:.15}),
    stage('suppression','Suppress the basin','The ground team needs the depot and relay silenced. Keep your cannon on the remaining installations.',150,115,{flightMode:'orbit',fraction:.5}),
    stage('column','Intercept the supply column','Three supply vehicles are leaving by the eastern road. The pilot is widening the orbit to bring them into view.',160,125,{flightMode:'orbit',fraction:.8,
      orbit:{x:1100,z:-500,radius:2500,altitude:1200,direction:'left'},
      groundWave:[
        {id:'crew-column-1',type:'truck',label:'East column · lead truck',x:1000,z:-1800,health:75,hitRadius:20,crewSpeed:7,crewRoute:[{x:1600,z:-900},{x:2200,z:200},{x:2400,z:1500}]},
        {id:'crew-column-2',type:'armor',label:'East column · armored escort',x:920,z:-1980,health:140,hitRadius:24,crewSpeed:7,crewRoute:[{x:1600,z:-900},{x:2200,z:200},{x:2400,z:1500}]},
        {id:'crew-column-3',type:'truck',label:'East column · rear truck',x:840,z:-2160,health:75,hitRadius:20,crewSpeed:7,crewRoute:[{x:1600,z:-900},{x:2200,z:200},{x:2400,z:1500}]},
      ]}),
    stage('counterattack','Cover the withdrawal','A patrol is approaching the gunship. Finish your current engagement and prepare to leave the basin.',95,75,{flightMode:'orbit',fraction:1,enemyWave:{count:1,aircraft:'mig21',health:80,speed:155,damage:2,fireInterval:4.5,life:95,label:'Nightwatch interceptor',approach:'rear'}}),
    stage('egress','Extract the crew','Leave the basin and cross the extraction gate. The aircraft must get there intact.',180,25,{flightMode:'egress'}),
  ]}};
const b17={...base('b17','Fortress Passage','Fly the supply-installation strike, defend against successive raider groups, divert to a rail target, and bring the crew through the return corridor.','bombing'),
  start:start('b17',1550,-3300),crewRoute:route(1550),
  targets:[{id:'fortress-depot',type:'depot',x:0,z:0,health:180,hitRadius:45,label:'Supply depot'},
    {id:'fortress-rail',type:'depot',x:0,z:800,health:180,hitRadius:45,label:'Rail stores'}],
  enemies:[{...enemy('fortress-raider-tail',180,1620,-4600),fireDamage:1.2,crewRetireAt:130},{...enemy('fortress-raider-high',550,1760,-700,Math.PI),fireDamage:1.2,crewRetireAt:130}],
  goal:{type:'crew',task:'bombing',duration:840,count:3,targetIds:['fortress-depot','fortress-rail','fortress-diversion'],egress:25},
  crewPlan:{exitDistance:7500,stages:[
    stage('approach','First bombing pass','The supply installation is ahead. Bombardier, use the impact marker; gunners, cover the approach.',90,65,{flightMode:'route',route:route(1550),routeKind:'bombing',fraction:.25}),
    stage('raiders','Defend the bomber','A second raider element is coming in behind us. Cover your firing arcs while the pilot sets up the next pass.',150,110,{flightMode:'route',route:route(1550),routeKind:'bombing',fraction:.5,enemyWave:{count:2,aircraft:'spitfire',health:75,speed:108,damage:1.2,fireInterval:4,life:110,label:'Raider reinforcement',approach:'rear'}}),
    stage('diversion','Divert to the rail junction','Updated orders: a fuel train has reached the eastern rail junction. The new installation is marked; keep enough stores for the return.',230,160,{flightMode:'route',fraction:.85,routeKind:'bombing',enemyWave:{count:1,aircraft:'spitfire',health:75,speed:108,damage:1.2,fireInterval:4,life:95,label:'Junction patrol',approach:'rear'},route:[{x:6500,z:6200,y:1550},{x:6500,z:-6200,y:1550},{x:0,z:-6200,y:1550},{x:0,z:6200,y:1550}],
      groundWave:[{id:'fortress-diversion',type:'depot',x:6500,z:0,health:180,hitRadius:55,label:'Eastern rail junction'}]}),
    stage('rally','Fight through the rally point','One last patrol is following the formation. Rally for the return corridor; missed strike targets now count against the result.',90,70,{flightMode:'route',route:route(1600),fraction:1,enemyWave:{count:1,aircraft:'spitfire',health:85,speed:112,damage:1.4,fireInterval:4,life:90,label:'Pursuing raider',approach:'rear'}}),
    stage('egress','Return corridor','The return corridor is open. Cross the extraction gate and bring the crew home.',180,25,{flightMode:'egress'}),
  ]}};
const c47={...base('c47','Dakota Drop Crew','Deliver two sticks to separate landing zones, respond to a blocked approach, and navigate a low-level withdrawal with the surviving crew.','drop'),
  start:start('c47',620,-2700),crewRoute:route(620),
  targets:[{id:'crew-drop-zone',type:'dropzone',x:0,z:0,health:1,radius:1150,friendly:true,label:'Blue drop zone'},
    {id:'crew-drop-amber',type:'dropzone',x:6500,z:-1500,health:1,radius:1150,friendly:true,label:'Amber drop zone'},
    {id:'crew-drop-flak',type:'flak',x:1800,z:3300,health:100,hitRadius:24,radius:1800,hazard:true,fireInterval:8,fireDamage:2,label:'Northern flak battery'}],
  goal:{type:'crew',task:'drop',duration:900,count:24,zoneId:'crew-drop-zone',dropRadius:1000,minimumAltitude:250,maximumAltitude:900,maximumSpeed:105,egress:25},
  crewPlan:{exitDistance:7000,zoneIds:['crew-drop-zone','crew-drop-amber'],stages:[
    stage('blue','Blue drop zone','First stick goes to Blue. Keep the second stick aboard for Amber. Navigator, mark the zone; loadmaster, wait for the release cue.',150,110,{flightMode:'route',route:route(620),routeKind:'drop',zoneId:'crew-drop-zone',fraction:.5}),
    stage('detour','Take the eastern approach','The northern approach is under flak. Take the eastern dogleg toward Amber instead of crossing the battery.',120,65,{flightMode:'route',route:[{x:5200,z:5200,y:700},{x:6500,z:4200,y:620}],requireRoute:true,fraction:.5}),
    stage('amber','Amber drop zone','Amber is now the active drop zone. Deliver the remaining stick; the aircraft must be level and inside the release window.',190,125,{flightMode:'route',routeKind:'drop',zoneId:'crew-drop-amber',fraction:1,route:[{x:6500,z:-6200,y:620},{x:11000,z:-6200,y:620},{x:11000,z:5200,y:620},{x:6500,z:5200,y:620}]}),
    stage('withdrawal','Clear the transport corridor','A scout has found the transport. Keep clear of its firing pass while the pilot lines up the southern exit.',75,55,{flightMode:'route',route:[{x:6500,z:-7000,y:800},{x:0,z:-7000,y:800}],fraction:1,enemyWave:{count:1,aircraft:'spitfire',health:70,speed:100,damage:1.6,fireInterval:5,life:80,label:'Transport scout',approach:'rear'}}),
    stage('egress','Bring the Dakota home','The cargo run is over. Cross the extraction gate; delivered troops and marked zones are recorded separately.',180,25,{flightMode:'egress'}),
  ]}};
const f14={...base('f14','Tomcat Intercept Crew','Identify the first raid, sweep a new patrol sector, counter a second intercept, and cover the fleet while preserving missiles for the final contacts.','air'),
  biome:'islands',start:start('f14',1800,-4000),crewRoute:route(1800),
  enemies:[{...enemy('crew-raider-1',-450,1800,1800,Math.PI),aircraft:'mig21',speed:165,health:90,label:'Lead raider',crewRetireAt:250},
    {...enemy('crew-raider-2',550,1900,2800,Math.PI),aircraft:'mig21',speed:175,health:90,label:'Wing raider',crewRetireAt:250}],
  goal:{type:'crew',task:'air',duration:840,count:6,egress:25},
  crewPlan:{exitDistance:16000,stages:[
    stage('intercept','First intercept','Two raiders are approaching the patrol area. Build a radar lock before firing and preserve missiles for later contacts.',125,90,{flightMode:'intercept',fraction:.3}),
    stage('sweep','Sweep the eastern sector','The first raid was a screen. Sweep the eastern sector while the radar officer identifies the remaining contacts.',105,75,{flightMode:'route',route:[{x:14000,z:14000,y:2100},{x:18000,z:5000,y:1900}],fraction:.4}),
    stage('second-raid','Break the second raid','New contacts are closing from the east. One carries missiles; keep the defensive stores ready.',150,110,{flightMode:'intercept',fraction:.75,enemyWave:{count:2,aircraft:'mig21',health:95,speed:185,damage:2.7,fireInterval:3.2,life:180,label:'Second-raid fighter',approach:'front',missileLeader:true}}),
    stage('fleet-cover','Cover the fleet','A final pair has turned toward the fleet. Intercept what you can, then follow the withdrawal order.',120,90,{flightMode:'intercept',fraction:1,enemyWave:{count:2,aircraft:'mig21',health:95,speed:180,damage:2.5,fireInterval:3.6,life:145,label:'Fleet attacker',approach:'front'}}),
    stage('egress','Fleet recovery gate','The patrol window is closed. Disengage and cross the fleet recovery gate with the shared aircraft intact.',180,25,{flightMode:'egress'}),
  ]}};

export const CREW_MISSIONS=Object.freeze([ac130,b17,c47,f14]);
export function getCrewMission(id){return CREW_MISSIONS.find(m=>m.id===id)||null;}
export function createCrewMission(aircraft,pilotMode='ai',options={}){
  const profile=getCrewAircraft(aircraft);if(!profile)return null;
  const selected=normalizeCrewOptions(options),difficulty=CREW_DIFFICULTIES[selected.crewDifficulty];
  const mission={...structuredClone(getCrewMission(profile.missionId)),...selected,crewPilotMode:pilotMode==='human'?'human':'ai'};
  for(const unit of [...mission.enemies,...mission.targets]){
    if(unit.friendly||unit.narrative)continue;
    unit.health=Math.max(1,Math.round(unit.health*difficulty.targetHealth));
    if(Number.isFinite(unit.fireDamage))unit.fireDamage*=difficulty.enemyDamage;
    if(Number.isFinite(unit.fireInterval))unit.fireInterval*=difficulty.fireInterval;
  }
  if(mission.goal.task==='drop'){
    mission.goal.dropRadius*=difficulty.dropRadius;
    for(const target of mission.targets)if(target.type==='dropzone')target.radius*=difficulty.dropRadius;
  }
  mission.goal.duration=Math.ceil(mission.goal.duration*difficulty.deadline);
  return mission;
}
