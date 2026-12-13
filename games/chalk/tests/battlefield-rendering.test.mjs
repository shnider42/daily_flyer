import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer, renderMinimap } from '../public/renderer.mjs';
import { battlefieldCacheSize, battlefieldPalette, BATTLEFIELD_CACHE_PIXEL_LIMIT, drawBattlefieldTerrain, drawBattlefieldRoad, terrainMapColor } from '../public/battlefield-rendering.mjs';
import { prepareBuildingInteriors } from '../public/building-geometry.mjs';

function canvasFixture(width = 1280, height = 720) {
  const calls = [];
  const target = { measureText: text => ({ width: String(text).length * 7 }),
    createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) };
  const ctx = new Proxy(target, { get: (object, key) => key in object ? object[key] : (...args) => calls.push({ name: key, args, fill: object.fillStyle, stroke: object.strokeStyle, lineWidth: object.lineWidth }) });
  const canvas = { width, height, clientWidth: width, clientHeight: height, getContext: () => ctx, calls };
  return canvas;
}

function withCanvas(fn) {
  const previous = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class { constructor(width, height) { return canvasFixture(width, height); } };
  try { return fn(); } finally { if (previous === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = previous; }
}

function largeState() {
  const actor = { id: 1, x: 4300, y: 3300, angle: 0, team: 'squad', role: 'leader', alive: true, hp: 100, maxHp: 100, suppression: 0 };
  const world = { width: 4800, height: 3800, environment: 'hedgerow', layoutSeed: 17, layoutVersion: 4,
    buildings: [], roads: [], terrain: [], props: [], districts: [] };
  return { world, seed: 17, missionIndex: 15, playerId: 1, role: 'leader', squad: [actor], time: 0 };
}

test('curving road pavement follows its sampled route and width instead of filling the bounding box', () => {
  const canvas = canvasFixture(), road = { x: 100, y: 100, w: 800, h: 600, roadWidth: 180,
    points: [{ x: 180, y: 170 }, { x: 410, y: 270 }, { x: 530, y: 540 }, { x: 820, y: 610 }] };
  drawBattlefieldRoad(canvas.getContext('2d'), road, null, 'urban');
  assert.equal(canvas.calls.some(call => call.name === 'fillRect'), false);
  assert.ok(canvas.calls.some(call => call.name === 'stroke' && call.lineWidth === road.roadWidth));
  for (const p of road.points.slice(1)) assert.ok(canvas.calls.some(call => call.name === 'lineTo' && call.args[0] === p.x && call.args[1] === p.y));
});

test('polygon river detail is clipped to its collision footprint and never paints a transverse strip border', () => {
  const canvas = canvasFixture(), points = [{ x: 100, y: 100 }, { x: 240, y: 100 }, { x: 270, y: 150 }, { x: 130, y: 150 }];
  const terrain = { x: 100, y: 100, w: 170, h: 50, kind: 'river', points, bankEdges: [[points[0], points[3]], [points[1], points[2]]] };
  drawBattlefieldTerrain(canvas.getContext('2d'), terrain, { layoutSeed: 20, terrain: [terrain] });
  const clip = canvas.calls.findIndex(call => call.name === 'clip');
  assert.ok(clip > 0);
  const outline = canvas.calls.slice(0, clip);
  assert.deepEqual(outline.filter(call => call.name === 'lineTo').map(call => call.args), points.slice(1).map(p => [p.x, p.y]));
  assert.equal(canvas.calls.some(call => call.name === 'strokeRect'), false);
  assert.equal(canvas.calls.filter(call => call.name === 'stroke' && call.stroke === '#858b69').length, 2);
});

test('the compact tactical map retains diagonal roads and water polygons on urban layouts', () => {
  const canvas = canvasFixture(220, 180), state = largeState();
  state.world.environment = 'urban';
  state.world.roads = [{ x: 100, y: 100, w: 500, h: 350, roadWidth: 100, points: [{ x: 150, y: 150 }, { x: 550, y: 400 }] }];
  state.world.terrain = [{ x: 800, y: 300, w: 300, h: 300, kind: 'river', points: [{ x: 800, y: 300 }, { x: 900, y: 300 }, { x: 1100, y: 600 }, { x: 1000, y: 600 }] }];
  renderMinimap(canvas, state);
  assert.ok(canvas.calls.some(call => call.name === 'fill' && call.fill === terrainMapColor('river')));
  assert.ok(canvas.calls.some(call => call.name === 'stroke' && call.stroke === '#465245' && call.lineWidth === 100));
  assert.ok(canvas.calls.some(call => call.name === 'lineTo' && call.args[0] === 550 && call.args[1] === 400));
  assert.equal(canvas.calls.some(call => call.name === 'fillRect' && [terrainMapColor('river'), '#465245'].includes(call.fill)), false);
});

test('large battlefield ground stays inside the original cache budget while original districts remain native', () => {
  assert.deepEqual(battlefieldCacheSize({ width: 2400, height: 1900 }), {
    width: 2400, height: 1900, worldWidth: 2400, worldHeight: 1900, scaleX: 1, scaleY: 1,
  });
  assert.deepEqual(battlefieldCacheSize({ width: 4800, height: 3800 }), {
    width: 2400, height: 1900, worldWidth: 4800, worldHeight: 3800, scaleX: .5, scaleY: .5,
  });
  for (const [width, height] of [[5600, 3200], [4400, 4200], [4800, 4000], [20000, 200]]) {
    const size = battlefieldCacheSize({ width, height });
    assert.ok(size.width * size.height <= BATTLEFIELD_CACHE_PIXEL_LIMIT);
    assert.ok(size.width <= 4096 && size.height <= 4096);
    assert.ok(size.scaleX > 0 && size.scaleX <= 1 && size.scaleY > 0 && size.scaleY <= 1);
  }
});

test('far-half battlefield render crops the scaled texture at the actual world location and retains prepared aim', () => withCanvas(() => {
  for (const [width, height, touch] of [[1280, 720, false], [2560, 1440, false], [390, 844, true]]) {
    const canvas = canvasFixture(width, height), renderer = new Renderer(canvas), state = largeState();
    const view = { touch, zoom: 1, lookahead: 0, quality: 'performance', reducedMotion: true, safeInsets: { top: 110, bottom: 150, left: 12, right: 12 } };
    renderer.updateCamera(state, view);
    assert.equal(renderer.mapCache.width, 2400); assert.equal(renderer.mapCache.height, 1900);
    const camera = { ...renderer.camera }, aim = renderer.screenToWorld(width * .6, height * .4);
    renderer.render(state, { ...view, cameraPrepared: true });
    assert.deepEqual(renderer.camera, camera); assert.deepEqual(renderer.screenToWorld(width * .6, height * .4), aim);
    const draw = canvas.calls.find(call => call.name === 'drawImage' && call.args[0] === renderer.mapCache);
    assert.ok(draw, 'the terrain cache was composited');
    const [, sx, sy, sw, sh, dx, dy, dw, dh] = draw.args;
    assert.ok(dx > 2000 && dy > 1900, 'the actor remains in the far half of the larger world');
    assert.equal(sx, dx * .5); assert.equal(sy, dy * .5); assert.equal(sw, dw * .5); assert.equal(sh, dh * .5);
    assert.ok(sx >= 0 && sy >= 0 && sx + sw <= 2400 && sy + sh <= 1900, 'source work stays inside the bounded texture');
  }
}));

test('same-layout large co-op snapshot reuses the scaled terrain while a changed world size rebuilds it', () => withCanvas(() => {
  const renderer = new Renderer(canvasFixture()), state = largeState();
  renderer.updateCamera(state, { reducedMotion: true });
  const original = renderer.mapCache;
  state.world = structuredClone(state.world);
  renderer.updateCamera(state, { reducedMotion: true });
  assert.equal(renderer.mapCache, original);
  state.world = { ...state.world, width: 5000 };
  renderer.updateCamera(state, { reducedMotion: true });
  assert.notEqual(renderer.mapCache, original);
  assert.equal(renderer.mapWorldWidth, 5000);
}));

test('larger map scaling does not shrink room cutaways or make them rebuild on entry', () => withCanvas(() => {
  const state = largeState();
  state.world.buildings = [{ id: 'farmhouse', x: 4000, y: 3000, w: 240, h: 180, style: 'farmhouse' }];
  prepareBuildingInteriors(state.world);
  const renderer = new Renderer(canvasFixture());
  renderer.updateCamera(state, { reducedMotion: true });
  const house = renderer.houseCutaways[0], map = renderer.mapCache;
  assert.ok(house); assert.equal(house.canvas.width, 240); assert.equal(house.canvas.height, 180);
  state.squad[0].x = 4120; state.squad[0].y = 3090;
  renderer.updateHouseCutaways(state, { reducedMotion: true }, 1);
  assert.equal(house.amount, 1); assert.equal(renderer.mapCache, map);
}));

test('all field terrain paints deterministic finite geometry and distinct environment palettes', () => {
  const colors = ['hedgerow', 'forest', 'river', 'industrial'].map(environment => battlefieldPalette({ environment }).ground);
  assert.equal(new Set(colors).size, 4); assert.equal(battlefieldPalette({}), null);
  for (const kind of ['field', 'grass', 'forest', 'orchard', 'woodland', 'hedge', 'trench', 'bridge', 'rail', 'railcar', 'river', 'mud', 'crater', 'rubble', 'wall', 'rock', 'yard']) {
    const first = canvasFixture(), second = canvasFixture(), t = { x: 140, y: 200, w: 430, h: 120, kind };
    drawBattlefieldTerrain(first.getContext(), t, { layoutSeed: 17 });
    drawBattlefieldTerrain(second.getContext(), t, { layoutSeed: 17 });
    assert.deepEqual(first.calls, second.calls, `${kind} is reproducible`);
    assert.ok(first.calls.some(call => call.name === 'clip'));
    for (const call of first.calls) for (const argument of call.args) if (typeof argument === 'number') assert.ok(Number.isFinite(argument));
  }
});

test('rivers and actual cover are visible on the minimap with crossings painted above roads', () => {
  const state = largeState(), canvas = canvasFixture(180, 145);
  state.world.environment = 'river';
  state.world.terrain = [
    { kind: 'river', x: 2100, y: 0, w: 600, h: 3800 },
    { kind: 'bridge', x: 2070, y: 1700, w: 660, h: 200 },
    { kind: 'hedge', x: 3100, y: 2800, w: 700, h: 30 },
  ];
  state.world.roads = [{ x: 300, y: 1700, w: 4200, h: 200 }];
  state.enemies = [{ id: 99, x: 2300, y: 100, alive: true, visible: false }];
  renderMinimap(canvas, state);
  const river = canvas.calls.findIndex(call => call.name === 'fillRect' && call.fill === terrainMapColor('river'));
  const road = canvas.calls.findIndex(call => call.name === 'fillRect' && call.fill === '#465245');
  const bridge = canvas.calls.findLastIndex(call => call.name === 'fillRect' && call.fill === terrainMapColor('bridge'));
  assert.ok(river >= 0 && river < road && road < bridge);
  assert.ok(!canvas.calls.some(call => call.name === 'fill' && call.fill === '#d57e62'), 'terrain never grants a hidden enemy contact');
});
