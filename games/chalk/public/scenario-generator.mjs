/** Seeded, bounded battlefield generation shared by local play and the server.
 * Layout randomness is deliberately independent of scenario randomness: changing
 * orders, teams or loadouts never moves a wall on a retained map seed.
 */
import { prepareBuildingInteriors, getMovementSolids } from './building-geometry.mjs';
import { SQUAD_ROLES } from './squad-roles.mjs';
import { SCENARIO_MAP_LAYOUTS, createScenarioLayout, roadOverlapsRect, distanceToRoad, shapeBounds } from './scenario-layouts.mjs';
import { solidContainsPoint, segmentSolidEntry } from './terrain-geometry.mjs';
export { SCENARIO_MAP_LAYOUTS } from './scenario-layouts.mjs';

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const numeric = (value, fallback) => typeof value === 'number' && Number.isFinite(value) ? value
  : typeof value === 'string' && value.trim() && Number.isFinite(Number(value)) ? Number(value) : fallback;
const integer = (value, fallback, min, max) => Math.round(clamp(numeric(value, fallback), min, max));
const bool = (value, fallback) => typeof value === 'boolean' ? value : fallback;
const enumValue = (value, choices, fallback) => choices.includes(value) ? value : fallback;
const seedValue = (value, fallback) => Math.trunc(numeric(value, fallback)) >>> 0;
const clone = value => structuredClone(value);
const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const point = (x, y) => ({ x: Math.round(x), y: Math.round(y) });
const snap = value => Math.round(value / 20) * 20;
const overlap = (a, b, pad = 0) => a.x < b.x + b.w + pad && a.x + a.w > b.x - pad && a.y < b.y + b.h + pad && a.y + a.h > b.y - pad;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const SCENARIO_MAP_TYPES = freeze([
  { id: 'urban', label: 'Town & masonry', description: 'Town surfaces, masonry buildings and street cover.' },
  { id: 'rural', label: 'Fields & farmhouses', description: 'Open fields, timber barns, hedges and farm lanes.' },
  { id: 'industrial', label: 'Industrial quarter', description: 'Warehouses, concrete walls, metal cover and freight yards.' },
  { id: 'river', label: 'Wet lowlands', description: 'Lowland ground and settlement materials. Braided river adds physical channels and crossings.' },
]);
export const SCENARIO_GAME_TYPES = freeze([
  { id: 'elimination', label: 'Elimination', goal: 'Exhaust the opposing team and its available reinforcements.' },
  { id: 'sectors', label: 'Sector control', goal: 'Capture sectors and hold them to reach the score target.' },
  { id: 'recovery', label: 'Recover & extract', goal: 'Recover the case and carry it back to your team’s extraction point.' },
  { id: 'survival', label: 'Hold out', goal: 'Blue must defend the position until the timer expires. Red must break the defense.' },
  { id: 'demolition', label: 'Demolition', goal: 'Blue must destroy the marked building or plant a charge. Red must protect it.' },
]);
export const SCENARIO_PLAY_MODES = freeze([
  { id: 'solo', label: 'Solo with computers' }, { id: 'coop', label: 'Co-op with civilians & spectators' },
  { id: 'versus', label: 'Mixed online room · 8 people' }, { id: 'spectate', label: 'Computers only' },
]);
export const SCENARIO_LOADOUT_PRESETS = freeze({
  balanced: { label: 'Balanced squad', roles: ['rifleman', 'grenadier', 'medic', 'support'] },
  assault: { label: 'Assault squad', roles: ['heavy', 'grenadier', 'medic', 'rifleman'] },
  recon: { label: 'Recon squad', roles: ['sniper', 'night', 'medic', 'rifleman'] },
  heavy: { label: 'Combined arms', roles: ['anti_tank', 'support', 'medic', 'grenadier'] },
  random: { label: 'Random equipment', roles: ['rifleman', 'grenadier', 'medic', 'support'] },
  custom: { label: 'Choose each loadout', roles: ['rifleman', 'grenadier', 'medic', 'support'] },
});
export const SCENARIO_LIMITS = freeze({ minMapSize: 1800, maxMapSize: 4200, playersPerTeam: 4,
  additionalSquadsPerTeam: 3, actorsPerAdditionalSquad: 3, vehiclesPerTeam: 2, civilians: 24,
  maxBuildings: 60, maxCover: 90 });

export const DEFAULT_SCENARIO_CONFIG = freeze({
  version: 1, seed: 20261212, mapSeed: 20261212, mapType: 'urban', mapLayout: 'auto', mapSize: 2600,
  timeOfDay: 'day', playMode: 'solo', observerMode: 'free', team: 'blue', humansPerTeam: 4, aiFill: true,
  alliedSquads: 1, enemySquads: 1, gameType: 'sectors',
  vehicles: false, vehicleCount: 1, vehicleType: 'mixed', vehicleClass: 'mixed', vehicleDifficulty: 'basic', civilians: true, civilianCount: 8,
  timeLimit: 600, scoreLimit: 100, tickets: 0,
  loadoutPreset: 'balanced', loadouts: { blue: ['rifleman', 'grenadier', 'medic', 'support'], red: ['rifleman', 'grenadier', 'medic', 'support'] },
  friendlyFire: false, suppression: true, dynamicEvents: true,
  destruction: true, buildingCollapse: true, buildingDurability: 1,
  artillery: true, artilleryBudget: 3, airSupport: false,
  reinforcements: true, reinforcementLimit: 2, revives: true, fogOfWar: true,
});

export const SCENARIO_PRESETS = freeze([
  { id: 'armor-training', name: 'Armor field trial', label: 'Armor field trial', description: 'A medium tank at your assembly point, opposing armor, and a service depot. Choose Basic, Medium or Hardcore vehicle operation.',
    config: { mapType: 'rural', mapSize: 3000, gameType: 'sectors', alliedSquads: 1, enemySquads: 1, vehicles: true, vehicleCount: 1, vehicleType: 'tank', vehicleClass: 'medium', vehicleDifficulty: 'basic', loadoutPreset: 'heavy', artillery: false, dynamicEvents: false, timeLimit: 1200, scoreLimit: 300 } },
  { id: 'street-contact', name: 'Street contact', label: 'Street contact', description: 'A compact infantry fight with clear objectives.',
    config: { mapType: 'urban', mapSize: 2200, gameType: 'elimination', alliedSquads: 0, enemySquads: 1, vehicles: false, artillery: false, dynamicEvents: false, timeLimit: 480 } },
  { id: 'combined-arms', name: 'Combined arms', label: 'Combined arms', description: 'Wider fields, supporting squads, armor and artillery.',
    config: { mapType: 'rural', mapSize: 3400, gameType: 'sectors', alliedSquads: 2, enemySquads: 2, vehicles: true, vehicleCount: 2, vehicleType: 'mixed', loadoutPreset: 'heavy', artillery: true, artilleryBudget: 4, timeLimit: 900 } },
  { id: 'night-recovery', name: 'Night recovery', label: 'Night recovery', description: 'Find the case and extract through a dark warehouse district.',
    config: { mapType: 'industrial', mapSize: 2600, gameType: 'recovery', timeOfDay: 'night', loadoutPreset: 'recon', artillery: false, vehicles: false, alliedSquads: 0, enemySquads: 1, civilianCount: 4, timeLimit: 600 } },
  { id: 'crossing-defense', name: 'Crossing defense', label: 'Crossing defense', description: 'Hold the river position while attacks arrive along several crossings.',
    config: { mapType: 'river', mapSize: 3000, gameType: 'survival', timeOfDay: 'dawn', alliedSquads: 1, enemySquads: 2, vehicles: true, vehicleCount: 1, timeLimit: 300, artilleryBudget: 2 } },
  { id: 'demolition', name: 'Structural demolition', label: 'Structural demolition', description: 'Attack or defend a marked structure with explosive support.',
    config: { mapType: 'industrial', mapSize: 2600, gameType: 'demolition', loadoutPreset: 'heavy', destruction: true, buildingCollapse: true, vehicles: true, vehicleCount: 1, artillery: true, artilleryBudget: 3, timeLimit: 600 } },
  { id: 'shared-crossfire', name: 'Shared crossfire', label: 'Shared crossfire · civilians + two teams', description: 'An eight-person room with computer armor support: try four civilians, two Blue soldiers and two Red soldiers. Everyone chooses their own role in the briefing.',
    config: { playMode: 'versus', humansPerTeam: 2, aiFill: true, gameType: 'sectors', mapType: 'urban', mapSize: 2600, alliedSquads: 1, enemySquads: 1, civilians: true, civilianCount: 10, vehicles: true, vehicleCount: 2, vehicleType: 'mixed', timeLimit: 600 } },
  { id: 'four-v-four', name: '4v4 match', label: '4v4 match', description: 'Two four-person teams with computer fill for empty places.',
    config: { playMode: 'versus', humansPerTeam: 4, aiFill: true, gameType: 'sectors', mapType: 'urban', mapSize: 2600, alliedSquads: 0, enemySquads: 0, vehicles: false, civilians: false, artillery: false, dynamicEvents: false, timeLimit: 600 } },
  { id: 'watch-battle', name: 'Watch a battle', label: 'Watch a battle', description: 'Let two computer forces fight a generated battle.',
    config: { playMode: 'spectate', gameType: 'sectors', mapType: 'rural', mapSize: 3000, alliedSquads: 2, enemySquads: 2, vehicles: true, vehicleCount: 1, timeLimit: 600 } },
  { id: 'civilian-observer', name: 'Caught in the crossfire', label: 'Civilian observer', description: 'An unarmed civilian sees and hears infantry and armor fighting from the ground. Death returns to the free observer camera.',
    config: { playMode: 'spectate', observerMode: 'civilian', gameType: 'sectors', mapType: 'urban', mapSize: 2600, alliedSquads: 1, enemySquads: 1, civilians: true, civilianCount: 10, vehicles: true, vehicleCount: 1, vehicleType: 'mixed', timeLimit: 600 } },
]);

/** Strict allowlist for share codes and network settings. Unknown keys never
 * cross into a generated world, and input objects/arrays remain untouched. */
export function normalizeScenarioConfig(raw = {}) {
  raw = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const d = DEFAULT_SCENARIO_CONFIG;
  const seed = seedValue(raw.seed, d.seed), mapSeed = seedValue(raw.mapSeed, seed);
  const preset = enumValue(raw.loadoutPreset, Object.keys(SCENARIO_LOADOUT_PRESETS), d.loadoutPreset);
  const presetRoles = SCENARIO_LOADOUT_PRESETS[preset].roles;
  const cleanRoles = team => Array.from({ length: 4 }, (_, slot) => {
    const requested = preset === 'custom' ? raw.loadouts?.[team]?.[slot] : presetRoles[slot];
    return Object.hasOwn(SQUAD_ROLES, requested) ? requested : presetRoles[slot];
  });
  const config = {
    version: 1, seed, mapSeed,
    mapType: enumValue(raw.mapType, SCENARIO_MAP_TYPES.map(v => v.id), d.mapType),
    mapLayout: enumValue(raw.mapLayout, ['auto', ...SCENARIO_MAP_LAYOUTS.map(v => v.id)], d.mapLayout),
    mapSize: integer(numeric(raw.mapSize, d.mapSize) / 200, d.mapSize / 200, 9, 21) * 200,
    timeOfDay: enumValue(raw.timeOfDay, ['dawn', 'day', 'dusk', 'night'], d.timeOfDay),
    playMode: enumValue(raw.playMode, SCENARIO_PLAY_MODES.map(v => v.id), d.playMode),
    observerMode: enumValue(raw.observerMode, ['free', 'civilian'], d.observerMode),
    team: enumValue(raw.team, ['blue', 'red'], d.team),
    humansPerTeam: integer(raw.humansPerTeam, d.humansPerTeam, 1, 4), aiFill: bool(raw.aiFill, d.aiFill),
    alliedSquads: integer(raw.alliedSquads, d.alliedSquads, 0, 3), enemySquads: integer(raw.enemySquads, d.enemySquads, 0, 3),
    gameType: enumValue(raw.gameType, SCENARIO_GAME_TYPES.map(v => v.id), d.gameType),
    vehicles: bool(raw.vehicles, d.vehicles), vehicleCount: integer(raw.vehicleCount, d.vehicleCount, 0, 2),
    vehicleType: enumValue(raw.vehicleType, ['tank', 'apc', 'mixed'], d.vehicleType),
    vehicleClass: enumValue(raw.vehicleClass, ['mixed', 'recon', 'light', 'medium', 'heavy', 'apc'], raw.vehicleType === 'apc' ? 'apc' : d.vehicleClass),
    vehicleDifficulty: enumValue(raw.vehicleDifficulty, ['basic', 'medium', 'hardcore'], d.vehicleDifficulty),
    civilians: bool(raw.civilians, d.civilians), civilianCount: integer(raw.civilianCount, d.civilianCount, 0, 24),
    timeLimit: integer(raw.timeLimit, d.timeLimit, 0, 3600), scoreLimit: integer(raw.scoreLimit, d.scoreLimit, 5, 300),
    tickets: integer(raw.tickets, d.tickets, 0, 30), loadoutPreset: preset, loadouts: { blue: cleanRoles('blue'), red: cleanRoles('red') },
    buildingDurability: Math.round(clamp(numeric(raw.buildingDurability, d.buildingDurability), .5, 2) * 100) / 100,
    artilleryBudget: integer(raw.artilleryBudget, d.artilleryBudget, 0, 10),
    reinforcementLimit: integer(raw.reinforcementLimit, d.reinforcementLimit, 0, 5),
  };
  for (const key of ['friendlyFire', 'suppression', 'dynamicEvents', 'destruction', 'buildingCollapse', 'artillery', 'airSupport', 'reinforcements', 'revives', 'fogOfWar']) config[key] = bool(raw[key], d[key]);
  if (config.gameType === 'survival') config.timeLimit = Math.max(60, config.timeLimit || 300);
  if (config.playMode === 'spectate') config.aiFill = true;
  else config.observerMode = 'free';
  if (!config.destruction) config.buildingCollapse = false;
  if (config.gameType === 'demolition') { config.destruction = true; config.buildingCollapse = true; }
  return config;
}

export function createScenarioRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let n = Math.imul(state ^ state >>> 15, state | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}

function buildMap(config) {
  const rng=createScenarioRandom(config.mapSeed^0x91e10da5),pick=values=>values[Math.floor(rng()*values.length)];
  const layout=createScenarioLayout(config,rng),{width,height}=layout;
  const environment={urban:'urban',rural:'hedgerow',industrial:'industrial',river:'river'}[config.mapType];
  const world={width,height,environment,biome:environment,buildings:[],roads:layout.roads,roadGraph:layout.roadGraph,
    props:[],terrain:layout.terrain,navigationSolids:layout.navigationSolids,structuralSolids:layout.structuralSolids,streetSolids:[],
    districts:[],ambientFires:[],reservedRoutes:layout.roads.map(r=>({...r,id:r.id+':clear-lane'})),
    scenerySites:[],fieldTraffic:{},landmarks:[],geometryRevision:0,
    layout:{id:layout.id,label:SCENARIO_MAP_LAYOUTS.find(item=>item.id===layout.id).label,version:1,crossings:layout.crossings,enclosures:layout.enclosures,
      sites:layout.sites.map(site=>({...site})),objectiveSites:layout.objectiveSites.map(site=>({...site}))},
    destructionOptions:{enabled:config.destruction,collapse:config.buildingCollapse,durability:config.buildingDurability}};
  const homes=[layout.anchors.blue,layout.anchors.red];
  const nearHome=(r,pad=0)=>homes.some(p=>overlap(r,{x:p.x-150-pad,y:p.y-160-pad,w:300+pad*2,h:320+pad*2}));
  const hitsWater=(r,pad=0)=>world.navigationSolids.some(w=>overlap(r,w,pad));
  const roadDistance=p=>Math.min(...world.roads.filter(r=>!r.footOnly).map(r=>distanceToRoad(p,r)));
  const buildingClear=r=>r.x>=60&&r.y>=70&&r.x+r.w<=width-60&&r.y+r.h<=height-70&&!nearHome(r,28)&&
    !world.roads.some(road=>roadOverlapsRect(road,r,32))&&!hitsWater(r,25)&&
    !world.structuralSolids.some(solid=>overlap(r,solid,25)||overlap({x:r.x+r.w/2-65,y:r.y-60,w:130,h:r.h+120},solid))&&
    !world.navigationSolids.some(solid=>[r.y-40,r.y+r.h+52].some(y=>[-20,20].some(dx=>solidContainsPoint(solid,{x:r.x+r.w/2+dx,y},16))))&&
    !world.buildings.some(other=>overlap(r,other,64))&&roadDistance({x:r.x+r.w/2,y:r.y+r.h+48})<430;
  for(const site of layout.sites) {
    if(site.kind==='crossing')continue;
    const size=config.mapType==='industrial'?460:380,enclosure=layout.enclosures.find(item=>item.siteId===site.id);
    world.districts.push({id:site.id,...(enclosure?{x:enclosure.x,y:enclosure.y,w:enclosure.w,h:enclosure.h}:{x:site.x-size/2,y:site.y-size/2,w:size,h:size}),kind:config.mapType==='industrial'?'workshop':'residential',tone:rng(),variant:'generated',surface:'dust'});
  }
  const density={settlements:.7,'old-town':1.75,radial:1,valley:.65,'braided-river':.7,compounds:1}[layout.id];
  const target=Math.min(layout.id==='old-town'?48:36,Math.max(6,Math.round(width/160*density)));
  for(let attempt=0;attempt<target*110&&world.buildings.length<target;attempt++) {
    const site=layout.sites[attempt%layout.sites.length];
    const a=rng()*Math.PI*2,reach=150+rng()*Math.min(470,width*.18);
    const compact=layout.id==='old-town'||layout.id==='compounds'&&attempt<target*60;
    const w=snap(compact?120+rng()*40:(config.mapType==='industrial'?190:130)+rng()*80),h=snap(compact?150+rng()*40:160+rng()*90);
    let x=snap(site.x+Math.cos(a)*reach-w/2),y=snap(site.y+Math.sin(a)*reach-h/2);
    if(layout.id==='old-town'&&attempt<target*65){x=snap(width*(.25+rng()*.5)-w/2);y=snap(height*(.24+rng()*.53)-h/2);}
    if(layout.id==='compounds'&&attempt<target*60){const enclosure=layout.enclosures[attempt%layout.enclosures.length];x=snap(enclosure.x+35+rng()*Math.max(1,enclosure.w-w-70));y=snap(enclosure.y+55+rng()*Math.max(1,enclosure.h-h-110));}
    const rect={x,y,w,h};
    if(!buildingClear(rect))continue;
    const timber=config.mapType==='rural'&&rng()<.65,style=timber?'barn':config.mapType==='industrial'?'workshop':pick(['plaster','masonry']);
    const material=timber?'timber':config.mapType==='industrial'&&rng()<.4?'concrete':'masonry';
    world.buildings.push({id:'building-'+world.buildings.length,...rect,style,material,tone:rng(),variation:rng(),districtId:site.id,districtKind:config.mapType==='industrial'?'workshop':'residential'});
  }
  // Sparse small maps must still have a legitimate demolition structure.
  if(!world.buildings.length)for(let y=80;y<height-250&&!world.buildings.length;y+=40)for(let x=80;x<width-220;x+=40){
    const r={x,y,w:160,h:180};if(!buildingClear(r))continue;
    world.buildings.push({id:'building-fallback',...r,style:'masonry',material:'masonry',tone:.5,variation:.5,districtId:'outer-settlement',districtKind:'residential'});break;
  }
  // Planned compound walls already own their geometry budget; ordinary cover
  // can never consume it first and leave later sites without a perimeter.
  const cover=[...world.structuralSolids];
  const addCover=(id,r,kind,material,prop=false)=>{
    if(cover.length>=SCENARIO_LIMITS.maxCover||r.x<36||r.y<36||r.x+r.w>width-36||r.y+r.h>height-36||nearHome(r,35)||
      world.roads.some(road=>roadOverlapsRect(road,r,30))||hitsWater(r,14)||world.buildings.some(b=>overlap(r,b,26))||cover.some(c=>overlap(r,c,18)))return false;
    // Keep both actual doors and their full approach strips usable.
    if(world.buildings.some(b=>overlap(r,{x:b.x+b.w/2-68,y:b.y-95,w:136,h:b.h+190})))return false;
    cover.push(r);
    if(prop){const propId=id+':prop';world.props.push({id:propId,type:kind,x:r.x+r.w/2,y:r.y+r.h/2,w:r.w,h:r.h,angle:0,cover:true,bounds:{...r}});
      world.streetSolids.push({id,...r,kind:'street-cover',material,propId});
    }else{world.structuralSolids.push({id,...r,kind,material});world.terrain.push({id,...r,kind,material});}
    return true;
  };
  // Irregular field patches use polygon outlines; local rectangular buildings
  // stay aligned with their real doors/interiors, never merely rotated artwork.
  for(let i=0;i<Math.max(8,Math.round(width/130));i++){
    const x=80+rng()*(width-160),y=90+rng()*(height-180),w=100+rng()*240,h=90+rng()*180;
    const points=[{x:x-w*.45,y:y-h*.4},{x:x+w*.35,y:y-h*.5},{x:x+w*.5,y:y+h*.25},{x:x-w*.25,y:y+h*.5}].map(p=>point(clamp(p.x,35,width-35),clamp(p.y,35,height-35)));
    const rect=shapeBounds(points);
    if(hitsWater(rect)||world.buildings.some(b=>overlap(rect,b,12)))continue;
    const kind=config.mapType==='rural'?rng()<.25?'orchard':'field':config.mapType==='industrial'?'yard':'dust';
    world.terrain.push({id:'ground-patch-'+i,...rect,points,kind,orientation:rng()<.5?'vertical':'horizontal'});
  }
  for(let attempt=0;attempt<target*30&&cover.length<Math.min(74,target*3);attempt++){
    const site=layout.sites[attempt%layout.sites.length],a=rng()*Math.PI*2,reach=130+rng()*Math.min(550,width*.2),vertical=rng()<.5;
    const long=65+Math.floor(rng()*95),short=22;
    const rect={x:snap(site.x+Math.cos(a)*reach),y:snap(site.y+Math.sin(a)*reach),w:vertical?short:long,h:vertical?long:short};
    const choices=config.mapType==='rural'?[['hedge','wood'],['wall','stone'],['barricade','sandbag']]:
      config.mapType==='industrial'?[['wall','concrete'],['railcar','metal'],['crate','wood']]:[['wall','stone'],['barricade','sandbag'],['crate','wood']];
    const [kind,material]=choices[attempt%choices.length];
    addCover('shoulder-'+attempt,rect,kind,material,['crate','barricade'].includes(kind));
  }
  for(const site of layout.sites)world.scenerySites.push(point(site.x,site.y));
  prepareBuildingInteriors(world);
  Object.assign(world,{layoutVersion:5,layoutSeed:config.mapSeed,layoutMission:-1});
  const teamSpawns=(home,sign)=>[{x:home.x,y:home.y-52},{x:home.x+sign*52,y:home.y-52},{x:home.x,y:home.y+52},{x:home.x+sign*52,y:home.y+52}];
  const spawns={blue:teamSpawns(layout.anchors.blue,1),red:teamSpawns(layout.anchors.red,-1)};
  const intersections=layout.roadGraph.nodes.filter(p=>isScenarioPointWalkable(world,p,16)).map(p=>point(p.x,p.y));
  const center=point(layout.anchors.center.x,layout.anchors.center.y);
  world.landmarks=[{name:'Blue assembly',x:homes[0].x,y:homes[0].y+115},{name:'Red assembly',x:homes[1].x,y:homes[1].y+115},...layout.landmarks];
  world.missionLayout={id:'scenario-'+config.mapSeed,topology:'generated-'+layout.id,insertion:clone(spawns.blue),
    anchors:{blue:clone(homes[0]),red:clone(homes[1]),center},landmarks:clone(world.landmarks),civilianSpawns:[],fieldRoutes:{},resident:center,environment};
  return{world,spawns,intersections,center,anchors:layout.anchors,objectiveSites:layout.objectiveSites};
}

/** Public point query used by previews and tests; movement-only water is
 * intentionally separate from walls that block bullets and visibility. */
export function isScenarioPointWalkable(world, p, radius = 16) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < radius + 12 || p.y < radius + 12 ||
    p.x > world.width - radius - 12 || p.y > world.height - radius - 12) return false;
  return !getMovementSolids(world).some(r => solidContainsPoint(r,p,radius));
}

function clearSegment(world,a,b,radius) {
  return !getMovementSolids(world).some(r=>Number.isFinite(segmentSolidEntry(a,b,r,radius)));
}

/** Armor follows connected road centerlines instead of driving diagonally
 * through buildings. The destination is the closest road position, so a tank
 * never tries to enter an infantry doorway to reach a demolition interaction.
 * Recalculate when the assigned goal changes, not on every simulation tick. */
export function scenarioVehicleRoute(world, from, target, clearance = 58) {
  if (!world || !from || !target || ![from.x, from.y, target.x, target.y].every(Number.isFinite)) return [];
  if (world.roadGraph && world.roads?.some(r=>r.points?.length)) return organicVehicleRoute(world,from,target,clearance);
  const roads = (world.roads || []).filter(r => r.w >= clearance * 2 && r.h >= clearance * 2).map(r => ({ ...r, horizontal: r.w > r.h }));
  const nodes = [], byPoint = new Map(), roadNodes = roads.map(() => []);
  const add = (p, roadIndexes) => {
    const key = `${p.x.toFixed(3)}:${p.y.toFixed(3)}`;
    let id = byPoint.get(key);
    if (id === undefined) { id = nodes.length; byPoint.set(key, id); nodes.push({ ...p, edges: [], distance: Infinity, previous: null }); }
    for (const roadIndex of roadIndexes) if (!roadNodes[roadIndex].includes(id)) roadNodes[roadIndex].push(id);
    return id;
  };
  const project = (road, p) => road.horizontal
    ? { x: clamp(p.x, Math.max(road.x, clearance + 12), Math.min(road.x + road.w, world.width - clearance - 12)), y: road.y + road.h / 2 }
    : { x: road.x + road.w / 2, y: clamp(p.y, Math.max(road.y, clearance + 12), Math.min(road.y + road.h, world.height - clearance - 12)) };
  const starts = [], ends = [];
  roads.forEach((r, i) => { starts.push(add(project(r, from), [i])); ends.push(add(project(r, target), [i])); });
  for (let i = 0; i < roads.length; i++) for (let j = i + 1; j < roads.length; j++) {
    const a = roads[i], b = roads[j]; if (a.horizontal === b.horizontal) continue;
    const horizontal = a.horizontal ? a : b, vertical = a.horizontal ? b : a;
    const p = { x: vertical.x + vertical.w / 2, y: horizontal.y + horizontal.h / 2 };
    if (p.x >= horizontal.x && p.x <= horizontal.x + horizontal.w && p.y >= vertical.y && p.y <= vertical.y + vertical.h) add(p, [i, j]);
  }
  roads.forEach((road, index) => {
    const ordered = roadNodes[index].sort((a, b) => road.horizontal ? nodes[a].x - nodes[b].x : nodes[a].y - nodes[b].y);
    for (let i = 1; i < ordered.length; i++) {
      const a = ordered[i - 1], b = ordered[i];
      if (!clearSegment(world, nodes[a], nodes[b], clearance)) continue;
      const length = distance(nodes[a], nodes[b]); nodes[a].edges.push({ id: b, length }); nodes[b].edges.push({ id: a, length });
    }
  });
  const start = starts.filter(i => isScenarioPointWalkable(world, nodes[i], clearance) && clearSegment(world, from, nodes[i], clearance))
    .sort((a, b) => distance(nodes[a], from) - distance(nodes[b], from))[0];
  if (start === undefined) return [];
  nodes[start].distance = 0;
  const visited = new Set();
  for (let count = 0; count < nodes.length; count++) {
    let current = null;
    for (let i = 0; i < nodes.length; i++) if (!visited.has(i) && Number.isFinite(nodes[i].distance) && (current === null || nodes[i].distance < nodes[current].distance)) current = i;
    if (current === null) break;
    visited.add(current);
    for (const edge of nodes[current].edges) if (nodes[current].distance + edge.length < nodes[edge.id].distance) {
      nodes[edge.id].distance = nodes[current].distance + edge.length; nodes[edge.id].previous = current;
    }
  }
  const end = ends.filter(i => Number.isFinite(nodes[i].distance) && isScenarioPointWalkable(world, nodes[i], clearance))
    .sort((a, b) => distance(nodes[a], target) - distance(nodes[b], target) || nodes[a].distance - nodes[b].distance)[0];
  if (end === undefined) return [];
  const route = []; let cursor = end;
  while (cursor !== null) { route.unshift(point(nodes[cursor].x, nodes[cursor].y)); cursor = nodes[cursor].previous; }
  return route.filter((p, i) => i > 0 || distance(p, from) > 8);
}

const roadRouteCache=new WeakMap();
function organicVehicleRoute(world,from,target,clearance) {
  const graph=world.roadGraph;
  if(!graph?.nodes?.length||!graph?.edges?.length)return [];
  let cache=roadRouteCache.get(world);
  const solids=getMovementSolids(world);
  if(!cache||cache.graph!==graph||cache.revision!==world.geometryRevision||cache.solids!==solids){
    cache={graph,revision:world.geometryRevision,solids,radii:new Map()};roadRouteCache.set(world,cache);
  }
  const radius=Math.ceil(clearance);
  let network=cache.radii.get(radius);
  if(!network){
    const nodes=graph.nodes.map(p=>({x:p.x,y:p.y})),edges=[],adj=nodes.map(()=>[]);
    for(const edge of graph.edges){
      if(edge.footOnly||edge.width<radius*2+6)continue;
      const a=nodes[edge.a],b=nodes[edge.b];
      if(!isScenarioPointWalkable(world,a,radius)||!isScenarioPointWalkable(world,b,radius)||!clearSegment(world,a,b,radius))continue;
      const length=distance(a,b);edges.push({...edge,length});adj[edge.a].push({id:edge.b,length});adj[edge.b].push({id:edge.a,length});
    }
    network={nodes,edges,adj};cache.radii.set(radius,network);
  }
  const{nodes,edges,adj}=network;
  const candidates=nodes.map((p,i)=>({p,i,d:distance(p,from)})).filter(v=>adj[v.i].length).sort((a,b)=>a.d-b.d);
  const start=candidates.find(v=>clearSegment(world,from,v.p,radius));
  if(!start)return [];
  const costs=new Float64Array(nodes.length).fill(Infinity),previous=new Int32Array(nodes.length).fill(-1),visited=new Uint8Array(nodes.length);
  costs[start.i]=start.d;
  for(let count=0;count<nodes.length;count++){
    let at=-1;
    for(let i=0;i<nodes.length;i++)if(!visited[i]&&(at<0||costs[i]<costs[at]))at=i;
    if(at<0||!Number.isFinite(costs[at]))break;visited[at]=1;
    for(const edge of adj[at])if(costs[at]+edge.length<costs[edge.id]){costs[edge.id]=costs[at]+edge.length;previous[edge.id]=at;}
  }
  let end=null;
  for(const edge of edges){
    const a=nodes[edge.a],b=nodes[edge.b],dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;
    const t=l?clamp(((target.x-a.x)*dx+(target.y-a.y)*dy)/l,0,1):0,p={x:a.x+dx*t,y:a.y+dy*t};
    if(!isScenarioPointWalkable(world,p,radius))continue;
    const aCost=costs[edge.a]+edge.length*t,bCost=costs[edge.b]+edge.length*(1-t),cost=Math.min(aCost,bCost);
    if(!Number.isFinite(cost))continue;
    const d=distance(target,p),id=aCost<=bCost?edge.a:edge.b;
    if(!end||d<end.d-.01||Math.abs(d-end.d)<.01&&cost<end.cost)end={p,d,id,cost};
  }
  if(!end)return [];
  const route=[];let cursor=end.id;
  while(cursor>=0){route.unshift(point(nodes[cursor].x,nodes[cursor].y));cursor=previous[cursor];}
  if(!route.length||distance(route.at(-1),end.p)>1)route.push(point(end.p.x,end.p.y));
  return route.filter((p,i)=>i>0||distance(from,p)>8);
}

function safePoint(world, preferred, fallbacks, radius = 16) {
  if (isScenarioPointWalkable(world, preferred, radius)) return point(preferred.x, preferred.y);
  const choices = [...fallbacks].sort((a, b) => distance(a, preferred) - distance(b, preferred));
  const found = choices.find(p => isScenarioPointWalkable(world, p, radius));
  if (!found) throw new Error('Generated scenario has no connected placement point.');
  return point(found.x, found.y);
}

function missionText(config) {
  const timer = config.timeLimit ? `${Math.ceil(config.timeLimit / 60)} minutes` : 'No time limit';
  const details = {
    elimination: { title: 'Elimination', goal: 'Defeat the opposing force.', victory: 'The opposing team has no standing troops or remaining reinforcement tickets.', defeat: 'Your team runs out of standing troops and reinforcement tickets.' },
    sectors: { title: 'Sector control', goal: `Capture and hold sectors to score ${config.scoreLimit} points.`, victory: `Reach ${config.scoreLimit} points or lead when time expires.`, defeat: 'The other team reaches the score target or leads at the time limit.' },
    recovery: { title: 'Recover & extract', goal: 'Recover the marked case and return it to your assembly point.', victory: 'A team member delivers the recovered case to your extraction point.', defeat: 'The other team extracts the case or your force is exhausted.' },
    survival: { title: 'Hold out', goal: `Blue holds the defense for ${timer}; Red attacks.`, victory: 'Blue survives until the timer ends; Red wins by breaking the defense first.', defeat: 'Blue loses its defense before time expires; Red runs out of time.' },
    demolition: { title: 'Demolition', goal: 'Blue attacks the marked structure. Red defends it.', victory: 'Blue destroys the structure or detonates its planted charge. Red holds until time expires.', defeat: 'Blue is defeated or runs out of time. Red loses the marked structure.' },
  };
  return { ...details[config.gameType], timer };
}

/** Generates a fresh, JSON-safe map and briefing. This never changes a campaign
 * save and never reads the clock or global Math.random(). */
export function generateScenario(rawConfig = {}, seedOverride) {
  const config = normalizeScenarioConfig(seedOverride === undefined ? rawConfig : { ...rawConfig, seed: seedOverride });
  const rng = createScenarioRandom(config.seed ^ 0xa341316c);
  if (config.loadoutPreset === 'random') {
    const roles = Object.keys(SQUAD_ROLES);
    const rolled = Array.from({ length: 4 }, (_, i) => i === 2 ? 'medic' : roles[Math.floor(rng() * roles.length)]);
    config.loadouts = { blue: [...rolled], red: [...rolled] };
  }
  const { world, spawns, intersections, center, anchors, objectiveSites } = buildMap(config);
  const sideSpawns = { blue: [], red: [] };
  for (const team of ['blue', 'red']) {
    const home=anchors[team],sign=team==='blue'?1:-1;
    for(let i=0;i<9;i++)sideSpawns[team].push(safePoint(world,{x:home.x+sign*(38+(i%3)*38),y:home.y+(Math.floor(i/3)-1)*70},intersections));
  }
  const objective = (id, kind, preferred, extra = {}) => ({ id, kind, ...safePoint(world, preferred, intersections), radius: 92, ...extra });
  let objectives;
  if (config.gameType === 'sectors') {
    objectives=objectiveSites.map((site,i)=>objective('sector-'+String.fromCharCode(97+i),'sector',site,{label:String.fromCharCode(65+i)+' · '+site.name}));
  } else if (config.gameType === 'demolition') {
    const roadDistance=building=>Math.min(...world.roads.filter(road=>!road.footOnly).map(road=>distanceToRoad({x:building.doors[1].x,y:building.doors[1].y+48},road)));
    const nearby=world.buildings.filter(building=>roadDistance(building)<270);
    const targets = (nearby.length?nearby:[...world.buildings].sort((a,b)=>roadDistance(a)-roadDistance(b)).slice(0,1))
      .sort((a, b) => distance({ x: a.x + a.w / 2, y: a.y + a.h / 2 }, center) - distance({ x: b.x + b.w / 2, y: b.y + b.h / 2 }, center));
    const building = targets[Math.floor(rng() * Math.min(3, targets.length))];
    const door = building?.doors?.find(d => d.side === 'south');
    objectives = [objective('demolition-target', 'demolition', door ? { x: door.x, y: door.y + 48 } : center,
      { label: 'Target structure', radius: 84, buildingId: building?.id || null, health: 240 })];
  } else if (config.gameType === 'recovery') objectives = [objective('recovery-case', 'recovery', center, { label: 'Recovery case', radius: 58 })];
  else if (config.gameType === 'survival') objectives = [objective('defense', 'defense', center, { label: 'Defense point', radius: 130 })];
  else objectives = [objective('contact', 'elimination', center, { label: 'Contact area', radius: 100 })];

  const civilianSpawns = [], allPositions = [...spawns.blue, ...spawns.red];
  if (config.civilians) for (let i = 0; i < config.civilianCount; i++) {
    const base = intersections[(i + Math.floor(rng() * intersections.length)) % intersections.length];
    let p = safePoint(world, { x: base.x + (i % 2 ? -64 : 64), y: base.y + (i % 3 - 1) * 54 }, intersections, 16);
    for (let attempt = 0; attempt < 12 && allPositions.some(a => distance(a, p) < 30); attempt++)
      p = safePoint(world, { x: base.x + (attempt % 2 ? -1 : 1) * (36 + attempt * 7), y: base.y + (attempt - 5) * 12 }, intersections, 16);
    const shelterBuilding = [...world.buildings].filter(b => b.doors?.length).sort((a, b) => distance(a.doors[0].inside, p) - distance(b.doors[0].inside, p))[0];
    civilianSpawns.push({ ...p, shelter: shelterBuilding ? clone(shelterBuilding.doors[0].inside) : clone(p) });
    allPositions.push(p);
  }
  const vehicleSpawns = { blue: [], red: [] };
  const vehicleNodeIds=new Set(world.roadGraph.edges.filter(edge=>!edge.footOnly&&edge.width>=122).flatMap(edge=>[edge.a,edge.b]));
  const vehiclePositions=world.roadGraph.nodes.filter(node=>vehicleNodeIds.has(node.id));
  if (config.vehicles) for (const team of ['blue', 'red']) for (let i = 0; i < config.vehicleCount; i++) {
    // The first vehicle is a usable crew pickup at the main assembly. Extra
    // armor starts on another connected road so it cannot block that pickup.
    const home=anchors[team];
    const extra=vehiclePositions.filter(p=>distance(p,home)>230&&distance(p,home)<500&&isScenarioPointWalkable(world,p,58)).sort((a,b)=>distance(a,home)-distance(b,home))[0];
    const p=safePoint(world,i===0?home:extra||{x:home.x,y:home.y+230},vehiclePositions,58);
    // Match the role on each side; the actual chassis and handling are asymmetric.
    const classes = config.vehicleType === 'tank' ? ['medium', 'light', 'heavy', 'recon'] : ['medium', 'apc', 'recon', 'light', 'heavy'];
    const vehicleClass = config.vehicleClass !== 'mixed' ? config.vehicleClass : config.vehicleType === 'apc' ? 'apc' : classes[(config.seed + i * 2) % classes.length];
    vehicleSpawns[team].push({ id: `${team}-vehicle-${i}`, ...p, kind: vehicleClass === 'apc' ? 'apc' : 'tank', vehicleClass, angle: team === 'blue' ? 0 : Math.PI });
  }
  world.missionLayout.civilianSpawns = clone(civilianSpawns);
  world.missionLayout.anchors.extraction = clone(world.missionLayout.anchors[config.team]);
  const text = missionText(config), mapLabel = SCENARIO_MAP_TYPES.find(v => v.id === config.mapType).label;
  const notes = [];
  if (config.gameType === 'survival' && !numeric(rawConfig?.timeLimit, DEFAULT_SCENARIO_CONFIG.timeLimit)) notes.push('Hold out uses a five-minute timer when unlimited time is selected.');
  if (config.gameType === 'demolition') notes.push('Demolition requires environmental destruction and building collapse.');
  if (config.playMode === 'spectate') notes.push('Both four-person squads are computer controlled.');
  if (world.layout.crossings.length) notes.push(`${world.layout.crossings.length} open vehicle crossings preserve routes between the banks.`);
  notes.push(`${world.layout.label} · connected vehicle roads, infantry passages and named landmarks.`);
  if (config.buildingCollapse) notes.push('Heavy explosive damage can collapse structures and kill people inside.');
  if (config.vehicles) notes.push(`${config.vehicleDifficulty[0].toUpperCase() + config.vehicleDifficulty.slice(1)} vehicle operation · ${config.vehicleCount} armored vehicle${config.vehicleCount === 1 ? '' : 's'} per team · finite ammunition and team service supplies.`);
  const crewCount = ['blue','red'].reduce((count,team)=>count + Math.max(0,vehicleSpawns[team].length -
    (config.playMode!=='spectate'&&(config.playMode==='versus'||team===config.team)?1:0))*2,0);
  const summary = { ...text, mapLabel, layoutLabel:world.layout.label, layoutId:world.layout.id, seedLabel: `Map ${config.mapSeed} · Orders ${config.seed}`, width: world.width, height: world.height,
    combatants: 8 + (config.alliedSquads + config.enemySquads) * 3 + crewCount, vehicles: vehicleSpawns.blue.length + vehicleSpawns.red.length,
    civilians: civilianSpawns.length, notes };
  const mission = { id: 'random-scenario', title: text.title, name: text.title, description: text.goal, objective: text.goal,
    night: config.timeOfDay === 'night', timeOfDay: config.timeOfDay, lighting: config.timeOfDay === 'dusk' ? 'late-afternoon' : config.timeOfDay,
    environment: world.environment, difficulty: 'custom',
    victory: text.victory, defeat: text.defeat, scenario: true };
  return { version: 1, config, seed: config.seed, mapSeed: config.mapSeed, world, spawns, objectives, civilianSpawns,
    vehicleSpawns, fieldSquadSpawns: sideSpawns, mission, summary };
}
