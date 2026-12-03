import test from 'node:test';
import assert from 'node:assert/strict';
import { SIGHT, isSightBlockingProp, getSightOccluders, rayRectDistance, hasSightLine, canSeePoint, buildVisibilityPolygon } from '../public/visibility.js';

function scene(extra = {}) { return {player: {x: 0, y: 0, a: 0}, walls: [], doors: [], props: [], ...extra}; }
function inside(polygon, x, y) {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) result = !result;
  }
  return result;
}

test('bulkheads conceal close enemies regardless of lamp power or display settings', () => {
  const game = scene({walls: [{x: 80, y: -120, w: 16, h: 240}], power: true});
  for (const brightness of [.65, 1, 1.65]) for (const highContrast of [true, false]) {
    game.settings = {brightness, highContrast};
    assert.equal(canSeePoint(game, 130, 0), false);
    assert.equal(canSeePoint(game, 70, 0), true);
  }
});

test('closed doors conceal the room; opening and closing updates sight immediately', () => {
  const door = {x: 100, y: -60, w: 22, h: 120, open: false};
  const game = scene({doors: [door]});
  assert.equal(canSeePoint(game, 220, 0), false);
  door.open = true; assert.equal(canSeePoint(game, 220, 0), true);
  door.open = false; assert.equal(canSeePoint(game, 220, 0), false);
});

test('machinery and tall consoles block sight while low furniture does not', () => {
  for (const kind of ['machinery', 'console', 'bed', 'bench', 'crate', 'vent']) {
    const prop = {kind, x: 100, y: 0, w: 40, h: 100, solid: kind !== 'vent'};
    const game = scene({props: [prop]});
    assert.equal(canSeePoint(game, 180, 0), !['machinery', 'console'].includes(kind), kind);
  }
});

test('prop overrides and removed or held obstacles stay consistent with simulation', () => {
  const prop = {kind: 'machinery', x: 100, y: 0, w: 40, h: 100, solid: true};
  assert.equal(isSightBlockingProp(prop), true);
  for (const change of [{removed: true}, {held: true}, {solid: false}, {blocksSight: false}]) assert.equal(isSightBlockingProp({...prop, ...change}), false);
  assert.equal(isSightBlockingProp({...prop, kind: 'crate', blocksSight: true}), true);
});

test('narrow doorway remains visible between rays without revealing either side room', () => {
  const game = scene({walls: [{x: 100, y: -200, w: 16, h: 197}, {x: 100, y: 3, w: 16, h: 197}]});
  const blockers = getSightOccluders(game), polygon = buildVisibilityPolygon(game.player, blockers);
  assert.equal(canSeePoint(game, 300, 0), true);
  assert.equal(inside(polygon, 300, 0), true);
  assert.equal(canSeePoint(game, 300, 60), false);
  assert.equal(inside(polygon, 300, 60), false);
});

test('peeking reveals only the limb beyond a corner, not the hidden body', () => {
  const game = scene({walls: [{x: 100, y: -100, w: 18, h: 150}]});
  const polygon = buildVisibilityPolygon(game.player, getSightOccluders(game));
  assert.equal(canSeePoint(game, 150, 20), false);
  assert.equal(canSeePoint(game, 150, 90), true);
  assert.equal(inside(polygon, 150, 20), false);
  assert.equal(inside(polygon, 150, 90), true);
});

test('near peripheral awareness stays useful but does not see around corners', () => {
  const game = scene();
  assert.equal(canSeePoint(game, -SIGHT.near + 1, 0), true);
  assert.equal(canSeePoint(game, -SIGHT.near - 1, 0), false);
  assert.equal(canSeePoint(game, SIGHT.range - 1, 0), true);
  assert.equal(canSeePoint(game, SIGHT.range + 1, 0), false);
  game.walls = [{x: -100, y: -90, w: 15, h: 180}];
  assert.equal(canSeePoint(game, -150, 0), false);
});

test('turning the aim changes the distant field without stale enemy information', () => {
  const game = scene();
  assert.equal(canSeePoint(game, 400, 0), true);
  game.player.a = Math.PI;
  assert.equal(canSeePoint(game, 400, 0), false);
  assert.equal(canSeePoint(game, -400, 0), true);
});

test('axis-aligned and inside-obstacle rays are blocked without NaN edge leaks', () => {
  const wall = {x: 100, y: -30, w: 12, h: 60};
  assert.equal(rayRectDistance(0, 0, 1, 0, wall, 500), 100);
  assert.equal(rayRectDistance(0, 80, 1, 0, wall, 500), null);
  assert.equal(rayRectDistance(106, 0, 1, 0, wall, 500), 0);
  assert.equal(hasSightLine([wall], 106, 0, 130, 0), false);
  assert.equal(hasSightLine([wall], 0, 0, 100, 0), true);
  assert.equal(hasSightLine([wall], 0, 0, 100.01, 0), false);
});

test('corner-aware polygon never fills the occluded side of tested station geometry', () => {
  const game = scene({walls: [{x: 100, y: -140, w: 16, h: 200}, {x: 100, y: 60, w: 150, h: 16}, {x: -120, y: 100, w: 80, h: 24}]});
  const blockers = getSightOccluders(game), polygon = buildVisibilityPolygon(game.player, blockers);
  let checked = 0;
  for (let x = -310; x < 500; x += 13) for (let y = -330; y < 330; y += 17) {
    if (inside(polygon, x, y)) {
      checked++; assert.equal(hasSightLine(blockers, 0, 0, x, y), true, `leaked point ${x},${y}`);
    }
  }
  assert.ok(checked > 500);
});

test('loaded scenes recompute blockers from current doors and props rather than remembered sight', () => {
  const saved = {walls: [], doors: [{x: 90, y: -70, w: 16, h: 140, open: false}], props: [], player: {x: 0, y: 0, a: 0}};
  const game = scene(JSON.parse(JSON.stringify(saved)));
  assert.equal(canSeePoint(game, 180, 0), false);
  game.doors[0].open = true;
  assert.equal(canSeePoint(game, 180, 0), true);
  Object.assign(game, JSON.parse(JSON.stringify(saved)));
  assert.equal(canSeePoint(game, 180, 0), false);
});
