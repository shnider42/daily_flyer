import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenarioGame, setScenarioHumans, stepScenario, scenarioView } from '../public/scenario-combat.mjs';
import { publicVehicleView, pointBlockedByVehicle } from '../public/armored-vehicles.mjs';
import { initializeVehicleOperation, syncVehicleAmmo } from '../public/vehicle-operation.mjs';
import { vehicleSeats } from '../public/vehicle-profiles.mjs';

function arena(faction = 'blue') {
  const s = createScenarioGame({ config: { seed: 42, mapSeed: 42, mapSize: 1800, mapType: 'rural', playMode: 'versus',
    aiFill: true, alliedSquads: 1, enemySquads: 1, civilians: false, vehicles: true, vehicleCount: 1,
    vehicleClass: 'apc', vehicleDifficulty: 'hardcore', dynamicEvents: false, reinforcements: false,
    artillery: false, airSupport: false, fogOfWar: false, friendlyFire: false, revives: false,
    gameType: 'elimination', tickets: 0, timeLimit: 120 } });
  setScenarioHumans(s, s.squad.map(a => a.id));
  Object.assign(s.world, { buildings: [], walls: [], streetSolids: [], structuralSolids: [], navigationSolids: [] });
  s.world.geometryRevision++;
  for (const [i, a] of [...s.squad, ...s.allies].entries()) Object.assign(a, { x: 200 + i * 75, y: 1400,
    ammo: 0, reserve: 0, rockets: 0, grenades: 0, frags: 0, medkits: 0, smokes: 0,
    active: s.squad.includes(a), holdPoint: { x: 200 + i * 75, y: 1400 } });
  const v = s.vehicles.find(item => item.faction === faction);
  Object.assign(v, { x: 700, y: 700, angle: 0, turretAngle: 0, holdPosition: true });
  const other = s.vehicles.find(item => item.faction !== faction);
  Object.assign(other, { x: 1500, y: 300, holdPosition: true });
  const squad = s.squad.filter(a => a.faction === faction);
  const crew = [s.allies.find(a => a.faction === faction), ...squad.slice(0, 3)], seats = ['driver', 'gunner', 'passenger1', 'spotter'];
  crew.forEach((a, i) => {
    Object.assign(a, { active: true, vehicleId: v.id, vehicleSeat: seats[i], x: v.x, y: v.y });
    v.crew[seats[i]] = a.id;
  });
  // A disconnected driver retains a real crew identity and does not become
  // an autonomous replacement during the fire/evacuation regression.
  s.reservedHumanIds = [crew[0].id];
  return { s, v, crew, gunner: crew[1], source: s.squad.find(a => a.faction !== faction) };
}
function fillSeats(g) {
  for (const seat of vehicleSeats(g.v)) if (g.v.crew[seat] == null) {
    const a = { ...g.crew[0], id: ++g.s.nextId, vehicleSeat: seat, name: `Passenger ${seat}` };
    g.s.allies.push(a); g.crew.push(a); g.v.crew[seat] = a.id; g.s.reservedHumanIds.push(a.id);
  }
}
function shell(g, { x, y, angle, damage = 90, caliber = 100, penetration = 300, approach = 10 } = {}) {
  const start = { x: x - Math.cos(angle) * approach, y: y - Math.sin(angle) * approach };
  g.s.bullets.push({ id: ++g.s.nextId, ...start, px: start.x, py: start.y, angle,
    vx: Math.cos(angle) * 1200, vy: Math.sin(angle) * 1200, ttl: 2, rangeRemaining: 2400,
    weapon: 'tank-cannon', ammoType: 'AP', damage, caliber, penetration, blastRadius: 28,
    structuralDamage: 0, owner: g.source.id, sourceActorId: g.source.id, faction: g.source.faction });
  stepScenario(g.s, {}, .05);
}
function advance(g, seconds, inputs = {}) {
  for (let i = 0; i < Math.ceil(seconds / .05); i++) stepScenario(g.s, inputs, .05);
}

test('an actual projectile damages an APC station and every real crew member across roster collections', () => {
  const g = arena(), before = g.crew.map(a => a.hp), waiting = g.s.squad.find(a => a.faction === 'blue' && !g.crew.includes(a));
  g.v.tankDamage.components.turret = 40;
  shell(g, { x: g.v.x + g.v.hullLength * .25, y: g.v.y - g.v.hullWidth / 2, angle: Math.PI / 2 });
  assert.equal(g.v.tankDamage.components.turret, 0);
  assert.ok(g.v.hp > 0 && g.v.hp < g.v.maxHp);
  assert.ok(g.crew.every((a, i) => a.alive && a.hp < before[i] && a.vehicleId === g.v.id));
  assert.equal(waiting.hp, waiting.maxHp, 'unmounted squadmates do not absorb invented crew injury');
  assert.ok(g.s.radio.some(entry => entry.text.includes('turret disabled')));
  assert.equal(g.s.soundEvents.filter(e => e.type === 'tank_damage' && e.tankEventType === 'component-failed' && e.component === 'turret').length, 1);
  const view = scenarioView(g.s, 'blue', g.gunner.id).vehicles.find(v => v.id === g.v.id);
  assert.equal(view.tankDamage.components.turret, 0);
  assert.equal(view.crew.driver, g.crew[0].id); assert.equal(view.crew.passenger1, g.crew[2].id);
  g.v.operation.inventory.AP--; g.v.operation.chamberedAmmo = 'AP'; syncVehicleAmmo(g.v);
  const rounds = g.v.ammo.cannon;
  advance(g, .1, { [g.gunner.id]: { fire: false, aimX: 1100, aimY: 700 } });
  advance(g, .3, { [g.gunner.id]: { fire: true, aimX: 1100, aimY: 700 } });
  assert.equal(g.v.ammo.cannon, rounds); assert.equal(g.s.bullets.length, 0, 'a destroyed turret cannot fire its chambered shell');
});

test('hull destruction damages and ejects the same surviving APC crew once through physical hatches', () => {
  const g = arena(); g.v.hp = 25;
  shell(g, { x: g.v.x - g.v.hullLength / 2, y: g.v.y, angle: 0, damage: 120 });
  assert.equal(g.v.wreck, true); assert.equal(g.v.crewWreckHandled, true);
  assert.ok(g.crew.every(a => a.alive && a.hp > 0 && a.hp < a.maxHp && a.vehicleId == null), JSON.stringify(g.crew.map(a => ({ id: a.id, hp: a.hp, alive: a.alive, x: a.x, y: a.y, vehicleId: a.vehicleId }))));
  assert.ok(g.crew.every(a => !pointBlockedByVehicle(g.s, a.x, a.y, a.radius || 13)), 'ejected actors have real hull clearance');
  assert.ok(Object.values(g.v.crew).every(id => id == null));
  const injuries = g.crew.map(a => a.hp);
  advance(g, .4);
  assert.deepEqual(g.crew.map(a => a.hp), injuries, 'destroyed event and later synchronization do not apply crew injury twice');
  assert.equal(g.s.soundEvents.filter(e => e.tankEventType === 'hull-destroyed').length, 1);
});

test('both fully occupied APCs evacuate their nine or eleven actual occupants without overlap in open terrain', () => {
  for (const faction of ['blue', 'red']) {
    const g = arena(faction); fillSeats(g); g.v.hp = 25;
    assert.equal(g.crew.length, faction === 'blue' ? 9 : 11);
    shell(g, { x: g.v.x - g.v.hullLength / 2, y: g.v.y, angle: 0, damage: 120 });
    assert.equal(g.v.wreck, true);
    assert.ok(g.crew.every(a => a.alive && a.hp > 0 && a.vehicleId == null), `${faction}: every actual occupant escapes`);
    assert.ok(g.crew.every(a => !pointBlockedByVehicle(g.s, a.x, a.y, a.radius)));
    assert.ok(g.crew.every(a => Math.hypot(a.x - g.v.x, a.y - g.v.y) < 200), 'the hatch search remains local');
    for (let i = 0; i < g.crew.length; i++) for (let j = i + 1; j < g.crew.length; j++) {
      const a = g.crew[i], b = g.crew[j];
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.radius + b.radius + 3, 'survivors do not overlap or displace one another');
    }
    assert.ok(Object.values(g.v.crew).every(id => id == null));
  }
});

test('a narrow rear exit permits bounded evacuation while sealed hatches never teleport crew through walls', () => {
  for (const sealed of [false, true]) {
    const g = arena(); fillSeats(g); g.v.hp = 25;
    g.s.world.walls = [
      { id: 'north', x: 400, y: 640, w: 600, h: 32 },
      { id: 'south', x: 400, y: 728, w: 600, h: 32 },
      { id: 'front', x: 748, y: 640, w: 22, h: 120 },
      ...(sealed ? [{ id: 'rear', x: 630, y: 640, w: 22, h: 120 }] : []),
    ];
    g.s.world.geometryRevision++;
    shell(g, { x: g.v.x - g.v.hullLength / 2, y: g.v.y, angle: 0, damage: 120, approach: 1 });
    assert.equal(g.v.wreck, true);
    const survivors = g.crew.filter(a => a.alive);
    if (sealed) {
      assert.equal(survivors.length, 0);
      assert.ok(g.crew.every(a => a.x === g.v.x && a.y === g.v.y), 'no casualty appears on the far side of a sealed wall');
    } else {
      assert.ok(survivors.length > 0, 'a physically open rear hatch remains usable');
      assert.ok(survivors.every(a => a.x < g.v.x - g.v.hullLength / 2 && a.y >= 685 && a.y <= 715));
      assert.ok(survivors.every(a => !pointBlockedByVehicle(g.s, a.x, a.y, a.radius)));
      assert.ok(survivors.every(a => Math.hypot(a.x - g.v.x, a.y - g.v.y) < 200));
    }
    assert.ok(Object.values(g.v.crew).every(id => id == null));
  }
});

test('timed cookoff consumes reserved and chambered rounds and every projected snapshot keeps the spent count', () => {
  const g = arena();
  g.v.operation.inventory.AP--; g.v.operation.chamberedAmmo = 'AP'; syncVehicleAmmo(g.v);
  g.v.tankDamage.components.engine = 1;
  shell(g, { x: g.v.x - g.v.hullLength / 2, y: g.v.y, angle: 0, damage: 20 });
  assert.equal(g.v.tankDamage.fire, 'burning');
  const initial = g.v.ammo.cannon; let previous = initial, sawBurst = false;
  for (let frame = 0; frame < 290; frame++) {
    stepScenario(g.s, {}, .05);
    const wire = publicVehicleView(JSON.parse(JSON.stringify(publicVehicleView(g.v))));
    const aggregate = wire.ammo.cannon;
    initializeVehicleOperation(wire); syncVehicleAmmo(wire);
    assert.equal(wire.ammo.cannon, aggregate, 'late-join projection cannot restore a cooked shell');
    assert.ok(aggregate <= previous); previous = aggregate;
    if (aggregate < initial) sawBurst = true;
  }
  assert.equal(sawBurst, true); assert.equal(g.v.tankDamage.destruction, 'cookoff');
  assert.equal(g.v.tankDamage.fire, 'burned-out'); assert.equal(g.v.ammo.cannon, 0); assert.equal(g.v.ammo.mg, 0);
  assert.equal(g.v.operation.inventory.AP, 0); assert.equal(g.v.operation.inventory.HE, 0);
  assert.equal(g.v.operation.chamberedAmmo, null); assert.equal(g.v.operation.loadingAmmo, null);
  assert.equal(g.v.operation.loadRemaining, 0);
  assert.ok(g.crew.every(a => a.vehicleId == null), 'a timed wreck evacuates actual crew rather than retaining phantom stations');
  const completed = JSON.parse(JSON.stringify(publicVehicleView(g.v)));
  initializeVehicleOperation(completed); syncVehicleAmmo(completed);
  assert.equal(completed.ammo.cannon, 0);
});
