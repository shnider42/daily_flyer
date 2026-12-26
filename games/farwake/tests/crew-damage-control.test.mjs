import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../dist/engine.mjs';
import { cabinLayout, isCabinWalkable } from '../dist/interior-layouts.mjs';
import { ensureDamageControl, registerShipImpact } from '../dist/interior-damage.mjs';
import { initializeNavyCrew, stepNavyCrew, syncNavyCrewSurface } from '../dist/navy-crew.mjs';
import { generateSurface } from '../dist/surface.mjs';
import { stepCrewDamageControl, crewDamageControlStatus, initializeCrewPosition, moveCrewMember, crewMovementStatus } from '../dist/crew-damage-control.mjs';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function fixture(classId = 'sparrow') {
  const ship = { id: 'damage-crew-hull', classId, hull: 100, maxHull: 100, energy: 50 }, layout = cabinLayout(classId);
  const member = { id: 'repair-hand', name: 'Anik', role: 'engineer', health: 100, maxHealth: 100, status: 'active', ...layout.crewSpawns[0] };
  const game = { state: { ship, crew: [member], cargo: { ore: 10, crystal: 0 }, boarding: null, mode: 'ship' }, events: [], _event(type, event) { this.events.push({ type, ...event }); } };
  ensureDamageControl(ship); return { game, ship, member, layout, sections: ship.damageControl.sections };
}
function advance(game, seconds, context = {}, before = null) {
  for (let n = 0; n < Math.round(seconds * 10); n++) { before?.(); stepCrewDamageControl(game, .1, context); }
}
function until(game, condition, context = {}, before = null, seconds = 200) {
  for (let n = 0; n < seconds * 10 && !condition(); n++) { before?.(); stepCrewDamageControl(game, .1, context); }
  assert.ok(condition(), 'The assigned physical task finishes within the scenario window.');
}

test('engineers physically reach a fire before timed, charged suppression; hull health is unchanged', () => {
  const { game, ship, member, layout, sections } = fixture('marten'), section = sections.slice().sort((a, b) => distance(member, b) - distance(member, a))[0];
  section.fire = 70; const energy = ship.energy, ore = game.state.cargo.ore, start = { ...member };
  stepCrewDamageControl(game, .1);
  assert.equal(section.fire, 70); assert.equal(ship.energy, energy); assert.equal(member.damageControlJob.phase, 'traveling');
  let traveled = distance(member, start), last = { x: member.x, y: member.y }, workingTicks = 0;
  until(game, () => section.fire === 0, {}, () => {
    assert.ok(isCabinWalkable(layout, member.x, member.y, 6));
    assert.ok(distance(member, last) <= 4.401, `Crew movement jumped ${distance(member, last)} units.`);
    traveled += distance(member, last); last = { x: member.x, y: member.y };
    if (member.damageControlJob?.phase === 'working') workingTicks++;
    const actor = game._damageCrewPositions.find(actor => actor.crewId === member.id);
    assert.equal(actor.x, member.x); assert.equal(actor.y, member.y);
  });
  assert.ok(traveled > 20); assert.ok(workingTicks >= 55);
  assert.equal(ship.energy, energy - 4); assert.equal(game.state.cargo.ore, ore); assert.equal(ship.hull, 100);
  assert.ok(game.events.length <= 3, 'Reports describe changes, rather than every simulation tick.');
});

test('a nearby target across a bulkhead still requires walking through the doorway', () => {
  const { game, ship, member, layout, sections } = fixture();
  let pair;
  for (let y = 1; y < layout.rows - 1 && !pair; y++) for (let x = 1; x < layout.cols - 1 && !pair; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const before = { x: x - dx, y: y - dy }, after = { x: x + dx, y: y + dy };
    if (!layout.floor[y * layout.cols + x] && layout.walkable[before.y * layout.cols + before.x] && layout.walkable[after.y * layout.cols + after.x]) {
      pair = [before, after].map(point => ({ x: (point.x + .5) * layout.tile, y: (point.y + .5) * layout.tile })); break;
    }
  }
  assert.ok(pair); Object.assign(member, pair[1]); Object.assign(sections[0], pair[0], { fire: 35 });
  const energy = ship.energy;
  stepCrewDamageControl(game, .1);
  assert.equal(member.damageControlJob.phase, 'traveling'); assert.equal(member.damageControlJob.progress, 0); assert.equal(ship.energy, energy);
  until(game, () => sections[0].fire === 0, {}, () => assert.ok(isCabinWalkable(layout, member.x, member.y, 6)));
  assert.equal(ship.energy, energy - 2);
});

test('fire and pressure leaks take priority over cosmetic compartment repair', () => {
  const { game, member, sections } = fixture('marten');
  assert.ok(sections.length >= 3);
  sections[0].damage = 30; sections[1].breach = 45; sections[2].fire = 35;
  Object.assign(member, { x: sections[0].x, y: sections[0].y });
  const actions = [];
  until(game, () => sections[0].damage === 0 && sections[1].breach === 0 && sections[2].fire === 0, {}, () => {
    const action = member.damageControlJob?.action;
    if (action && actions.at(-1) !== action) actions.push(action);
  });
  assert.deepEqual(actions, ['suppress', 'patch', 'repair']);
  assert.equal(game.state.cargo.ore, 8);
});

test('new fire interrupts a low-priority repair without spending for unfinished work', () => {
  const { game, ship, member, sections } = fixture();
  Object.assign(member, { x: sections[0].x, y: sections[0].y }); sections[0].damage = 30;
  advance(game, 1.2); assert.equal(member.damageControlJob.action, 'repair'); assert.ok(member.damageControlJob.progress > 1);
  const energy = ship.energy, ore = game.state.cargo.ore;
  sections[1].fire = 35; ship.damageControl.serial++;
  stepCrewDamageControl(game, .1);
  assert.equal(member.damageControlJob.action, 'suppress'); assert.equal(sections[0].damage, 30);
  assert.equal(ship.energy, energy); assert.equal(game.state.cargo.ore, ore);
});

test('patches and compartment repairs wait for existing ore and consume finite stores', () => {
  const { game, ship, member, sections } = fixture(), section = sections[0];
  Object.assign(member, { x: section.x, y: section.y }); Object.assign(section, { breach: 45, damage: 30 });
  ship.energy = 9; game.state.cargo.ore = 0;
  advance(game, 12);
  assert.equal(section.breach, 45); assert.equal(ship.energy, 9); assert.equal(game.state.cargo.ore, 0);
  assert.equal(member.damageControlJob.phase, 'supplies'); assert.match(crewDamageControlStatus(game).status, /supplies/i);
  assert.equal(game.events.filter(event => /repair ore/.test(event.text)).length <= 1, true);
  game.state.cargo.ore = 1; until(game, () => section.breach === 0);
  assert.equal(ship.energy, 6); assert.equal(game.state.cargo.ore, 0);
  advance(game, 8); assert.equal(section.damage, 30);
  game.state.cargo.ore = 1; until(game, () => section.damage === 0);
  assert.equal(ship.energy, 2); assert.equal(game.state.cargo.ore, 0); assert.equal(ship.hull, 100);
});

test('suppression cannot create reactor charge or spend absent ore', () => {
  const { game, ship, member, sections } = fixture(), section = sections[0];
  Object.assign(member, { x: section.x, y: section.y }); section.fire = 35; delete ship.energy; delete game.state.cargo.ore;
  advance(game, 8); assert.equal(section.fire, 35); assert.equal(ship.energy, undefined); assert.equal(game.state.cargo.ore, undefined);
  ship.energy = 2; until(game, () => section.fire === 0);
  assert.equal(ship.energy, 0); assert.equal(game.state.cargo.ore, undefined);
});

test('incapacitated people and unrelated specialists do not act or receive replacement crew', () => {
  for (const change of [{ health: 0, status: 'dead' }, { down: true }, { incapacitated: true }, { status: 'unconscious' }, { status: 'reserve' }, { status: 'ashore' }, { role: 'gunner' }]) {
    const { game, ship, member, sections } = fixture(); Object.assign(member, change); sections[0].fire = 35;
    const before = structuredClone(game.state.crew); advance(game, 8);
    assert.equal(sections[0].fire, 35); assert.equal(ship.energy, 50); assert.deepEqual(game.state.crew, before);
    assert.equal(crewDamageControlStatus(game).availableCount, 0);
  }
});

test('boarding, absent crew, docked/impounded/lost hulls, training and standing orders suspend work', () => {
  const cases = [
    { context: { present: false } }, { context: { enabled: false } },
    { setup: game => { game.state.ship.dockedAt = 'kettle'; } },
    { setup: game => { game.state.ship.impoundedBy = 'flagship'; } },
    { setup: game => { game.state.ship.destroyed = true; } },
    { setup: game => { game.state.ship.unowned = true; } },
    { setup: game => { game.state.ship.hull = 0; } },
    { setup: game => { game.state.boarding = { kind: 'defense', phase: 'active' }; } },
    { setup: game => { game.state.boarding = { kind: 'assault', phase: 'won' }; } },
    { setup: game => { game._navyCrewInCombat = true; } },
    { setup: game => { game.state.npcContract = { active: true, vesselId: game.state.ship.id, navy: { training: true } }; } },
    { setup: game => { game.state.npcContract = { active: true, vesselId: game.state.ship.id, roleId: 'firehand', work: { sectionId: 'engineering', done: false, progress: 0 }, assignment: { tasks: [{ kind: 'coolant', done: false }] } }; } }
  ];
  for (const scenario of cases) {
    const { game, ship, member, sections } = fixture(); sections[0].fire = 35; scenario.setup?.(game);
    const before = { x: member.x, y: member.y, contract: structuredClone(game.state.npcContract) };
    advance(game, 8, scenario.context || {});
    assert.equal(sections[0].fire, 35); assert.equal(ship.energy, 50); assert.equal(member.damageControlJob, undefined);
    assert.equal(member.x, before.x); assert.equal(member.y, before.y); assert.deepEqual(game.state.npcContract, before.contract);
  }
});

test('interruptions preserve earned work and save/load does not duplicate supplies or route data', () => {
  const game = new Game('damage-control-save', { startMode: 'regular' }), ship = game.state.ship;
  game.state.npcContract = null; game.state.boarding = null; game.state.mode = 'ship'; game.state.interior = null;
  Object.assign(ship, { dockedAt: null, hull: ship.maxHull, energy: 10 });
  const section = ensureDamageControl(ship).sections[0]; section.fire = 35;
  game.state.crew = [{ id: 'save-engineer', name: 'Anik', role: 'engineer', health: 100, maxHealth: 100, status: 'active', x: section.x, y: section.y }];
  const member = game.state.crew[0]; advance(game, 1.2);
  const progress = member.damageControlJob.progress; assert.ok(progress > 1);
  game.state.boarding = { kind: 'defense', phase: 'active' };
  game._damageCrewPositions = [{ crewId: member.id, x: 123, y: 456 }]; const boardingPositions = structuredClone(game._damageCrewPositions);
  advance(game, 20);
  assert.equal(member.damageControlJob.progress, progress); assert.equal(member.damageControlJob.phase, 'paused');
  assert.deepEqual(game._damageCrewPositions, boardingPositions); assert.equal(ship.energy, 10);
  game.state.boarding = null;
  const saved = game.save(), restored = Game.fromSave(saved), restoredMember = restored.state.crew[0];
  assert.equal(restoredMember.damageControlJob.progress, progress); assert.ok(Object.keys(restoredMember.damageControlJob).length <= 9);
  assert.equal(JSON.stringify(saved.crew).includes('path'), false);
  advance(restored, 1.9);
  assert.equal(restored.state.ship.damageControl.sections.find(value => value.id === section.id).fire, 0); assert.equal(restored.state.ship.energy, 8);
  advance(restored, 10); assert.equal(restored.state.ship.energy, 8);
});

test('a player completing the same task cancels the pending NPC treatment without charging twice', () => {
  const { game, ship, member, sections } = fixture(), section = sections[0];
  Object.assign(member, { x: section.x, y: section.y }); section.fire = 35;
  advance(game, 1.5); assert.ok(member.damageControlJob.progress > 1);
  section.fire = 0; stepCrewDamageControl(game, .1);
  assert.equal(member.damageControlJob, undefined); assert.equal(ship.energy, 50); assert.equal(game.state.cargo.ore, 10);
});

test('small shield hits create no repair assignment, hazard, expenditure or alarm report', () => {
  const { game, ship, sections } = fixture(); registerShipImpact(ship, { shieldDamage: 3 });
  advance(game, 12);
  assert.equal(sections.some(section => section.fire || section.breach || section.damage), false);
  assert.equal(ship.energy, 50); assert.equal(game.state.cargo.ore, 10); assert.equal(game.events.length, 0);
  assert.equal(crewDamageControlStatus(game).activeCount, 0);
});

test('all real living crew positions stay available to damage calculation, including other stations', () => {
  const { game, ship, member, layout } = fixture();
  const gunner = { id: 'gunner', role: 'gunner', health: 100, status: 'active', ...layout.stations.security };
  const dead = { id: 'casualty', role: 'engineer', health: 0, status: 'dead', x: 0, y: 0 };
  game.state.crew.push(gunner, dead); stepCrewDamageControl(game, .1);
  assert.deepEqual(game._damageCrewPositions, [{ crewId: member.id, x: member.x, y: member.y }, { crewId: gunner.id, x: gunner.x, y: gunner.y }]);
  assert.equal(ship.energy, 50);
});

test('Navy engineering interrupts rounds, stays at the displayed job, and walks back afterward', () => {
  const { game, ship, sections, layout } = fixture('leviathan'); game.state.crew = [];
  const contract = { id: 'navy-damage-test', active: true, vesselId: ship.id, classId: 'leviathan', phase: 'working', military: { branchId: 'navy' }, navy: {}, work: { targets: [] } };
  game.state.npcContract = contract; initializeNavyCrew(game, contract);
  game.state.crew = game.state.crew.filter(value => value.department !== 'Engineering' || value.serviceId === 'repair-chief');
  const member = game.state.crew.find(value => value.serviceId === 'repair-chief'), home = { x: member.x, y: member.y };
  const section = sections.slice().sort((a, b) => distance(member, b) - distance(member, a))[0]; section.fire = 35;
  const surface = generateSurface({ kind: 'ship', id: `ship:${ship.id}`, vesselId: ship.id, classId: ship.classId, crew: game.state.crew }, 'damage-surface');
  let previous = { ...home };
  until(game, () => section.fire === 0, {}, () => {
    assert.ok(distance(member, previous) <= 4.401, 'An assigned Navy engineer does not jump back onto their old rounds.'); previous = { x: member.x, y: member.y };
    stepNavyCrew(game, contract, .1); syncNavyCrewSurface(surface, game.state.crew);
    const displayed = surface.entities.find(entity => entity.data?.crewId === member.id);
    assert.equal(displayed.x, member.x); assert.equal(displayed.y, member.y); assert.ok(isCabinWalkable(layout, member.x, member.y, 6));
  });
  assert.ok(distance(member, home) > 80); const finished = { x: member.x, y: member.y };
  stepNavyCrew(game, contract, .1);
  assert.ok(distance(member, finished) <= 3.001); assert.equal(member.serviceWatch.returning, true);
  for (let i = 0; i < 3000 && member.serviceWatch.returning; i++) stepNavyCrew(game, contract, .1);
  assert.equal(member.serviceWatch.returning, undefined); assert.ok(distance(member, home) < .02);
  assert.equal(game.state.crew.filter(value => value.department === 'Engineering').length, 1, 'Established missing company members are not replaced.');
});

test('station work also interrupts Navy rounds and uses a physical return', () => {
  const { game, ship, layout } = fixture('leviathan'); game.state.crew = [];
  const contract = { id: 'navy-station-test', active: true, vesselId: ship.id, classId: ship.classId, military: { branchId: 'navy' }, navy: {}, work: { targets: [] } };
  initializeNavyCrew(game, contract);
  const member = game.state.crew.find(value => value.serviceId === 'worker'), home = { x: member.x, y: member.y };
  member.crewDuty = { active: true }; Object.assign(member, layout.stations.medical); const occupied = { x: member.x, y: member.y };
  stepNavyCrew(game, contract, 1); assert.deepEqual({ x: member.x, y: member.y }, occupied);
  member.crewDuty.active = false; stepNavyCrew(game, contract, .1);
  assert.ok(distance(member, occupied) <= 3.001); assert.ok(distance(member, home) > 20);
  member.down = true; const casualty = { x: member.x, y: member.y };
  for (let n = 0; n < 50; n++) stepNavyCrew(game, contract, .1);
  assert.deepEqual({ x: member.x, y: member.y }, casualty, 'An incapacitated sailor cannot resume routine walking.');
});

test('generic station travel preserves a valid pose and fails closed for a blocked destination', () => {
  const { member, ship, layout } = fixture();
  const original = { x: member.x, y: member.y }; initializeCrewPosition(member, ship, 7);
  assert.deepEqual({ x: member.x, y: member.y }, original);
  assert.equal(moveCrewMember(member, ship, { x: -100, y: -100 }, .1), false); assert.equal(crewMovementStatus(member), 'blocked');
  assert.deepEqual({ x: member.x, y: member.y }, original);
  let arrived = false;
  for (let i = 0; i < 200 && !arrived; i++) { arrived = moveCrewMember(member, ship, layout.stations.engineering, .1); assert.ok(isCabinWalkable(layout, member.x, member.y, 6)); }
  assert.equal(arrived, true); assert.ok(distance(member, layout.stations.engineering) <= 24.01);
});
