/** Pocket Boxing simulation. No DOM, wall clock, audio, or platform dependencies. */
export const RING = Object.freeze({ left: 60, right: 740, top: 60, bottom: 540, width: 800, height: 600 });
export const FIGHTER_RADIUS = 24;
export const FIXED_STEP = 1 / 120;

export const PUNCHES = Object.freeze({
  jab: Object.freeze({ name: 'Jab', hand: 'left', damage: 6.8, stamina: 6, range: 90, windup: .105, duration: .31, arc: .72, guardDamage: 10, push: 6 }),
  cross: Object.freeze({ name: 'Cross', hand: 'right', damage: 12.5, stamina: 11, range: 100, windup: .19, duration: .53, arc: .65, guardDamage: 18, push: 12 }),
  hook: Object.freeze({ name: 'Hook', hand: 'left', damage: 15.5, stamina: 15, range: 76, windup: .255, duration: .64, arc: 1.2, guardDamage: 23, push: 15 }),
  body: Object.freeze({ name: 'Body', hand: 'right', damage: 7.5, stamina: 10, range: 80, windup: .20, duration: .47, arc: .83, guardDamage: 6, push: 4, body: true }),
});

export const OPPONENTS = Object.freeze([
  Object.freeze({ id: 'eddie', name: 'Eddie Finch', nickname: 'First Bell', style: 'Balanced', description: 'Honest jabs and predictable combinations. Find your distance.', skin: '#c98c66', hair: '#372b27', trunks: '#2c74ae', gloves: '#47a7ed', reach: 1, power: .92, pace: .85, aggression: .56, defense: .30, accuracy: .84, preferred: 84, combos: [['jab', 'cross'], ['jab'], ['jab', 'body']] }),
  Object.freeze({ id: 'rosa', name: 'Rosa Vega', nickname: 'The Engine', style: 'Pressure', description: 'Cuts off the ring and attacks the body. Make her miss.', skin: '#b87951', hair: '#231e22', trunks: '#7651ad', gloves: '#bb94f0', reach: .97, power: .96, pace: 1.12, aggression: .88, defense: .28, accuracy: .87, preferred: 72, combos: [['jab', 'body', 'hook'], ['body', 'cross'], ['jab', 'hook']] }),
  Object.freeze({ id: 'miles', name: 'Miles Reed', nickname: 'The Locksmith', style: 'Counter', description: 'Waits for big misses. Use your jab and vary the rhythm.', skin: '#89593e', hair: '#201d22', trunks: '#279882', gloves: '#5be1bb', reach: 1.06, power: 1, pace: .97, aggression: .38, defense: .78, accuracy: .95, preferred: 93, combos: [['cross', 'hook'], ['jab', 'cross'], ['body', 'cross']] }),
  Object.freeze({ id: 'vera', name: 'Vera Stone', nickname: 'The Main Event', style: 'Power', description: 'Heavy hands, patient feet. Survive the burst and answer back.', skin: '#d4aa88', hair: '#51372c', trunks: '#bd8a33', gloves: '#f1bd55', reach: 1.02, power: 1.12, pace: .93, aggression: .68, defense: .59, accuracy: .91, preferred: 75, combos: [['jab', 'cross', 'hook'], ['body', 'hook'], ['jab', 'body', 'cross']] }),
]);

const DIFFICULTIES = {
  club: { reaction: .30, error: .22, pace: .80, defense: .78 },
  contender: { reaction: .21, error: .12, pace: 1, defense: 1 },
  champion: { reaction: .14, error: .055, pace: 1.14, defense: 1.13 },
};
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const emptyInput = () => ({ x: 0, y: 0, block: false, jab: false, cross: false, hook: false, body: false, slip: false });
const emptyStats = () => ({ thrown: 0, landed: 0, clean: 0, blocked: 0, blocks: 0, slipped: 0, counters: 0, body: 0, damage: 0, knockdowns: 0 });

function random(state) {
  state._rng = (state._rng + 0x6D2B79F5) >>> 0;
  let t = state._rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function emit(state, type, data = {}) { state.events.push({ type, time: state.time, ...data }); }
function changeStat(fighter, name, amount = 1) { fighter.stats[name] += amount; fighter.roundStats[name] += amount; }
function angleDifference(a, b) { return Math.atan2(Math.sin(a - b), Math.cos(a - b)); }
function fighterAt(state, id) {
  if (id === 'p0') return state.fighters[0];
  if (id === 'p1') return state.fighters[1];
  return state.fighters[Number(id)] || null;
}

function makeFighter(id, profile, mode) {
  return {
    id, corner: id === 0 ? 'red' : 'blue', name: id === 0 ? 'You' : mode === 'versus' ? 'Player Two' : profile.name,
    nickname: id === 0 ? 'Red Corner' : mode === 'versus' ? 'Blue Corner' : profile.nickname,
    style: id === 0 || mode === 'versus' ? 'Balanced' : profile.style,
    x: id === 0 ? 285 : 515, y: 300, angle: id === 0 ? 0 : Math.PI,
    hp: 100, stamina: 100, guard: 100, stun: 0, slip: 0, slipCooldown: 0, slipTime: 0,
    blocking: false, guardBroken: 0, attack: null, queuedAttack: null, down: false,
    knockdowns: 0, roundKnockdowns: 0, stats: emptyStats(), roundStats: emptyStats(),
    skin: id === 0 ? '#bb7855' : profile.skin, hair: id === 0 ? '#252126' : profile.hair,
    trunks: id === 0 ? '#af3445' : profile.trunks, gloves: id === 0 ? '#f05d67' : profile.gloves,
    reach: id === 0 || mode === 'versus' ? 1 : profile.reach,
    power: id === 0 || mode === 'versus' ? 1 : profile.power,
    fatigue: 0, counter: 0, hitFlash: 0, blockFlash: 0, hurt: 0,
    vx: 0, vy: 0, walk: 0, lastAttack: -10, lastHit: -10, lastSlip: -10,
  };
}

export function createMatch(options = {}) {
  const mode = ['quick', 'training', 'versus', 'ladder'].includes(options.mode) ? options.mode : 'quick';
  const opponent = clamp(Math.floor(finite(options.opponent)), 0, OPPONENTS.length - 1);
  const difficulty = DIFFICULTIES[options.difficulty] ? options.difficulty : 'contender';
  const roundSeconds = clamp(finite(options.roundSeconds, 90), 10, 180);
  const rounds = clamp(Math.floor(finite(options.rounds, 3)), 1, 12);
  const state = {
    mode, opponent, difficulty, rounds, roundSeconds,
    phase: 'intro', round: 1, time: 0, clock: roundSeconds,
    fighters: [makeFighter(0, OPPONENTS[opponent], mode), makeFighter(1, OPPONENTS[opponent], mode)],
    events: [], roundScores: [], result: null, knockdown: null,
    _rng: finite(options.seed, 20261211) >>> 0,
    _accumulator: 0, _pending: [emptyInput(), emptyInput()], _recoverRequested: [false, false],
    _ai: { until: .3, circle: 1, intent: emptyInput(), combo: [], nextPunch: 0, observedAttack: null, reactAt: 0, defenseUntil: 0, counterUntil: 0 },
  };
  return state;
}

/** Starting a round is explicit so menus/corner panels cannot advance the fight. */
export function startRound(state) {
  if (!state || (state.phase !== 'intro' && state.phase !== 'break')) return false;
  if (state.phase === 'break') {
    state.round += 1;
    for (const fighter of state.fighters) {
      fighter.hp = Math.min(100 - fighter.fatigue * .12, fighter.hp + 19);
      fighter.stamina = Math.max(76, 100 - fighter.fatigue * .20);
      fighter.guard = 100;
      fighter.roundKnockdowns = 0;
      fighter.roundStats = emptyStats();
    }
  }
  resetPositions(state);
  state.clock = state.roundSeconds;
  state.phase = 'fight';
  state._accumulator = 0;
  state._pending = [emptyInput(), emptyInput()];
  state._ai.combo = [];
  state._ai.nextPunch = state.time + .6;
  state._ai.until = state.time + .25;
  emit(state, 'bell', { round: state.round, start: true });
  return true;
}

function resetPositions(state) {
  for (const fighter of state.fighters) {
    fighter.x = fighter.id === 0 ? 285 : 515;
    fighter.y = 300;
    fighter.angle = fighter.id === 0 ? 0 : Math.PI;
    fighter.attack = null; fighter.queuedAttack = null; fighter.down = false; fighter.blocking = false;
    fighter.stun = 0; fighter.slip = 0; fighter.slipTime = 0; fighter.guardBroken = 0;
    fighter.counter = 0; fighter.hurt = 0; fighter.vx = 0; fighter.vy = 0;
  }
}

/** Call every external step while the get-up control is held. No tapping benefit. */
export function recover(state, id = 0) {
  const fighter = fighterAt(state, id);
  if (state?.phase !== 'knockdown' || !fighter?.down) return false;
  state._recoverRequested[fighter.id] = true;
  return true;
}

function sanitizeInput(input = {}) {
  let x = clamp(finite(input.x), -1, 1), y = clamp(finite(input.y), -1, 1);
  const length = Math.hypot(x, y);
  if (length > 1) { x /= length; y /= length; }
  return { x, y, block: !!input.block, jab: !!input.jab, cross: !!input.cross, hook: !!input.hook, body: !!input.body, slip: !!input.slip };
}

/** All simulation runs at 120 Hz, independent of display refresh rate. */
export function stepMatch(state, inputs = [], dt = FIXED_STEP) {
  if (!state || state.phase === 'finished') return state;
  const elapsed = clamp(finite(dt), 0, 1);
  if (elapsed <= 0) return state;
  const continuous = [sanitizeInput(inputs[0]), sanitizeInput(inputs[1])];
  for (let id = 0; id < 2; id++) {
    for (const action of ['jab', 'cross', 'hook', 'body', 'slip']) {
      state._pending[id][action] ||= continuous[id][action];
    }
  }
  const heldRecovery = [...state._recoverRequested];
  state._recoverRequested.fill(false);
  if (state.phase === 'intro' || state.phase === 'break') {
    state._pending = [emptyInput(), emptyInput()];
    state._accumulator = 0;
    return state;
  }
  state._accumulator += elapsed;
  while (state._accumulator + 1e-10 >= FIXED_STEP) {
    state._accumulator = Math.max(0, state._accumulator - FIXED_STEP);
    state.time += FIXED_STEP;
    if (state.phase === 'knockdown') {
      stepKnockdown(state, heldRecovery, FIXED_STEP);
      state._pending = [emptyInput(), emptyInput()];
    } else if (state.phase === 'fight') {
      const commands = continuous.map((input, id) => ({ ...input, ...Object.fromEntries(['jab', 'cross', 'hook', 'body', 'slip'].map(key => [key, state._pending[id][key]])) }));
      state._pending = [emptyInput(), emptyInput()];
      if (state.mode !== 'versus') commands[1] = state.mode === 'training' ? emptyInput() : thinkAI(state);
      stepFight(state, commands, FIXED_STEP);
    }
    if (state.phase === 'finished' || state.phase === 'break') {
      state._accumulator = 0;
      state._pending = [emptyInput(), emptyInput()];
      break;
    }
  }
  return state;
}

function thinkAI(state) {
  const ai = state._ai, fighter = state.fighters[1], opponent = state.fighters[0];
  const profile = OPPONENTS[state.opponent], difficulty = DIFFICULTIES[state.difficulty];
  const now = state.time, distance = Math.hypot(opponent.x - fighter.x, opponent.y - fighter.y);
  // Observe only the opponent's visible attack; never inspect its input command.
  if (opponent.attack && opponent.attack !== ai.observedAttack) {
    ai.observedAttack = opponent.attack;
    ai.reactAt = now + difficulty.reaction * (.9 + random(state) * .45);
  }
  if (!opponent.attack && ai.observedAttack) {
    if (ai.observedAttack.hit && !ai.observedAttack.landed && distance < 135) ai.counterUntil = now + .5;
    ai.observedAttack = null;
  }
  if (ai.reactAt > 0 && now >= ai.reactAt) {
    ai.reactAt = 0;
    if (opponent.attack && distance < 150 && random(state) < profile.defense * difficulty.defense) {
      ai.defenseUntil = now + .25 + random(state) * .19;
      if (random(state) < .32 && fighter.slipCooldown <= 0 && fighter.stamina > 24) ai.slipNext = true;
    }
  }
  if (now >= ai.until) {
    ai.until = now + .18 + random(state) * .18;
    if (random(state) < .12) ai.circle *= -1;
    const dx = (opponent.x - fighter.x) / Math.max(1, distance), dy = (opponent.y - fighter.y) / Math.max(1, distance);
    const tired = fighter.stamina < 25;
    const ideal = profile.preferred + (tired ? 45 : 0);
    const advance = distance > ideal + 8 ? .76 : distance < ideal - 13 ? -.66 : 0;
    const circle = ai.circle * (profile.style === 'Counter' ? .45 : .24);
    ai.intent.x = dx * advance - dy * circle;
    ai.intent.y = dy * advance + dx * circle;
    // A gentle inward component prevents aimless movement pinned to the ropes.
    ai.intent.x += clamp((400 - fighter.x) / 340, -1, 1) * .12;
    ai.intent.y += clamp((300 - fighter.y) / 240, -1, 1) * .12;
    if (!ai.combo.length && !tired && distance < 126 && now >= ai.nextPunch) {
      const willingness = profile.aggression + (ai.counterUntil > now ? .6 : 0);
      if (random(state) < willingness) {
        const chosen = profile.combos[Math.floor(random(state) * profile.combos.length)];
        ai.combo = [...chosen];
      } else ai.nextPunch = now + .18;
    }
  }
  const input = sanitizeInput(ai.intent);
  input.block = ai.defenseUntil > now && fighter.guard > 16;
  if (ai.slipNext) { input.slip = true; ai.slipNext = false; }
  if (ai.combo.length && !fighter.attack && fighter.stun <= 0 && now >= ai.nextPunch && !input.block) {
    const punch = ai.combo[0];
    // Misses come from genuine spacing and imperfect timing, not phantom hits.
    const reach = PUNCHES[punch].range * fighter.reach;
    if (distance < reach + 10 || random(state) < difficulty.error) {
      input[punch] = true;
      ai.combo.shift();
      if (!ai.combo.length) ai.nextPunch = now + .80 / (profile.pace * difficulty.pace) + random(state) * .60;
      else ai.nextPunch = now + PUNCHES[punch].duration + .045 + random(state) * difficulty.error;
    } else if (distance > 170) ai.combo = [];
  }
  return input;
}

function stepFight(state, commands, dt) {
  for (const fighter of state.fighters) {
    for (const key of ['stun', 'slip', 'slipCooldown', 'guardBroken', 'counter', 'hitFlash', 'blockFlash', 'hurt']) fighter[key] = Math.max(0, fighter[key] - dt);
    if (fighter.slip > 0) fighter.slipTime += dt;
    fighter.blocking = commands[fighter.id].block && fighter.guardBroken <= 0 && !fighter.attack && fighter.slip <= 0 && fighter.stun <= 0 && fighter.stamina > 1;
    const idleFor = state.time - fighter.lastAttack;
    const regen = fighter.attack || fighter.stun > 0 ? 2 : fighter.blocking ? 4.3 : idleFor > .55 ? 17 : 8;
    fighter.stamina = clamp(fighter.stamina + regen * dt, 0, 100 - fighter.fatigue * .16);
    // Holding the guard continuously spends reserves; lowering it restores them.
    fighter.guard = clamp(fighter.guard + (fighter.blocking ? -7 : fighter.guardBroken > 0 ? 7 : 23) * dt, 0, 100);
    if (fighter.blocking && fighter.guard <= 0) breakGuard(state, fighter);
    const command = commands[fighter.id];
    if (command.slip) trySlip(state, fighter);
    if (fighter.queuedAttack) {
      if (state.time > fighter.queuedAttack.expires || fighter.stun > 0 || fighter.slip > 0) fighter.queuedAttack = null;
      else if (!fighter.attack) {
        const type = fighter.queuedAttack.type;
        fighter.queuedAttack = null;
        tryPunch(state, fighter, type);
      }
    }
    for (const type of ['jab', 'cross', 'hook', 'body']) {
      if (command[type]) { tryPunch(state, fighter, type); break; }
    }
  }
  for (const fighter of state.fighters) {
    const target = state.fighters[1 - fighter.id];
    const facing = Math.atan2(target.y - fighter.y, target.x - fighter.x);
    const turn = clamp(angleDifference(facing, fighter.angle), -(fighter.attack ? 3.6 : 12) * dt, (fighter.attack ? 3.6 : 12) * dt);
    fighter.angle += turn;
    const command = commands[fighter.id];
    const speed = 181 * (fighter.blocking ? .56 : 1) * (fighter.attack ? .46 : 1) * (fighter.stun > 0 ? .28 : 1) * (fighter.slip > 0 ? 1.25 : 1);
    fighter.vx = command.x * speed; fighter.vy = command.y * speed;
    fighter.x = clamp(fighter.x + fighter.vx * dt, RING.left + FIGHTER_RADIUS, RING.right - FIGHTER_RADIUS);
    fighter.y = clamp(fighter.y + fighter.vy * dt, RING.top + FIGHTER_RADIUS, RING.bottom - FIGHTER_RADIUS);
    fighter.walk += Math.hypot(fighter.vx, fighter.vy) * dt / 22;
  }
  separateFighters(state);
  for (const fighter of state.fighters) {
    if (state.phase !== 'fight') break;
    if (!fighter.attack) continue;
    const attack = fighter.attack;
    attack.time += dt;
    if (!attack.hit && attack.time + 1e-9 >= attack.windup) {
      attack.hit = true;
      resolvePunch(state, fighter, state.fighters[1 - fighter.id], attack);
    }
    if (fighter.attack && attack.time >= attack.duration) fighter.attack = null;
  }
  if (state.phase === 'fight' && state.mode !== 'training') {
    state.clock = Math.max(0, state.clock - dt);
    if (state.clock <= 1e-8) endRound(state);
  }
}

function separateFighters(state) {
  const [a, b] = state.fighters;
  const dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy);
  if (distance >= 55) return;
  const depth = 55 - distance;
  const nx = distance > .0001 ? dx / distance : 1;
  const ny = distance > .0001 ? dy / distance : 0;
  const available = (fighter, x, y) => Math.min(
    x > 1e-9 ? (RING.right - FIGHTER_RADIUS - fighter.x) / x : x < -1e-9 ? (RING.left + FIGHTER_RADIUS - fighter.x) / x : Infinity,
    y > 1e-9 ? (RING.bottom - FIGHTER_RADIUS - fighter.y) / y : y < -1e-9 ? (RING.top + FIGHTER_RADIUS - fighter.y) / y : Infinity,
  );
  const roomA = Math.max(0, available(a, -nx, -ny));
  const roomB = Math.max(0, available(b, nx, ny));
  let moveA = Math.min(depth / 2, roomA);
  const moveB = Math.min(depth - moveA, roomB);
  moveA = Math.min(depth - moveB, roomA);
  a.x -= nx * moveA; a.y -= ny * moveA;
  b.x += nx * moveB; b.y += ny * moveB;
}

function trySlip(state, fighter) {
  if (fighter.attack || fighter.stun > 0 || fighter.slipCooldown > 0 || fighter.stamina < 16) return false;
  fighter.stamina -= 14;
  fighter.slip = .34;
  fighter.slipTime = 0;
  fighter.slipCooldown = .91;
  fighter.blocking = false;
  fighter.lastSlip = state.time;
  emit(state, 'slip', { fighter: fighter.id, successful: false, x: fighter.x, y: fighter.y });
  return true;
}

function tryPunch(state, fighter, type) {
  const punch = PUNCHES[type];
  if (!punch || fighter.stun > 0 || fighter.slip > 0 || fighter.down || fighter.stamina < punch.stamina * .45) return false;
  if (fighter.attack) {
    if (fighter.attack.duration - fighter.attack.time <= .16) fighter.queuedAttack = { type, expires: state.time + .18 };
    return false;
  }
  const power = .48 + .52 * Math.min(1, fighter.stamina / 50);
  const slowdown = 1 + Math.max(0, 30 - fighter.stamina) / 65;
  fighter.stamina = Math.max(0, fighter.stamina - punch.stamina);
  fighter.attack = { type, time: 0, duration: punch.duration * slowdown, windup: punch.windup * slowdown, hit: false, landed: false, hand: punch.hand, power, counter: fighter.counter > 0 };
  fighter.blocking = false;
  fighter.lastAttack = state.time;
  changeStat(fighter, 'thrown');
  emit(state, 'punch', { fighter: fighter.id, punch: type, hand: punch.hand, x: fighter.x, y: fighter.y });
  return true;
}

function breakGuard(state, fighter) {
  fighter.guard = 0; fighter.blocking = false; fighter.guardBroken = 1.10;
  fighter.stun = Math.max(fighter.stun, .23);
  emit(state, 'block', { fighter: fighter.id, defender: fighter.id, broken: true, x: fighter.x, y: fighter.y });
}

function resolvePunch(state, attacker, defender, attack) {
  if (attacker.down || defender.down) return;
  const punch = PUNCHES[attack.type];
  const dx = defender.x - attacker.x, dy = defender.y - attacker.y;
  const distance = Math.hypot(dx, dy), direction = Math.atan2(dy, dx);
  const miss = distance > punch.range * attacker.reach ? 'range' : Math.abs(angleDifference(direction, attacker.angle)) > punch.arc ? 'facing' : null;
  if (miss) {
    emit(state, 'miss', { fighter: attacker.id, attacker: attacker.id, punch: attack.type, reason: miss, x: attacker.x, y: attacker.y });
    return;
  }
  // The useful slip window is short; body punches track underneath a head slip.
  if (!punch.body && defender.slip > 0 && defender.slipTime >= .025 && defender.slipTime <= .24) {
    defender.counter = .72;
    changeStat(defender, 'slipped');
    emit(state, 'slip', { fighter: defender.id, attacker: attacker.id, successful: true, x: defender.x, y: defender.y });
    return;
  }
  const frontal = Math.abs(angleDifference(Math.atan2(-dy, -dx), defender.angle)) < 1.3;
  const blocked = defender.blocking && frontal && !punch.body && defender.guard > 0;
  const counter = attack.counter || (defender.attack && defender.attack.hit && defender.attack.time > defender.attack.windup + .04);
  let damage = punch.damage * attacker.power * attack.power * (counter ? 1.23 : 1);
  if (blocked) {
    defender.guard = Math.max(0, defender.guard - punch.guardDamage * attack.power);
    defender.stamina = Math.max(0, defender.stamina - punch.guardDamage * .25);
    damage *= .12;
    defender.blockFlash = .16;
    changeStat(attacker, 'blocked'); changeStat(defender, 'blocks');
    emit(state, 'block', { fighter: defender.id, attacker: attacker.id, defender: defender.id, punch: attack.type, damage, broken: defender.guard <= 0, x: defender.x, y: defender.y });
    if (defender.guard <= 0) breakGuard(state, defender);
  } else {
    if (punch.body) {
      const drained = Math.min(defender.stamina, 17 * attack.power);
      defender.stamina -= drained;
      changeStat(attacker, 'body');
    }
    defender.stun = Math.max(defender.stun, punch.body ? .075 : attack.type === 'jab' ? .08 : .16);
    defender.hitFlash = .20; defender.hurt = .24;
    changeStat(attacker, 'clean');
    if (counter) { changeStat(attacker, 'counters'); attacker.counter = 0; }
    changeStat(attacker, 'landed');
  }
  attack.landed = true;
  defender.hp = Math.max(0, defender.hp - damage);
  defender.fatigue = clamp(defender.fatigue + damage * .14, 0, 100);
  defender.lastHit = state.time;
  changeStat(attacker, 'damage', damage);
  const knockback = punch.push * (blocked ? .3 : 1);
  defender.x = clamp(defender.x + Math.cos(direction) * knockback, RING.left + FIGHTER_RADIUS, RING.right - FIGHTER_RADIUS);
  defender.y = clamp(defender.y + Math.sin(direction) * knockback, RING.top + FIGHTER_RADIUS, RING.bottom - FIGHTER_RADIUS);
  emit(state, 'hit', { fighter: attacker.id, attacker: attacker.id, defender: defender.id, punch: attack.type, damage, blocked, body: !!punch.body, counter: counter && !blocked, x: defender.x, y: defender.y });
  if (defender.hp <= 0) knockDown(state, defender, attacker);
}

function knockDown(state, fighter, attacker) {
  fighter.down = true; fighter.attack = null; fighter.queuedAttack = null; fighter.blocking = false;
  fighter.knockdowns += 1; fighter.roundKnockdowns += 1;
  changeStat(attacker, 'knockdowns');
  state.fighters[1 - fighter.id].attack = null;
  state.fighters[1 - fighter.id].queuedAttack = null;
  state.phase = 'knockdown';
  const recoverySeconds = 2.7 + fighter.knockdowns * .72 + fighter.fatigue * .035;
  state.knockdown = { fighter: fighter.id, attacker: attacker.id, elapsed: 0, count: 0, progress: 0, recovered: false, recoverySeconds, automaticDelay: .65 + random(state) * .3 };
  state._ai.combo = [];
  emit(state, 'knockdown', { fighter: fighter.id, attacker: attacker.id, round: state.round, knockdowns: fighter.knockdowns, x: fighter.x, y: fighter.y });
  if (state.mode !== 'training' && fighter.roundKnockdowns >= 3) finish(state, attacker.id, 'TKO', 'Three knockdowns in one round');
}

function stepKnockdown(state, recovery, dt) {
  const knockdown = state.knockdown;
  if (!knockdown) return;
  const fighter = state.fighters[knockdown.fighter];
  knockdown.elapsed += dt;
  knockdown.count = Math.min(10, Math.floor(knockdown.elapsed));
  const aiFighter = fighter.id === 1 && state.mode !== 'versus';
  if (state.mode === 'training') {
    knockdown.progress = Math.min(1, knockdown.elapsed / 2.2);
  } else if (aiFighter) {
    // Both corners use identical required hold time; the AI begins after a short reaction.
    knockdown.progress = clamp((knockdown.elapsed - knockdown.automaticDelay) / knockdown.recoverySeconds, 0, 1);
  } else if (recovery[fighter.id] && knockdown.elapsed > .45) {
    knockdown.progress = Math.min(1, knockdown.progress + dt / knockdown.recoverySeconds);
  }
  if (knockdown.progress >= 1 && knockdown.elapsed >= 2.2) {
    knockdown.recovered = true;
    fighter.hp = state.mode === 'training' ? 100 : Math.max(32, 65 - fighter.knockdowns * 7 - fighter.fatigue * .13);
    fighter.stamina = state.mode === 'training' ? 100 : Math.max(42, 78 - fighter.knockdowns * 7);
    fighter.guard = 85;
    if (state.mode === 'training') { fighter.fatigue = 0; fighter.roundKnockdowns = 0; }
    resetPositions(state);
    state.phase = 'fight';
    state._ai.nextPunch = state.time + .8;
    state._ai.until = state.time + .2;
    emit(state, 'bell', { start: true, resume: true, round: state.round });
    state.knockdown = null;
  } else if (knockdown.elapsed >= 10) finish(state, 1 - fighter.id, 'KO', 'Unable to beat the ten count');
}

/** Public score helper keeps the arcade card transparent and independently testable. */
export function scoreRound(fighters, round = 1) {
  const merit = fighters.map(f => f.roundStats.clean + f.roundStats.damage * .08 + f.roundStats.counters * .6);
  const score = Math.abs(merit[0] - merit[1]) < 1.25 ? [10, 10] : merit[0] > merit[1] ? [10, 9] : [9, 10];
  score[0] = Math.max(6, score[0] - fighters[0].roundKnockdowns);
  score[1] = Math.max(6, score[1] - fighters[1].roundKnockdowns);
  const winner = score[0] === score[1] ? null : score[0] > score[1] ? 0 : 1;
  return { round, scores: score, winner, stats: fighters.map(f => ({ ...f.roundStats })), knockdowns: fighters.map(f => f.roundKnockdowns) };
}

function endRound(state) {
  const card = scoreRound(state.fighters, state.round);
  state.roundScores.push(card);
  for (const fighter of state.fighters) { fighter.attack = null; fighter.queuedAttack = null; fighter.blocking = false; fighter.slip = 0; }
  emit(state, 'bell', { round: state.round, start: false });
  emit(state, 'round', { round: state.round, scores: card.scores, winner: card.winner });
  if (state.round >= state.rounds) {
    const totals = state.roundScores.reduce((sum, item) => [sum[0] + item.scores[0], sum[1] + item.scores[1]], [0, 0]);
    finish(state, totals[0] === totals[1] ? null : totals[0] > totals[1] ? 0 : 1, totals[0] === totals[1] ? 'Draw' : 'Decision', 'Clean punches, effective damage, and counters decide each round');
  } else state.phase = 'break';
}

function finish(state, winner, method, reason) {
  const scores = state.roundScores.reduce((sum, item) => [sum[0] + item.scores[0], sum[1] + item.scores[1]], [0, 0]);
  state.phase = 'finished';
  state.result = { winner, method, reason, scores, round: state.round, time: state.time };
  for (const fighter of state.fighters) { fighter.attack = null; fighter.queuedAttack = null; fighter.blocking = false; }
  emit(state, 'finish', { ...state.result });
}

export function drainEvents(state) {
  if (!state?.events) return [];
  return state.events.splice(0);
}

export function serializeSummary(state) {
  return {
    mode: state.mode, opponent: state.opponent, difficulty: state.difficulty,
    round: state.round, rounds: state.rounds, duration: Math.round(state.time * 10) / 10,
    result: state.result ? { ...state.result, scores: [...state.result.scores] } : null,
    fighters: state.fighters.map(f => ({ id: f.id, name: f.name, knockdowns: f.knockdowns, stats: { ...f.stats, damage: Math.round(f.stats.damage * 10) / 10 } })),
    roundScores: state.roundScores.map(card => ({ ...card, scores: [...card.scores], knockdowns: [...card.knockdowns], stats: card.stats.map(s => ({ ...s })) })),
  };
}
