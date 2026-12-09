const STORAGE_KEY = 'side-a.v1';
const MAX_NOTES = 500;
const MAX_NOTE_LENGTH = 4000;

export function emptyState() {
  return {version: 1, favorites: [], memories: {}, preferences: {era: 'all', roundLength: 5}, session: null};
}

function safeId(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(value) && !['__proto__', 'prototype', 'constructor'].includes(value);
}

export function normalizeState(value) {
  const result = emptyState();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
  if (Array.isArray(value.favorites)) result.favorites = [...new Set(value.favorites.filter(safeId))].slice(0, MAX_NOTES);
  if (value.memories && typeof value.memories === 'object' && !Array.isArray(value.memories)) {
    for (const [id, note] of Object.entries(value.memories).slice(0, MAX_NOTES)) {
      if (!safeId(id)) continue;
      const text = typeof note === 'string' ? note : note?.text;
      if (typeof text !== 'string' || !text.trim()) continue;
      result.memories[id] = {text: text.slice(0, MAX_NOTE_LENGTH), updatedAt: Number.isFinite(note?.updatedAt) ? note.updatedAt : Date.now()};
    }
  }
  if (['all', 'sixties', 'early-seventies', 'later-years'].includes(value.preferences?.era)) result.preferences.era = value.preferences.era;
  if ([5, 10].includes(value.preferences?.roundLength)) result.preferences.roundLength = value.preferences.roundLength;
  if (value.session && typeof value.session === 'object' && Array.isArray(value.session.queue) && value.session.queue.length > 0 && value.session.queue.length <= 10) {
    const s = value.session;
    if (s.queue.every(safeId) && new Set(s.queue).size === s.queue.length && Number.isInteger(s.at) && s.at >= 0 && s.at <= s.queue.length && Array.isArray(s.answers)) {
      result.session = {queue: s.queue, at: s.at, answers: s.answers.slice(0, s.queue.length).map(a => ({id: safeId(a?.id) ? a.id : '', selected: Number.isInteger(a?.selected) ? a.selected : null, skipped: a?.skipped === true, correct: a?.correct === true})), orders: s.orders && typeof s.orders === 'object' && !Array.isArray(s.orders) ? s.orders : {}};
    }
  }
  return result;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return {state: raw ? normalizeState(JSON.parse(raw)) : emptyState(), error: null};
  } catch {
    return {state: emptyState(), error: 'This browser could not load your saved collection. You can still play; use a backup to restore your memories.'};
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return {ok: true};
  } catch {
    return {ok: false, error: 'Your browser could not save this change. Keep this page open and download a backup to keep your memories.'};
  }
}

export function backupText(state) {
  return JSON.stringify({application: 'Side A', version: 1, exportedAt: new Date().toISOString(), favorites: state.favorites, memories: state.memories, preferences: state.preferences}, null, 2);
}

export function parseBackup(text, currentState) {
  if (typeof text !== 'string' || text.length > 2_000_000) throw new Error('Please choose a Side A backup smaller than 2 MB.');
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('That file is not a readable JSON backup.'); }
  if (parsed?.application !== 'Side A' || parsed?.version !== 1 || !Array.isArray(parsed.favorites) || !parsed.memories || typeof parsed.memories !== 'object') {
    throw new Error('This does not look like a Side A backup. Your existing memories have not changed.');
  }
  const imported = normalizeState(parsed);
  const next = normalizeState(currentState);
  next.favorites = [...new Set([...next.favorites, ...imported.favorites])];
  for (const [id, note] of Object.entries(imported.memories)) {
    const existing = next.memories[id];
    if (!existing || note.updatedAt > existing.updatedAt) next.memories[id] = note;
  }
  next.preferences = imported.preferences;
  return next;
}
