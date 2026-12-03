import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer } from '../public/renderer.mjs';
import { TankPresentation, TANK_VISUAL_LIMITS, tankModelProfile, tankTurretPose, drawTankModel, sampleTankDamage, sampleTankEvent, drawTankDamage } from '../public/tank-rendering.mjs';

function tank(extra = {}) {
  return { id: 9, kind: 'tank', team: 'squad', x: 300, y: 200, angle: .2, turretAngle: -.1,
    hullLength: 94, hullWidth: 56, hp: 420, maxHp: 420, moving: false, speed: 43, ammo: { cannon: 18, mg: 160 },
    tankDamage: { version: 1, components: { leftTrack: 100, rightTrack: 100, engine: 100, turret: 100, gun: 100, optics: 100, ammoRack: 100 },
      fire: 'none', fireAt: null, cookoffAt: null, destroyedAt: null, destruction: 'none', revision: 0, lastEvent: null, lastImpact: null }, ...extra };
}
function state(vehicles = [tank()]) {
  return { seed: 17, missionIndex: 15, time: 1, status: 'playing', vehicles, effects: [], smokes: [],
    world: { width: 2400, height: 1900, walls: [], buildings: [] },
    playerId: 1, squad: [{ id: 1, x: 150, y: 200, team: 'squad', role: 'leader', alive: true }] };
}
function canvasFixture(width = 1280, height = 720) {
  const calls = [], target = { measureText: text => ({ width: String(text).length * 7 }),
    createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) };
  const ctx = new Proxy(target, { get: (object, key) => key in object ? object[key] : (...args) => calls.push({ name: key, args, fill: object.fillStyle, stroke: object.strokeStyle }) });
  return { width, height, clientWidth: width, clientHeight: height, getContext: () => ctx, calls };
}
function withCanvas(fn) {
  const before = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class { constructor(width, height) { return canvasFixture(width, height); } };
  try { return fn(); } finally { if (before === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = before; }
}
const impact = (id, extra = {}) => ({ id: `tank:9:${id}`, type: 'impact', at: 1, x: 340, y: 200, angle: Math.PI, zone: 'rightTrack', penetrated: true, ...extra });
function history(event) { return { ...event, type: 'tank-damage', eventId: event.id, tankEventType: event.type, vehicleId: 9, actorId: 9 }; }
function eventSample(type, extra = {}, age = .08, view = {}) {
  return sampleTankEvent({ type, born: 1, duration: 4.4, x: 300, y: 200, angle: .2, vehicleAngle: .2, seed: 171, ...extra }, 1 + age, view);
}
function allFinite(value) {
  if (typeof value === 'number') assert.ok(Number.isFinite(value));
  else if (Array.isArray(value)) value.forEach(allFinite);
  else if (value && typeof value === 'object') Object.values(value).forEach(allFinite);
}

test('both factions have distinct layered models and pure, finite canvas geometry', () => {
  const ally = tank(), hostile = tank({ team: 'enemy' }), before = structuredClone(ally);
  assert.notEqual(tankModelProfile(ally).silhouette, tankModelProfile(hostile).silhouette);
  assert.notEqual(tankModelProfile(ally).paint, tankModelProfile(hostile).paint);
  const a = canvasFixture(), b = canvasFixture(), c = canvasFixture();
  drawTankModel(a.getContext(), ally, { simulationTime: 2 }); drawTankModel(b.getContext(), ally, { simulationTime: 2 });
  drawTankModel(c.getContext(), hostile, { simulationTime: 2 });
  assert.deepEqual(a.calls, b.calls); assert.notDeepEqual(a.calls, c.calls); assert.deepEqual(ally, before);
  for (const call of a.calls) allFinite(call.args);
});

test('running gear moves only with actual motion and failed systems remain physically distinct', () => {
  const traces = (v, time, options = {}) => { const canvas = canvasFixture(); drawTankModel(canvas.getContext(), v, { simulationTime: time, ...options }); return canvas.calls; };
  const moving = tank({ moving: true }); assert.notDeepEqual(traces(moving, 1), traces(moving, 2));
  const stopped = tank(); assert.deepEqual(traces(stopped, 1), traces(stopped, 2));
  const disabled = tank({ moving: true, disabled: true }); disabled.tankDamage.components.leftTrack = 0;
  assert.deepEqual(traces(disabled, 1), traces(disabled, 2)); assert.notDeepEqual(traces(stopped, 1), traces(disabled, 1));
  assert.deepEqual(traces(moving, 1, { reducedMotion: true }), traces(moving, 2, { reducedMotion: true }));
  const gun = tank(); gun.tankDamage.components.gun = 0;
  const optics = tank(); optics.tankDamage.components.optics = 0;
  const turret = tank(); turret.tankDamage.components.turret = 0;
  assert.notDeepEqual(traces(gun, 1), traces(stopped, 1)); assert.notDeepEqual(traces(optics, 1), traces(gun, 1));
  assert.equal(tankTurretPose(turret, 5).angle, turret.turretAngle, 'a jam never invents a new turret bearing');
  assert.equal(tankModelProfile(optics).glass, '#1c2724');
});

test('only an ammunition detonation displaces the turret and its trajectory settles', () => {
  for (const destruction of ['none', 'hull', 'cookoff']) {
    const v = tank(); Object.assign(v.tankDamage, { destruction, destroyedAt: 1 });
    assert.equal(tankTurretPose(v, 1.6).detached, false);
  }
  const v = tank({ wreck: true }); Object.assign(v.tankDamage, { destruction: 'ammo-detonation', destroyedAt: 1 });
  const launch = tankTurretPose(v, 1), flight = tankTurretPose(v, 1.6), rest = tankTurretPose(v, 3);
  assert.equal(launch.x, v.x); assert.ok(flight.lift > 30); assert.ok(Math.hypot(rest.x - v.x, rest.y - v.y) <= 42.001);
  assert.deepEqual(rest, tankTurretPose(v, 100)); assert.deepEqual(rest, tankTurretPose(v, 1.1, true));
  const canvas = canvasFixture(); const result = drawTankModel(canvas.getContext(), v, { damageTime: 2, visible: () => false });
  assert.ok(result.turret.detached); assert.ok(!canvas.calls.some(c => c.name === 'translate' && c.args[0] === result.turret.x && c.args[1] === result.turret.y), 'a hidden landing point cannot reveal the detached turret');
});

test('immediate detonation, delayed venting, inert hull loss and ricochet have separate visual stages', () => {
  const major = eventSample('ammo-detonation'), cook = eventSample('cookoff-burst'), hull = eventSample('hull-destroyed');
  assert.equal(major.pressure.length, 1); assert.equal(cook.pressure.length, 0); assert.equal(hull.pressure.length, 0);
  assert.ok(major.fragments.length > cook.fragments.length); assert.ok(major.heat[0].radius > cook.heat[0].radius);
  assert.equal(cook.flames[0].jet, true); assert.deepEqual(hull.heat, []); assert.deepEqual(hull.flames, []);
  assert.ok(hull.smoke.every(puff => puff.kind === 'dust'));
  const ricochet = eventSample('impact', { penetrated: false }); assert.ok(ricochet.sparks.length); assert.deepEqual(ricochet.fragments, []);
  const glass = eventSample('component-failed', { component: 'optics' }); assert.ok(glass.fragments.every(piece => piece.glass));
  assert.ok(eventSample('ammo-detonation', {}, 2).smoke.length); assert.equal(sampleTankEvent({ born: 1, duration: 4.4 }, 6), null);
  for (const sample of [major, cook, hull, ricochet, glass]) allFinite(sample);
});

test('persistent engine damage, localized fire, finite terminal cookoff and cold wrecks reconstruct from state', () => {
  const v = tank(), d = v.tankDamage; d.components.engine = 0;
  const engine = sampleTankDamage(v, 2); assert.ok(engine.smoke.length); assert.ok(engine.smoke.every(puff => puff.kind === 'steam')); assert.deepEqual(engine.flames, []);
  Object.assign(d, { fire: 'burning', fireAt: 1 }); const burn = sampleTankDamage(v, 2); assert.ok(burn.flames.length); assert.ok(burn.flames.every(flame => !flame.jet));
  Object.assign(v, { wreck: true }); Object.assign(d, { fire: 'cookoff', cookoffAt: 9, destroyedAt: 9, destruction: 'cookoff' });
  const cooking = sampleTankDamage(v, 9.43, { terminal: true }); assert.ok(cooking.flames.every(flame => flame.jet)); assert.ok(cooking.heat.length);
  assert.equal(sampleTankDamage(v, 15, { terminal: true }).heat.length, 0);
  Object.assign(d, { fire: 'burned-out' }); const cold = sampleTankDamage(v, 30); assert.equal(cold.smoke.length, 0); assert.equal(cold.flames.length, 0);
  Object.assign(d, { fire: 'none', destruction: 'hull' }); assert.equal(sampleTankDamage(v, 9.1).smoke.length, 0);
});

test('terminal vent pulses spend only remaining finite ammunition and never repeat a completed burst', () => {
  const v = tank({ wreck: true, ammo: { cannon: 1, mg: 0 } });
  Object.assign(v.tankDamage, { fire: 'cookoff', fireAt: 1, cookoffAt: 9, destroyedAt: 9, destruction: 'cookoff' });
  assert.equal(sampleTankDamage(v, 9.43, { terminal: true, terminalAt: 9 }).heat.length, 1);
  assert.equal(sampleTankDamage(v, 10.63, { terminal: true, terminalAt: 9 }).heat.length, 0);
  assert.ok(sampleTankDamage(v, 10.63, { terminal: true, terminalAt: 9 }).flames.every(flame => !flame.jet));
  v.ammo = { cannon: 0, mg: 9 };
  assert.equal(sampleTankDamage(v, 10.63, { terminal: true, terminalAt: 9 }).heat.length, 1);
  assert.equal(sampleTankDamage(v, 11.83, { terminal: true, terminalAt: 9 }).heat.length, 0);
  v.ammo = { cannon: 2, mg: 0 };
  assert.equal(sampleTankDamage(v, 9.43, { terminal: true, terminalAt: 9.4 }).heat.length, 0, 'the first burst happened before the frozen terminal frame');
  assert.equal(sampleTankDamage(v, 10.63, { terminal: true, terminalAt: 9.4 }).heat.length, 1);
  v.ammo = { cannon: 0, mg: 0 }; assert.equal(sampleTankDamage(v, 9.43, { terminal: true }).heat.length, 0);
});

test('coax fire uses the actual vehicle-mg publication and does not recoil the main gun', () => {
  const v = tank({ lastWeapon: 'vehicle-mg', shotAt: 1 }), before = canvasFixture(), after = canvasFixture();
  drawTankModel(before.getContext(), v, { simulationTime: 1.04 }); drawTankModel(after.getContext(), v, { simulationTime: 1.2 });
  assert.notDeepEqual(before.calls, after.calls);
  assert.ok(before.calls.some(c => c.name === 'fill' && c.fill === '#f2ce83'));
  assert.equal(before.calls.filter(c => c.name === 'translate').length, after.calls.filter(c => c.name === 'translate').length);
});

test('stable authoritative event history preserves simultaneous failures without replaying packet fallbacks', () => {
  const v = tank(), s = state([v]), p = new TankPresentation();
  const hit = impact(1), failed = impact(2, { type: 'component-failed', component: 'optics' });
  s.effects = [history(hit), history(failed)]; v.tankDamage.lastImpact = hit; v.tankDamage.lastEvent = failed;
  const before = structuredClone(s); p.update(s, { time: 10 }, () => true);
  assert.equal(p.active.length, 2); assert.deepEqual(s, before);
  p.update(structuredClone(s), { time: 10.1 }, () => true); assert.equal(p.active.length, 2);
  p.update(s, { time: 10.2, effectEpoch: 2 }, () => true); assert.equal(p.active.length, 0);
  s.effects.push(history(impact(3))); p.update(s, { time: 10.3, effectEpoch: 2 }, () => true); assert.equal(p.active.length, 1);
  s.time = .01; s.effects = [history(impact(1, { at: .01 }))]; v.tankDamage.lastImpact = null; v.tankDamage.lastEvent = null;
  p.update(s, { time: 10.4, effectEpoch: 2 }, () => true); assert.equal(p.active.length, 1, 'a genuine restart accepts the new sequence');
});

test('unwitnessed, stale, paused and map events are consumed without a later false explosion', () => {
  for (const view of [{ paused: true }, { showMap: true }, { menu: true }, { blastEffects: 0 }]) {
    const s = state(), p = new TankPresentation(); s.effects = [history(impact(1))];
    p.update(s, { time: 10, ...view }, () => true); p.update(s, { time: 10.1 }, () => true); assert.equal(p.active.length, 0);
  }
  const s = state(), p = new TankPresentation(); s.effects = [history(impact(1)), history(impact(2, { at: 0 }))];
  p.update(s, { time: 10 }, () => false); p.update(s, { time: 10.1 }, () => true); assert.equal(p.active.length, 0);
  s.vehicles[0].wreck = true; Object.assign(s.vehicles[0].tankDamage, { destruction: 'ammo-detonation', destroyedAt: 0 });
  p.update(s, { time: 10.2 }, () => true); assert.equal(p.active.length, 0, 'late joins see the settled wreck without replaying its destruction');
});

test('terminal continuation preserves only the last witnessed tanks and freezes safely at eight seconds', () => {
  const s = state([tank(), tank({ id: 10, team: 'enemy' })]), p = new TankPresentation();
  p.update(s, { time: 10 }, v => v.id === 9);
  s.status = 'lost'; s.effects = [history(impact(1, { type: 'cookoff-started' }))];
  p.update(s, { time: 10.1 }, () => false); assert.equal(p.active.length, 1); assert.equal(p.terminalWitness(9), true); assert.equal(p.terminalWitness(10), false);
  const paused = p.clock; p.update(s, { time: 11, paused: true }, () => false); assert.equal(p.clock, paused);
  for (let i = 0; i < 80; i++) p.update(s, { time: 11.1 + i * .25 }, () => false);
  assert.equal(p.clock, s.time + TANK_VISUAL_LIMITS.terminalSeconds); assert.equal(p.active.length, 0);
  const before = p.clock; p.update(s, { time: 100 }, () => false); assert.equal(p.clock, before);
  s.missionIndex++; p.update(s, { time: 100.1 }, () => false); assert.equal(p.terminalWitness(9), false);
});

test('quality, reduced motion and strength retain strict presentation budgets', () => {
  for (const quality of ['balanced', 'performance']) {
    const s = state(), p = new TankPresentation(); s.effects = Array.from({ length: 80 }, (_, i) => history(impact(i + 1)));
    p.update(s, { quality }, () => true); assert.equal(p.active.length, quality === 'performance' ? TANK_VISUAL_LIMITS.performanceActive : TANK_VISUAL_LIMITS.active);
    const v = s.vehicles[0]; Object.assign(v.tankDamage, { fire: 'burning', fireAt: 0 });
    assert.ok(sampleTankDamage(v, 1, { quality }).smoke.length <= (quality === 'performance' ? TANK_VISUAL_LIMITS.performanceSmoke : TANK_VISUAL_LIMITS.smoke));
    assert.ok(eventSample('ammo-detonation', {}, .2, { quality }).fragments.length <= (quality === 'performance' ? TANK_VISUAL_LIMITS.performanceFragments : TANK_VISUAL_LIMITS.fragments));
    assert.deepEqual(sampleTankDamage(v, 1, { blastEffects: 0 }).smoke, []);
  }
  const a = eventSample('ammo-detonation', {}, .2, { reducedMotion: true }), b = eventSample('ammo-detonation', {}, .8, { reducedMotion: true });
  assert.deepEqual(a.heat, []); assert.deepEqual(a.pressure, []); assert.deepEqual(a.fragments, []);
  assert.deepEqual(a.smoke.map(({ x, y, radius }) => [x, y, radius]), b.smoke.map(({ x, y, radius }) => [x, y, radius]));
  assert.ok(a.smoke[0].alpha > b.smoke[0].alpha); assert.equal(eventSample('ammo-detonation', {}, .2, { blastEffects: 0 }), null);
});

test('tank effects ignore only their own hull and retain walls, other hulls, roofs and fog', () => withCanvas(() => {
  const canvas = canvasFixture(), renderer = new Renderer(canvas), v = tank({ team: 'enemy' }), s = state([v]);
  renderer.camera = { x: 300, y: 200, zoom: 1 };
  assert.equal(renderer.tankVisible(s, v), true);
  s.world.walls = [{ x: 220, y: 100, w: 10, h: 200 }]; assert.equal(renderer.tankVisible(s, v), false);
  s.world.walls = []; s.vehicles.push(tank({ id: 10, x: 220 })); assert.equal(renderer.tankVisible(s, v), false);
  s.vehicles.pop(); v.visible = false; assert.equal(renderer.tankVisible(s, v), false); delete v.visible;
  renderer.houseCutaways = [{ amount: 0, building: { x: 260, y: 150, w: 100, h: 100 } }]; assert.equal(renderer.tankVisible(s, v), false);
  renderer.houseCutaways = []; Object.assign(v.tankDamage, { fire: 'burning', fireAt: 0 });
  renderer.updateTanks(s, { time: 1 }); renderer.drawTankEffects(canvas.getContext(), s);
  assert.ok(canvas.calls.some(c => c.name === 'clip' && c.args[0] === 'evenodd'));
  assert.ok(canvas.calls.some(c => c.name === 'drawImage'));
  const cached = renderer.tankMask(v).polygon; canvas.calls.length = 0; renderer.drawTankEffects(canvas.getContext(), s);
  assert.equal(renderer.tankMask(v).polygon, cached, 'wall masks are reused until hull position or real geometry changes');
  s.world.geometryRevision = 1; renderer.drawTankEffects(canvas.getContext(), s); assert.notEqual(renderer.tankMask(v).polygon, cached);
  assert.equal(renderer.tankVisible(s, v, { showMap: true }), false); assert.equal(renderer.tankVisible(s, v, { menu: true }), false);
}));

test('a terminal loss can finish a seen wreck without discovering the hidden enemy', () => withCanvas(() => {
  const renderer = new Renderer(canvasFixture()), seen = tank(), hidden = tank({ id: 10, x: 1200, team: 'enemy', visible: false }), s = state([seen, hidden]);
  renderer.camera = { x: 300, y: 200, zoom: 1 }; renderer.updateTanks(s, { time: 1 });
  s.status = 'lost'; s.squad[0].alive = false; renderer.updateTanks(s, { time: 1.1 });
  assert.equal(renderer.tankVisible(s, seen), true); assert.equal(renderer.tankVisible(s, hidden), false);
  renderer.houseCutaways = [{ amount: 0, building: { x: 260, y: 150, w: 100, h: 100 } }];
  assert.equal(renderer.tankVisible(s, seen), false, 'terminal continuation cannot open a closed roof');
}));

test('damaged sights affect only the mounted operator and particles cannot bypass their point mask', () => {
  const canvas = canvasFixture(), renderer = new Renderer(canvas), v = tank(), s = state([v]); v.tankDamage.components.optics = 0;
  renderer.drawTankOptics(s); assert.equal(canvas.calls.filter(c => c.name === 'fillRect').length, 0);
  s.squad[0].vehicleId = v.id; renderer.drawTankOptics(s); assert.ok(canvas.calls.some(c => c.name === 'fillRect'));
  canvas.calls.length = 0; renderer.drawTankOptics(s, { showMap: true }); assert.equal(canvas.calls.length, 0);
  drawTankDamage(canvas.getContext(), eventSample('ammo-detonation'), { visible: () => false }); assert.equal(canvas.calls.length, 0);
});

test('the existing tank warning prioritizes fire, cookoff and wrecks without labeling every failed component', () => withCanvas(() => {
  const canvas = canvasFixture(), renderer = new Renderer(canvas), v = tank({ disabled: true });
  const labels = [];
  renderer.worldLabel = (_x, _y, text) => labels.push(text);
  const draw = () => { labels.length = 0; renderer.drawVehicle(canvas.getContext(), v, 1); return [...labels]; };
  assert.deepEqual(draw(), ['IMMOBILIZED · AID TO REPAIR']);
  v.tankDamage.fire = 'burning'; v.waiting = 'CONVOY WAITING';
  assert.deepEqual(draw(), ['ENGINE FIRE · BAIL OUT'], 'a fire warning replaces both the repair advice and waiting label');
  v.team = 'enemy'; assert.deepEqual(draw(), ['ENGINE FIRE']);
  v.wreck = true; v.tankDamage.fire = 'cookoff'; v.tankDamage.destruction = 'cookoff';
  assert.deepEqual(draw(), ['AMMO COOKOFF · KEEP CLEAR']);
  v.tankDamage.fire = 'burned-out'; assert.deepEqual(draw(), ['BURNED-OUT WRECK']);
  v.tankDamage.destruction = 'hull'; assert.deepEqual(draw(), ['WRECK']);
  v.wreck = false; v.disabled = false; v.waiting = null; v.tankDamage.fire = 'none';
  v.tankDamage.components.gun = 0; v.tankDamage.components.optics = 0;
  assert.deepEqual(draw(), [], 'the component HUD supplies non-mobility failures');
  v.tankDamage.fire = 'burning'; renderer.camera.zoom = .5; assert.deepEqual(draw(), [], 'the existing world-label zoom threshold remains in force');
  renderer.camera.zoom = 1; v.visible = false;
  const s = state([v]); renderer.render(s, { time: 1, reducedMotion: true });
  assert.ok(!labels.some(label => /ENGINE FIRE|COOKOFF|WRECK|IMMOBILIZED/.test(label)), 'hostile fog still gates the tank and its warning together');
}));
