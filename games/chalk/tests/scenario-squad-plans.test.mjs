import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRouteProfile, scenarioRoutePreferenceCost, SCENARIO_ROUTE_APPROACHES,
  SCENARIO_SQUAD_ROUTE_LIMITS } from '../public/scenario-squad-plans.mjs';
import { planScenarioTactics } from '../public/scenario-tactics.mjs';

const round = seed => ({ seed, scenarioConfig: { seed, mapSeed: seed ^ 0x12345678 } });
const member = (index = 0, slot = 0, extra = {}) => ({ id: index * 4 + slot + 1, faction: 'blue',
  squadId: index ? `blue:field:${index - 1}` : 'blue:main', squadIndex: index, squadSlot: slot,
  x: 100, y: 500 + slot * 35, life: 0, role: 'rifleman', ...extra });

test('squad approach is seeded, stable and shared without being attached to actors or public state', () => {
  const s = round(42), a = member(), b = member(0, 1), keys = Object.keys(s), actorKeys = Object.keys(a);
  const first = scenarioRouteProfile(s, a);
  assert.ok(Object.isFrozen(first)); assert.strictEqual(scenarioRouteProfile(s, b), first);
  assert.equal(first.squadId, 'blue:main'); assert.ok(Object.hasOwn(SCENARIO_ROUTE_APPROACHES, first.strategy));
  Object.assign(a, { life: 3, x: 1200, hp: 5, suppression: 1, human: true, observing: true });
  s.time = 800; s.world = { geometryRevision: 12 };
  assert.strictEqual(scenarioRouteProfile(s, a), first);
  assert.deepEqual(scenarioRouteProfile(round(42), member()), first);
  assert.notEqual(scenarioRouteProfile(round(43), member()).variationSeed, first.variationSeed);
  assert.deepEqual(Object.keys(b), actorKeys);
  assert.equal(keys.some(key => key.includes('profile')), false);
  assert.equal(JSON.stringify(s).includes('sideBias'), false); assert.equal(JSON.stringify(a).includes('variationSeed'), false);
});

test('consecutive squads have useful different preferences without depending on member call order', () => {
  const s = round(72), profiles = [0, 1, 2].map(i => scenarioRouteProfile(s, member(i)));
  assert.deepEqual(profiles.map(p => p.strategy).sort(), ['cautious', 'direct', 'wide']);
  const cautious = profiles.find(p => p.strategy === 'cautious'), wide = profiles.find(p => p.strategy === 'wide');
  assert.equal(cautious.sideBias, -wide.sideBias);
  const reversed = round(72);
  for (const index of [2, 0, 1]) assert.deepEqual(scenarioRouteProfile(reversed, member(index, 2)), profiles[index]);
  for (const index of [0, 1, 2]) assert.deepEqual(scenarioRouteProfile(s, member(index, 1)), profiles[index]);
});

test('profile and cost inputs cannot read hidden actors or mutate private destinations', () => {
  const s = round(19);
  for (const key of ['squad', 'allies', 'enemies', 'vehicles', 'case', 'objectives']) Object.defineProperty(s, key, {
    get() { throw new Error(`unexpected raw-state read: ${key}`); }, enumerable: false,
  });
  const profile = scenarioRouteProfile(s, member(1));
  const from = Object.freeze({ x: 100, y: 500 }), goal = Object.freeze({ x: 1400, y: 500 }), sample = Object.freeze({ x: 700, y: 380 });
  const value = scenarioRoutePreferenceCost(profile, from, goal, sample, Object.freeze({ cover: .4, hazard: .8 }));
  assert.ok(value >= 1 && value <= profile.maxMultiplier);
  assert.deepEqual(goal, { x: 1400, y: 500 });
  assert.equal(scenarioRoutePreferenceCost(profile, from, goal, from), 1);
  assert.equal(scenarioRoutePreferenceCost(profile, from, goal, goal), 1);
});

test('all preferences stay bounded and only supplied observed danger or known geometry affects costs', () => {
  const s = round(7), from = { x: 100, y: 500 }, goal = { x: 1500, y: 500 };
  for (const index of [0, 1, 2]) {
    const p = scenarioRouteProfile(s, member(index));
    for (let x = 0; x <= 1600; x += 80) for (let y = 0; y <= 1000; y += 80) {
      for (const hazard of [-1, 0, 1, 3, 100, NaN]) {
        const cost = scenarioRoutePreferenceCost(p, from, goal, { x, y }, { cover: y / 1000, hazard });
        assert.ok(Number.isFinite(cost) && cost >= 1 && cost <= p.maxMultiplier + 1e-12);
      }
    }
    assert.ok(p.maxMultiplier <= SCENARIO_SQUAD_ROUTE_LIMITS.maxMultiplier);
    const sample = { x: 800, y: 500 }, clear = scenarioRoutePreferenceCost(p, from, goal, sample, { cover: 1, hazard: 0 });
    const danger = scenarioRoutePreferenceCost(p, from, goal, sample, { cover: 1, hazard: 3 });
    assert.ok(danger > clear);
  }
  const cautious = [0, 1, 2].map(i => scenarioRouteProfile(s, member(i))).find(p => p.strategy === 'cautious');
  assert.ok(scenarioRoutePreferenceCost(cautious, from, goal, { x: 800, y: 500 }, { cover: 1 }) <
    scenarioRoutePreferenceCost(cautious, from, goal, { x: 800, y: 500 }, { cover: 0 }));
  assert.equal(scenarioRoutePreferenceCost(null, from, goal, { x: 800, y: 500 }), 1);
});

// Small, independent Dijkstra fixture verifies that the cost contract actually
// selects connected alternatives, rather than only producing distinct labels.
// Production navigation's physical integration is tested separately.
function route(profile, blockedRows = [2, 3, 4, 5, 6, 7, 8], startRow = 5) {
  const cols = 15, rows = 11, cell = 100, start = startRow * cols + 1, end = startRow * cols + 13;
  const toPoint = id => ({ x: id % cols * cell, y: Math.floor(id / cols) * cell });
  const from = toPoint(start), goal = toPoint(end), blocked = new Set(blockedRows.map(y => y * cols + 7));
  const open = new Set([start]), cost = new Map([[start, 0]]), previous = new Map();
  while (open.size) {
    let current, best = Infinity;
    for (const id of open) if (cost.get(id) < best) { current = id; best = cost.get(id); }
    open.delete(current); if (current === end) break;
    const x = current % cols, y = Math.floor(current / cols);
    for (const [dx, dy] of [[1, 0], [0, -1], [0, 1], [-1, 0]]) {
      const nx = x + dx, ny = y + dy, next = ny * cols + nx;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || blocked.has(next)) continue;
      const sample = { x: (x + dx / 2) * cell, y: (y + dy / 2) * cell };
      const nextCost = best + cell * scenarioRoutePreferenceCost(profile, from, goal, sample);
      if (nextCost + 1e-9 >= (cost.get(next) ?? Infinity)) continue;
      cost.set(next, nextCost); previous.set(next, current); open.add(next);
    }
  }
  assert.ok(cost.has(end), 'the fixture must have a connected destination');
  const points = [toPoint(end)]; let current = end;
  while (current !== start) { current = previous.get(current); assert.notEqual(current, undefined); points.push(toPoint(current)); }
  points.reverse();
  assert.deepEqual(points.at(-1), goal);
  return { points, length: (points.length - 1) * cell, crossing: points.find(p => p.x === 700).y };
}

test('stable contrasting squad preferences select genuinely different connected approaches', () => {
  const s = round(42), all = [0, 1, 2].map(i => scenarioRouteProfile(s, member(i)));
  const cautious = all.find(p => p.strategy === 'cautious'), wide = all.find(p => p.strategy === 'wide');
  const left = route(cautious), right = route(wide);
  assert.notEqual(left.crossing, right.crossing);
  assert.equal(Math.sign(left.crossing - 500), cautious.sideBias);
  assert.equal(Math.sign(right.crossing - 500), wide.sideBias);
  assert.deepEqual(route(cautious), left); assert.deepEqual(route(wide), right);
  assert.ok(left.length <= route(null).length * cautious.maxMultiplier);
  assert.ok(right.length <= route(null).length * wide.maxMultiplier);
});

test('a sole passage wins over preference and an excessive preferred detour is rejected', () => {
  const s = round(42), all = [0, 1, 2].map(i => scenarioRouteProfile(s, member(i)));
  for (const profile of all) assert.equal(route(profile, [0, 1, 2, 3, 4, 5, 6, 7, 8]).crossing, 900);
  const wide = all.find(p => p.strategy === 'wide'), row = wide.sideBias > 0 ? 3 : 7;
  const preferred = route(wide, [2, 3, 4, 5, 6, 7, 8], row), shortest = route(null, [2, 3, 4, 5, 6, 7, 8], row);
  assert.equal(preferred.crossing, wide.sideBias > 0 ? 100 : 900, 'a squad should reject the much longer route on its preferred side');
  assert.ok(preferred.length <= shortest.length * wide.maxMultiplier);
});

test('shared squad preference leaves personal pinning, cover and endpoint decisions independent', () => {
  const s = round(7), a = member(0, 0, { alive: true, active: true, hp: 120, maxHp: 120, ammo: 30, magSize: 30, reserve: 120, suppression: .9, smokes: 0 }),
    b = member(0, 1, { alive: true, active: true, hp: 120, maxHp: 120, ammo: 30, magSize: 30, reserve: 120, suppression: 0, smokes: 0 });
  assert.strictEqual(scenarioRouteProfile(s, a), scenarioRouteProfile(s, b));
  const world = { width: 1800, height: 1400, walls: [], streetSolids: [], structuralSolids: [], geometryRevision: 0 };
  const base = { time: 1, world, friends: [a, b], squadmates: [a, b], vehicles: [], order: 'advance',
    perception: { visible: [], remembered: [], hazards: [], threat: null } };
  const goalA = { x: 1200, y: 450 }, goalB = { x: 1200, y: 550 };
  const pinned = planScenarioTactics({ ...base, actor: a, goal: goalA }), advancing = planScenarioTactics({ ...base, actor: b, goal: goalB });
  assert.equal(pinned.tactic, 'pinned'); assert.equal(pinned.moveTarget, null);
  assert.equal(advancing.tactic, 'advance'); assert.deepEqual(advancing.moveTarget, goalB);
  assert.deepEqual(goalA, { x: 1200, y: 450 }); assert.deepEqual(goalB, { x: 1200, y: 550 });
});
