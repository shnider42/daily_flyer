export const ERAS = [
  {id: 'all', label: 'All the years', range: '1964–1984', min: 1964, max: 1984},
  {id: 'sixties', label: 'The sixties', range: '1964–1969', min: 1964, max: 1969},
  {id: 'early-seventies', label: 'Early seventies', range: '1970–1976', min: 1970, max: 1976},
  {id: 'later-years', label: 'The later years', range: '1977–1984', min: 1977, max: 1984},
];

export function shuffled(values, random = Math.random) {
  const out = [...values];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function forEra(records, eraId) {
  const era = ERAS.find(e => e.id === eraId) || ERAS[0];
  return records.filter(t => t.year >= era.min && t.year <= era.max);
}

export function playableQuestion(track) {
  return typeof track?.question === 'string' && Array.isArray(track.options) && track.options.length >= 2 && track.options.length <= 6 && Number.isInteger(track.answerIndex) && track.answerIndex >= 0 && track.answerIndex < track.options.length;
}

export function newSession(records, count, random = Math.random) {
  const unique = [...new Map(records.filter(playableQuestion).map(t => [t.id, t])).values()];
  const candidates = shuffled(unique, random);
  const length = Math.max(1, Math.min(10, count));
  const picked = [];
  const artists = new Set();
  for (const track of candidates) {
    if (!artists.has(track.artist)) { picked.push(track); artists.add(track.artist); }
    if (picked.length >= length) break;
  }
  for (const track of candidates) {
    if (picked.length >= length) break;
    if (!picked.includes(track)) picked.push(track);
  }
  const orders = {};
  for (const track of picked) orders[track.id] = shuffled(track.options.map((_, i) => i), random);
  return {queue: picked.map(t => t.id), at: 0, answers: [], orders};
}

export function answerSession(session, track, selected) {
  if (session.queue[session.at] !== track.id || session.answers.some(a => a.id === track.id)) return session;
  if (selected !== null && (!Number.isInteger(selected) || selected < 0 || selected >= track.options.length)) return session;
  return {...session, answers: [...session.answers, {id: track.id, selected, skipped: selected === null, correct: selected === track.answerIndex}]};
}

export function advanceSession(session) {
  if (!session.answers.some(a => a.id === session.queue[session.at])) return session;
  return {...session, at: Math.min(session.at + 1, session.queue.length)};
}

export function validSession(session, records) {
  if (!session) return false;
  const map = new Map(records.map(t => [t.id, t]));
  if (!Array.isArray(session.queue) || session.queue.length < 1 || session.queue.length > 10 || new Set(session.queue).size !== session.queue.length || !Number.isInteger(session.at) || session.at < 0 || session.at > session.queue.length) return false;
  if (!Array.isArray(session.answers) || session.answers.length < session.at || session.answers.length > Math.min(session.at + 1, session.queue.length)) return false;
  for (let i = 0; i < session.queue.length; i++) {
    const id = session.queue[i], track = map.get(id);
    if (!playableQuestion(track)) return false;
    const order = session.orders?.[id];
    if (!Array.isArray(order) || order.length !== track.options.length || new Set(order).size !== order.length || !order.every(n => Number.isInteger(n) && n >= 0 && n < track.options.length)) return false;
    const answer = session.answers[i];
    if (answer && (answer.id !== id || !(answer.selected === null || Number.isInteger(answer.selected) && answer.selected >= 0 && answer.selected < track.options.length))) return false;
  }
  return true;
}
