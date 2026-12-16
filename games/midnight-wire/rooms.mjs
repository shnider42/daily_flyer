import {randomBytes, randomInt} from 'node:crypto';
import {startShift, nextTurn, consult, respond, desks} from './public/engine.mjs';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from({length:6}, () => alphabet[randomInt(alphabet.length)]).join('');
const makeToken = () => randomBytes(24).toString('base64url');
const makeSeed = () => randomInt(2 ** 32);
const isChoice = i => Number.isInteger(i) && i >= 0 && i < 3;

function check(ok, status, message) {
  if (!ok) throw Object.assign(new Error(message), {status});
}

function beginRound(room) {
  room.phase = 'play';
  room.ready = [false, false];
  room.choices = [null, null];
  room.recommendation = null;
  room.winner = null;
}

function startMatch(room) {
  const game = startShift(makeSeed());
  room.diplomat = room.match % 2 === 1 ? 0 : 1;
  room.games = [game, room.mode === 'coop' ? game : structuredClone(game)];
  beginRound(room);
}

function advance(room) {
  if (room.phase === 'end') {
    room.match++;
    startMatch(room);
    return;
  }
  // In a duel adapt to one of the two histories, with equal odds each round.
  // Both seats receive that same offer and the same underlying desk reports.
  const source = room.mode === 'coop' ? 0 : randomInt(2);
  const game = room.games[source];
  game.seed = makeSeed();
  nextTurn(game);
  if (room.mode === 'duel') {
    const other = room.games[1 - source];
    other.turn = structuredClone(game.turn);
    other.status = 'play';
  }
  room.diplomat = 1 - room.diplomat;
  beginRound(room);
}

function duelWinner([a, b]) {
  if (a.status === 'war') return b.status === 'war' ? 'draw' : 1;
  if (b.status === 'war') return 0;
  if (a.signed !== b.signed) return a.signed > b.signed ? 0 : 1;
  if (a.tension !== b.tension) return a.tension < b.tension ? 0 : 1;
  return 'draw';
}

function role(room, seat) {
  if (room.mode === 'duel') return 'duelist';
  return seat === room.diplomat ? 'diplomat' : 'analyst';
}

function play(room, seat, type, value) {
  const game = room.games[seat];
  const job = role(room, seat);
  check(room.choices[seat] === null, 409, 'Your reply is already locked.');
  if (type === 'consult') {
    check(job !== 'diplomat', 409, 'Only the analyst can contact a desk.');
    check(Number.isInteger(value) && value >= 0 && value < desks.length, 400, 'Unknown desk.');
    check(consult(game, value), 409, 'That call is unavailable.');
    return;
  }
  if (type === 'recommend') {
    check(job === 'analyst', 409, 'Only the analyst can send advice.');
    check(value === null || isChoice(value), 400, 'Unknown recommendation.');
    room.recommendation = value;
    return;
  }
  check(type === 'respond', 400, 'Unknown action.');
  check(job !== 'analyst', 409, 'Only the diplomat can reply.');
  check(isChoice(value), 400, 'Unknown reply.');
  if (room.mode === 'duel') {
    room.choices[seat] = value;
    if (room.choices[1 - seat] === null) return;
    // Defer both resolutions. Even a change to the first seat's score leaks its move.
    room.games.forEach((g, i) => respond(g, room.choices[i]));
  } else {
    respond(game, value);
  }
  room.phase = room.games.every(g => g.status === 'result') ? 'result' : 'end';
  if (room.phase === 'end' && room.mode === 'duel') room.winner = duelWinner(room.games);
}

function reports({heard, readings}) {
  return {heard:[...heard], readings:readings.map((r, i) => heard.includes(i) ? r : null)};
}

function score({tension, signed, status, history}) {
  return {tension, signed, status, history:history.map(entry => ({...entry, ...reports(entry)}))};
}

// Report a quiet line without disclosing the time of the peer's actions.
function touch(room, seat, now, ttlMs) {
  room.expires = now + ttlMs;
  room.seen[seat] = now;
  if (room.tokens.length < 2) return;
  for (const i of [0, 1]) {
    const quiet = now - room.seen[1 - i] > 45_000;
    if (room.away[i] !== quiet) room.revisions[i]++;
    room.away[i] = quiet;
  }
}

function snapshot(room, seat) {
  const {code, mode, match, phase, ready, choices, recommendation, winner} = room;
  const other = 1 - seat;
  const game = room.games[seat];
  // Whitelist current-turn fields. Truth only appears in resolved history.
  return {
    code, mode, seat, revision:room.revisions[seat], version:room.versions[seat], match, phase,
    role:role(room, seat), peerAway:room.away[seat], ready:ready[seat], peerReady:ready[other],
    locked:choices[seat] !== null, peerLocked:choices[other] !== null, choice:choices[seat],
    recommendation, winner,
    game:game ? {
      ...score(game), envoy:game.envoy, calls:[...game.calls],
      turn:{topic:game.turn.topic, quote:game.turn.quote, ...reports(game.turn)}
    } : null,
    peer:game && mode === 'duel' ? score(room.games[other]) : null
  };
}

export class Rooms {
  #rooms = new Map();

  constructor({ttlMs = 30 * 60_000, capacity = 500, now = Date.now} = {}) {
    this.ttlMs = ttlMs;
    this.capacity = capacity;
    this.now = now;
  }

  sweep() {
    const now = this.now();
    for (const [code, room] of this.#rooms) {
      if (room.expires <= now) this.#rooms.delete(code);
    }
  }

  #find(code) {
    const key = typeof code === 'string' ? code.trim().toUpperCase() : '';
    const room = this.#rooms.get(key);
    if (room && room.expires <= this.now()) this.#rooms.delete(key);
    check(this.#rooms.has(key), 404, 'Room closed or expired. Check your invite code.');
    return room;
  }

  #authenticate(code, token) {
    const room = this.#find(code);
    const seat = room.tokens.indexOf(token);
    check(seat !== -1, 403, 'This seat is unavailable on this device.');
    return {room, seat};
  }

  create(mode) {
    check(mode === 'coop' || mode === 'duel', 400, 'Choose co-op or duel.');
    this.sweep();
    check(this.#rooms.size < this.capacity, 503, 'All rooms are occupied. Try again later.');
    let code;
    do { code = makeCode(); } while (this.#rooms.has(code));
    const token = makeToken();
    const room = {
      code, mode, tokens:[token], versions:[0, 0], revisions:[0, 0], match:1,
      seen:[this.now(), 0], away:[false, false],
      diplomat:0, games:[], expires:this.now() + this.ttlMs
    };
    beginRound(room);
    room.phase = 'waiting';
    this.#rooms.set(code, room);
    return {code, token, state:snapshot(room, 0)};
  }

  join(code) {
    const room = this.#find(code);
    check(room.phase === 'waiting', 409, 'Both seats are taken.');
    const token = makeToken();
    room.tokens.push(token);
    startMatch(room);
    room.versions = [1, 1];
    room.revisions = [1, 1];
    touch(room, 1, this.now(), this.ttlMs);
    return {code:room.code, token, state:snapshot(room, 1)};
  }

  view(code, token) {
    const {room, seat} = this.#authenticate(code, token);
    touch(room, seat, this.now(), this.ttlMs);
    return snapshot(room, seat);
  }

  act(code, token, command) {
    const {room, seat} = this.#authenticate(code, token);
    const {type, value, version} = command ?? {};
    const phase = room.phase;
    check(version === room.versions[seat], 409, 'The game advanced. Check the latest turn.');
    check(phase !== 'waiting', 409, 'Waiting for the second player.');
    if (type === 'ready') {
      check(phase !== 'play' && !room.ready[seat], 409, 'Cannot advance yet.');
      room.ready[seat] = true;
      if (room.ready[1 - seat]) advance(room);
    } else {
      check(phase === 'play', 409, 'This turn has ended.');
      play(room, seat, type, value);
    }
    // Optimistic concurrency is per seat. Only a phase transition invalidates
    // the peer's pending command. A duel call wakes only its owner's poll.
    room.versions[seat]++;
    if (room.phase !== phase) room.versions[1 - seat]++;
    room.revisions[seat]++;
    if (room.mode !== 'duel' || type !== 'consult') room.revisions[1 - seat]++;
    touch(room, seat, this.now(), this.ttlMs);
    return snapshot(room, seat);
  }

  leave(code, token) {
    const {room} = this.#authenticate(code, token);
    this.#rooms.delete(room.code);
  }
}
