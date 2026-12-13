import test from 'node:test';
import assert from 'node:assert/strict';
import { wallCandidatesForSegment, wallCandidatesInRadius } from '../public/world-spatial-index.mjs';
import { segmentSolidEntry } from '../public/terrain-geometry.mjs';
import { squadCanSeePoint } from '../public/visibility.mjs';

test('wall broadphase never omits an exact hit across diagonals, grid corners, padding or long walls', () => {
  let seed = 173;
  const rng = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const walls = Array.from({ length: 260 }, (_, id) => ({ id, x: rng() * 3800, y: rng() * 3100, w: 2 + rng() * 210, h: 2 + rng() * 280 }));
  walls.push({ id: 'long', x: 191, y: 0, w: 1, h: 3300 }, { id: 'edge', x: 384, y: 0, w: 1, h: 3300 });
  const world = { width: 4200, height: 3360, walls };
  const segments = [
    [{ x: 0, y: 0 }, { x: 3840, y: 3072 }], [{ x: 384, y: 0 }, { x: 384, y: 3360 }],
    [{ x: 192, y: 192 }, { x: 192, y: 192 }], [{ x: 4200, y: 3360 }, { x: -80, y: -80 }],
  ];
  for (let i = 0; i < 150; i++) segments.push([{ x: rng() * 4200, y: rng() * 3360 }, { x: rng() * 4200, y: rng() * 3360 }]);
  for (const [a, b] of segments) for (const radius of [0, 13, 220]) {
    const candidates = wallCandidatesForSegment(world, a, b, radius), found = new Set(candidates);
    assert.equal(found.size, candidates.length, 'walls spanning multiple bins are returned once');
    for (const wall of walls) if (Number.isFinite(segmentSolidEntry(a, b, wall, radius))) assert.ok(found.has(wall), `omitted ${wall.id} at radius ${radius}`);
  }
  const near = wallCandidatesInRadius(world, { x: 50, y: 50 }, 100);
  assert.ok(near.length < walls.length / 8, 'a local query excludes distant walls');
});

test('array replacement, appended walls, structural cover and destruction revisions invalidate candidates', () => {
  const wall = { id: 'wall', x: 150, y: 0, w: 10, h: 500 }, a = { x: 50, y: 250 }, b = { x: 350, y: 250 };
  const world = { width: 1000, height: 700, walls: [], streetSolids: [], structuralSolids: [], geometryRevision: 0 };
  const state = { time: 0, missionIndex: 0, world, squad: [{ ...a, alive: true, role: 'rifleman' }] };
  assert.equal(squadCanSeePoint(state, b), true);
  world.walls.push(wall); assert.equal(squadCanSeePoint(state, b), false);
  world.walls.pop(); assert.equal(squadCanSeePoint(state, b), true);
  world.streetSolids.push(wall); assert.equal(squadCanSeePoint(state, b), false);
  world.streetSolids = []; world.structuralSolids = [wall]; assert.equal(squadCanSeePoint(state, b), false);
  wall.y = 550; world.geometryRevision++; assert.equal(squadCanSeePoint(state, b), true);
  world.structuralSolids = []; world.walls = [{ ...wall, y: 0 }]; assert.equal(squadCanSeePoint(state, b), false);
});
