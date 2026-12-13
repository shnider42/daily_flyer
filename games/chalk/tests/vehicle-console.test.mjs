import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { profileForTeam, applyVehicleProfile } from '../public/vehicle-profiles.mjs';
import { initializeVehicleOperation } from '../public/vehicle-operation.mjs';
import { mountedVehicleControls, vehicleDriveInput, vehicleConsoleModel, vehicleCompassModel, formatVehicleBearing } from '../public/vehicle-console.mjs';
import { tankModelProfile, drawTankModel, drawAPCModel } from '../public/tank-rendering.mjs';

function fixture(role = 'medium', difficulty = 'hardcore', seat = 'gunner') {
  const profile = profileForTeam('blue', role);
  const v = { id: 20, x: 500, y: 500, angle: -Math.PI / 2, turretAngle: 0, kind: profile.kind, team: 'squad', hp: profile.maxHp, maxHp: profile.maxHp, crewEnabled: true, crew: {} };
  applyVehicleProfile(v, profile.id); initializeVehicleOperation(v, { difficulty });
  const actor = { id: 1, x: v.x, y: v.y, alive: true, vehicleId: v.id, vehicleSeat: seat };
  v.crew[seat] = actor.id;
  return { v, actor, state: { playerId: 1, humanIds: [1], squad: [actor], vehicles: [v], pings: [], time: 2 } };
}

test('vehicle console reports the actual chamber separately from the next shell and never double-counts a loading round', () => {
  const { v, actor, state } = fixture('recon');
  Object.assign(v.operation, { selectedAmmo: 'SMOKE', chamberedAmmo: 'AP', loadingAmmo: null });
  const model = vehicleConsoleModel(state, actor, v);
  assert.equal(model.loaded, 'AP'); assert.equal(model.operation.selectedAmmo, 'SMOKE');
  assert.equal(model.total('AP'), v.operation.inventory.AP + 1);
  assert.equal(model.total('SMOKE'), v.operation.inventory.SMOKE);
  assert.equal(model.canLoad, false); assert.equal(model.canUnload, true);
  const smokeBefore = model.total('SMOKE');
  Object.assign(v.operation, { chamberedAmmo: null, loadingAmmo: 'SMOKE', loadRemaining: 2.2, loadAction: 'load' });
  v.operation.inventory.SMOKE--;
  const loading = vehicleConsoleModel(state, actor, v);
  assert.equal(loading.total('SMOKE'), smokeBefore);
  assert.equal(loading.canLoad, false); assert.equal(loading.canUnload, false);
  assert.match(loading.loading, /2.2s/);
});

test('Basic combined input respects a teammate and their disconnected reservation; Hardcore passengers get no weapon control', () => {
  const { v, actor, state } = fixture('apc', 'basic', 'driver');
  assert.equal(mountedVehicleControls(state, actor).canFire, true);
  v.crew.gunner = 2; state.reservedHumanIds = [2];
  assert.equal(mountedVehicleControls(state, actor).canFire, false);
  assert.equal(mountedVehicleControls(state, actor).canDrive, true);
  const passenger = fixture('apc', 'hardcore', 'passenger1');
  assert.equal(mountedVehicleControls(passenger.state, passenger.actor).canFire, false);
  assert.equal(mountedVehicleControls(passenger.state, passenger.actor).canDrive, false);
  assert.ok(vehicleConsoleModel(passenger.state, passenger.actor, passenger.v).seats.includes('passenger6'));
});

test('vehicle driving inputs stay hull relative and clamp malformed stick values', () => {
  assert.deepEqual(vehicleDriveInput(0, -1), { vehicleThrottle: 1, vehicleSteer: 0 });
  assert.deepEqual(vehicleDriveInput(-1, 0), { vehicleThrottle: -0, vehicleSteer: -1 });
  assert.deepEqual(vehicleDriveInput(5, -5), { vehicleThrottle: 1, vehicleSteer: 1 });
  assert.deepEqual(vehicleDriveInput(Infinity, NaN), { vehicleThrottle: -0, vehicleSteer: 0 });
});

test('the station settling countdown temporarily withholds movement and weapon controls', () => {
  const { v, actor, state } = fixture('medium', 'basic', 'driver');
  actor.vehicleReadyAt = state.time + .7;
  const settling = vehicleConsoleModel(state, actor, v);
  assert.equal(settling.canDrive, false); assert.equal(settling.canFire, false);
  assert.ok(settling.transitionRemaining > .69);
  state.time += .8;
  assert.equal(vehicleConsoleModel(state, actor, v).canDrive, true);
  assert.equal(vehicleConsoleModel(state, actor, v).canFire, true);
});

test('all stations use a shared north bearing and the spotter compass shows an off-screen crew ping', () => {
  const { v, actor, state } = fixture('medium', 'hardcore', 'spotter');
  assert.equal(formatVehicleBearing(-Math.PI / 2), '000°');
  assert.equal(formatVehicleBearing(0), '090°');
  assert.equal(formatVehicleBearing(Math.PI / 2), '180°');
  v.operation.spotterAngle = -Math.PI / 2;
  state.pings = [{ x: v.x, y: v.y + 100, expiresAt: 8 }];
  const compass = vehicleCompassModel(state, actor, v);
  assert.equal(compass.bearing, '000°');
  assert.equal(compass.markers.find(marker => marker.kind === 'turret').bearing, '090°');
  assert.equal(compass.markers.find(marker => marker.kind === 'ping').outside, true);
  assert.ok(compass.ticks.every(tick => tick.position >= 0 && tick.position <= 100));
  state.time = 10;
  assert.equal(vehicleCompassModel(state, actor, v).markers.length, 2, 'expired pings do not keep misleading the crew');
});

test('vehicle classes use distinct, finite presentation without mutating physical geometry', () => {
  const silhouettes = new Set(), shapes = new Set();
  for (const role of ['recon', 'light', 'medium', 'heavy', 'apc']) {
    const { v } = fixture(role), before = structuredClone(v), calls = [];
    const ctx = new Proxy({}, { get: (target, key) => key in target ? target[key] : (...args) => { calls.push({ key, args }); } });
    (role === 'apc' ? drawAPCModel : drawTankModel)(ctx, v, { simulationTime: 2 });
    silhouettes.add(tankModelProfile(v).silhouette); shapes.add(JSON.stringify(calls));
    for (const { args } of calls) for (const value of args) if (typeof value === 'number') assert.ok(Number.isFinite(value));
    assert.deepEqual(v, before);
  }
  assert.equal(silhouettes.size, 5); assert.equal(shapes.size, 5);
});

// Use the actual app action path: ordinary operation acknowledgements must not
// enter the more disruptive station-transition/epoch protocol.
const source = readFileSync(new URL('../public/app.mjs', import.meta.url), 'utf8');
const begin = source.indexOf('async function operateVehicleSystem('), end = source.indexOf('\nfunction cycleVehicleAmmo(', begin);
const commandSource = source.slice(begin, end);
function commandFixture() {
  let resolve;
  const ack = new Promise(done => { resolve = done; }), calls = [], toasts = [];
  const actor = { id: 7 }, vehicle = { id: 20, operation: {} };
  const context = { game: { seed: 42 }, vehicleSystemPending: false, pointer: { fire: true }, touchInput: { wasFiring: true },
    canAct: () => true, player: () => actor, getVehicleCrewStatus: () => ({ vehicle }), online: () => true,
    coop: { vehicleAction: payload => { calls.push(payload); return ack; } },
    updateHUD() {}, blockEquipmentFire() { context.blocked = true; }, syncTankWeaponInput() {}, vehicleWeaponState: null, audio: { click() {} }, toast: text => toasts.push(text), blocked: false };
  vm.createContext(context); vm.runInContext(commandSource, context);
  return { context, resolve, calls, toasts };
}

test('engine/gear commands wait only for acknowledgement and prevent duplicate control requests', async () => {
  const f = commandFixture(), pending = f.context.operateVehicleSystem('gear_up');
  assert.equal(f.context.vehicleSystemPending, true);
  await f.context.operateVehicleSystem('gear_up'); assert.equal(f.calls.length, 1);
  assert.equal(f.context.pointer.fire, true, 'shifting does not clear unrelated aim input');
  f.resolve({ ok: true }); await pending;
  assert.equal(f.context.vehicleSystemPending, false);
  assert.equal(f.toasts.length, 0);
});

test('ammunition changes consume a held trigger without requiring a seat transition', async () => {
  const f = commandFixture(), pending = f.context.operateVehicleSystem('ammo', { ammoType: 'SMOKE' });
  assert.equal(f.context.pointer.fire, false); assert.equal(f.context.touchInput.wasFiring, false);
  assert.equal(f.context.blocked, true); assert.equal(f.calls[0].ammoType, 'SMOKE');
  f.resolve({ ok: true }); await pending; assert.equal(f.context.vehicleSystemPending, false);
});
