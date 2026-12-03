/** Northline's local career: cash, ownership, event records, and settings. */
import { normalizeTouchSettings } from './dfe-controls/layout.mjs';

export const STORAGE_KEY = 'northline.career.v1';
export const UPGRADE_TYPES = ['engine', 'tires', 'brakes', 'weight'];
const CAR_IDS = ['metro', 'kestrel', 'tempest', 'vector', 'sprite', 'aurora'];
const MEDALS = ['bronze', 'silver', 'gold'];
const CAP = 99999999;

export const EVENTS = [
  { id: 'free-drive', title: 'The city is yours', subtitle: 'FREE DRIVE', kind: 'roam', world: 'city', reward: 0,
    description: 'Take the long way home. Learn the streets, find your line, and get a feel for your car.' },
  { id: 'harbor-courier', title: 'Special delivery', subtitle: 'CITY CONTRACT', kind: 'delivery', world: 'city', routeIndex: 0, timeLimit: 70, reward: 2600,
    description: 'A rush delivery through the harbor. Follow every checkpoint and make the last drop before time runs out.' },
  { id: 'dockside-escape', title: 'Lose the tail', subtitle: 'GETAWAY', kind: 'getaway', world: 'city', routeIndex: 1, timeLimit: 75, targetTime: 45, reward: 3200,
    description: 'Keep moving, break away from the pursuit, and bring the car home in one piece.' },
  { id: 'harbor-club', title: 'Harbor Club Cup', subtitle: 'CLUB RACE', kind: 'race', world: 'harbor', laps: 3, reward: 4800,
    description: 'Five rivals, three laps, no entry fee. A technical waterfront circuit where a clean exit beats a late lunge.' },
  { id: 'ridge-sport', title: 'Pine Ridge Trophy', subtitle: 'SPORT RACE', kind: 'race', world: 'ridge', laps: 3, reward: 7200, licenseRequired: 'license-b',
    description: 'Commit to the sweepers, settle the car before the hairpin, and use the whole track. A B license opens the grid.' },
  { id: 'airfield-gt', title: 'Runway Grand Touring', subtitle: 'GT RACE', kind: 'race', world: 'airfield', laps: 3, reward: 10500, licenseRequired: 'license-a',
    description: 'Long straights and heavy braking. Find the right gearing and keep something in reserve for the final lap.' },
  { id: 'license-b', title: 'B · Find your line', subtitle: 'DRIVING SCHOOL', kind: 'license', world: 'harbor', laps: 1, reward: 1800, goldTime: 44, silverTime: 54, bronzeTime: 70, timeLimit: 90,
    description: 'One timed lap. Brake before the corner, release as you turn, then feed the power back in. Bronze earns your B license.' },
  { id: 'license-a', title: 'A · Rhythm & balance', subtitle: 'DRIVING SCHOOL', kind: 'license', world: 'ridge', laps: 1, reward: 2600, goldTime: 48, silverTime: 61, bronzeTime: 80, timeLimit: 100, licenseRequired: 'license-b',
    description: 'Link the forest bends into one smooth lap. Bronze earns your A license and opens the Grand Touring grid.' },
  { id: 'license-s', title: 'S · Full commitment', subtitle: 'DRIVING SCHOOL', kind: 'license', world: 'airfield', laps: 1, reward: 4000, goldTime: 40, silverTime: 52, bronzeTime: 70, timeLimit: 90, licenseRequired: 'license-a',
    description: 'Carry speed, place your braking points, and make the straights count. Bring your best setup for an S license.' },
];

const obj = value => value && typeof value === 'object' && !Array.isArray(value);
const number = (value, fallback, low, high) => Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;
const integer = (value, fallback, low, high) => Math.floor(number(value, fallback, low, high));
const safeStorage = storage => {
  if (storage) return storage;
  try { return globalThis.localStorage; } catch { return undefined; }
};
const baseUpgrades = () => ({ engine: 0, tires: 0, brakes: 0, weight: 0 });

export function defaultProfile() {
  return {
    version: 1,
    credits: 5000,
    selectedCar: 'metro',
    owned: ['metro'],
    upgrades: { metro: baseUpgrades() },
    tuning: { metro: { balance: 0, gearing: 1 } },
    records: {},
    licenses: {},
    completedRuns: [],
    stats: { races: 0, wins: 0, distance: 0, events: 0, earnings: 0 },
    settings: {
      volume: 0.35, controlOpacity: 0.45, controlSize: 1, deadZone: 0.12,
      steeringSensitivity: 1, cameraZoom: 1, cameraShake: 0.25,
      hudOpacity: 0.9, automatic: true, racingLine: true, assist: true,
      graphics: 'high', units: 'kmh', touchMode: 'auto', leftHanded: false,
    },
  };
}

/** Recover fields independently, so a bad slider value cannot erase a garage. */
export function normalizeProfile(value) {
  const fresh = defaultProfile();
  if (!obj(value)) return fresh;
  const profile = fresh;
  profile.credits = integer(value.credits, fresh.credits, 0, CAP);
  profile.owned = [...new Set(['metro', ...(Array.isArray(value.owned) ? value.owned.filter(id => CAR_IDS.includes(id)) : [])])];
  profile.selectedCar = profile.owned.includes(value.selectedCar) ? value.selectedCar : 'metro';
  for (const id of profile.owned) {
    const upgrade = obj(value.upgrades?.[id]) ? value.upgrades[id] : {};
    profile.upgrades[id] = Object.fromEntries(UPGRADE_TYPES.map(type => [type, integer(upgrade[type], 0, 0, 3)]));
    const tune = obj(value.tuning?.[id]) ? value.tuning[id] : {};
    profile.tuning[id] = { balance: number(tune.balance, 0, -1, 1), gearing: number(tune.gearing, 1, 0.8, 1.2) };
  }
  for (const event of EVENTS) {
    const record = value.records?.[event.id];
    if (obj(record)) {
      profile.records[event.id] = {
        attempts: integer(record.attempts, 0, 0, CAP),
        finishes: integer(record.finishes, 0, 0, CAP),
        wins: integer(record.wins, 0, 0, CAP),
        bestTime: Number.isFinite(record.bestTime) && record.bestTime > 0 ? number(record.bestTime, 0, 0, 86400) : null,
        bestPosition: Number.isInteger(record.bestPosition) ? integer(record.bestPosition, 6, 1, 6) : null,
        bestMedal: MEDALS.includes(record.bestMedal) ? record.bestMedal : null,
        earned: integer(record.earned, 0, 0, CAP),
      };
    }
    if (event.kind === 'license' && MEDALS.includes(value.licenses?.[event.id])) {
      profile.licenses[event.id] = value.licenses[event.id];
    }
  }
  if (Array.isArray(value.completedRuns)) {
    profile.completedRuns = [...new Set(value.completedRuns.filter(id => typeof id === 'string' && id.length > 0 && id.length <= 160))].slice(-160);
  }
  for (const key of Object.keys(profile.stats)) profile.stats[key] = number(value.stats?.[key], 0, 0, CAP);
  if (obj(value.settings)) {
    // Preserve new primitive settings supplied by the game adapter.
    for (const [key, setting] of Object.entries(value.settings)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key) || key.length > 64) continue;
      if (key.startsWith('paint_') && (typeof setting !== 'string' || !/^#[0-9a-f]{6}$/i.test(setting))) continue;
      if (typeof setting === 'boolean' || (typeof setting === 'number' && Number.isFinite(setting)) || (typeof setting === 'string' && setting.length < 80)) profile.settings[key] = setting;
    }
    const ranges = {
      volume: [0, 1], controlOpacity: [0.15, 1], controlSize: [0.75, 1.4], deadZone: [0, 0.45],
      steeringSensitivity: [0.5, 1.5], cameraZoom: [0.65, 1.6], cameraShake: [0, 1], hudOpacity: [0.2, 1],
    };
    const defaults = defaultProfile().settings;
    for (const [key, [min, max]] of Object.entries(ranges)) profile.settings[key] = number(value.settings[key], defaults[key], min, max);
    for (const key of ['automatic', 'racingLine', 'assist', 'leftHanded']) profile.settings[key] = typeof value.settings[key] === 'boolean' ? value.settings[key] : defaults[key];
    Object.assign(profile.settings, normalizeTouchSettings({ ...value.settings, opacity: value.settings.opacity ?? value.settings.controlOpacity }));
    for (const key of ['night', 'autoThrottle']) profile.settings[key] = value.settings[key] === true;
    profile.settings.handedness = value.settings.handedness === 'left' ? 'left' : 'right';
    if (!['high', 'low'].includes(profile.settings.graphics)) profile.settings.graphics = 'high';
    if (!['kmh', 'mph'].includes(profile.settings.units)) profile.settings.units = 'kmh';
    if (!['auto', 'on', 'off'].includes(profile.settings.touchMode)) profile.settings.touchMode = 'auto';
  }
  return profile;
}

export function loadProfile(storage) {
  try {
    const text = safeStorage(storage)?.getItem(STORAGE_KEY);
    return text ? normalizeProfile(JSON.parse(text)) : defaultProfile();
  } catch { return defaultProfile(); }
}

export function saveProfile(profile, storage) {
  try {
    const destination = safeStorage(storage);
    if (!destination) return { ok: false, message: 'Saving is unavailable in this browser.' };
    destination.setItem(STORAGE_KEY, JSON.stringify(normalizeProfile(profile)));
    return { ok: true, message: 'Garage saved.' };
  } catch { return { ok: false, message: 'The browser could not save your garage. Keep this tab open to continue.' }; }
}

export function buyCar(profile, spec) {
  if (!spec || !CAR_IDS.includes(spec.id) || !Number.isFinite(spec.price) || spec.price < 0) return { ok: false, message: 'This car is unavailable.' };
  if (profile.owned.includes(spec.id)) return { ok: false, message: 'Already in your garage.' };
  const cost = Math.ceil(spec.price);
  if (!Number.isFinite(profile.credits) || profile.credits < cost) return { ok: false, message: 'Earn more credits to buy this car.', needed: Math.max(0, cost - (profile.credits || 0)) };
  profile.credits -= cost;
  profile.owned.push(spec.id);
  profile.upgrades[spec.id] = baseUpgrades();
  profile.tuning[spec.id] = { balance: 0, gearing: 1 };
  profile.selectedCar = spec.id;
  return { ok: true, message: `${spec.name || 'Your new car'} is ready to drive.`, cost };
}

export function selectCar(profile, id) {
  if (!profile.owned.includes(id)) return { ok: false, message: 'Buy this car before selecting it.' };
  profile.selectedCar = id;
  return { ok: true, message: 'Car selected.' };
}

export function upgradeCost(profile, carId, type) {
  if (!profile.owned.includes(carId) || !UPGRADE_TYPES.includes(type)) return null;
  const level = integer(profile.upgrades?.[carId]?.[type], 0, 0, 3);
  if (level >= 3) return null;
  const base = { engine: 1800, tires: 1200, brakes: 900, weight: 1500 }[type];
  return base * [1, 1.9, 3.1][level];
}

export function buyUpgrade(profile, carId, type) {
  const cost = upgradeCost(profile, carId, type);
  if (cost === null) return { ok: false, message: profile.owned.includes(carId) ? 'This upgrade is complete or unavailable.' : 'Choose a car in your garage.' };
  if (!Number.isFinite(profile.credits) || profile.credits < cost) return { ok: false, message: 'Earn more credits for this upgrade.', needed: Math.max(0, cost - (profile.credits || 0)) };
  profile.credits -= cost;
  profile.upgrades[carId] ||= baseUpgrades();
  profile.upgrades[carId][type] = integer(profile.upgrades[carId][type], 0, 0, 2) + 1;
  return { ok: true, message: `Stage ${profile.upgrades[carId][type]} ${type} installed.`, level: profile.upgrades[carId][type], cost };
}

export function isEventUnlocked(profile, event) {
  if (!event || !EVENTS.some(item => item.id === event.id)) return false;
  return !event.licenseRequired || MEDALS.includes(profile.licenses[event.licenseRequired]);
}

/** Complete a run exactly once. Failed runs are recorded but never paid. */
export function completeEvent(profile, event, result = {}) {
  if (!event || !EVENTS.some(item => item.id === event.id) || event.kind === 'roam') return { ok: false, message: 'No event to settle.', reward: 0 };
  if (!isEventUnlocked(profile, event)) return { ok: false, message: 'Earn the required license first.', reward: 0 };
  if (typeof result.runId !== 'string' || !result.runId.length || result.runId.length > 160) return { ok: false, message: 'This run could not be identified.', reward: 0 };
  profile.completedRuns ||= [];
  if (profile.completedRuns.includes(result.runId)) return { ok: false, message: 'This run has already been settled.', reward: 0, duplicate: true };
  if (!Number.isFinite(result.time) || result.time <= 0 || result.time > 86400) return { ok: false, message: 'This run has no valid time.', reward: 0 };
  const finished = result.finished === true;
  const position = integer(result.position, 6, 1, 6);
  let reward = 0;
  let medal = null;
  if (finished) {
    if (event.kind === 'license') {
      medal = result.time <= event.goldTime ? 'gold' : result.time <= event.silverTime ? 'silver' : result.time <= event.bronzeTime ? 'bronze' : null;
      if (medal) {
        const prior = profile.licenses[event.id];
        const firstAward = !MEDALS.includes(prior);
        const improvement = MEDALS.indexOf(medal) > MEDALS.indexOf(prior);
        reward = firstAward ? event.reward : improvement ? Math.round(event.reward * 0.5) : Math.round(event.reward * 0.15);
        if (firstAward || improvement) profile.licenses[event.id] = medal;
      }
    } else {
      const positionFactor = event.kind === 'race' ? [1, 0.72, 0.52, 0.36, 0.25, 0.18][position - 1] : 1;
      reward = Math.round(event.reward * positionFactor);
      if (result.clean === true && (result.damage === undefined || result.damage < 5)) reward += Math.round(event.reward * 0.1);
    }
  }
  const record = profile.records[event.id] ||= { attempts: 0, finishes: 0, wins: 0, bestTime: null, bestPosition: null, bestMedal: null, earned: 0 };
  const personalBest = finished && (record.bestTime === null || result.time < record.bestTime);
  record.attempts += 1;
  if (finished) {
    record.finishes += 1;
    if (personalBest) record.bestTime = result.time;
    if (event.kind === 'race') {
      record.bestPosition = record.bestPosition === null ? position : Math.min(record.bestPosition, position);
      if (position === 1) record.wins += 1;
    }
    if (medal && MEDALS.indexOf(medal) > MEDALS.indexOf(record.bestMedal)) record.bestMedal = medal;
  }
  record.earned = Math.min(CAP, record.earned + reward);
  profile.credits = Math.min(CAP, number(profile.credits, 0, 0, CAP) + reward);
  profile.stats.events = (profile.stats.events || 0) + 1;
  profile.stats.earnings = Math.min(CAP, (profile.stats.earnings || 0) + reward);
  if (event.kind === 'race') {
    profile.stats.races += 1;
    if (finished && position === 1) profile.stats.wins += 1;
  }
  profile.completedRuns.push(result.runId);
  profile.completedRuns = profile.completedRuns.slice(-160);
  const message = !finished ? 'Run ended. Your car is ready for another attempt.' : event.kind === 'license' && !medal ? 'Lap complete. Beat the bronze time to earn your license.' : medal ? `${medal[0].toUpperCase() + medal.slice(1)} license result.` : position === 1 && event.kind === 'race' ? 'First across the line.' : 'Run complete.';
  return { ok: true, message, reward, medal, personalBest, record };
}
