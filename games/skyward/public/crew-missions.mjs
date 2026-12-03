import { getAircraft, getMission } from './campaign.mjs';
import { getCrewAircraft } from './crew-aircraft.mjs';

const weather = {wind:{x:1,z:0},cloudBase:2300,cloudTop:3100,fog:.000018,timeOfDay:'day'};
const start = (id,y,z) => ({x:0,y,z,heading:0,speed:getAircraft(id).cruise,airborne:true});
const route = altitude => [{x:0,z:6200,y:altitude},{x:6500,z:8500,y:altitude},{x:6500,z:-6000,y:altitude},{x:0,z:-6200,y:altitude}];
const enemy = (id,x,y,z,heading=0) => ({id,type:'fighter',aircraft:'spitfire',x,y,z,heading,speed:105,health:75,label:'Raider'});
const base = (aircraft,title,description,task) => ({id:`crew-${aircraft}`,aircraft,title,description,
  year:'Fictional crew operation',era:'Shared aircraft',location:'Crew operations',kind:'crew',biome:'countryside',duration:'3 min',
  crewAircraft:aircraft,crewPilotMode:'ai',weather:{...weather,wind:{...weather.wind}},runways:[],waypoints:[],enemies:[],targets:[],
  goal:{type:'crew',task,duration:180,egress:5},lesson:'One aircraft · distinct duties · shared outcome',
  briefing:[description,'Choose your station before launch. A human or AI pilot flies the same aircraft everyone shares.','Keep the aircraft alive for the three-minute circuit. Completing the crew objective brings an early extraction; vacant stations do not make the sortie unwinnable.'],
  historicalNote:'These crew positions, encounters, weapon values and operating procedures are simplified fictional game mechanics.',sources:[]});

const night = structuredClone(getMission('gunship-nightwatch'));
const ac130 = {...base('ac130','Nightwatch Crew','Work the port-side cannon and optical stations while the pilot circles the basin.','ground'),
  biome:night.biome,weather:night.weather,start:night.start,orbit:night.orbit,targets:night.targets,
  goal:{type:'crew',task:'ground',duration:180,count:8,targetIds:night.goal.targetIds,egress:5}};
const b17 = {...base('b17','Fortress Passage','Defend the bomber from raiders, spot targets, and time a bombing pass over the supply installation.','bombing'),
  start:start('b17',1550,-3300),crewRoute:route(1550),
  targets:[{id:'fortress-depot',type:'depot',x:0,z:0,health:180,hitRadius:45,label:'Supply depot'},
    {id:'fortress-rail',type:'depot',x:0,z:800,health:180,hitRadius:45,label:'Rail stores'}],
  enemies:[{...enemy('fortress-raider-tail',180,1620,-4600),fireInterval:3.2,fireDamage:2},
    {...enemy('fortress-raider-high',550,1760,-700,Math.PI),fireInterval:3.2,fireDamage:2}],
  goal:{type:'crew',task:'bombing',duration:180,count:2,targetIds:['fortress-depot','fortress-rail'],egress:5}};
const c47 = {...base('c47','Dakota Drop Crew','Find the marked landing zone, keep the approach steady, and release the paratroopers when the drop window opens.','drop'),
  start:start('c47',620,-2700),crewRoute:route(620),
  targets:[{id:'crew-drop-zone',type:'dropzone',x:0,z:0,health:1,radius:1150,friendly:true,label:'Blue drop zone'}],
  goal:{type:'crew',task:'drop',duration:180,count:12,zoneId:'crew-drop-zone',dropRadius:1000,minimumAltitude:250,maximumAltitude:900,maximumSpeed:105,egress:5}};
const f14 = {...base('f14','Tomcat Intercept Crew','Split flying and radar work: identify raiders, build a lock, and launch while the pilot holds the intercept.','air'),
  biome:'islands',start:start('f14',1800,-4000),crewRoute:route(1800),
  enemies:[{...enemy('crew-raider-1',-450,1800,1800,Math.PI),aircraft:'mig21',speed:165,health:90,label:'Lead raider'},
    {...enemy('crew-raider-2',550,1900,2800,Math.PI),aircraft:'mig21',speed:175,health:90,label:'Wing raider'}],
  goal:{type:'crew',task:'air',duration:180,count:2,egress:5}};

export const CREW_MISSIONS = Object.freeze([ac130,b17,c47,f14]);
export function getCrewMission(id){return CREW_MISSIONS.find(m=>m.id===id)||null;}
export function createCrewMission(aircraft,pilotMode='ai'){
  const profile=getCrewAircraft(aircraft);if(!profile)return null;
  return {...structuredClone(getCrewMission(profile.missionId)),crewPilotMode:pilotMode==='human'?'human':'ai'};
}
