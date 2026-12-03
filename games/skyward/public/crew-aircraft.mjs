// Shared, fictional game crew layouts. Seats describe playable duties rather
// than attempting to reproduce every real aircraft crew position or procedure.
const freeze = value => Object.freeze(value);
const pilotActions = freeze(['startup','gear','flaps','brake','level','target','radar','missile','payload','fire','countermeasure','flare','chaff','ecm']);
const limits = (yawMin,yawMax,pitchMin,pitchMax) => freeze({yawMin,yawMax,pitchMin,pitchMax});
export const PORT_AIM_LIMITS = limits(-.6,.6,-.6,.55);
const station = (id,label,shortLabel,kind,options={}) => freeze({id,label,shortLabel,kind,role:kind,
  description:label,mount:freeze({x:0,y:1,z:0}),barrelLength:0,fov:62,zoomFov:24,
  aimLimits:limits(-1.35,1.35,-.8,.8),baseAzimuth:0,baseElevation:0,
  ammo:0,rate:1,damage:0,radius:0,speed:0,gravity:0,range:8500,
  actions:freeze(kind==='gunner'?['target','fire']:kind==='bombardier'||kind==='loadmaster'?['target','payload','mark']:kind==='rio'?['target','mark','radar','missile','countermeasure','flare','chaff','ecm']:['target','mark']),...options});

export const CREW_STATIONS = freeze([
  station('25mm','25 mm · rapid cannon','25 MM','gunner',{key:'1',role:'Rapid fire',mount:freeze({x:1.7,y:.1,z:2.8}),barrelLength:1.4,fov:62,zoomFov:28,ammo:1200,rate:12,damage:9,radius:18,speed:1200,gravity:9,range:3800,aimLimits:PORT_AIM_LIMITS,baseAzimuth:Math.PI/2,baseElevation:-.43}),
  station('40mm','40 mm · medium cannon','40 MM','gunner',{key:'2',role:'Controlled bursts',mount:freeze({x:1.7,y:.1,z:-.8}),barrelLength:2,fov:56,zoomFov:22,ammo:120,rate:2.4,damage:65,radius:58,speed:1050,gravity:9,range:4200,aimLimits:PORT_AIM_LIMITS,baseAzimuth:Math.PI/2,baseElevation:-.43}),
  station('105mm','105 mm · heavy cannon','105 MM','gunner',{key:'3',role:'Heavy blast',mount:freeze({x:1.7,y:.1,z:-5}),barrelLength:2.8,fov:50,zoomFov:17,ammo:32,rate:.36,damage:220,radius:125,speed:900,gravity:9,range:4600,aimLimits:PORT_AIM_LIMITS,baseAzimuth:Math.PI/2,baseElevation:-.43}),
  station('ac130-observer','Sensor operator','SENSOR','observer',{description:'Use the optical sight to mark ground contacts for the crew.',mount:freeze({x:1.6,y:.4,z:6}),baseAzimuth:Math.PI/2,baseElevation:-.43,aimLimits:limits(-1.1,1.1,-.8,.7),zoomFov:14}),
  station('b17-top','Dorsal turret','TOP GUN','gunner',{description:'Defend the upper and forward arcs with twin machine guns.',mount:freeze({x:0,y:2.2,z:1.5}),barrelLength:1.4,baseElevation:.12,aimLimits:limits(-2.5,2.5,-.18,1.25),ammo:1500,rate:10,damage:14,radius:5,speed:1050,gravity:6,range:2800,role:'Twin defensive guns'}),
  station('b17-tail','Tail turret','TAIL GUN','gunner',{description:'Cover fighters approaching from behind.',mount:freeze({x:0,y:.4,z:-11.5}),barrelLength:1.2,baseAzimuth:Math.PI,aimLimits:limits(-1.15,1.15,-.75,.85),ammo:1500,rate:10,damage:14,radius:5,speed:1050,gravity:6,range:2800,role:'Rear defense'}),
  station('b17-bombardier','Bombardier','BOMBSIGHT','bombardier',{description:'Compare the predicted impact marker with the target and release bombs.',mount:freeze({x:0,y:-.2,z:8.5}),baseElevation:-1.02,aimLimits:limits(-.8,.8,-.45,.8),fov:70,zoomFov:32,role:'Bomb release'}),
  station('b17-observer','Navigator / observer','OBSERVER','observer',{description:'Find hostile aircraft and installations, then mark them for the crew.',mount:freeze({x:0,y:1.4,z:5.5}),aimLimits:limits(-Math.PI,Math.PI,-1.3,1.3),zoomFov:18,role:'Contact spotting'}),
  station('c47-navigator','Navigator / observer','NAVIGATOR','observer',{description:'Locate the drop zone and mark it for the pilot and loadmaster.',mount:freeze({x:-.4,y:1.2,z:5}),baseElevation:-.35,aimLimits:limits(-2.5,2.5,-1.1,1),role:'Drop-zone spotting'}),
  station('c47-loadmaster','Loadmaster','DROPMASTER','loadmaster',{description:'Watch the release window and send the paratroopers into the marked zone.',mount:freeze({x:1.5,y:.3,z:-4.5}),baseAzimuth:Math.PI/2,baseElevation:-.5,aimLimits:limits(-1.3,1.3,-1,.75),fov:74,zoomFov:38,role:'Paratrooper release'}),
  station('f14-rio','Radar intercept officer','RIO','rio',{description:'Select and mark threats, manage radar locks, and launch missiles.',mount:freeze({x:0,y:1.5,z:2.5}),aimLimits:limits(-1.4,1.4,-.7,1),fov:68,zoomFov:30,role:'Radar and missiles'}),
]);

const stationById = new Map(CREW_STATIONS.map(s=>[s.id,s]));
const pilotSeat = freeze({id:'pilot',role:'pilot',label:'Pilot',shortLabel:'PILOT',description:'Fly the shared aircraft and operate its flight systems.',actions:pilotActions});
function profile(id,name,description,ids,maxPlayers=4){return freeze({id,aircraft:id,name,description,missionId:`crew-${id}`,maxPlayers,
  seats:freeze([pilotSeat,...ids.map(id=>{const s=stationById.get(id);return freeze({...s,role:s.kind});})])});}
export const CREW_AIRCRAFT = freeze({
  ac130:profile('ac130','AC-130U Spooky','Orbit Nightwatch Basin with independent cannon and sensor stations.',['25mm','40mm','105mm','ac130-observer']),
  b17:profile('b17','B-17 Flying Fortress','A bomber crew: defend the aircraft, locate the installation, and time the bomb run.',['b17-top','b17-tail','b17-bombardier','b17-observer']),
  c47:profile('c47','C-47 Dakota','A transport crew: find the drop zone and deliver paratroopers safely.',['c47-navigator','c47-loadmaster'],3),
  f14:profile('f14','F-14A Tomcat','Pilot and radar officer share the intercept, targeting, and missile workload.',['f14-rio'],2),
});
export const getCrewAircraft = id => { const key=typeof id==='string'?id:id?.id; return Object.hasOwn(CREW_AIRCRAFT,key)?CREW_AIRCRAFT[key]:null; };
export const getCrewProfile = getCrewAircraft;
export const getCrewSeat = (aircraft,seat) => getCrewAircraft(aircraft)?.seats.find(s=>s.id===seat)||null;
export const getCrewStation = id => stationById.get(id)||null;
export const getCrewStations = aircraft => (getCrewAircraft(aircraft)?.seats||[]).filter(s=>s.role!=='pilot').map(s=>stationById.get(s.id));
export const crewMissionId = aircraft => getCrewAircraft(aircraft)?.missionId||null;
export const crewAircraftFromMission = id => Object.values(CREW_AIRCRAFT).find(p=>p.missionId===id)?.id||null;

export function validateCrewInput(input,aircraft,ownedSeat){
  if(!input||typeof input!=='object'||Array.isArray(input)||ownedSeat&&input.seat!==ownedSeat)return null;
  const seat=getCrewSeat(aircraft,input.seat);if(!seat||typeof input.fire!=='boolean')return null;
  const range=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
  if(seat.role==='pilot'){
    if(!['roll','pitch','yaw'].every(k=>range(input[k],-1,1))||!range(input.throttle,0,1))return null;
    return {seat:'pilot',roll:input.roll,pitch:input.pitch,yaw:input.yaw,throttle:input.throttle,fire:input.fire};
  }
  const limits=seat.aimLimits;
  if(!range(input.yaw,limits.yawMin,limits.yawMax)||!range(input.pitch,limits.pitchMin,limits.pitchMax))return null;
  return {seat:seat.id,yaw:input.yaw,pitch:input.pitch,fire:input.fire};
}
export function validateCrewAction(action,aircraft,ownedSeat){
  if(Array.isArray(action))return null;
  const seat=getCrewSeat(aircraft,ownedSeat),name=typeof action==='string'?action:action?.name;
  if(!seat?.actions.includes(name))return null;
  if(action&&typeof action==='object'&&action.targetId!==undefined){
    if(typeof action.targetId!=='string'||!/^[a-z0-9_.:-]{1,80}$/i.test(action.targetId))return null;
    return {name,targetId:action.targetId};
  }
  return {name};
}
