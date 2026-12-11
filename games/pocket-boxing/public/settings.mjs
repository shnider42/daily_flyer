import { normalizeSportsSettings } from './dfe-controls/layout.mjs';
import { DEFAULT_BINDINGS, DEFAULT_BINDINGS_P2, normalizeBindings } from './input.mjs';

const SETTINGS_KEY = 'dfe-pocket-boxing-settings-v1';
const RECORD_KEY = 'dfe-pocket-boxing-record-v1';
const DIFFICULTIES = ['club', 'contender', 'champion'];
const ROUND_COUNTS = [1, 3, 6];
const ROUND_SECONDS = [60, 90, 120, 180];
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const plain = value => Boolean(value && typeof value === 'object' && !Array.isArray(value)
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const number = value => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== ''))
  && Number.isFinite(Number(value)) ? Number(value) : NaN;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const chosen = (value, choices, fallback) => choices.includes(value) ? value : fallback;
const choiceNumber = (value, choices, fallback) => chosen(number(value), choices, fallback);
const boolean = (value, fallback) => typeof value === 'boolean' ? value : fallback;
const bounded = (value, fallback, low, high) => Number.isFinite(number(value)) ? clamp(number(value), low, high) : fallback;
const count = (value, maximum = 1_000_000_000) => Math.floor(bounded(value, 0, 0, maximum));

const reducedMotion = (() => {
  try { return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true; }
  catch { return false; }
})();

export const DEFAULT_SETTINGS = Object.freeze({
  touch: Object.freeze(normalizeSportsSettings()),
  bindings: DEFAULT_BINDINGS,
  bindingsP2: DEFAULT_BINDINGS_P2,
  difficulty: 'club', rounds: 3, roundSeconds: 90,
  soundVolume: .65, crowdVolume: .25, muted: false,
  screenShake: !reducedMotion, extraEffects: !reducedMotion,
  showHints: true, touchMode: 'auto',
});

export const DEFAULT_RECORD = Object.freeze({
  wins: 0, losses: 0, draws: 0, kos: 0, ladderBest: 0, ladderTitles: 0, ladderRun: null,
});

// Retain small, plain JSON preferences added by a newer version. Never preserve
// executable values, special object keys, exotic prototypes, or unbounded trees.
function safeValue(value, depth = 0) {
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.length <= 4096 ? value : undefined;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (depth >= 3) return undefined;
  if (Array.isArray(value)) {
    if (value.length > 64) return undefined;
    const items = value.map(item => safeValue(item, depth + 1));
    return items.some(item => item === undefined) ? undefined : items;
  }
  if (!plain(value) || Object.keys(value).length > 64) return undefined;
  const output = {};
  for (const key of Object.keys(value)) {
    if (UNSAFE_KEYS.has(key) || key.length > 80) continue;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !own(descriptor, 'value')) continue;
    const child = safeValue(descriptor.value, depth + 1);
    if (child !== undefined) output[key] = child;
  }
  return output;
}

function safeObject(value) {
  return plain(value) ? safeValue(value) || {} : {};
}

/** Keep deliberate, valid assignments first, then fill all remaining actions. */
function uniqueBindings(value, defaults) {
  const source = safeObject(value);
  const validated = normalizeBindings(source, defaults);
  const used = new Set();
  const result = {};
  const actions = Object.keys(defaults);
  for (const action of actions) {
    if (own(source, action) && source[action] === validated[action] && !used.has(validated[action])) {
      result[action] = validated[action];
      used.add(validated[action]);
    }
  }
  for (const action of actions) {
    if (own(result, action)) continue;
    const code = !used.has(defaults[action]) ? defaults[action] : Object.values(defaults).find(candidate => !used.has(candidate));
    result[action] = code;
    used.add(code);
  }
  return Object.fromEntries(actions.map(action => [action, result[action]]));
}

export function normalizeSettings(value) {
  const source = safeObject(value);
  const result = {};
  for (const [key, extra] of Object.entries(source)) {
    if (!own(DEFAULT_SETTINGS, key)) result[key] = extra;
  }
  return Object.assign(result, {
    touch: normalizeSportsSettings(source.touch),
    bindings: uniqueBindings(source.bindings, DEFAULT_BINDINGS),
    bindingsP2: uniqueBindings(source.bindingsP2, DEFAULT_BINDINGS_P2),
    difficulty: chosen(source.difficulty, DIFFICULTIES, 'club'),
    rounds: choiceNumber(source.rounds, ROUND_COUNTS, 3),
    roundSeconds: choiceNumber(source.roundSeconds, ROUND_SECONDS, 90),
    soundVolume: bounded(source.soundVolume, .65, 0, 1),
    crowdVolume: bounded(source.crowdVolume, .25, 0, 1),
    muted: boolean(source.muted, false),
    screenShake: boolean(source.screenShake, DEFAULT_SETTINGS.screenShake),
    extraEffects: boolean(source.extraEffects, DEFAULT_SETTINGS.extraEffects),
    showHints: boolean(source.showHints, true),
    touchMode: chosen(source.touchMode, ['auto', 'always', 'never'], 'auto'),
  });
}

export function normalizeRecord(value) {
  const source = safeObject(value);
  let ladderRun = null;
  const run = source.ladderRun;
  const next = plain(run) ? number(run.next) : NaN;
  if (plain(run) && Number.isInteger(next) && next >= 0 && next <= 3) {
    ladderRun = {
      next,
      difficulty: chosen(run.difficulty, DIFFICULTIES, 'club'),
      rounds: choiceNumber(run.rounds, ROUND_COUNTS, 3),
      roundSeconds: choiceNumber(run.roundSeconds, ROUND_SECONDS, 90),
    };
  }
  return {
    wins: count(source.wins), losses: count(source.losses), draws: count(source.draws),
    kos: count(source.kos), ladderBest: count(source.ladderBest, 4),
    ladderTitles: count(source.ladderTitles), ladderRun,
  };
}

function read(key) {
  try {
    const stored = globalThis.localStorage?.getItem(key);
    return stored ? safeObject(JSON.parse(stored)) : {};
  } catch { return {}; }
}

function write(key, value) {
  try {
    if (!globalThis.localStorage?.setItem) return false;
    globalThis.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

export function loadSettings() { return normalizeSettings(read(SETTINGS_KEY)); }
export function loadRecord() { return normalizeRecord(read(RECORD_KEY)); }

export function saveSettings(value) {
  const previous = read(SETTINGS_KEY);
  const incoming = safeObject(value);
  const merged = Object.assign({}, previous, incoming);
  for (const key of ['touch', 'bindings', 'bindingsP2']) {
    merged[key] = Object.assign({}, safeObject(previous[key]), safeObject(incoming[key]));
  }
  return write(SETTINGS_KEY, normalizeSettings(merged));
}

export function saveRecord(value) {
  return write(RECORD_KEY, normalizeRecord(Object.assign({}, read(RECORD_KEY), safeObject(value))));
}
