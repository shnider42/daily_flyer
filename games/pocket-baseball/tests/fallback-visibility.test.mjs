import test from 'node:test';
import assert from 'node:assert/strict';
import { CompatibilityRenderer } from '../public/fallback-renderer.mjs';
import { BaseballGame } from '../public/engine.mjs';
import { PARKS, getWallSegments } from '../public/parks.mjs';
import { getRoster } from '../public/rosters.mjs';

// These assertions observe real scene construction and canvas composition.
// They do not treat a stubbed rasterizer as an FPS or visual-quality test.
function setup() {
  const canvases = [], operations = [];
  const makeCanvas = () => {
    const stack = [], target = { globalAlpha: 1 }, canvas = {
      width: 1, height: 1, clientWidth: 430, clientHeight: 932,
    };
    const context = new Proxy(target, {
      get(object, key) {
        if (key === 'save') return () => stack.push({ globalAlpha: object.globalAlpha });
        if (key === 'restore') return () => Object.assign(object, stack.pop() || {});
        if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => ({ addColorStop() {} });
        if (key === 'drawImage' || key === 'fill' || key === 'fillText') return (...args) => operations.push({ canvas, key, alpha: object.globalAlpha, color: object.fillStyle, args });
        return object[key] ?? (() => {});
      },
      set(object, key, value) { object[key] = value; return true; },
    });
    canvas.getContext = () => context;
    canvases.push(canvas);
    return canvas;
  };
  globalThis.document = { createElement: makeCanvas };
  globalThis.devicePixelRatio = 2;
  const canvas = makeCanvas(), renderer = new CompatibilityRenderer(canvas);
  const game = new BaseballGame({ park: 'fenway', mode: 'exhibition', seed: 2003 });
  return { renderer, canvas, game, canvases, operations };
}

function liveState(game) {
  const state = game.state;
  state.phase = 'live';
  state.play = { stage: 'flight' };
  Object.assign(state.ball, { x: 0, y: 8, z: 60, prevX: 0, prevY: 8, prevZ: 60, visible: true });
  state.runners = [{ ...getRoster(0, state).lineup[0], id: 16, playerId: getRoster(0, state).lineup[0].id,
    x: 9, z: 28, prevX: 9.05, prevZ: 27.95, fromBase: 1, targetBase: 2, base: 1, pathPosition: 1.5 }];
  return state;
}

test('baserunners are composited once at 25% while defenders and the ball stay solid', () => {
  const { renderer, canvas, game, operations } = setup(), state = liveState(game);
  const before = JSON.stringify(state), people = [], person = renderer.person.bind(renderer);
  renderer.person = (actor, s, home, role, facing) => {
    people.push({ id: actor.id, role, context: renderer.ctx, alpha: renderer.ctx.globalAlpha });
    return person(actor, s, home, role, facing);
  };
  renderer.render(state, 1 / 60, { selectedRunnerId: 16 });
  const composites = operations.filter(op => op.canvas === canvas && op.key === 'drawImage' && op.args[0] === renderer.runnerCanvas);
  assert.equal(composites.length, 1);
  assert.equal(composites[0].alpha, .25);
  assert(people.some(p => p.role === 'runner' && p.context === renderer.runnerContext && p.alpha === 1), 'opaque anatomy is faded only after it is fully assembled');
  assert(people.filter(p => p.role !== 'runner').every(p => p.context === renderer.ctx && p.alpha === 1));
  assert(operations.some(op => op.canvas === canvas && op.key === 'fill' && op.color === '#fff9e7' && op.alpha === 1), 'the ball must not inherit runner transparency');
  assert.equal(renderer.ctx.globalAlpha, 1);
  assert.equal(JSON.stringify(state), before);
  renderer.dispose();
});

test('runner slider changes reuse one bounded layer and 100% returns to opaque drawing', () => {
  const { renderer, canvas, game, canvases, operations } = setup(), state = liveState(game);
  renderer.render(state, 1 / 60, { runnerOpacity: .1 });
  const layer = renderer.runnerCanvas, count = canvases.length;
  for (const opacity of [.25, .55, .1, .75, .4, .15]) {
    operations.length = 0;
    renderer.render(state, 1 / 60, { runnerOpacity: opacity, replay: { active: true, camera: 'broadcast', revision: 1 } });
    assert.equal(renderer.runnerCanvas, layer);
    const composite = operations.find(op => op.canvas === canvas && op.key === 'drawImage' && op.args[0] === layer);
    assert(composite, 'replay baserunners use the same visibility preference');
    assert.equal(composite.alpha, opacity);
    assert.equal(renderer.ctx.globalAlpha, 1);
  }
  assert.equal(canvases.length, count, 'slider input must not allocate another canvas per frame');
  assert(renderer.getDiagnostics().runnerLayerBytes <= canvas.width * canvas.height * 4);
  operations.length = 0;
  renderer.render(state, 1 / 60, { runnerOpacity: 1 });
  assert(!operations.some(op => op.canvas === canvas && op.key === 'drawImage' && op.args[0] === layer));
  assert.equal(renderer.ctx.globalAlpha, 1);
  renderer.dispose();
  assert.equal(renderer.runnerCanvas, null);
});

test('celebrations and menu transitions stay opaque and tolerate absent celebrations', () => {
  const { renderer, canvas, game, operations } = setup(), state = game.state;
  assert.doesNotThrow(() => renderer.render(null, 1 / 60, { menu: true, runnerOpacity: .1 }));
  Object.assign(state, { phase: 'result', time: 2, play: { stage: 'settled' },
    homeRun: { id: 'visibility-celebration', active: false, settledAt: 1, battingSide: 0,
      batter: getRoster(0, state).lineup[0], celebrationAllowed: true,
      celebrationStyle: 'salute', celebrationDuration: 3 } });
  const celebrations = [], person = renderer.person.bind(renderer);
  renderer.person = (actor, ...args) => {
    if (actor.celebration) celebrations.push({ context: renderer.ctx, alpha: renderer.ctx.globalAlpha });
    return person(actor, ...args);
  };
  renderer.render(state, 1 / 60, { runnerOpacity: .1 });
  assert.equal(celebrations.length, 3);
  assert(celebrations.every(p => p.context === renderer.ctx && p.alpha === 1));
  assert.equal(renderer.runnerCanvas, null);
  operations.length = 0;
  assert.doesNotThrow(() => renderer.render(state, 1 / 60, { menu: true, runnerOpacity: .1 }));
  assert.equal(celebrations.length, 3, 'returning to the menu must not keep drawing staged celebrants');
  assert(operations.filter(op => op.canvas === canvas).every(op => op.alpha === 1));
  renderer.dispose();
});

test('each park keeps its rule boundary while quality changes replace and cache scenery', () => {
  const { renderer, game } = setup();
  for (const id of Object.keys(PARKS)) {
    game.state.options.park = id;
    renderer.setPark(id);renderer.setQuality('high');
    const detailedCount = renderer.getDiagnostics().sceneryItems, detailedLabels = renderer.sceneryLabels;
    assert.deepEqual(renderer.wallSurfaces.map(wall => wall.segment), getWallSegments(id));
    assert(detailedCount > 0);
    for (const polygon of renderer.static) assert(polygon.points.every(point => Object.values(point).every(Number.isFinite)));
    assert(renderer.sortedPolygons.length < 10000, `${id} produced too many moving-view surfaces`);
    renderer.setQuality('low');
    assert(renderer.getDiagnostics().sceneryItems < detailedCount, `${id} must shed optional detail at Performance quality`);
    assert.notEqual(renderer.sceneryLabels, detailedLabels);
    assert.deepEqual(renderer.wallSurfaces.map(wall => wall.segment), getWallSegments(id));
    const surfaces = renderer.static;
    renderer.render(game.state, 1 / 60, {});
    renderer.render(game.state, 1 / 60, {});
    const builds = renderer.getDiagnostics().backgroundBuilds;
    assert.equal(renderer.setQuality('low'), false);
    assert.equal(renderer.static, surfaces);
    renderer.render(game.state, 1 / 60, {});
    assert.equal(renderer.getDiagnostics().backgroundBuilds, builds);
    assert.equal(renderer.getDiagnostics().backgroundReused, true);
  }
  renderer.dispose();
  assert.equal(renderer.sceneryLabels.length, 0);
});
