import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer, houseRevealed } from '../public/renderer.mjs';
import {
  isScenarioSpectator, isSpectatorOmniscient, resolveSpectatorTarget,
  createSpectatorCamera, spectatorZoomLimits, spectatorCameraFocus,
  panSpectatorCamera, zoomSpectatorCamera, pickSpectatorTarget
} from '../public/spectator-camera.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} differs from ${expected}`);

function fixture(width = 1440, height = 900, ratio = 1) {
  const ctx = new Proxy({ measureText: text => ({ width: String(text).length * 6 }) },
    { get: (object, key) => key in object ? object[key] : (() => {}) });
  const canvas = { clientWidth: width, clientHeight: height, width: 0, height: 0, getContext: () => ctx };
  const renderer = new Renderer(canvas);
  renderer.resize(width, height, ratio);
  const blue = { id: 1, x: 1200, y: 950, angle: 0, team: 'squad', role: 'leader', alive: true, hp: 100, maxHp: 100 };
  const ally = { ...blue, id: 2, x: 1480, y: 1100, team: 'allied' };
  const red = { ...blue, id: 3, x: 1660, y: 1250, team: 'enemy' };
  const vehicle = { id: 4, x: 1800, y: 1450, kind: 'truck', team: 'enemy', hp: 100, alive: true };
  const state = {
    world: { width: 2400, height: 1900, buildings: [], props: [] }, seed: 17, missionIndex: 0,
    playerId: 1, role: 'leader', squad: [blue], allies: [ally], enemies: [red], vehicles: [vehicle], time: 0,
    scenarioConfig: { playMode: 'spectate' }, spectatorView: true, spectatorOmniscient: true,
    spectatorTarget: { ...red }
  };
  renderer.mapCache = { width: 2400, height: 1900 }; renderer.mapIdentity = state.world;
  renderer.mapMission = 0; renderer.mapSeed = 17;
  const frame = () => ({ camera: renderer.camera, width, height, safeRect: renderer.safeRect, world: state.world });
  return { renderer, canvas, state, blue, ally, red, vehicle, frame };
}

test('spectator capabilities require the local spectator projection and computer-only mode', () => {
  const { state } = fixture();
  assert.equal(isScenarioSpectator(state), true);
  assert.equal(isSpectatorOmniscient(state), true);
  for (const change of [
    { spectatorView: false }, { scenarioConfig: { playMode: 'solo' } },
    { scenarioConfig: undefined }, { coop: true }, { coop: { spectatorView: true } }
  ]) {
    assert.equal(isScenarioSpectator({ ...state, ...change }), false);
    assert.equal(isSpectatorOmniscient({ ...state, ...change }), false);
  }
  assert.equal(isSpectatorOmniscient({ ...state, spectatorOmniscient: false }), false);
  assert.equal(isScenarioSpectator(null), false);
});

test('camera follows units from either side, independent squads and vehicles without changing ownership', () => {
  const { renderer, state, blue, ally, red, vehicle } = fixture();
  for (const target of [blue, ally, red, vehicle]) {
    const camera = createSpectatorCamera(target, 1.3);
    renderer.updateCamera(state, { spectatorCamera: camera, pointer: { x: 1400, y: 800 }, lookahead: 2 });
    near(renderer.camera.x, target.x); near(renderer.camera.y, target.y); near(renderer.camera.zoom, 1.3);
    assert.equal(resolveSpectatorTarget(state, target.id), target);
    target.x += 25;
    renderer.updateCamera(state, { spectatorCamera: camera });
    near(renderer.camera.x, target.x);
    assert.equal(state.playerId, blue.id);
    assert.deepEqual(state.squad, [blue]);
  }
  assert.equal(resolveSpectatorTarget(state, 999), null);
});

test('an authorized online observer follows civilians and either side or pans freely without acquiring a soldier', () => {
  const { renderer, state, blue, red } = fixture(390, 844, 2);
  const civilian = { id: 90, x: 700, y: 750, angle: 0, team: 'civilian', alive: true };
  Object.assign(state, { scenario: true, coop: true, networkObserver: true, participantRole: 'spectator',
    role: 'spectator', playerId: null, scenarioConfig: { playMode: 'versus' }, civilians: [civilian] });
  const originalSquad = [...state.squad];
  for (const target of [blue, red, civilian]) {
    const view = { touch: true, safeInsets: { left: 12, right: 12, top: 90, bottom: 110 },
      spectatorCamera: createSpectatorCamera(target, 1.1) };
    renderer.updateCamera(state, view);
    const screen = renderer.worldToScreen(target.x, target.y);
    near(screen.x, renderer.safeRect.cx); near(screen.y, renderer.safeRect.cy);
    assert.equal(resolveSpectatorTarget(state, target.id), target);
    assert.equal(renderer.opticsActor(state, view), null);
  }
  renderer.updateCamera(state, { spectatorCamera: { mode: 'free', x: 420, y: 640, zoom: .9 } });
  near(renderer.camera.x, 420); near(renderer.camera.y, 640);
  assert.equal(state.playerId, null); assert.deepEqual(state.squad, originalSquad);
});

test('follow uses the mobile safe center and ignores scopes and normal camera preferences', () => {
  const { renderer, state, red } = fixture(390, 844, 2);
  red.role = 'sniper'; red.observing = true; red.scopeZoom = 6;
  const view = { touch: true, safeInsets: { left: 16, right: 16, top: 122, bottom: 90 },
    zoom: .5, observing: true, scopeZoom: 6, spectatorCamera: createSpectatorCamera(red, 1.2) };
  renderer.updateCamera(state, view);
  const screen = renderer.worldToScreen(red.x, red.y);
  near(screen.x, renderer.safeRect.cx); near(screen.y, renderer.safeRect.cy);
  near(renderer.camera.zoom, 1.2);
  assert.equal(renderer.opticsActor(state, view), null);
  assert.equal(renderer.scopeFrame, null);
});

test('touch drag switches to persistent free camera with an exact paused and prepared frame transform', () => {
  const { renderer, state, red, blue, frame } = fixture(390, 844, 1.5);
  let camera = createSpectatorCamera(red, 1.1);
  const view = { touch: true, safeInsets: { left: 15, right: 15, top: 148, bottom: 86 },
    paused: true, quality: 'performance', reducedMotion: true, spectatorCamera: camera };
  renderer.updateCamera(state, view);
  const before = renderer.worldToScreen(red.x, red.y);
  camera = panSpectatorCamera(camera, 47, -36, frame()); view.spectatorCamera = camera;
  assert.equal(camera.mode, 'free');
  renderer.updateCamera(state, view);
  const after = renderer.worldToScreen(red.x, red.y);
  near(after.x, before.x + 47); near(after.y, before.y - 36);
  const transform = { ...renderer.camera }, cursor = renderer.screenToWorld(123, 300);
  blue.x -= 100; red.x += 100;
  renderer.updateCamera(state, view);
  assert.deepEqual(renderer.camera, transform);
  renderer.render(state, { ...view, cameraPrepared: true });
  assert.deepEqual(renderer.camera, transform);
  assert.deepEqual(renderer.screenToWorld(123, 300), cursor);
});

test('wheel and pinch zoom preserve the world point under their screen anchor at every resolution', () => {
  for (const ratio of [.5, 1, 1.5, 2]) {
    const { renderer, state, red, frame } = fixture(390, 844, ratio);
    const view = { touch: true, safeInsets: { left: 18, right: 12, top: 150, bottom: 92 },
      spectatorCamera: createSpectatorCamera(red, .8) };
    renderer.updateCamera(state, view);
    const point = { x: 103, y: 360 }, before = renderer.screenToWorld(point.x, point.y);
    view.spectatorCamera = zoomSpectatorCamera(view.spectatorCamera, 1.6, point, frame());
    assert.equal(view.spectatorCamera.mode, 'free');
    renderer.updateCamera(state, view);
    const after = renderer.screenToWorld(point.x, point.y);
    near(after.x, before.x); near(after.y, before.y);
    const screen = renderer.worldToScreen(before.x, before.y);
    near(screen.x, point.x); near(screen.y, point.y);
  }
});

test('button zoom keeps following, clamps to map fit and close-up limits, and free pan stays in the world', () => {
  const { renderer, state, red, frame } = fixture();
  const camera = createSpectatorCamera(red, 1);
  renderer.updateCamera(state, { spectatorCamera: camera });
  const limits = spectatorZoomLimits(state.world, frame());
  const zoomIn = zoomSpectatorCamera(camera, 1000, null, frame());
  assert.equal(zoomIn.mode, 'follow'); near(zoomIn.zoom, limits.max);
  const zoomOut = zoomSpectatorCamera(camera, .0001, null, frame());
  near(zoomOut.zoom, limits.min);
  const pan = panSpectatorCamera(camera, -1e9, 1e9, frame());
  near(pan.x, state.world.width); near(pan.y, 0);
  assert.deepEqual(camera, createSpectatorCamera(red, 1), 'input helpers do not mutate caller state');
});

test('overview fits all map corners within the usable viewport and returns to the selected target', () => {
  const { renderer, state, red } = fixture(390, 844, 2);
  const camera = createSpectatorCamera(red, 1.25), view = { touch: true,
    safeInsets: { left: 16, right: 16, top: 148, bottom: 86 }, spectatorCamera: camera, showMap: true };
  renderer.updateCamera(state, view);
  const safe = renderer.safeRect;
  for (const corner of [{ x: 0, y: 0 }, { x: state.world.width, y: state.world.height }]) {
    const screen = renderer.worldToScreen(corner.x, corner.y);
    assert.ok(screen.x >= safe.left && screen.x <= safe.right);
    assert.ok(screen.y >= safe.top && screen.y <= safe.bottom);
    const roundtrip = renderer.screenToWorld(screen.x, screen.y);
    near(roundtrip.x, corner.x); near(roundtrip.y, corner.y);
  }
  renderer.updateCamera(state, { ...view, showMap: false });
  const screen = renderer.worldToScreen(red.x, red.y);
  near(screen.x, safe.cx); near(screen.y, safe.cy); near(renderer.camera.zoom, 1.25);
});

test('desktop spectator overview respects its own dock without changing desktop gameplay framing', () => {
  const { renderer, state, red } = fixture();
  const view = { safeInsets: { top: 70, bottom: 210, left: 12, right: 12 }, showMap: true,
    spectatorCamera: createSpectatorCamera(red) };
  renderer.updateCamera(state, view);
  const safe = renderer.safeRect;
  assert.equal(safe.top, 70); assert.equal(safe.bottom, 690);
  const top = renderer.worldToScreen(0, 0), bottom = renderer.worldToScreen(2400, 1900);
  assert.ok(top.y >= safe.top && bottom.y <= safe.bottom, 'the full battle stays above the observer dock');
  renderer.updateCamera({ ...state, spectatorView: false }, view);
  assert.equal(renderer.safeRect.top, 0); assert.equal(renderer.safeRect.bottom, 900);
});

test('target picking uses a stable CSS-pixel radius at wide and close zoom', () => {
  const targets = [{ id: 1, x: 100, y: 100 }, { id: 2, x: 400, y: 100 }, { id: 3, x: 700, y: 100, alive: false }];
  assert.equal(pickSpectatorTarget(targets, { x: 125, y: 100 }, 1, 32)?.id, 1);
  assert.equal(pickSpectatorTarget(targets, { x: 125, y: 100 }, 2, 32), null);
  assert.equal(pickSpectatorTarget(targets, { x: 500, y: 100 }, .25, 32)?.id, 2);
  assert.equal(pickSpectatorTarget(targets, { x: 700, y: 100 }, 1, 32), null);
});

test('only explicit offline observers see actors and interiors beyond combatant fog', () => {
  const { renderer, state, red, ally } = fixture();
  red.x = 1350; red.y = 950; red.visible = false;
  ally.x = 1320; ally.y = 950; ally.visible = false;
  state.world.walls = [{ id: 'screen', x: 1280, y: 800, w: 10, h: 400 }];
  const house = { id: 'interior', enterable: true, x: 1900, y: 1200, w: 100, h: 100, doors: [] };
  const drawn = []; let fogDraws = 0;
  renderer.drawActor = (_ctx, actor) => drawn.push(actor.id);
  renderer.sharedSight.draw = () => fogDraws++;
  renderer.render(state, { quality: 'performance', reducedMotion: true, spectatorCamera: createSpectatorCamera(red) });
  assert.ok(drawn.includes(red.id)); assert.ok(drawn.includes(ally.id));
  assert.equal(fogDraws, 0); assert.equal(houseRevealed(house, state), true);
  for (const change of [{ spectatorView: false }, { scenarioConfig: { playMode: 'solo' } }, { coop: true }]) {
    const normal = { ...state, ...change };
    assert.equal(renderer.actorVisible(normal, red), false);
    assert.equal(houseRevealed(house, normal), false);
  }
});

test('spectator controls cannot replace normal or online gameplay cameras', () => {
  const { renderer, state, blue } = fixture();
  for (const change of [{ spectatorView: false }, { scenarioConfig: { playMode: 'solo' } }, { coop: true }]) {
    renderer.cameraReady = false;
    renderer.updateCamera({ ...state, ...change }, { reducedMotion: true,
      spectatorCamera: { mode: 'free', x: 100, y: 100, zoom: 2 } });
    near(renderer.camera.x, blue.x); near(renderer.camera.y, blue.y); near(renderer.camera.zoom, 1.2);
  }
  const focus = spectatorCameraFocus({ camera: { x: 10, y: 20, zoom: 2 }, width: 300, height: 600,
    safeRect: { cx: 160, cy: 280 } });
  assert.deepEqual(focus, { x: 15, y: 10 });
});
