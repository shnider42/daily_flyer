import test from 'node:test';
import assert from 'node:assert/strict';
import { circleIntersectsSolid, solidContainsPoint, segmentSolidEntry, polygonsOverlap, traceTerrainShape } from '../public/terrain-geometry.mjs';
import { vehiclePoseClear } from '../public/armored-vehicles.mjs';
import { beginScenarioNavigation, scenarioNavigationTarget } from '../public/scenario-navigation.mjs';

const river = { x: 200, y: 100, w: 300, h: 300, kind: 'impassable-ground',
  points: [{ x: 200, y: 100 }, { x: 300, y: 100 }, { x: 500, y: 400 }, { x: 400, y: 400 }] };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);

test('a diagonal river blocks its polygon while the dry corners of its bounding box remain usable', () => {
  assert.equal(solidContainsPoint(river, { x: 340, y: 250 }), true);
  assert.equal(circleIntersectsSolid(river, 230, 350, 13), false);
  assert.equal(circleIntersectsSolid(river, 470, 150, 13), false);
  assert.equal(circleIntersectsSolid(river, 291, 250, 13), true, 'the actor radius reaches the actual sloping bank');
  assert.equal(circleIntersectsSolid(river, 277, 250, 13), false);
  near(segmentSolidEntry({ x: 100, y: 250 }, { x: 600, y: 250 }, river), .4);
  assert.equal(segmentSolidEntry({ x: 210, y: 300 }, { x: 250, y: 380 }, river, 13), Infinity);
  assert.equal(segmentSolidEntry({ x: 340, y: 250 }, { x: 340, y: 250 }, river), 0);
});

test('circle overlap stays exact while legacy rectangle sweeps retain their conservative clearance', () => {
  const rect = { x: 100, y: 100, w: 100, h: 100 };
  assert.equal(circleIntersectsSolid(rect, 91, 91, 10), false, 'padding is a physical circle, not an invisible square');
  assert.equal(solidContainsPoint(rect, { x: 91, y: 91 }, 10), true, 'existing rectangular wall clearance remains conservative');
  near(segmentSolidEntry({ x: 0, y: 90 }, { x: 300, y: 90 }, rect, 10), .3);
  near(segmentSolidEntry({ x: 0, y: 150 }, { x: 300, y: 150 }, rect, 10), .3);
  assert.equal(segmentSolidEntry({ x: 0, y: 89 }, { x: 300, y: 89 }, rect, 10), Infinity);
  assert.equal(segmentSolidEntry({ x: 95, y: 150 }, { x: 95, y: 150 }, rect, 10), 0);
  assert.equal(segmentSolidEntry({ x: 80, y: 150 }, { x: 80, y: 150 }, rect, 10), Infinity);
  near(segmentSolidEntry({ x: 100, y: 70 }, { x: 100, y: 230 }, rect), .1875);
});

test('polygon overlap includes crossing edges even when neither shape contains a vertex', () => {
  const horizontal = [{ x: -50, y: -5 }, { x: 50, y: -5 }, { x: 50, y: 5 }, { x: -50, y: 5 }];
  const vertical = [{ x: -5, y: -50 }, { x: 5, y: -50 }, { x: 5, y: 50 }, { x: -5, y: 50 }];
  assert.equal(polygonsOverlap(horizontal, vertical), true);
  assert.equal(polygonsOverlap(horizontal, vertical.map(p => ({ x: p.x + 60, y: p.y }))), false);
});

test('oriented armored hulls use the same sloping river banks and actual bridge gap', () => {
  const vehicle = { id: 'tank', kind: 'tank', x: 250, y: 340, angle: -.2, hullLength: 60, hullWidth: 36 };
  const state = { world: { width: 800, height: 600, walls: [], navigationSolids: [river] }, vehicles: [vehicle], squad: [] };
  assert.equal(vehiclePoseClear(state, vehicle, vehicle), true, 'a dry corner inside the broadphase box is navigable');
  assert.equal(vehiclePoseClear(state, vehicle, { x: 350, y: 260, angle: .4 }), false);
  state.world.navigationSolids = [
    { x: 330, y: 0, w: 110, h: 220, points: [{ x: 330, y: 0 }, { x: 440, y: 0 }, { x: 440, y: 220 }, { x: 330, y: 220 }] },
    { x: 330, y: 360, w: 110, h: 240, points: [{ x: 330, y: 360 }, { x: 440, y: 360 }, { x: 440, y: 600 }, { x: 330, y: 600 }] },
  ];
  assert.equal(vehiclePoseClear(state, vehicle, { x: 385, y: 290, angle: .7 }), true);
  assert.equal(vehiclePoseClear(state, vehicle, { x: 385, y: 225, angle: .7 }), false, 'a rotated corner cannot overhang the bank');
});

test('infantry routes use dry polygon corners and go around a real sloping channel', () => {
  const state = { time: 0, world: { width: 800, height: 600, walls: [], navigationSolids: [river], geometryRevision: 0 } };
  const actor = { id: 1, x: 220, y: 350, radius: 13, alive: true, active: true, life: 0 }, dry = { x: 250, y: 370 };
  beginScenarioNavigation(state);
  assert.deepEqual(scenarioNavigationTarget(state, actor, dry, { arrival: 4, exact: true }), dry);
  Object.assign(actor, { x: 150, y: 250, life: 1 });
  const goal = { x: 600, y: 250 };
  for (let tick = 0; tick < 500 && Math.hypot(actor.x - goal.x, actor.y - goal.y) > 10; tick++) {
    state.time += .05; beginScenarioNavigation(state);
    const target = scenarioNavigationTarget(state, actor, goal, { arrival: 8, exact: true });
    if (!target) continue;
    const length = Math.hypot(target.x - actor.x, target.y - actor.y), fraction = Math.min(1, 8 / Math.max(.001, length));
    const next = { x: actor.x + (target.x - actor.x) * fraction, y: actor.y + (target.y - actor.y) * fraction };
    assert.equal(segmentSolidEntry(actor, next, river, 13), Infinity, 'every actual step stays outside the water');
    Object.assign(actor, next);
  }
  assert.ok(Math.hypot(actor.x - goal.x, actor.y - goal.y) <= 10, 'the actor reaches the opposite side via dry land');
});

test('terrain tracing draws the collision polygon instead of its enclosing rectangle', () => {
  const calls = [], ctx = new Proxy({}, { get: (_, name) => (...args) => calls.push({ name, args }) });
  traceTerrainShape(ctx, river);
  assert.deepEqual(calls, [
    { name: 'beginPath', args: [] }, { name: 'moveTo', args: [200, 100] },
    { name: 'lineTo', args: [300, 100] }, { name: 'lineTo', args: [500, 400] },
    { name: 'lineTo', args: [400, 400] }, { name: 'closePath', args: [] },
  ]);
});
