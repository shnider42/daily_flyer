import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS, DEFAULT_RECORD, normalizeSettings, normalizeRecord,
  loadSettings, saveSettings, loadRecord, saveRecord,
} from '../public/settings.mjs';

const SETTINGS_KEY = 'dfe-pocket-boxing-settings-v1';
const RECORD_KEY = 'dfe-pocket-boxing-record-v1';
function withStorage(run, initial = {}) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map(Object.entries(initial));
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
  } });
  try { return run(data); }
  finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
}

test('fresh and malformed stored preferences recover to independent usable defaults', () => {
  withStorage(() => {
    assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
    assert.deepEqual(loadRecord(), DEFAULT_RECORD);
    const first = loadSettings();
    first.touch.opacity = 1;
    first.bindings.jab = 'KeyF';
    assert.equal(loadSettings().touch.opacity, .45);
    assert.equal(loadSettings().bindings.jab, 'KeyJ');
  });
  withStorage(() => {
    assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
    assert.deepEqual(loadRecord(), DEFAULT_RECORD);
  }, { [SETTINGS_KEY]: '{bad json', [RECORD_KEY]: 'false' });
});

test('normalization retains valid choices and bounds malformed values', () => {
  const settings = normalizeSettings({
    difficulty: 'champion', rounds: '6', roundSeconds: 120,
    soundVolume: 99, crowdVolume: -.2, muted: 'false', screenShake: false,
    extraEffects: true, showHints: false, touchMode: 'always',
    touch: { opacity: .72, buttonSize: 'bad', leftHanded: true },
  });
  assert.equal(settings.difficulty, 'champion');
  assert.equal(settings.rounds, 6);
  assert.equal(settings.roundSeconds, 120);
  assert.equal(settings.soundVolume, 1);
  assert.equal(settings.crowdVolume, 0);
  assert.equal(settings.muted, false);
  assert.equal(settings.screenShake, false);
  assert.equal(settings.showHints, false);
  assert.equal(settings.touch.opacity, .72);
  assert.equal(settings.touch.buttonSize, 62);
  assert.equal(settings.touch.leftHanded, true);
  assert.equal(normalizeSettings({ rounds: 2, roundSeconds: Infinity, touchMode: 'bad' }).rounds, 3);
  assert.equal(normalizeSettings(null).roundSeconds, 90);
});

test('duplicate bindings repair within each player while preserving deliberate and cross-player choices', () => {
  const settings = normalizeSettings({
    bindings: { jab: 'KeyK', hook: 'KeyF', body: 'KeyF', slip: null },
    bindingsP2: { up: 'KeyW', cross: 'KeyK' },
  });
  assert.equal(settings.bindings.jab, 'KeyK');
  assert.equal(settings.bindings.hook, 'KeyF');
  assert.notEqual(settings.bindings.cross, 'KeyK');
  assert.notEqual(settings.bindings.body, 'KeyF');
  assert.equal(settings.bindingsP2.up, 'KeyW', 'cross-player conflict is retained for the UI warning');
  assert.equal(settings.bindingsP2.cross, 'KeyK');
  for (const map of [settings.bindings, settings.bindingsP2]) {
    assert.equal(new Set(Object.values(map)).size, Object.keys(map).length);
    assert.ok(Object.values(map).every(value => typeof value === 'string' && value));
  }
});

test('partial settings saves retain other preferences and safe future fields', () => {
  withStorage(() => {
    assert.equal(saveSettings({
      difficulty: 'contender', bindings: { jab: 'KeyF' },
      touch: { opacity: .8, leftHanded: true }, futurePreference: { palette: 'bright', levels: [1, 2, 3] },
    }), true);
    assert.equal(saveSettings({ soundVolume: .3, touch: { buttonSize: 70 } }), true);
    const settings = loadSettings();
    assert.equal(settings.difficulty, 'contender');
    assert.equal(settings.touch.opacity, .8);
    assert.equal(settings.touch.leftHanded, true);
    assert.equal(settings.touch.buttonSize, 70);
    assert.equal(settings.bindings.jab, 'KeyF');
    assert.equal(settings.soundVolume, .3);
    assert.deepEqual(settings.futurePreference, { palette: 'bright', levels: [1, 2, 3] });
  });
});

test('unsafe keys, accessors and excessive unknown values are not preserved', () => {
  const source = JSON.parse('{"__proto__":{"polluted":true},"constructor":"bad","future":{"prototype":99,"valid":true},"screenShake":false}');
  Object.defineProperty(source, 'evil', { enumerable: true, get() { throw Error('do not execute stored accessors'); } });
  source.tooLong = 'x'.repeat(5000);
  source.callback = () => 'unsafe';
  const settings = normalizeSettings(source);
  assert.equal({}.polluted, undefined);
  assert.equal(Object.hasOwn(settings, '__proto__'), false);
  assert.equal(Object.hasOwn(settings, 'constructor'), false);
  assert.equal(Object.hasOwn(settings, 'evil'), false);
  assert.equal(Object.hasOwn(settings, 'callback'), false);
  assert.equal(Object.hasOwn(settings, 'tooLong'), false);
  assert.deepEqual(settings.future, { valid: true });
  assert.equal(settings.screenShake, false);
});

test('records bound counters and retain only a valid next ladder opponent', () => {
  const record = normalizeRecord({
    wins: 5.8, losses: -2, draws: NaN, kos: Infinity, ladderBest: 20, ladderTitles: '2',
    ladderRun: { next: 2, difficulty: 'champion', rounds: 6, roundSeconds: 120, extra: 'drop' },
  });
  assert.deepEqual(record, {
    wins: 5, losses: 0, draws: 0, kos: 0, ladderBest: 4, ladderTitles: 2,
    ladderRun: { next: 2, difficulty: 'champion', rounds: 6, roundSeconds: 120 },
  });
  for (const next of [-1, 4, 1.5, null, 'garbage']) assert.equal(normalizeRecord({ ladderRun: { next } }).ladderRun, null);
  withStorage(() => {
    assert.equal(saveRecord(record), true);
    assert.deepEqual(loadRecord(), record);
    assert.equal(saveRecord({ ladderRun: null }), true);
    assert.equal(loadRecord().wins, 5);
    assert.equal(loadRecord().ladderRun, null);
  });
});

test('unavailable, blocked, and full localStorage never prevent play', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    delete globalThis.localStorage;
    assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
    assert.equal(saveSettings(DEFAULT_SETTINGS), false);
    assert.equal(saveRecord(DEFAULT_RECORD), false);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('SecurityError'); } });
    assert.deepEqual(loadRecord(), DEFAULT_RECORD);
    assert.equal(saveSettings({ muted: true }), false);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null, setItem() { throw Error('QuotaExceeded'); } } });
    assert.equal(saveRecord({ wins: 1 }), false);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});

test('reduced-motion preference disables shake and extra effects by default', async () => {
  const original = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true });
  try {
    const reduced = await import('../public/settings.mjs?reduced-motion-test');
    assert.equal(reduced.DEFAULT_SETTINGS.screenShake, false);
    assert.equal(reduced.normalizeSettings({}).extraEffects, false);
    assert.equal(reduced.normalizeSettings({ screenShake: true }).screenShake, true, 'explicit preference remains valid');
  } finally {
    if (original === undefined) delete globalThis.matchMedia;
    else globalThis.matchMedia = original;
  }
});
