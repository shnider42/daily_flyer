import test from 'node:test';
import assert from 'node:assert/strict';
import { deployVehicleFlare, reconCanReveal, publicVehicleRecon, updateVehicleRecon, VEHICLE_RECON_LIMITS as L } from '../public/vehicle-recon.mjs';
import { applyVehicleProfile, getVehicleProfile } from '../public/vehicle-profiles.mjs';
import { initializeVehicleOperation } from '../public/vehicle-operation.mjs';

function fixture() {
  return { time: 0, world: { width: 2000, height: 1600, buildings: [{ id: 9, x: 400, y: 400, w: 200, h: 200, enterable: true }] },
    vehicles: [], squad: [{ id: 1, faction: 'blue', x: 430, y: 430, alive: true, hp: 100 }],
    allies: [], enemies: [{ id: 2, faction: 'red', x: 550, y: 550, alive: true, hp: 100, role: 'sniper' }],
    civilians: [{ id: 3, team: 'civilian', x: 520, y: 430, alive: true, hp: 45 }] };
}

test('flares reveal outdoor points only to their team for a bounded interval', () => {
  const state = fixture();
  deployVehicleFlare(state, { x: 350, y: 350 }, { faction: 'blue', owner: 50 });
  assert.equal(reconCanReveal(state, 'blue', { x: 300, y: 300 }), true);
  assert.equal(reconCanReveal(state, 'red', { x: 300, y: 300 }), false);
  assert.equal(reconCanReveal(state, 'blue', { x: 430, y: 430 }), false);
  assert.equal(reconCanReveal(state, 'blue', { x: 300, y: 300, vehicleId: 88 }), false);
  assert.equal(reconCanReveal(state, 'blue', { x: 1500, y: 1500 }), false);
  state.time = L.seconds;
  assert.equal(reconCanReveal(state, 'blue', { x: 300, y: 300 }), false);
  assert.deepEqual(publicVehicleRecon(state, 'blue'), { flares: [], contacts: [] });
  updateVehicleRecon(state, .1); assert.equal(state.vehicleRecon.flares.length, 0);
});

test('indoor contacts are coarse frozen anonymous snapshots including friendlies and civilians', () => {
  const state = fixture();
  deployVehicleFlare(state, { x: 350, y: 350 }, { faction: 'blue' });
  const before = publicVehicleRecon(state, 'blue');
  assert.equal(before.contacts.length, 3);
  for (const contact of before.contacts) {
    assert.deepEqual(Object.keys(contact).sort(), ['id', 'x', 'y', 'radius', 'observedAt', 'expiresAt', 'unconfirmed'].sort());
    assert.equal(contact.unconfirmed, true); assert.ok(contact.radius > 0);
    assert.ok(![430, 550, 520].includes(contact.x));
  }
  state.enemies[0].x = 900; state.enemies[0].y = 900; state.enemies[0].alive = false;
  state.civilians[0].x = 1200; state.squad[0].x = 1000; state.time = 4;
  assert.deepEqual(publicVehicleRecon(state, 'blue').contacts, before.contacts);
  before.contacts[0].x = -900;
  assert.notEqual(publicVehicleRecon(state, 'blue').contacts[0].x, -900);
  assert.deepEqual(publicVehicleRecon(state, 'red'), { flares: [], contacts: [] });
});

test('a later occupant is not added to an already released flare snapshot', () => {
  const state = fixture(); state.enemies = []; state.squad = []; state.civilians = [];
  deployVehicleFlare(state, { x: 350, y: 350 }, { faction: 'blue' });
  state.enemies.push({ id: 40, faction: 'red', x: 450, y: 450, alive: true });
  updateVehicleRecon(state, .1);
  assert.equal(publicVehicleRecon(state, 'blue').contacts.length, 0);
  assert.equal(reconCanReveal(state, 'blue', state.enemies[0]), false);
});

test('flare and indoor contact budgets remain bounded without leaking vehicle occupants', () => {
  const state = fixture();
  state.enemies.push({ id: 7, x: 580, y: 430, alive: true, vehicleId: 22 });
  for (let i = 0; i < 20; i++) deployVehicleFlare(state, { x: 350, y: 350 }, { faction: i % 2 ? 'blue' : 'red' });
  assert.equal(state.vehicleRecon.flares.length, L.maxActivePerTeam * 2);
  assert.equal(publicVehicleRecon(state, 'blue').flares.length, L.maxActivePerTeam);
  assert.equal(publicVehicleRecon(state, 'blue').contacts.length, 3 * L.maxActivePerTeam);
  assert.equal(deployVehicleFlare(state, { x: NaN, y: 0 }, { faction: 'blue' }), null);
  assert.equal(deployVehicleFlare(state, { x: 100, y: 100 }, { faction: 'observer' }), null);
  assert.equal(deployVehicleFlare(state, { x: 2500, y: 100 }, { faction: 'blue' }), null);
});

test('public snapshots can reveal only their own team and closed passengers receive no contacts', () => {
  const state = fixture();
  deployVehicleFlare(state, { x: 350, y: 350 }, { faction: 'blue' });
  const visible = { x: 300, y: 300 }, projected = { world: state.world, time: 0, vehicles: [], scenarioState: { team: 'blue', vehicleRecon: publicVehicleRecon(state, 'blue') } };
  assert.equal(reconCanReveal(projected, 'blue', visible), true);
  assert.equal(reconCanReveal(projected, 'red', visible), false);
  const vehicle = { id: 20, angle: 0, hp: 1 };
  applyVehicleProfile(vehicle, 'blue-apc'); initializeVehicleOperation(vehicle, { difficulty: 'hardcore' });
  const passenger = { vehicleId: 20, vehicleSeat: 'passenger1' }; state.vehicles.push(vehicle); projected.vehicles.push(vehicle);
  assert.equal(reconCanReveal(state, 'blue', visible, passenger), false);
  assert.equal(reconCanReveal(projected, 'blue', visible, passenger), false);
  assert.deepEqual(publicVehicleRecon(state, 'blue', passenger), { flares: [], contacts: [] });
});

test('each recon profile controls its flare lifetime and its contacts expire together', () => {
  for (const faction of ['blue', 'red']) {
    const state = fixture(), vehicle = { id: 50, faction, angle: 0, x: 100, y: 100 };
    applyVehicleProfile(vehicle, `${faction}-recon`); state.vehicles.push(vehicle);
    const profile = getVehicleProfile(vehicle);
    const flare = deployVehicleFlare(state, { x: 350, y: 350 }, { faction, owner: vehicle.id });
    assert.equal(flare.expiresAt - flare.createdAt, profile.flareSeconds);
    assert.ok(flare.contacts.every(contact => contact.expiresAt === flare.expiresAt));
    state.time = profile.flareSeconds - .1;
    assert.equal(publicVehicleRecon(state, faction).flares.length, 1);
    state.time = profile.flareSeconds;
    assert.deepEqual(publicVehicleRecon(state, faction), { flares: [], contacts: [] });
  }
});
