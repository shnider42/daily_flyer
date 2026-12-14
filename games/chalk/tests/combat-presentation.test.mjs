import test from 'node:test';
import assert from 'node:assert/strict';
import { battlefieldFilter, bleedPresentation, cleanBattlefield, isCivilianObserverView, presentationActor } from '../public/combat-presentation.mjs';

const casualty = (bleed = 0) => ({ id: 1, team: 'squad', x: 100, y: 100, alive: true, downed: true, bleed, bleedDuration: 30 });
const stateFor = actor => ({ playerId: actor.id, squad: [actor] });

test('bleed feedback increases steadily with the controlled casualty timer and recovers immediately after aid', () => {
  const actor = casualty(), state = stateFor(actor);
  let previous = bleedPresentation(state);
  assert.equal(previous.danger, 0);
  assert.equal(battlefieldFilter({}, state), 'none');
  for (const bleed of [5, 10, 20, 29, 30]) {
    actor.bleed = bleed;
    const next = bleedPresentation(state);
    assert.ok(next.danger >= previous.danger);
    assert.ok(next.blur >= previous.blur && next.blur <= 2.6);
    assert.ok(next.saturation <= previous.saturation && next.saturation >= .32);
    assert.ok(next.vignette >= previous.vignette && next.vignette <= .66);
    previous = next;
  }
  actor.downed = false;
  assert.equal(battlefieldFilter({}, state), 'none');
  actor.downed = true; actor.alive = false;
  assert.equal(battlefieldFilter({}, state), 'none');
});

test('observer and menu cameras never borrow a followed soldier’s injury, while the civilian uses their own', () => {
  const soldier = casualty(28), state = stateFor(soldier);
  assert.equal(presentationActor(state), soldier);
  assert.equal(bleedPresentation(state, { menu: true }).danger, 0);
  assert.equal(bleedPresentation({ ...state, scenarioConfig: { playMode: 'spectate' }, spectatorView: true, spectatorOmniscient: true }).danger, 0);
  const civilian = { ...casualty(15), id: 99, team: 'civilian' };
  const observed = { ...state, civilianObserverView: true, civilianObserver: civilian };
  assert.equal(isCivilianObserverView(observed), true);
  assert.equal(presentationActor(observed), civilian);
  assert.equal(bleedPresentation(observed).danger, .5);
  assert.equal(isCivilianObserverView({ ...observed, coop: true }), false);
});

test('online civilian presentation requires the assigned body and all explicit neutral projection flags', () => {
  const civilian = { ...casualty(15), id: 99, team: 'civilian' }, soldier = casualty(29);
  const view = { scenario: true, coop: true, networkObserver: true, participantRole: 'civilian', role: 'civilian',
    playerId: civilian.id, civilianObserverView: true, civilianObserver: civilian, spectatorView: false,
    spectatorOmniscient: false, squad: [soldier] };
  assert.ok(isCivilianObserverView(view)); assert.equal(presentationActor(view), civilian);
  assert.equal(bleedPresentation(view).danger, .5); assert.ok(cleanBattlefield(view));
  for (const change of [{ networkObserver: false }, { participantRole: 'combatant' }, { role: 'leader' },
    { playerId: soldier.id }, { spectatorView: true }, { spectatorOmniscient: true }, { coop: {} }]) {
    assert.equal(isCivilianObserverView({ ...view, ...change }), false);
  }
});

test('bleed filtering composes saved scene contrast and brightness without pulsing or forcing blood', () => {
  const state = stateFor(casualty(29));
  const ordinary = bleedPresentation(state), reduced = bleedPresentation(state, { reducedMotion: true, bloodEffects: false });
  assert.equal(reduced.danger, ordinary.danger);
  assert.ok(reduced.blur < ordinary.blur);
  assert.equal(reduced.saturation, ordinary.saturation);
  assert.equal(reduced.tint, '24,27,25');
  const preferences = { battlefieldBrightness: 1.25, battlefieldContrast: .9 };
  const filtered = battlefieldFilter(preferences, state);
  assert.match(filtered, /^brightness\(1.25\) contrast\(0.9\) saturate\(/);
  assert.match(filtered, /blur\([\d.]+px\)$/);
  assert.equal(battlefieldFilter(preferences, state, { menu: true }), 'brightness(1.25) contrast(0.9)');
  assert.equal(battlefieldFilter({ battlefieldBrightness: Infinity, battlefieldContrast: NaN }, null), 'none');
});

test('civilian clean scene survives HUD toggles and menu scenes retain their original presentation', () => {
  const civilian = { ...casualty(), team: 'civilian' };
  const state = { civilianObserverView: true, civilianObserver: civilian };
  assert.equal(cleanBattlefield(state), true);
  assert.equal(cleanBattlefield(state, { cleanView: false }), true);
  assert.equal(cleanBattlefield(state, { menu: true }), false);
  assert.equal(cleanBattlefield({}, { cleanView: true }), true);
  assert.equal(cleanBattlefield({}), false);
});
