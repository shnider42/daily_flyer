import test from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_KEY, EVENTS, defaultProfile, normalizeProfile, loadProfile, saveProfile, buyCar, selectCar, buyUpgrade, upgradeCost, completeEvent, isEventUnlocked } from '../public/career.mjs';

function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}
const event = id => EVENTS.find(item => item.id === id);

test('starter garage is playable and has a constrained initial budget', () => {
  const profile = defaultProfile();
  assert.equal(profile.credits, 5000);
  assert.deepEqual(profile.owned, ['metro']);
  assert.equal(profile.selectedCar, 'metro');
  assert.equal(isEventUnlocked(profile, event('harbor-club')), true);
  assert.equal(isEventUnlocked(profile, event('ridge-sport')), false);
});

test('a purchase charges exactly once and makes only owned cars selectable', () => {
  const profile = defaultProfile();
  assert.equal(selectCar(profile, 'kestrel').ok, false);
  assert.equal(buyCar(profile, { id: 'kestrel', name: 'Coupe', price: 7000 }).ok, false);
  assert.equal(profile.credits, 5000);
  assert.equal(buyCar(profile, { id: 'kestrel', name: 'Coupe', price: 4000 }).ok, true);
  assert.equal(profile.credits, 1000);
  assert.equal(profile.selectedCar, 'kestrel');
  assert.equal(buyCar(profile, { id: 'kestrel', price: 4000 }).ok, false);
  assert.equal(profile.credits, 1000);
  assert.equal(selectCar(profile, 'metro').ok, true);
  assert.equal(buyCar(profile, { id: 'vector', price: -100 }).ok, false);
  assert.equal(buyCar(profile, { id: 'vector', price: NaN }).ok, false);
});

test('upgrade costs scale, require ownership and budget, and cap at three', () => {
  const profile = defaultProfile();
  assert.equal(buyUpgrade(profile, 'aurora', 'engine').ok, false);
  assert.equal(buyUpgrade(profile, 'metro', 'not-real').ok, false);
  assert.equal(upgradeCost(profile, 'metro', 'tires'), 1200);
  assert.equal(buyUpgrade(profile, 'metro', 'tires').ok, true);
  assert.equal(profile.credits, 3800);
  assert.equal(upgradeCost(profile, 'metro', 'tires'), 2280);
  assert.equal(buyUpgrade(profile, 'metro', 'tires').ok, true);
  assert.equal(buyUpgrade(profile, 'metro', 'tires').ok, false);
  profile.credits = 10000;
  assert.equal(buyUpgrade(profile, 'metro', 'tires').ok, true);
  assert.equal(profile.upgrades.metro.tires, 3);
  assert.equal(upgradeCost(profile, 'metro', 'tires'), null);
  assert.equal(buyUpgrade(profile, 'metro', 'tires').ok, false);
});

test('race payout is idempotent and records positions, times, wins and clean bonus', () => {
  const profile = defaultProfile();
  const result = { runId: 'race-1', finished: true, position: 1, time: 115, damage: 0, clean: true };
  const outcome = completeEvent(profile, event('harbor-club'), result);
  assert.equal(outcome.reward, 5280);
  assert.equal(profile.credits, 10280);
  assert.equal(profile.stats.wins, 1);
  assert.equal(profile.records['harbor-club'].bestTime, 115);
  assert.equal(outcome.personalBest, true);
  assert.equal(completeEvent(profile, event('harbor-club'), result).duplicate, true);
  assert.equal(profile.credits, 10280);
  assert.equal(profile.stats.races, 1);
  const second = completeEvent(profile, event('harbor-club'), { ...result, runId: 'race-2', position: 3, time: 110, clean: false });
  assert.equal(second.reward, 2496);
  assert.equal(profile.records['harbor-club'].bestPosition, 1);
  assert.equal(profile.records['harbor-club'].bestTime, 110);
});

test('failed runs and invalid timing cannot mint credits', () => {
  const profile = defaultProfile();
  assert.equal(completeEvent(profile, event('harbor-courier'), { runId: 'bad-time', finished: true, time: NaN }).ok, false);
  assert.equal(completeEvent(profile, event('harbor-courier'), { runId: 'zero-time', finished: true, time: 0 }).ok, false);
  assert.equal(completeEvent(profile, event('harbor-courier'), { runId: 'failed', finished: false, time: 120 }).reward, 0);
  assert.equal(profile.credits, 5000);
  assert.equal(profile.records['harbor-courier'].attempts, 1);
  assert.equal(profile.records['harbor-courier'].finishes, 0);
});

test('licenses award highest medal, unlock events, and reward improvements', () => {
  const profile = defaultProfile();
  const b = event('license-b');
  const bronze = completeEvent(profile, b, { runId: 'b-1', finished: true, time: 68 });
  assert.equal(bronze.medal, 'bronze');
  assert.equal(bronze.reward, 1800);
  assert.equal(isEventUnlocked(profile, event('ridge-sport')), true);
  assert.equal(isEventUnlocked(profile, event('license-a')), true);
  const gold = completeEvent(profile, b, { runId: 'b-2', finished: true, time: 40 });
  assert.equal(gold.medal, 'gold');
  assert.equal(gold.reward, 900);
  assert.equal(profile.licenses['license-b'], 'gold');
  const slower = completeEvent(profile, b, { runId: 'b-3', finished: true, time: 67 });
  assert.equal(slower.reward, 270);
  assert.equal(profile.licenses['license-b'], 'gold');
  assert.equal(completeEvent(profile, b, { runId: 'b-4', finished: true, time: 80 }).reward, 0);
  assert.equal(completeEvent(defaultProfile(), event('airfield-gt'), { runId: 'locked', finished: true, time: 100, position: 1 }).ok, false);
});

test('saved progression and custom primitive settings survive reload', () => {
  const storage = memoryStorage();
  const profile = defaultProfile();
  buyUpgrade(profile, 'metro', 'brakes');
  profile.settings.controlOpacity = 0.72;
  profile.settings.hudScale = 1.2;
  profile.tuning.metro = { balance: -0.4, gearing: 1.1 };
  completeEvent(profile, event('harbor-courier'), { runId: 'delivery', finished: true, time: 55, damage: 12 });
  assert.equal(saveProfile(profile, storage).ok, true);
  const reloaded = loadProfile(storage);
  assert.equal(reloaded.credits, profile.credits);
  assert.equal(reloaded.upgrades.metro.brakes, 1);
  assert.equal(reloaded.settings.controlOpacity, 0.72);
  assert.equal(reloaded.settings.hudScale, 1.2);
  assert.deepEqual(reloaded.tuning.metro, { balance: -0.4, gearing: 1.1 });
  assert.equal(completeEvent(reloaded, event('harbor-courier'), { runId: 'delivery', finished: true, time: 55 }).duplicate, true);
});

test('partly malformed saves preserve valid car ownership and independent settings', () => {
  const recovered = normalizeProfile({
    credits: -42, owned: ['vector', 'fake', 'vector'], selectedCar: 'fake',
    upgrades: { vector: { engine: 100, tires: -2, brakes: 2.9, weight: 'broken' } },
    tuning: { vector: { gearing: Infinity, balance: -8 } },
    settings: { volume: 'loud', controlOpacity: 0.66, steeringSensitivity: 99, automatic: 'no', customMode: true,
      opacity: 'invalid', moveSize: -999, paint_metro: '"/><script>', paint_vector: '#abcdef' },
    records: { 'harbor-club': { bestTime: -5, wins: 2, attempts: 3 } },
  });
  assert.deepEqual(recovered.owned, ['metro', 'vector']);
  assert.equal(recovered.selectedCar, 'metro');
  assert.equal(recovered.credits, 0);
  assert.deepEqual(recovered.upgrades.vector, { engine: 3, tires: 0, brakes: 2, weight: 0 });
  assert.deepEqual(recovered.tuning.vector, { balance: -1, gearing: 1 });
  assert.equal(recovered.settings.volume, 0.35);
  assert.equal(recovered.settings.controlOpacity, 0.66);
  assert.equal(recovered.settings.automatic, true);
  assert.equal(recovered.settings.customMode, true);
  assert.equal(recovered.settings.opacity, 0.45);
  assert.equal(recovered.settings.moveSize, 84);
  assert.equal(recovered.settings.paint_metro, undefined);
  assert.equal(recovered.settings.paint_vector, '#abcdef');
  assert.equal(recovered.records['harbor-club'].bestTime, null);
  assert.equal(recovered.records['harbor-club'].wins, 2);
});

test('bad JSON and disabled storage never break startup or gameplay', () => {
  const storage = memoryStorage();
  storage.setItem(STORAGE_KEY, '{bad');
  assert.deepEqual(loadProfile(storage), defaultProfile());
  const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };
  assert.deepEqual(loadProfile(blocked), defaultProfile());
  assert.equal(saveProfile(defaultProfile(), blocked).ok, false);
});

test('audio module imports and fails gracefully when browser audio is unavailable', async () => {
  const { EngineAudio } = await import('../public/audio.mjs');
  const audio = new EngineAudio();
  assert.equal(await audio.unlock(), false);
  audio.setVolume(2);
  assert.equal(audio.volume, 1);
  audio.update({ speed: 50 });
  audio.cue('start');
  audio.stop();
});
