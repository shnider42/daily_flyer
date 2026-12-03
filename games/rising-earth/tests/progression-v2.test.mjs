import test from 'node:test';
import assert from 'node:assert/strict';
import {createNewState, normalizeState, dispatchEvent, getActiveQuest, getDialogue, getStats} from '../dist/progression.mjs';

const act = (state, event) => dispatchEvent(state, event).state;
function learnKi() {
  let state = act(createNewState('Disc Student'), {type: 'talk', id: 'roshi'});
  for (let i = 1; i <= 3; i++) state = act(state, {type: 'defeat', kind: 'dummy', id: `dummy-${i}`});
  return act(state, {type: 'talk', id: 'roshi'});
}
const campaign = state => ({
  quest: getActiveQuest(state), completed: state.completedQuests, level: state.level,
  xp: state.xp, inventory: state.inventory, skillPoints: state.skillPoints,
  kills: state.totals.kills, chargeSeconds: state.totals.chargeSeconds, blasts: state.totals.blasts,
});

test('Krillin waits for Roshi’s ki lesson and requires a fresh conversation afterward', () => {
  let state = createNewState();
  assert.equal(state.unlocks.disc, false);
  assert.match(getDialogue(state, 'krillin').lines.join(' '), /Roshi/);
  for (let i = 0; i < 3; i++) {
    const result = dispatchEvent(state, {type: 'talk', id: 'krillin'});
    assert.equal(result.state.unlocks.disc, false);
    assert.ok(!result.rewards.some(r => r.type === 'technique'));
    state = result.state;
  }
  state = act(state, {type: 'talk', id: 'roshi'});
  for (let i = 1; i <= 3; i++) state = act(state, {type: 'defeat', kind: 'dummy', id: `dummy-${i}`});
  assert.equal(state.unlocks.kiBlast, false);
  assert.equal(getDialogue(state, 'krillin').actionLabel, 'Keep training');
  state = act(state, {type: 'talk', id: 'roshi'});
  assert.equal(state.unlocks.kiBlast, true);
  assert.equal(state.unlocks.disc, false, 'old optional conversations cannot silently learn the new move');
  assert.equal(getDialogue(state, 'krillin').actionLabel, 'Learn Destructo Disc');
  const result = dispatchEvent(state, {type: 'talk', id: 'krillin'});
  assert.equal(result.state.unlocks.disc, true);
  assert.deepEqual(result.rewards.filter(r => r.type === 'technique').map(r => r.id), ['disc']);
});

test('the optional disc lesson changes the technique once without changing campaign rewards', () => {
  const before = learnKi(), snapshot = JSON.stringify(before), originalCampaign = campaign(before), stats = getStats(before);
  const result = dispatchEvent(before, {type: 'talk', id: 'krillin'});
  assert.equal(JSON.stringify(before), snapshot, 'lesson must not mutate the caller’s save');
  assert.deepEqual(campaign(result.state), originalCampaign);
  assert.deepEqual(getStats(result.state), stats);
  assert.match(getDialogue(result.state, 'krillin').lines.join(' '), /two opponents/);
  assert.notEqual(getDialogue(result.state, 'krillin').actionLabel, 'Learn Destructo Disc');
  const again = dispatchEvent(result.state, {type: 'talk', id: 'krillin'});
  assert.equal(again.state.unlocks.disc, true);
  assert.deepEqual(again.rewards, []);
  assert.ok(!again.notices.some(n => n.includes('Learned')));
  assert.deepEqual(campaign(again.state), originalCampaign);
});

test('Krillin conversations cannot skip the opening mentor, dummies, or return lesson', () => {
  let state = createNewState();
  const verify = () => {
    const before = campaign(state), result = dispatchEvent(state, {type: 'talk', id: 'krillin'});
    assert.deepEqual(campaign(result.state), before);
    state = result.state;
  };
  verify();
  state = act(state, {type: 'talk', id: 'roshi'}); verify();
  state = act(state, {type: 'defeat', kind: 'dummy', id: 'dummy-1'}); verify();
  state = act(state, {type: 'defeat', kind: 'dummy', id: 'dummy-2'}); verify();
  state = act(state, {type: 'defeat', kind: 'dummy', id: 'dummy-3'}); verify();
  assert.equal(getActiveQuest(state).id, 'return-to-roshi');
  assert.equal(state.unlocks.kiBlast, false);
  state = act(state, {type: 'talk', id: 'roshi'}); verify();
  assert.equal(getActiveQuest(state).id, 'seeds-of-trouble');
  assert.equal(state.unlocks.disc, true);
});

test('legacy saves receive safe destruction defaults without granting the optional technique', () => {
  const original = learnKi();
  delete original.destroyedScenery; delete original.unlocks.disc; delete original.totals.talks.krillin;
  const migrated = normalizeState(JSON.stringify(original));
  assert.deepEqual(migrated.destroyedScenery, {earth: [], namek: [], kaio: []});
  assert.equal(migrated.unlocks.disc, false);
  assert.equal(migrated.unlocks.kiBlast, true);
  assert.equal(getDialogue(migrated, 'krillin').actionLabel, 'Learn Destructo Disc');
  assert.deepEqual(campaign(migrated), campaign(original));
});

test('destroyed scenery normalization removes invalid entries, deduplicates, and bounds each world', () => {
  const raw = createNewState();
  raw.destroyedScenery = {
    earth: ['earth-crate-1', 'earth-crate-1', '', null, 14, {}, 'x'.repeat(120)],
    namek: 'namek-boulder-3', kaio: ['kaio-fixture-1'], unknown: ['unknown-crate-1'],
  };
  const normalized = normalizeState(raw);
  assert.deepEqual(normalized.destroyedScenery, {earth: ['earth-crate-1'], namek: [], kaio: ['kaio-fixture-1']});
  assert.equal(raw.destroyedScenery.earth.length, 7, 'normalization must not mutate imported data');
  const many = normalizeState({destroyedScenery: {earth: Array.from({length: 250}, (_, i) => `earth-crate-${i}`)}});
  assert.equal(many.destroyedScenery.earth.length, 200);
  assert.deepEqual(normalizeState({destroyedScenery: null}).destroyedScenery, {earth: [], namek: [], kaio: []});
});

test('scenery destruction is persistent, world-scoped, and gives no repeatable progression rewards', () => {
  let state = act(learnKi(), {type: 'talk', id: 'krillin'});
  const originalCampaign = campaign(state), originalStats = getStats(state), old = JSON.stringify(state);
  const first = dispatchEvent(state, {type: 'destroy-scenery', world: 'earth', id: 'earth-crate-1'});
  assert.equal(first.success, true); assert.deepEqual(first.rewards, []); assert.deepEqual(first.notices, []);
  assert.equal(JSON.stringify(state), old);
  assert.deepEqual(first.state.destroyedScenery.earth, ['earth-crate-1']);
  state = first.state;
  for (const event of [
    {type: 'destroy-scenery', world: 'earth', id: 'earth-crate-1'},
    {type: 'destroy-scenery', world: 'missing', id: 'earth-crate-2'},
    {type: 'destroy-scenery', world: '__proto__', id: 'earth-crate-2'},
    {type: 'destroy-scenery', world: 'earth', id: ''},
    {type: 'destroy-scenery', world: 'earth', id: 5},
  ]) {
    const result = dispatchEvent(state, event);
    assert.equal(result.success, false);
    assert.deepEqual(result.rewards, []);
    assert.deepEqual(result.state.destroyedScenery, state.destroyedScenery);
    state = result.state;
  }
  state = act(state, {type: 'destroy-scenery', world: 'namek', id: 'namek-boulder-3'});
  state = normalizeState(JSON.stringify(state));
  assert.deepEqual(state.destroyedScenery, {earth: ['earth-crate-1'], namek: ['namek-boulder-3'], kaio: []});
  assert.equal(state.unlocks.disc, true);
  assert.deepEqual(campaign(state), originalCampaign);
  assert.deepEqual(getStats(state), originalStats);
});
