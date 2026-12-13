import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { battlefieldFilter } from '../public/combat-presentation.mjs';

// Exercise the actual mission-end and frame wiring. Audio synthesis and
// destruction scheduling have their own tests; this guards against the UI
// immediately muting the exact explosion that ends a mission.
const app = await readFile(new URL('../public/app.mjs', import.meta.url), 'utf8');
const section = (first, after) => {
  const start = app.indexOf(first), end = app.indexOf(after, start);
  assert.ok(start >= 0 && end > start);
  return app.slice(start, end);
};
const declaration = name => {
  const found = app.match(new RegExp(`^const ${name} = .*;$`, 'm'))?.[0];
  assert.ok(found, `production declaration ${name} is present`); return found;
};
const production = ['scenarioSettings', 'isSpectating', 'isCivilianObserving', 'isFreeSpectating'].map(declaration).join('\n') + '\n' +
  section('function style(', '\nfunction ') + section('function finishMission()', 'function updatePauseUI()') +
  section('function frame(now)', 'controlsEditor = new ControlsEditor(');

function fixture({ terminalTank = true } = {}) {
  const elements = new Map(), scenes = [], renders = [], sounds = [];
  const element = id => {
    if (!elements.has(id)) elements.set(id, { hidden: true, focus() {} });
    return elements.get(id);
  };
  const audio = {
    scene: 'mission', tankAftermath: null,
    finishTankDestruction(game) {
      if (!terminalTank) return false;
      this.tankAftermath = { elapsed: 0 }; sounds.push(['terminal', game.time]);
      return true;
    },
    setScene(scene) { this.scene = scene; scenes.push(scene); if (scene !== 'mission') this.tankAftermath = null; },
    tickTankAftermath(game, dt) {
      if (!this.tankAftermath) return;
      this.tankAftermath.elapsed += dt;
      if (this.tankAftermath.elapsed >= 8) this.setScene('paused');
    },
    tick() { sounds.push(['mission-tick']); },
  };
  const state = {
    mode: 'playing', paused: false, game: { status: 'playing', playerId: 1, time: 12, missionIndex: 15, squad: [], stats: {}, mission: { id: 'hedgerow', category: 'side' } },
    document: { hidden: false, querySelector: () => state.dialogOpen ? {} : null }, dialogOpen: false,
    preferences: { completed: {}, graphicsQuality: 'high', frameLimit: 60 },
    $: element, text: (id, value) => { element(id).textContent = String(value); }, escape: String, clock: String,
    audio, online: () => false, coop: { connected: true },
    soloScenario: null, spectatorWatch: null, spectatorUI: null, battlefieldFilter,
    clearInput() {}, closeOrders() {}, updateGuidance() {}, resetStoryUI() {}, save() {}, getNextCampaignMission: () => null,
    requestAnimationFrame() {}, ensureEquipmentActor() {}, renderView: () => ({}), positionEquipmentSelector() {},
    renderer: { updateCamera() {}, render(game) { renders.push(game.time); } }, canvas: { width: 1280, height: 720, style: {} },
    framePacer: { next: () => 1 / 30 }, frameMeter: { reset() {}, record() {} }, performance: { now: () => 0 },
    statsMode: '', statsAt: 0, updatePerformance() {}, menuScene: {}, touchAim: null,
    accumulator: 0, controls: () => ({}), actions: {}, throwAim: null, hudTimer: 0, updateHUD() {},
    step(game) { game.status = 'lost'; },
  };
  vm.runInNewContext(production, state);
  return { state, audio, scenes, renders, sounds };
}

test('the simulation-to-result frame preserves terminal tank audio and never resumes mission simulation', () => {
  const f = fixture();
  f.state.frame(0);
  assert.equal(f.state.mode, 'result'); assert.equal(f.audio.scene, 'mission');
  assert.deepEqual(f.sounds, [['terminal', 12]], 'the terminal handler owns the final sound without a second mission tick');
  f.state.step = () => { throw Error('result must not simulate'); };
  for (let frame = 1; frame < 250; frame++) f.state.frame(frame * 1000 / 30);
  assert.equal(f.audio.tankAftermath, null); assert.equal(f.audio.scene, 'paused');
  assert.deepEqual(f.sounds, [['terminal', 12]], 'the result loop cannot replay the impact');
  assert.ok(f.renders.length > 240); assert.equal(f.state.game.time, 12);
});

test('ordinary mission results keep the existing immediate pause and menu/dialog transitions cancel tank aftermath', () => {
  const normal = fixture({ terminalTank: false }); normal.state.frame(0);
  assert.equal(normal.audio.scene, 'paused'); assert.equal(normal.audio.tankAftermath, null);
  assert.deepEqual(normal.scenes, ['paused']); assert.deepEqual(normal.sounds, []);
  for (const next of ['menu', 'dialog']) {
    const f = fixture(); f.state.frame(0);
    if (next === 'menu') f.state.mode = 'menu'; else f.state.dialogOpen = true;
    f.state.frame(100);
    assert.equal(f.audio.tankAftermath, null);
    assert.equal(f.audio.scene, next === 'menu' ? 'menu' : 'paused');
  }
});
