import test from 'node:test';
import assert from 'node:assert/strict';
import { getMovementSolids } from '../public/building-geometry.mjs';
import { SQUAD_ROLES } from '../public/squad-roles.mjs';
import { segmentSolidEntry } from '../public/terrain-geometry.mjs';
import { DEFAULT_SCENARIO_CONFIG, SCENARIO_PRESETS, SCENARIO_MAP_TYPES, SCENARIO_GAME_TYPES,
  generateScenario, normalizeScenarioConfig, isScenarioPointWalkable, scenarioVehicleRoute } from '../public/scenario-generator.mjs';

const geometry = world => ({ width: world.width, height: world.height, buildings: world.buildings,
  walls: world.walls, roads: world.roads, props: world.props, terrain: world.terrain,
  navigationSolids: world.navigationSolids, structuralSolids: world.structuralSolids, streetSolids: world.streetSolids });

test('network settings are bounded and allowlisted without changing the input', () => {
  const raw = { mapSize: 999999, humansPerTeam: 99, civilianCount: 900, alliedSquads: -100, enemySquads: 800,
    vehicleCount: 400, timeLimit: -50, artilleryBudget: 900, reinforcementLimit: Infinity,
    seed: -1, mapSeed: 0, gameType: 'invented', playMode: 'invented', mapType: '../unsafe',
    friendlyFire: 'yes', buildingDurability: 100, maliciousGeometry: { width: 1e12 }, version: 300 };
  const before = structuredClone(raw), actual = normalizeScenarioConfig(raw);
  assert.deepEqual(raw, before);
  assert.equal(actual.mapSize, 4200); assert.equal(actual.humansPerTeam, 4); assert.equal(actual.civilianCount, 24);
  assert.equal(actual.alliedSquads, 0); assert.equal(actual.enemySquads, 3); assert.equal(actual.vehicleCount, 2);
  assert.equal(actual.artilleryBudget, 10); assert.equal(actual.timeLimit, 0); assert.equal(actual.seed, 4294967295);
  assert.equal(actual.mapSeed, 0); assert.equal(actual.gameType, DEFAULT_SCENARIO_CONFIG.gameType);
  assert.equal(actual.version, 1); assert.equal(actual.buildingDurability, 2); assert.equal(actual.friendlyFire, false);
  assert.equal(Object.hasOwn(actual, 'maliciousGeometry'), false);
  assert.deepEqual(normalizeScenarioConfig(null), normalizeScenarioConfig({}));
  assert.deepEqual(normalizeScenarioConfig(actual), actual);
});

test('custom equipment keeps four valid slots per team and presets remain independent', () => {
  const raw = { loadoutPreset: 'custom', loadouts: { blue: ['sniper', 'anti_tank', 'medic', 'heavy', 'night'], red: ['invalid', 'night'] } };
  const normalized = normalizeScenarioConfig(raw);
  assert.deepEqual(normalized.loadouts.blue, ['sniper', 'anti_tank', 'medic', 'heavy']);
  assert.equal(normalized.loadouts.red[1], 'night');
  assert.equal(normalized.loadouts.red.length, 4);
  assert.ok(normalized.loadouts.red.every(role => Object.hasOwn(SQUAD_ROLES, role)));
  normalized.loadouts.blue[0] = 'rifleman';
  assert.equal(raw.loadouts.blue[0], 'sniper');
  const heavy = normalizeScenarioConfig({ loadoutPreset: 'heavy', loadouts: raw.loadouts });
  assert.equal(heavy.loadouts.blue[0], 'anti_tank');
});

test('zero seeds work, input objects stay private and identical seed/settings reproduce the full scenario', () => {
  const config = { seed: 0, mapSeed: 0, gameType: 'demolition', vehicles: true, vehicleCount: 2, loadoutPreset: 'random' };
  const first = generateScenario(config), second = generateScenario(config);
  assert.deepEqual(first, second);
  assert.doesNotThrow(() => JSON.stringify(first));
  first.world.buildings[0].x = -1; first.config.loadouts.blue[0] = 'invalid';
  assert.notDeepEqual(first, second);
  assert.deepEqual(generateScenario(config), second);
  assert.ok(second.config.loadouts.blue.every(role => Object.hasOwn(SQUAD_ROLES, role)));
  assert.deepEqual(second.config.loadouts.blue, second.config.loadouts.red);
});

test('changing scenario rules or orders seed preserves every wall, road, cover and prop', () => {
  const config = { mapSeed: 38177, seed: 20, mapType: 'industrial', mapSize: 3200 };
  const before = generateScenario(config);
  const after = generateScenario({ ...config, seed: 9999, gameType: 'demolition', timeOfDay: 'night', team: 'red',
    civilians: false, vehicles: true, vehicleCount: 2, destruction: false, loadoutPreset: 'random', alliedSquads: 3, enemySquads: 0 });
  assert.deepEqual(geometry(before.world), geometry(after.world));
  assert.notDeepEqual(before.objectives, after.objectives);
  assert.notDeepEqual(geometry(before.world), geometry(generateScenario({ ...config, mapSeed: 38178 }).world));
});

test('disabled systems produce no actors and destruction flags are internally consistent', () => {
  const scenario = generateScenario({ civilians: false, civilianCount: 24, vehicles: false, vehicleCount: 2,
    destruction: false, buildingCollapse: true, buildingDurability: .5 });
  assert.equal(scenario.civilianSpawns.length, 0);
  assert.equal(scenario.vehicleSpawns.blue.length + scenario.vehicleSpawns.red.length, 0);
  assert.deepEqual(scenario.world.destructionOptions, { enabled: false, collapse: false, durability: .5 });
  const survival = generateScenario({ gameType: 'survival', timeLimit: 0, playMode: 'spectate', aiFill: false });
  assert.equal(survival.config.timeLimit, 300); assert.equal(survival.config.aiFill, true);
  assert.ok(survival.summary.notes.some(note => note.includes('five-minute')));
  const demolition = generateScenario({ gameType: 'demolition', destruction: false, buildingCollapse: false });
  assert.equal(demolition.config.destruction, true); assert.equal(demolition.config.buildingCollapse, true);
});

test('styles produce distinct terrain, materials and bounded quantities', () => {
  const generated = SCENARIO_MAP_TYPES.map(type => generateScenario({ mapType: type.id, seed: 77, mapSize: 4200 }));
  assert.equal(new Set(generated.map(s => JSON.stringify(geometry(s.world)))).size, 4);
  const rural = generated.find(s => s.config.mapType === 'rural'), river = generated.find(s => s.config.mapType === 'river');
  assert.ok(rural.world.terrain.some(t => ['field', 'orchard'].includes(t.kind)));
  assert.ok(rural.world.buildings.some(b => b.material === 'timber'));
  assert.ok(river.world.navigationSolids.length > 2);
  assert.ok(river.world.terrain.filter(t => t.kind === 'bridge').length >= 3);
  for (const scenario of generated) {
    assert.ok(scenario.world.buildings.length > 0 && scenario.world.buildings.length <= 60);
    assert.ok(scenario.world.structuralSolids.length + scenario.world.streetSolids.length <= 90);
    assert.ok(scenario.world.buildings.every(b => b.enterable && b.doors.length === 2 && b.baseWalls.length > 0));
    for (const solid of scenario.world.streetSolids) assert.ok(scenario.world.props.some(p => p.id === solid.propId));
  }
});

function segmentClear(a, b, solids, radius = 13) {
  return !solids.some(solid=>Number.isFinite(segmentSolidEntry(a,b,solid,radius)));
}

function floodWorld(scenario) {
  const world = scenario.world, cell = 40, cols = Math.ceil(world.width / cell), rows = Math.ceil(world.height / cell);
  const solids = getMovementSolids(world), visited = new Uint8Array(cols * rows), free = new Uint8Array(cols * rows);
  const at = i => ({ x: (i % cols) * cell + cell / 2, y: Math.floor(i / cols) * cell + cell / 2 });
  for (let i = 0; i < free.length; i++) free[i] = isScenarioPointWalkable(world, at(i), 13) ? 1 : 0;
  const origin = scenario.spawns.blue[0], start = Math.floor(origin.y / cell) * cols + Math.floor(origin.x / cell);
  assert.ok(free[start]); visited[start] = 1;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head], x = current % cols, y = Math.floor(current / cols), p = at(current);
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const next = ny * cols + nx;
      if (visited[next] || !free[next] || !segmentClear(p, at(next), solids)) continue;
      visited[next] = 1; queue.push(next);
    }
  }
  return p => {
    const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell);
    for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) {
      const i = y * cols + x;
      if (x >= 0 && y >= 0 && x < cols && y < rows && visited[i] && segmentClear(p, at(i), solids)) return true;
    }
    return false;
  };
}

test('every generated objective, insertion and civilian shelter connects across all map types and supported scales', () => {
  for (const mapType of SCENARIO_MAP_TYPES.map(v => v.id)) for (const mapSize of [1800, 2600, 4200]) {
    const config = { mapType, mapSize, seed: mapSize + 71, mapSeed: mapSize + 3, vehicles: true, vehicleCount: 2, civilians: true, civilianCount: 24 };
    const base = generateScenario(config), reachable = floodWorld(base), label = `${mapType}/${mapSize}`;
    for (const p of [...base.spawns.blue, ...base.spawns.red, ...base.fieldSquadSpawns.blue, ...base.fieldSquadSpawns.red,
      ...base.civilianSpawns, ...base.civilianSpawns.map(p => p.shelter)]) {
      assert.ok(isScenarioPointWalkable(base.world, p, 12), `${label}: point is solid ${JSON.stringify(p)}`);
      assert.ok(reachable(p), `${label}: point is disconnected ${JSON.stringify(p)}`);
    }
    for (const p of [...base.vehicleSpawns.blue, ...base.vehicleSpawns.red]) {
      assert.ok(isScenarioPointWalkable(base.world, p, 58), `${label}: vehicle lacks clearance`);
      assert.ok(reachable(p), `${label}: vehicle spawn is disconnected`);
    }
    for (const gameType of SCENARIO_GAME_TYPES.map(v => v.id)) {
      const scenario = generateScenario({ ...config, gameType });
      for (const objective of scenario.objectives) {
        assert.ok(isScenarioPointWalkable(scenario.world, objective), `${label}/${gameType}: solid objective`);
        assert.ok(reachable(objective), `${label}/${gameType}: disconnected objective`);
        if (gameType === 'demolition') assert.ok(scenario.world.buildings.some(b => b.id === objective.buildingId));
      }
    }
  }
});

test('every advertised preset produces a playable, finite specification', () => {
  for (const preset of SCENARIO_PRESETS) {
    const scenario = generateScenario({ ...preset.config, seed: 333 });
    assert.ok(scenario.objectives.length > 0, preset.id);
    assert.ok(scenario.summary.goal.length > 0 && scenario.summary.victory.length > 0 && scenario.summary.defeat.length > 0);
    assert.equal(scenario.spawns.blue.length, 4); assert.equal(scenario.spawns.red.length, 4);
    assert.doesNotThrow(() => JSON.parse(JSON.stringify(scenario)));
  }
});

test('civilian presets include armor while an explicit vehicles-off setup stays infantry-only', () => {
  for (const [id, perTeam] of [['civilian-observer', 1], ['shared-crossfire', 2]]) {
    const preset = SCENARIO_PRESETS.find(p => p.id === id);
    const scenario = generateScenario(preset.config);
    assert.equal(scenario.vehicleSpawns.blue.length, perTeam, id);
    assert.equal(scenario.vehicleSpawns.red.length, perTeam, id);
    assert.equal(scenario.summary.vehicles, perTeam * 2, id);
    const infantry = generateScenario({ ...preset.config, vehicles: false });
    assert.equal(infantry.vehicleSpawns.blue.length + infantry.vehicleSpawns.red.length, 0, id);
    assert.equal(infantry.config.vehicles, false, id);
  }
});

test('armor routes stay on connected roads with full hull clearance in every biome', () => {
  for (const mapType of SCENARIO_MAP_TYPES.map(v => v.id)) for (const gameType of ['survival', 'demolition', 'recovery']) {
    const scenario = generateScenario({ mapType, gameType, mapSize: 2600, seed: 42, vehicles: true, vehicleCount: 2 });
    for (const start of [...scenario.vehicleSpawns.blue, ...scenario.vehicleSpawns.red]) {
      const route = scenarioVehicleRoute(scenario.world, start, scenario.objectives[0]);
      assert.ok(route.length > 0, `${mapType}/${gameType}: no route`);
      let previous = start;
      for (const p of route) {
        assert.ok(isScenarioPointWalkable(scenario.world, p, 58), `${mapType}/${gameType}: unsafe hull pose`);
        assert.ok(segmentClear(previous, p, getMovementSolids(scenario.world), 58), `${mapType}/${gameType}: route cuts through cover`);
        previous = p;
      }
      assert.ok(Math.hypot(previous.x - scenario.objectives[0].x, previous.y - scenario.objectives[0].y) < 300, `${mapType}/${gameType}: stops too far away`);
    }
  }
});
