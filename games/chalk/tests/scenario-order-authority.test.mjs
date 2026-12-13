import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenarioGame, stepScenario, setScenarioHumans, scenarioCommand, scenarioView } from '../public/scenario-combat.mjs';
import { rebuildNavigationGrid } from '../public/sim.mjs';
import { getScenarioNavigationDiagnostics } from '../public/scenario-navigation.mjs';
import { scenarioPerception } from '../public/scenario-awareness.mjs';
import { planScenarioTactics, recordScenarioShot } from '../public/scenario-tactics.mjs';

const DT = 1 / 30, distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function fixture(extra = {}) {
  const s = createScenarioGame({ config: { seed: 601, mapSeed: 601, mapSize: 1800, mapType: 'rural',
    playMode: 'solo', team: 'blue', alliedSquads: 0, enemySquads: 0, civilians: false, vehicles: false,
    dynamicEvents: false, reinforcements: false, artillery: false, airSupport: false,
    timeLimit: 600, scoreLimit: 300, gameType: 'sectors', revives: false, tickets: 0, ...extra } });
  Object.assign(s.world, { buildings: [], walls: [], streetSolids: [], structuralSolids: [], navigationSolids: [], props: [], terrain: [] });
  s.world.geometryRevision++;
  s.objectives = [{ id: 'distant-objective', x: 1450, y: 1200, radius: 130, owner: null, capture: 0, progress: 0 }];
  for (const a of [...s.squad, ...s.allies]) Object.assign(a, {
    active: a.faction === 'blue', alive: a.faction === 'blue', x: 200 + a.slot * 60,
    y: a.independent ? 800 + a.slot * 55 : 300 + a.slot * 55,
    cooldown: 1000, smokes: 0, rockets: 0, frags: 0, grenades: 0, medkits: 0,
  });
  rebuildNavigationGrid(s);
  return { s, leader: s.squad[0], mates: s.squad.slice(1, 4), field: s.allies.filter(a => a.faction === 'blue') };
}
function run(s, seconds, before = () => {}) {
  for (let tick = 0; tick < Math.ceil(seconds / DT) && s.status === 'playing'; tick++) {
    before(s, tick); stepScenario(s, {}, DT);
    const d = getScenarioNavigationDiagnostics(s);
    assert.ok(d.tick.expanded <= d.budget.expanded && d.tick.work <= d.budget.work, 'orders retain the bounded navigation budget');
  }
}
const order = (s, leader, type, point) => {
  const result = scenarioCommand(s, leader.id, { type: 'order', order: type, point });
  assert.equal(result.ok, true, result.reason); return result;
};

test('a human-led operation starts with the main squad following while independent squads advance', () => {
  const { s, leader, mates, field } = fixture({ alliedSquads: 1 });
  run(s, 12);
  assert.equal(scenarioView(s, 'blue', leader.id).order.type, 'follow');
  assert.ok(mates.every(a => distance(a, leader) < 165), 'the player’s own squad stays with its commander');
  assert.ok(field.every(a => distance(a, s.objectives[0]) < 300), 'independent support keeps its separate objective');
  assert.ok(field.every(a => distance(a, leader) > 700));
});

test('a long direct Move order reaches its destination without waiting for the stationary commander', () => {
  const { s, leader, mates } = fixture(), destination = { x: 1500, y: 300 }, origin = { x: leader.x, y: leader.y };
  order(s, leader, 'move', destination); run(s, 27);
  assert.ok(mates.every(a => distance(a, destination) < 155), mates.map(a => `${a.name}: ${distance(a, destination).toFixed(1)}`).join(', '));
  assert.deepEqual({ x: leader.x, y: leader.y }, origin);
  assert.equal(s.teams.blue.order.type, 'move');
});

test('a fresh Hold cancels the cached movement decision immediately and does not commandeer support squads', () => {
  const { s, leader, mates, field } = fixture({ alliedSquads: 1 });
  order(s, leader, 'move', { x: 1400, y: 400 }); run(s, 1);
  const held = mates.map(a => ({ x: a.x, y: a.y })), support = field.map(a => ({ x: a.x, y: a.y }));
  order(s, leader, 'hold'); run(s, 3);
  assert.ok(mates.every((a, index) => distance(a, held[index]) < .1), 'old movement must not run for another tactical planning interval');
  assert.ok(field.every((a, index) => distance(a, support[index]) > 100), 'Hold is a main-squad instruction');
});

test('member requests do not overwrite a human commander’s order or become full command authority', () => {
  const { s, leader, mates } = fixture(), member = mates[0];
  setScenarioHumans(s, [leader.id, member.id]); order(s, leader, 'hold');
  const held = structuredClone(s.teams.blue.order);
  for (const type of ['ready', 'wait', 'help']) {
    assert.equal(scenarioCommand(s, member.id, { type: 'order', order: type }).ok, true);
    assert.deepEqual(s.teams.blue.order, held, `${type} replaced the human commander’s instruction`);
  }
  for (const type of ['move', 'hold', 'follow', 'advance']) {
    assert.equal(scenarioCommand(s, member.id, { type: 'order', order: type, point: { x: 1200, y: 600 } }).ok, false);
    assert.deepEqual(s.teams.blue.order, held);
  }
});

test('a human member follows the AI commander’s plan, and Wait/Ready pauses and resumes that plan', () => {
  const { s, leader, mates } = fixture(), member = mates[0];
  setScenarioHumans(s, [member.id]); Object.assign(member, { x: 1500, y: 250 });
  // Changing deployment ownership at t=0 intentionally refreshes availability.
  // Keep the quiet-fixture opposition inactive after that real setup operation.
  for (const a of s.squad.filter(a => a.faction === 'red')) Object.assign(a, { active: false, alive: false });
  const origin = { x: leader.x, y: leader.y };
  assert.equal(scenarioView(s, 'blue', member.id).role, 'member');
  run(s, 2); assert.ok(distance(leader, origin) > 40);
  order(s, member, 'wait'); const stopped = { x: leader.x, y: leader.y };
  run(s, 2); assert.ok(distance(leader, stopped) < .1);
  order(s, member, 'ready'); run(s, 4);
  assert.ok(distance(leader, stopped) > 100, 'Ready resumes the existing AI mission');
  assert.ok(leader.y > 550, 'a nonleader human did not become the follow anchor');
});

test('Assist sends one helper to a casualty and keeps the remaining main squad with the commander', () => {
  const { s, leader, mates } = fixture({ revives: true }), casualty = mates[2];
  Object.assign(casualty, { x: 200, y: 580, hp: 0, downed: true });
  mates[1].medkits = 2;
  order(s, leader, 'assist'); run(s, 9);
  assert.equal(casualty.downed, false, 'the nearby casualty receives actual aid');
  assert.ok(casualty.hp > 0); assert.ok(mates.every(a => distance(a, leader) < 170));
  assert.equal(s.teams.blue.order.type, 'assist', 'Assist must not silently translate to autonomous advance');
});

test('a direct move still stops for suppression, then resumes the same destination after danger passes', () => {
  const { s, leader, mates } = fixture(), destination = { x: 1400, y: 300 }, pinned = mates[0];
  order(s, leader, 'move', destination);
  const before = { x: pinned.x, y: pinned.y };
  run(s, 2, () => { pinned.suppression = 1; });
  assert.ok(distance(pinned, before) < .1); assert.equal(pinned.tactic, 'pinned');
  pinned.suppression = 0; run(s, 25);
  assert.ok(distance(pinned, destination) < 155); assert.equal(s.teams.blue.order.type, 'move');
});

for (const command of ['follow', 'move']) test(`${command === 'follow' ? 'Regroup' : 'Move'} makes lasting progress away from old cover despite a still-observed opponent`, () => {
  const { s, leader, mates } = fixture(), patrol = mates.slice(0, 2), foe = s.squad.find(a => a.faction === 'red');
  setScenarioHumans(s, [leader.id, foe.id]);
  for (const a of s.squad) Object.assign(a, { active: [leader, ...patrol, foe].includes(a), alive: [leader, ...patrol, foe].includes(a) });
  Object.assign(leader, { x: 300, y: 500 }); Object.assign(patrol[0], { x: 440, y: 500 });
  Object.assign(patrol[1], { x: 440, y: 560 }); Object.assign(foe, { x: 960, y: 530 });
  s.world.walls = [{ id: 'north-cover', x: 500, y: 390, w: 60, h: 80 }, { id: 'south-cover', x: 500, y: 590, w: 60, h: 80 }];
  s.world.geometryRevision++; rebuildNavigationGrid(s);
  order(s, leader, 'hold'); run(s, 4);
  assert.ok(patrol.every(a => a.x < 500), 'the squad begins behind the original cover');
  if (command === 'follow') Object.assign(leader, { x: 200, y: 1200 });
  const destination = command === 'follow' ? leader : { x: 1300, y: 1100 };
  const originalDistance = patrol.map(a => distance(a, destination));
  order(s, leader, command, command === 'move' ? destination : undefined);
  let observed = false, movedWithContact = false;
  run(s, 38, () => {
    for (const a of patrol) if (scenarioPerception(s, a).visible.some(c => c.id === foe.id)) {
      observed = true; movedWithContact ||= a.y > 700;
    }
  });
  assert.ok(observed && movedWithContact, `${command} must progress while the opposing contact still exists`);
  assert.ok(patrol.every((a, index) => distance(a, destination) < originalDistance[index] - 250), 'short bounds must retain their actual progress');
  if (command === 'move') {
    // Continuous contact permits cautious bounds. A real line-of-sight break
    // should then let the squad finish that same instruction at ordinary pace.
    Object.assign(foe, { x: 1720, y: 200 });
    s.world.walls.push({ id: 'contact-break', x: 1550, y: 0, w: 30, h: 1800 });
    s.world.geometryRevision++; rebuildNavigationGrid(s); run(s, 20);
  }
  assert.ok(patrol.every(a => distance(a, destination) < 170), patrol.map(a => distance(a, destination).toFixed(1)).join(', '));
  assert.ok(patrol.every(a => a.alive && !a.downed));
});

test('reissuing movement intent preserves acquired targets and mandatory weapon burst recovery', () => {
  const { s, leader, mates } = fixture(), a = mates[0], target = { id: 99, x: 850, y: 300, lastSeenAt: 0, confidence: 1 };
  const context = time => ({ time, actor: a, world: s.world, friends: [a], squadmates: [a], vehicles: [],
    goal: a, order: 'hold', perception: { visible: [{ ...target, lastSeenAt: time }], remembered: [], hazards: [] } });
  Object.assign(a, { x: 400, y: 300, role: 'rifleman', ammo: 30, reserve: 120, magSize: 30 });
  planScenarioTactics(context(0)); assert.equal(planScenarioTactics(context(1)).fire, true);
  for (const time of [1, 1.15, 1.3]) recordScenarioShot(a, time);
  assert.equal(planScenarioTactics(context(1.45)).fire, false);
  order(s, leader, 'hold');
  assert.equal(planScenarioTactics(context(1.5)).fire, false, 'a new order cannot reset burst discipline');
  assert.equal(planScenarioTactics(context(3)).fire, true);
});
