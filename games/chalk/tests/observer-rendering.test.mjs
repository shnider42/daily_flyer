import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer, houseRevealed, renderMinimap } from '../public/renderer.mjs';
import { downedPersonPose } from '../public/fallen-person-art.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} differs from ${expected}`);

function fixture(width = 1440, height = 900) {
  const calls = [], methods = { measureText: value => ({ width: String(value).length * 6 }) };
  const ctx = new Proxy(methods, { get: (target, key) => key in target ? target[key] : (...args) => calls.push({ name: key, args }) });
  const canvas = { clientWidth: width, clientHeight: height, width, height, getContext: () => ctx };
  const renderer = new Renderer(canvas); renderer.resize(width, height, 1);
  const soldier = { id: 1, x: 1200, y: 950, angle: 0, team: 'squad', role: 'leader', alive: true, hp: 100, maxHp: 100 };
  const state = { world: { width: 2400, height: 1900, buildings: [], props: [] },
    seed: 17, missionIndex: 0, playerId: soldier.id, squad: [soldier], time: 0, role: 'leader' };
  renderer.mapCache = { width: 2400, height: 1900 }; renderer.mapIdentity = state.world;
  renderer.mapMission = 0; renderer.mapSeed = state.seed;
  return { renderer, canvas, state, soldier, calls, ctx };
}

function civilianView(state, actor = {}) {
  state.civilianObserverView = true; state.spectatorView = false; state.spectatorOmniscient = false;
  state.civilianObserver = { id: 90, x: 1200, y: 950, angle: 0, team: 'civilian', role: 'civilian', alive: true,
    hp: 45, maxHp: 45, ...actor };
  state.civilians = [state.civilianObserver];
  return state.civilianObserver;
}

test('clean spectator frames remove labels, identification rings, objectives and pings while keeping the people and terrain', () => {
  const { renderer, state, soldier, calls } = fixture();
  Object.assign(state, { scenario: true, scenarioConfig: { playMode: 'spectate', gameType: 'sectors' },
    spectatorView: true, spectatorOmniscient: true, spectatorTarget: soldier,
    scenarioState: { sectors: [{ id: 'a', x: 1250, y: 950, radius: 80, owner: 'blue' }] },
    pings: [{ x: 1200, y: 980, name: 'Fox', expiresAt: 5 }],
    civilians: [{ ...soldier, id: 3, team: 'civilian', x: 1240 }],
    allies: [{ ...soldier, id: 4, team: 'allied', x: 1280, name: 'Patrol leader', callsign: 'ROVER' }],
  });
  state.squad.push({ ...soldier, id: 2, x: 1160, downed: true, bleed: 0, bleedDuration: 30 });
  const drawn = [], drawActor = renderer.drawActor.bind(renderer);
  renderer.drawActor = (...args) => { drawn.push(args[1].id); drawActor(...args); };
  const frame = { quality: 'performance', reducedMotion: true, spectatorCamera: { targetId: soldier.id, zoom: 1 } };
  renderer.render(state, frame);
  assert.ok(calls.some(call => call.name === 'fillText' && call.args[0] === 'HELP'));
  assert.ok(calls.some(call => call.name === 'arc' && call.args[2] > 10));
  const originalActors = [...drawn].sort();
  calls.length = 0; drawn.length = 0;
  renderer.render(state, { ...frame, cameraPrepared: true, cleanView: true });
  assert.deepEqual([...drawn].sort(), originalActors);
  assert.ok(calls.some(call => call.name === 'drawImage' && call.args[0] === renderer.mapCache), 'the real district still renders');
  assert.ok(calls.some(call => call.name === 'ellipse'), 'physical bodies retain their geometry');
  assert.equal(calls.filter(call => call.name === 'fillText').length, 0);
  assert.equal(calls.filter(call => call.name === 'arc' && call.args[2] > 10).length, 0, 'all identification and tactical rings disappear');
  calls.length = 0;
  renderer.render(state, { ...frame, cameraPrepared: true, cleanView: false });
  assert.ok(calls.some(call => call.name === 'fillText' && call.args[0] === 'HELP'), 'restoring UI works without a camera rebuild');
});

test('clean map frames omit scenario, landmark and overview text and clear a formerly tactical minimap', () => {
  const { renderer, state, calls, ctx } = fixture();
  renderer.render(state, { showMap: true, cleanView: true, quality: 'performance', reducedMotion: true });
  assert.equal(calls.filter(call => call.name === 'fillText').length, 0);
  calls.length = 0;
  renderMinimap({ width: 200, height: 150, getContext: () => ctx }, state, { cleanView: true });
  assert.deepEqual(calls.map(call => call.name), ['clearRect']);
});

test('civilian camera follows its own body on portrait and desktop without inheriting the soldier, scope or pointer lookahead', () => {
  for (const [width, height, touch] of [[390, 844, true], [844, 390, true], [1440, 900, false]]) {
    const { renderer, state, soldier } = fixture(width, height);
    soldier.x = 1700; soldier.y = 1250; soldier.role = 'sniper'; soldier.observing = true;
    const observer = civilianView(state);
    const view = { touch, safeInsets: { left: 12, right: 12, top: 60, bottom: 160 },
      reducedMotion: true, followActorId: soldier.id, zoom: .75, lookahead: 2,
      pointer: { x: width, y: 0 }, observing: true, scopeZoom: 6,
      spectatorCamera: { mode: 'free', x: 0, y: 0, zoom: 2.4 } };
    renderer.updateCamera(state, view);
    const p = renderer.worldToScreen(observer.x, observer.y);
    near(p.x, renderer.safeRect.cx); near(p.y, renderer.safeRect.cy);
    assert.equal(renderer.opticsActor(state, view), null);
    assert.equal(renderer.scopeFrame, null);
    if (touch) {
      observer.x += 25;
      renderer.render(state, { ...view, quality: 'performance', cameraPrepared: true });
      const moved = renderer.worldToScreen(observer.x, observer.y);
      near(moved.x, renderer.safeRect.cx); near(moved.y, renderer.safeRect.cy);
    }
    assert.equal(state.playerId, soldier.id); assert.equal(state.squad[0], soldier);
  }
});

test('an online civilian keeps their own camera and personal fog even when other players are on combat teams', () => {
  const { renderer, state, soldier } = fixture(390, 844), observer = civilianView(state), drawn = [];
  Object.assign(state, { scenario: true, coop: true, networkObserver: true, participantRole: 'civilian',
    role: 'civilian', playerId: observer.id, scenarioConfig: { playMode: 'versus' } });
  soldier.x = 1410; state.world.walls = [{ x: 1280, y: 0, w: 15, h: 1900 }];
  state.enemies = [{ ...soldier, id: 30, team: 'enemy', visible: true }];
  const view = { touch: true, reducedMotion: true, safeInsets: { top: 70, bottom: 120 }, quality: 'performance' };
  renderer.updateCamera(state, view);
  const center = renderer.worldToScreen(observer.x, observer.y);
  near(center.x, renderer.safeRect.cx); near(center.y, renderer.safeRect.cy);
  renderer.drawActor = (_ctx, actor) => drawn.push(actor.id);
  renderer.render(state, { ...view, cameraPrepared: true });
  assert.deepEqual(drawn, [observer.id], 'a teammate or opponent behind the wall cannot lend the civilian their sight');
  assert.deepEqual(renderer.civilianSight.polygons.map(polygon => polygon.observerId), [observer.id]);
  assert.equal(renderer.opticsActor(state, view), null); assert.equal(state.playerId, observer.id);
});

test('civilian sight rejects team knowledge and stale visibility for every actor group, and keeps an independent fog memory', () => {
  const { renderer, state, soldier } = fixture(), drawn = [];
  soldier.x = 1410;
  const observer = civilianView(state);
  state.world.walls = [{ x: 1280, y: 0, w: 15, h: 1900 }];
  state.allies = [{ ...soldier, id: 2, team: 'allied', visible: true }];
  state.enemies = [{ ...soldier, id: 3, team: 'enemy', visible: true }];
  state.civilians.push({ ...observer, id: 91, x: 1400, visible: true });
  state.survivors = [{ ...soldier, id: 4, team: 'survivor', visible: true }];
  state.squad.push({ ...soldier, id: 5, x: 1230 });
  renderer.drawActor = (_ctx, actor) => drawn.push(actor.id);
  const teamLayer = renderer.sharedSight;
  teamLayer.update(state, 0);
  const teamPolygons = [...teamLayer.polygons];
  renderer.render(state, { quality: 'performance', reducedMotion: true });
  assert.deepEqual(drawn.sort(), [5, 90]);
  assert.notEqual(renderer.civilianSight, teamLayer);
  assert.deepEqual(teamLayer.polygons, teamPolygons, 'rendering a civilian cannot rewrite or inherit team exploration');
  assert.deepEqual(renderer.civilianSight.polygons.map(p => p.observerId), [observer.id]);
  assert.ok(renderer.civilianSight.polygons[0].points.every(point => point.x < 1280.01));
  assert.equal(renderer.muzzleVisible(state, { x: 1410, y: 950 }), false, 'remote soldiers cannot witness flashes for a civilian');
  assert.equal(renderer.muzzleVisible(state, { x: 1230, y: 950 }), true);
  observer.downed = true; observer.bleed = 0; state.time = 1;
  renderer.render(state, { quality: 'performance', reducedMotion: true });
  assert.equal(renderer.civilianSight.polygons.length, 1, 'a conscious, immobilized casualty retains their own perception');
  assert.equal(observer.downed, true, 'presentation never restores mobility');
});

test('civilian roof reveal follows the civilian rather than squad and stabilized survivor positions', () => {
  const { state, soldier } = fixture();
  const observer = civilianView(state);
  const house = { x: 1400, y: 850, w: 120, h: 120, enterable: true, doors: [] };
  soldier.x = 1450; soldier.y = 900;
  state.survivors = [{ ...soldier, id: 8, stabilized: true }];
  assert.equal(houseRevealed(house, state), false);
  observer.x = 1440; observer.y = 900;
  assert.equal(houseRevealed(house, state), true);
});

test('clean civilian viewing retains flash blindness and physical smoke, with no unrelated soldier impairment', () => {
  const { renderer, state, soldier, calls } = fixture();
  const observer = civilianView(state, { flashStartedAt: 0, flashUntil: 4, flashStrength: .8 });
  state.time = 1;
  renderer.drawFlashExposure(state, { cleanView: true });
  assert.ok(calls.some(call => call.name === 'fillRect' && call.args[2] === renderer.width));
  calls.length = 0; observer.flashUntil = 0;
  Object.assign(soldier, { flashStartedAt: 0, flashUntil: 4, flashStrength: 1 });
  renderer.drawFlashExposure(state, { cleanView: true });
  assert.equal(calls.length, 0);
  const smoke = { x: observer.x, y: observer.y, radius: 40, ttl: 5 };
  state.smokes = [smoke]; let painted = null;
  renderer.drawSmoke = (_ctx, item) => { painted = item; };
  renderer.render(state, { cleanView: true, quality: 'performance', reducedMotion: true });
  assert.equal(painted, smoke);
});

test('an amputated leg changes only the authoritative casualty silhouette while blood can be disabled', () => {
  const { renderer, state, soldier, calls } = fixture();
  soldier.downed = true;
  const pose = downedPersonPose(soldier), styles = [];
  let fillStyle;
  Object.defineProperty(renderer.ctx, 'fillStyle', { configurable: true,
    get: () => fillStyle, set: value => { fillStyle = value; styles.push(value); } });
  const calfAt = point => call => ['lineTo','moveTo'].includes(call.name) && Math.hypot(call.args[0]-point[0],call.args[1]-point[1]) < 3.5;
  const bootAt = point => call => call.name === 'translate' && call.args[0] === point[0] && call.args[1] === point[1];
  const leg = calfAt(pose.leftLeg.at(-1)), healthyLeg = calfAt(pose.rightLeg.at(-1));
  renderer.drawActor(renderer.ctx, soldier, state, 1, { cleanView: true, bloodEffects: false });
  assert.ok(calls.some(leg));
  assert.ok(calls.some(healthyLeg));
  calls.length = 0;
  soldier.injury = { region: 'leftLeg', amputated: true, severity: 'critical' };
  const before = structuredClone(soldier);
  renderer.drawActor(renderer.ctx, soldier, state, 1, { cleanView: true, bloodEffects: false });
  assert.equal(calls.some(leg), false, 'authoritative missing lower leg is absent');
  assert.equal(calls.some(bootAt(pose.leftLeg.at(-1))), false, 'the absent leg has no disconnected boot');
  assert.ok(calls.some(healthyLeg), 'uninjured lower leg and foot remain');
  assert.ok(calls.some(bootAt(pose.rightLeg.at(-1))), 'the healthy foot retains its boot');
  assert.equal(styles.includes('#542c28'), false, 'turning blood off removes the wound mark without restoring the limb');
  assert.deepEqual(soldier, before);
  assert.equal(calls.filter(call => call.name === 'fillText').length, 0);
});

test('a capable downed soldier shows only a compact physical pistol, including in clean view, and puts it down when unable', () => {
  const { renderer, state, soldier, calls } = fixture();
  Object.assign(soldier, { downed: true, bleed: 0, bleedDuration: 30, sidearmAmmo: 7 });
  const pistol = call => call.name === 'lineTo' && call.args[0] === 19 && call.args[1] === -6;
  const rifle = call => call.name === 'lineTo' && call.args[0] >= 24 && call.args[1] === 2;
  renderer.drawActor(renderer.ctx, soldier, state, 1, { cleanView: true });
  assert.ok(calls.some(pistol));
  assert.equal(calls.some(rifle), false);
  for (const change of [{ sidearmAmmo: 0 }, { draggedById: 8 }, { bleed: 29 }, { team: 'civilian' }]) {
    calls.length = 0;
    renderer.drawActor(renderer.ctx, { ...soldier, ...change }, state, 1, { cleanView: true });
    assert.equal(calls.some(pistol), false);
  }
});
