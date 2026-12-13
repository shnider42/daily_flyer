import test from 'node:test';
import assert from 'node:assert/strict';
import { updateScenarioPerception, scenarioPerception, scenarioContactVisible } from '../public/scenario-awareness.mjs';
import { applyVehicleProfile, vehicleSeats } from '../public/vehicle-profiles.mjs';
import { initializeVehicleOperation } from '../public/vehicle-operation.mjs';
import { initializeTankDamage } from '../public/tank-damage.mjs';
import { deployVehicleFlare } from '../public/vehicle-recon.mjs';

const person = (id, faction, x, y, extra = {}) => ({ id, faction, x, y, angle: 0, alive: true, active: true,
  hp: 100, maxHp: 100, downed: false, role: 'rifleman', kind: 'rifleman', squadId: `${faction}:main`, ...extra });
function state() {
  return { time: 0, seed: 11, missionIndex: 0, scenarioConfig: { team: 'blue', fogOfWar: true },
    world: { width: 3000, height: 1800, walls: [], buildings: [], streetSolids: [], structuralSolids: [], geometryRevision: 0 },
    squad: [], allies: [], vehicles: [], smokes: [], soundEvents: [] };
}
function hull(s, { faction = 'blue', difficulty = 'hardcore', kind = 'medium', x = 400, y = 400 } = {}) {
  const vehicle = { id: 30, faction, x, y, angle: 0, turretAngle: -Math.PI / 2, active: true, crewEnabled: true, hp: 1, wreck: false };
  applyVehicleProfile(vehicle, `${faction}-${kind}`); initializeTankDamage(vehicle); initializeVehicleOperation(vehicle, { difficulty });
  vehicle.crew = Object.fromEntries(vehicleSeats(vehicle).map(seat => [seat, null]));
  vehicle.operation.spotterAngle = Math.PI; s.vehicles.push(vehicle); return vehicle;
}
function occupy(s, vehicle, seat = 'driver', extra = {}) {
  const actor = person(10 + s.squad.length, vehicle.faction, vehicle.x, vehicle.y, { vehicleId: vehicle.id, vehicleSeat: seat, ...extra });
  vehicle.crew[seat] = actor.id; s.squad.push(actor); return actor;
}
function advance(s, seconds = .6) {
  let stats;
  for (let elapsed = 0; elapsed < seconds; elapsed += .05) { s.time += .05; stats = updateScenarioPerception(s, .05); }
  return stats;
}

test('an empty profiled hull remains an enemy target but supplies no eyes or delayed reports', () => {
  const s = state(), vehicle = hull(s, { x: 650, y: 500 });
  const blue = person(1, 'blue', 350, 500), red = person(2, 'red', 900, 500);
  s.squad.push(blue, red); s.world.walls.push({ x: 500, y: 0, w: 20, h: 1800 });
  const stats = advance(s, 2.5);
  assert.equal(stats.observers, 2, 'the empty hull does not consume an observer slot');
  assert.deepEqual(scenarioPerception(s, vehicle), { visible: [], target: null, remembered: [], threat: null, hazards: [], updatedAt: null });
  assert.equal(scenarioPerception(s, blue).visible.length, 0);
  assert.equal(scenarioPerception(s, blue).remembered.length, 0, 'an unattended hull cannot radio contacts through the wall');
  assert.ok(scenarioPerception(s, red).visible.some(contact => contact.id === vehicle.id), 'uncrewed armor remains a visible subject');
});

test('dead, downed, inactive, cross-faction and stale seat references cannot operate vehicle eyes', () => {
  for (const invalid of [{ alive: false, hp: 0 }, { downed: true }, { active: false }, { faction: 'red' }, { vehicleId: 99 }, { vehicleSeat: 'gunner' }]) {
    const s = state(), vehicle = hull(s), crew = occupy(s, vehicle, 'driver', invalid);
    s.allies.push(person(2, 'red', 650, 400)); advance(s);
    const view = scenarioPerception(s, vehicle);
    assert.equal(view.visible.length, 0, JSON.stringify(invalid));
    assert.equal(view.remembered.length, 0, JSON.stringify(invalid));
    assert.equal(view.updatedAt, null, `no scan for invalid occupant ${crew.id}`);
  }
});

test('profiled hull observation follows the actual driver, gunner, spotter and passenger stations', () => {
  for (const [seat, expected] of [['driver', [1]], ['gunner', [2]], ['spotter', [1, 2, 3]], ['passenger1', []]]) {
    const s = state(), vehicle = hull(s, { kind: seat.startsWith('passenger') ? 'apc' : 'medium' });
    occupy(s, vehicle, seat);
    s.allies.push(person(1, 'red', 650, 400), person(2, 'red', 400, 150), person(3, 'red', 150, 400));
    advance(s);
    assert.deepEqual(scenarioPerception(s, vehicle).visible.map(contact => contact.id).sort(), expected, seat);
  }
  const s = state(), vehicle = hull(s, { difficulty: 'basic' });
  occupy(s, vehicle, 'driver'); s.allies.push(person(1, 'red', 650, 400), person(2, 'red', 400, 150), person(3, 'red', 150, 400));
  advance(s);
  assert.deepEqual(scenarioPerception(s, vehicle).visible.map(contact => contact.id).sort(), [1, 2, 3], 'Basic solo assistance has its configured broad sight');
});

test('a crew casualty closes the immediate firing gate before the next scheduled perception scan', () => {
  const s = state(), vehicle = hull(s), crew = occupy(s, vehicle, 'driver');
  const red = person(1, 'red', 650, 400); s.allies.push(red); advance(s);
  const contact = scenarioPerception(s, vehicle).visible[0]; assert.ok(contact);
  crew.downed = true;
  assert.equal(scenarioContactVisible(s, vehicle, contact), false);
  assert.equal(scenarioPerception(s, vehicle).target, null);
  advance(s); assert.equal(scenarioPerception(s, vehicle).updatedAt, null);
});

test('vehicle proxy eyes preserve the real crew member’s flash impairment', () => {
  const s = state(), vehicle = hull(s), crew = occupy(s, vehicle, 'driver');
  s.allies.push(person(1, 'red', 650, 400)); advance(s);
  assert.equal(scenarioPerception(s, vehicle).visible.length, 1);
  Object.assign(crew, { flashStartedAt: s.time, flashUntil: s.time + 4, flashStrength: 1 });
  assert.equal(scenarioPerception(s, vehicle).visible.length, 0);
});

test('friendly flares extend infantry and actual vehicle crew perception beyond the normal range', () => {
  for (const mounted of [false, true]) {
    const s = state(); let observer;
    if (mounted) { observer = hull(s, { kind: 'recon' }); occupy(s, observer, 'driver'); }
    else { observer = person(10, 'blue', 400, 400); s.squad.push(observer); }
    const outdoor = person(1, 'red', 1500, 400), indoor = person(2, 'red', 1500, 550), behind = person(3, 'red', 100, 400);
    s.allies.push(outdoor, indoor, behind);
    s.world.buildings.push({ id: 7, x: 1450, y: 500, w: 180, h: 150, enterable: true });
    advance(s); assert.equal(scenarioPerception(s, observer).visible.some(contact => contact.id === outdoor.id), false);
    deployVehicleFlare(s, outdoor, { faction: 'blue', owner: mounted ? observer.id : null });
    advance(s);
    assert.ok(scenarioPerception(s, observer).visible.some(contact => contact.id === outdoor.id));
    assert.equal(scenarioPerception(s, observer).visible.some(contact => contact.id === indoor.id), false, 'indoor snapshots do not become exact AI targets');
    if (mounted) assert.equal(scenarioPerception(s, observer).visible.some(contact => contact.id === behind.id), false, 'flare range does not remove the driver cone');
  }
});

test('Red vehicle proxy eyes cannot inherit the local Blue team’s flare intel', () => {
  const s = state(), vehicle = hull(s, { faction: 'red', kind: 'recon' });
  vehicle.turretAngle = 0; occupy(s, vehicle, 'gunner');
  const blue = person(1, 'blue', 1500, 400); s.allies.push(blue);
  deployVehicleFlare(s, blue, { faction: 'blue' }); advance(s);
  assert.equal(scenarioPerception(s, vehicle).visible.length, 0);
  deployVehicleFlare(s, blue, { faction: 'red', owner: vehicle.id }); advance(s);
  assert.ok(scenarioPerception(s, vehicle).visible.some(contact => contact.id === blue.id));
});
