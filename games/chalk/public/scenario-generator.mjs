/** Seeded, bounded battlefield generation shared by local play and the server.
 * Layout randomness is deliberately independent of scenario randomness: changing
 * orders, teams or loadouts never moves a wall on a retained map seed.
 */
import { prepareBuildingInteriors, getMovementSolids } from './building-geometry.mjs';
import { SQUAD_ROLES } from './squad-roles.mjs';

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
  { id: 'urban', label: 'Town blocks', description: 'Interiors, alleys, masonry and intersecting streets.' },
  { id: 'rural', label: 'Fields & farmhouses', description: 'Open fields, timber barns, hedges and farm lanes.' },
  { id: 'industrial', label: 'Industrial quarter', description: 'Warehouses, concrete walls, metal cover and freight yards.' },
  { id: 'river', label: 'River crossings', description: 'Two banks connected by several permanent crossing routes.' },
]);
export const SCENARIO_GAME_TYPES = freeze([
  { id: 'elimination', label: 'Elimination', goal: 'Exhaust the opposing team and its available reinforcements.' },
  { id: 'sectors', label: 'Sector control', goal: 'Capture sectors and hold them to reach the score target.' },
  { id: 'recovery', label: 'Recover & extract', goal: 'Recover the case and carry it back to your team’s extraction point.' },
  { id: 'survival', label: 'Hold out', goal: 'Blue must defend the position until the timer expires. Red must break the defense.' },
  { id: 'demolition', label: 'Demolition', goal: 'Blue must destroy the marked building or plant a charge. Red must protect it.' },
]);
export const SCENARIO_PLAY_MODES = freeze([
  { id: 'solo', label: 'Solo with computers' }, { id: 'coop', label: 'Co-op against computers' },
  { id: 'versus', label: 'Two teams · up to 4v4' }, { id: 'spectate', label: 'Computers only' },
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
  version: 1, seed: 20261212, mapSeed: 20261212, mapType: 'urban', mapSize: 2600,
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
  { id: 'four-v-four', name: '4v4 match', label: '4v4 match', description: 'Two four-person teams with computer fill for empty places.',
    config: { playMode: 'versus', humansPerTeam: 4, aiFill: true, gameType: 'sectors', mapType: 'urban', mapSize: 2600, alliedSquads: 0, enemySquads: 0, vehicles: false, civilians: false, artillery: false, dynamicEvents: false, timeLimit: 600 } },
  { id: 'watch-battle', name: 'Watch a battle', label: 'Watch a battle', description: 'Let two computer forces fight a generated battle.',
    config: { playMode: 'spectate', gameType: 'sectors', mapType: 'rural', mapSize: 3000, alliedSquads: 2, enemySquads: 2, vehicles: true, vehicleCount: 1, timeLimit: 600 } },
  { id: 'civilian-observer', name: 'Caught in the crossfire', label: 'Civilian observer', description: 'An unarmed civilian sees and hears the battle from the ground. Death returns to the free observer camera.',
    config: { playMode: 'spectate', observerMode: 'civilian', gameType: 'sectors', mapType: 'urban', mapSize: 2600, alliedSquads: 1, enemySquads: 1, civilians: true, civilianCount: 10, timeLimit: 600 } },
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

function laneCenters(extent, count, random) {
  const start = 180, end = extent - 180, step = (end - start) / (count - 1);
  return Array.from({ length: count }, (_, i) => snap(start + step * i + (i && i < count - 1 ? (random() - .5) * Math.min(80, step * .12) : 0)));
}

function buildMap(config) {
  const rng = createScenarioRandom(config.mapSeed ^ 0x91e10da5), pick = values => values[Math.floor(rng() * values.length)];
  const width = config.mapSize, height = Math.round(width * .8 / 40) * 40;
  const xs = laneCenters(width, clamp(Math.floor(width / 650) + 1, 3, 7), rng);
  const ys = laneCenters(height, clamp(Math.floor(height / 550) + 1, 3, 6), rng);
  const roadWidth = config.mapType === 'industrial' ? 200 : 180;
  const riverWidth = config.mapType === 'river' ? 180 : 0, riverX = snap(width / 2 - riverWidth / 2);
  const river = riverWidth ? { x: riverX, y: 0, w: riverWidth, h: height } : null;
  const environment = { urban: 'urban', rural: 'hedgerow', industrial: 'industrial', river: 'river' }[config.mapType];
  const world = { width, height, environment, biome: environment, buildings: [], roads: [], props: [], terrain: [],
    navigationSolids: [], structuralSolids: [], streetSolids: [], districts: [], ambientFires: [],
    reservedRoutes: [], scenerySites: [], fieldTraffic: {}, landmarks: [], geometryRevision: 0,
    destructionOptions: { enabled: config.destruction, collapse: config.buildingCollapse, durability: config.buildingDurability } };
  const makeRoad = (id, x, y, w, h) => {
    world.roads.push({ id, x, y, w, h });
    world.reservedRoutes.push({ id: `${id}:clear-lane`, x, y, w, h });
  };
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    if (!river || Math.abs(x - width / 2) > riverWidth / 2 + roadWidth / 2 + 20) makeRoad(`avenue-${i}`, x - roadWidth / 2, 0, roadWidth, height);
  }
  ys.forEach((y, i) => makeRoad(`crossing-${i}`, 0, y - roadWidth / 2, width, roadWidth));
  if (river) {
    world.terrain.push({ ...river, id: 'river', kind: 'river' });
    let previous = 0;
    ys.forEach((y, i) => {
      const top = y - roadWidth / 2;
      if (top > previous) world.navigationSolids.push({ id: `river-section-${i}`, x: riverX, y: previous, w: riverWidth, h: top - previous, kind: 'impassable-ground' });
      world.terrain.push({ id: `crossing-span-${i}`, kind: 'bridge', x: riverX - 28, y: top, w: riverWidth + 56, h: roadWidth });
      previous = y + roadWidth / 2;
    });
    if (previous < height) world.navigationSolids.push({ id: 'river-section-last', x: riverX, y: previous, w: riverWidth, h: height - previous, kind: 'impassable-ground' });
  }
  const coverRects = [];
  const addCover = (id, rect, kind, material, useProp = false) => {
    if (world.structuralSolids.length + world.streetSolids.length >= SCENARIO_LIMITS.maxCover ||
      world.roads.some(road => overlap(rect, road, 26)) || river && overlap(rect, river, 30) ||
      world.buildings.some(b => overlap(rect, b, 24)) || coverRects.some(other => overlap(rect, other, 18))) return false;
    // Never obstruct a building's full north/south approach.
    if (world.buildings.some(b => overlap(rect, { x: b.x + b.w / 2 - 70, y: b.y - 70, w: 140, h: b.h + 140 }))) return false;
    coverRects.push(rect);
    if (useProp) {
      const propId = `${id}:prop`;
      world.props.push({ id: propId, type: kind, x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, w: rect.w, h: rect.h, angle: 0, cover: true, bounds: { ...rect } });
      world.streetSolids.push({ id, ...rect, kind: 'street-cover', material, propId });
    } else {
      world.structuralSolids.push({ id, ...rect, kind, material });
      world.terrain.push({ id, ...rect, kind, material });
    }
    return true;
  };
  const blocks = [];
  for (let row = 0; row < ys.length - 1; row++) for (let col = 0; col < xs.length - 1; col++) {
    const margin = roadWidth / 2 + 40;
    const block = { id: `block-${row}-${col}`, x: xs[col] + margin, y: ys[row] + margin,
      w: xs[col + 1] - xs[col] - margin * 2, h: ys[row + 1] - ys[row] - margin * 2, row, col };
    if (block.w < 130 || block.h < 160) continue;
    blocks.push(block);
    const open = row === 0 && col === 0 || config.mapType === 'rural' && rng() < .47 || config.mapType === 'industrial' && rng() < .2;
    const districtKind = config.mapType === 'industrial' ? 'workshop' : 'residential';
    world.districts.push({ ...block, kind: districtKind, tone: rng(), variant: 'generated', surface: 'dust' });
    if (open) {
      world.terrain.push({ ...block, id: `${block.id}:field`, kind: config.mapType === 'rural' ? rng() < .25 ? 'orchard' : 'field' : 'yard', orientation: row % 2 ? 'vertical' : 'horizontal' });
      continue;
    }
    const buildingWidth = Math.min(block.w, snap(config.mapType === 'industrial' ? 220 + rng() * 160 : 160 + rng() * 120));
    const buildingHeight = Math.min(block.h, snap(160 + rng() * (config.mapType === 'industrial' ? 160 : 100)));
    const bx = snap(block.x + (block.w - buildingWidth) * rng()), by = snap(block.y + (block.h - buildingHeight) * rng());
    const footprint = { x: bx, y: by, w: buildingWidth, h: buildingHeight };
    if (river && overlap(footprint, river, 45)) continue;
    const timber = config.mapType === 'rural' && rng() < .65;
    const style = timber ? 'barn' : config.mapType === 'industrial' ? 'workshop' : pick(['plaster', 'masonry']);
    const material = timber ? 'timber' : config.mapType === 'industrial' && rng() < .4 ? 'concrete' : 'masonry';
    world.buildings.push({ id: `building-${row}-${col}`, ...footprint, style, material,
      tone: rng(), variation: rng(), districtId: block.id, districtKind });
  }
  // Guarantee a real demolition target even on sparse rural maps.
  if (!world.buildings.length) {
    const block = blocks.find(b => !river || !overlap(b, river, 40));
    if (block) world.buildings.push({ id: 'building-fallback', x: block.x, y: block.y, w: Math.min(200, block.w), h: Math.min(180, block.h),
      style: 'masonry', material: 'masonry', tone: .5, variation: .5, districtId: block.id, districtKind: 'residential' });
  }
  // Cover occupies block shoulders, leaving every avenue and doorway connected.
  for (const block of blocks) {
    const options = config.mapType === 'rural' ? [['hedge', 'wood'], ['wall', 'stone'], ['barricade', 'sandbag']]
      : config.mapType === 'industrial' ? [['wall', 'concrete'], ['railcar', 'metal'], ['crate', 'wood']]
      : [['wall', 'stone'], ['barricade', 'sandbag'], ['crate', 'wood'], ['wall', 'wood']];
    for (let k = 0; k < 3; k++) {
      const [kind, material] = options[(k + block.row + block.col) % options.length], vertical = rng() < .4;
      const long = Math.min(kind === 'crate' ? 54 : 80 + Math.floor(rng() * 80), vertical ? block.h - 20 : block.w - 20);
      const short = kind === 'crate' ? 42 : kind === 'railcar' ? 44 : 22;
      const rect = { x: snap(block.x + rng() * Math.max(0, block.w - (vertical ? short : long))),
        y: snap(block.y + rng() * Math.max(0, block.h - (vertical ? long : short))), w: vertical ? short : long, h: vertical ? long : short };
      addCover(`${block.id}:cover-${k}`, rect, kind, material, ['crate', 'barricade'].includes(kind));
    }
    const sx = snap(block.x + block.w / 2), sy = snap(block.y + block.h / 2);
    world.scenerySites.push(point(sx, sy));
    if (!world.buildings.some(b => overlap({ x: sx - 12, y: sy - 12, w: 24, h: 24 }, b)) && (!river || !overlap({ x: sx - 12, y: sy - 12, w: 24, h: 24 }, river)))
      world.props.push({ id: `${block.id}:debris`, type: 'debris', x: sx, y: sy, w: 12, h: 10, angle: rng() * Math.PI * 2 });
  }
  // No layoutVersion until after this call: the authored street-dressing helper
  // has fixed campaign placements, while this generator owns its own props.
  prepareBuildingInteriors(world);
  Object.assign(world, { layoutVersion: 4, layoutSeed: config.mapSeed, layoutMission: -1 });
  const middleY = ys[Math.floor(ys.length / 2)], leftX = xs[0], rightX = xs.at(-1);
  const teamSpawns = (x, sign) => [{ x, y: middleY - 52 }, { x: x + sign * 52, y: middleY - 52 }, { x, y: middleY + 52 }, { x: x + sign * 52, y: middleY + 52 }];
  const spawns = { blue: teamSpawns(leftX, 1), red: teamSpawns(rightX, -1) };
  const intersections = [];
  for (const y of ys) for (const x of xs) if (!river || Math.abs(x - width / 2) > riverWidth / 2 + 24 || Math.abs(y - middleY) < 1) intersections.push(point(x, y));
  const center = point(width / 2, middleY);
  world.landmarks = [{ name: 'Blue assembly', x: leftX, y: middleY + 120 }, { name: 'Red assembly', x: rightX, y: middleY + 120 },
    { name: river ? 'Central crossing' : 'Central junction', x: center.x, y: middleY + 115 }];
  world.missionLayout = { id: `scenario-${config.mapSeed}`, topology: `generated-${config.mapType}`, insertion: clone(spawns.blue),
    anchors: { blue: point(leftX, middleY), red: point(rightX, middleY), center }, landmarks: clone(world.landmarks),
    civilianSpawns: [], fieldRoutes: {}, resident: center, environment };
  return { world, xs, ys, spawns, intersections, center };
}

/** Public point query used by previews and tests; movement-only water is
 * intentionally separate from walls that block bullets and visibility. */
export function isScenarioPointWalkable(world, p, radius = 16) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < radius + 12 || p.y < radius + 12 ||
    p.x > world.width - radius - 12 || p.y > world.height - radius - 12) return false;
  return !getMovementSolids(world).some(r => p.x > r.x - radius && p.x < r.x + r.w + radius && p.y > r.y - radius && p.y < r.y + r.h + radius);
}

function clearSegment(world, a, b, radius) {
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const r of getMovementSolids(world)) {
    let lo = 0, hi = 1, intersects = true;
    for (const [origin, delta, low, high] of [[a.x, dx, r.x - radius, r.x + r.w + radius], [a.y, dy, r.y - radius, r.y + r.h + radius]]) {
      if (Math.abs(delta) < 1e-9) { if (origin <= low || origin >= high) { intersects = false; break; } }
      else { let first = (low - origin) / delta, last = (high - origin) / delta; if (first > last) [first, last] = [last, first];
        lo = Math.max(lo, first); hi = Math.min(hi, last); if (lo >= hi) { intersects = false; break; } }
    }
    if (intersects && hi > 0 && lo < 1) return false;
  }
  return true;
}

/** Armor follows connected road centerlines instead of driving diagonally
 * through buildings. The destination is the closest road position, so a tank
 * never tries to enter an infantry doorway to reach a demolition interaction.
 * Recalculate when the assigned goal changes, not on every simulation tick. */
export function scenarioVehicleRoute(world, from, target, clearance = 58) {
  if (!world || !from || !target || ![from.x, from.y, target.x, target.y].every(Number.isFinite)) return [];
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
  const { world, xs, ys, spawns, intersections, center } = buildMap(config);
  const sideSpawns = { blue: [], red: [] };
  for (const team of ['blue', 'red']) {
    const homeX = team === 'blue' ? xs[0] : xs.at(-1), sign = team === 'blue' ? 1 : -1;
    for (let i = 0; i < 9; i++) {
      const y = ys[i % ys.length], x = homeX + sign * (28 + Math.floor(i / ys.length) * 44);
      sideSpawns[team].push(safePoint(world, { x, y: y + (i % 2 ? 38 : -38) }, intersections));
    }
  }
  const objective = (id, kind, preferred, extra = {}) => ({ id, kind, ...safePoint(world, preferred, intersections), radius: 92, ...extra });
  let objectives;
  if (config.gameType === 'sectors') {
    const top = ys[0], middle = ys[Math.floor(ys.length / 2)], bottom = ys.at(-1);
    const offset = config.mapType === 'river' ? 0 : (Math.floor(rng() * 3) - 1) * 80;
    objectives = [objective('sector-a', 'sector', { x: world.width * .5 + offset, y: top }, { label: 'A · North' }),
      objective('sector-b', 'sector', { x: world.width * .5 - offset, y: middle }, { label: 'B · Junction' }),
      objective('sector-c', 'sector', { x: world.width * .5 + offset, y: bottom }, { label: 'C · South' })];
  } else if (config.gameType === 'demolition') {
    const targets = [...world.buildings].sort((a, b) => distance({ x: a.x + a.w / 2, y: a.y + a.h / 2 }, center) - distance({ x: b.x + b.w / 2, y: b.y + b.h / 2 }, center));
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
    let p = safePoint(world, { x: base.x + (i % 2 ? -64 : 64), y: base.y + (i % 3 - 1) * 54 }, intersections, 12);
    for (let attempt = 0; attempt < 12 && allPositions.some(a => distance(a, p) < 30); attempt++)
      p = safePoint(world, { x: base.x + (attempt % 2 ? -1 : 1) * (36 + attempt * 7), y: base.y + (attempt - 5) * 12 }, intersections, 12);
    const shelterBuilding = [...world.buildings].filter(b => b.doors?.length).sort((a, b) => distance(a.doors[0].inside, p) - distance(b.doors[0].inside, p))[0];
    civilianSpawns.push({ ...p, shelter: shelterBuilding ? clone(shelterBuilding.doors[0].inside) : clone(p) });
    allPositions.push(p);
  }
  const vehicleSpawns = { blue: [], red: [] };
  if (config.vehicles) for (const team of ['blue', 'red']) for (let i = 0; i < config.vehicleCount; i++) {
    // The first vehicle is a usable crew pickup at the main assembly. Extra
    // armor starts on another connected road so it cannot block that pickup.
    const x = team === 'blue' ? xs[0] : xs.at(-1), y = ys[i === 0 ? Math.floor(ys.length / 2) : 0];
    const p = safePoint(world, { x, y }, intersections, 58);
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
  if (config.mapType === 'river') notes.push(`${ys.length} open crossings preserve routes between both banks.`);
  if (config.buildingCollapse) notes.push('Heavy explosive damage can collapse structures and kill people inside.');
  if (config.vehicles) notes.push(`${config.vehicleDifficulty[0].toUpperCase() + config.vehicleDifficulty.slice(1)} vehicle operation · four tank classes and an APC per team · finite ammunition and team service supplies.`);
  const crewCount = ['blue','red'].reduce((count,team)=>count + Math.max(0,vehicleSpawns[team].length -
    (config.playMode!=='spectate'&&(config.playMode==='versus'||team===config.team)?1:0))*2,0);
  const summary = { ...text, mapLabel, seedLabel: `Map ${config.mapSeed} · Orders ${config.seed}`, width: world.width, height: world.height,
    combatants: 8 + (config.alliedSquads + config.enemySquads) * 3 + crewCount, vehicles: vehicleSpawns.blue.length + vehicleSpawns.red.length,
    civilians: civilianSpawns.length, notes };
  const mission = { id: 'random-scenario', title: text.title, name: text.title, description: text.goal, objective: text.goal,
    night: config.timeOfDay === 'night', timeOfDay: config.timeOfDay, lighting: config.timeOfDay === 'dusk' ? 'late-afternoon' : config.timeOfDay,
    environment: world.environment, difficulty: 'custom',
    victory: text.victory, defeat: text.defeat, scenario: true };
  return { version: 1, config, seed: config.seed, mapSeed: config.mapSeed, world, spawns, objectives, civilianSpawns,
    vehicleSpawns, fieldSquadSpawns: sideSpawns, mission, summary };
}
