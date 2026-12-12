import { BASES, STEP } from './engine.mjs?v=0.13.0';

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const smooth = n => { const t = clamp(n, 0, 1); return t * t * (3 - 2 * t); };
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;

// An out ends eligibility immediately. Its actor has a separate, deterministic
// exit, sampled from the recorded time so seeking never mutates a live runner.
export function presentationRunner(state, runner) {
  if (!runner || runner.scored) return null;
  if (!runner.out) return runner;
  if (!Number.isFinite(runner.outAt) || !['live', 'result'].includes(state?.phase)) return null;
  const age = finite(state.time) - runner.outAt;
  if (age < 0) return null;
  const x = finite(runner.outX, finite(runner.x)), z = finite(runner.outZ, finite(runner.z));
  const bag = BASES[runner.outBase ?? runner.targetBase] || BASES[1];
  let dx = finite(runner.outFacingX, bag.x - x), dz = finite(runner.outFacingZ, bag.z - z);
  const length = Math.hypot(dx, dz);
  if (length > 1e-5) { dx /= length; dz /= length; }
  else { const from = BASES[Math.max(0, (runner.outBase ?? runner.targetBase ?? 1) - 1)]; dx = (bag.x - from.x) / 27.44; dz = (bag.z - from.z) / 27.44; }
  const sliding = !!runner.outSliding;
  const settle = sliding ? .30 : .48, startX = x + dx * settle, startZ = z + dz * settle;
  // Choose the nearer dugout: this is a walk-off path, never a new baserun.
  const exitX = (x < 0 ? -1 : 1) * 28, exitZ = 12;
  const distance = Math.hypot(exitX - startX, exitZ - startZ), beginExit = sliding ? 1.12 : .82;
  const duration = beginExit + distance / 4.1 + .22;
  if (age >= duration) return null;
  const position = at => {
    const coast = smooth(at / .42), run = clamp((at - beginExit) * 4.1 / Math.max(.01, distance), 0, 1);
    return { x: x + dx * settle * coast + (exitX - startX) * run,
      z: z + dz * settle * coast + (exitZ - startZ) * run };
  };
  const now = position(age), previous = position(Math.max(0, age - STEP)), exiting = age > beginExit;
  return { ...runner, ...now, prevX: previous.x, prevZ: previous.z,
    retired: true, retiredAge: age, retiredSlide: sliding ? 1 - smooth((age - .38) / .64) : 0,
    sliding: false, moving: exiting, displayFacing: exiting ? Math.atan2(startX - exitX, exitZ - startZ) : Math.atan2(-dx, dz),
    presentationOpacity: 1 - smooth((age - duration + .35) / .35) };
}

/** A fixed camera at the reviewed bag, available only while replay is open. */
export function tagReplayShot(state, portrait = false, options = {}) {
  if (!state || options.menu || !options.replay?.active || options.replay.camera !== 'tag') return null;
  const call = state.closePlay, bag = BASES[call?.base];
  const point = call?.point || bag;
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) return null;
  const x = -(bag?.x ?? point.x), z = bag?.z ?? point.z, side = (call?.base === 3 ? -1 : 1);
  // A little height shows both the glove and the foot without hiding the bag
  // behind a receiver. Keep the camera side fixed when the runner reverses.
  return { key: `replay:tag:${call.id ?? call.base}`, eye: { x: x + side * (portrait ? 6.1 : 5.4), y: 4.1, z: z - (portrait ? 8.3 : 7.3) },
    look: { x, y: .65, z }, fov: portrait ? 55 : 46 };
}

// Possession survives settlement and a carry; the last thrower is not a holder.
export function possessionFielder(state) {
  const fielders = state?.fielders || [];
  return fielders.find(f => f.hasBall) ||
    (state?.play?.stage === 'held' ? fielders.find(f => f.id === state.play.fielder) : null) || null;
}

/** At most one throw, one call and four bag flashes: bounded phone overlays. */
export function fieldCues(state, options = {}) {
  if (!state || options.menu || state.homeRun || state.brawl || !state.play || !['live', 'result'].includes(state.phase)) return null;
  const play = state.play, time = finite(state.time), replay = !!options.replay?.active;
  const holder = possessionFielder(state);
  const throwing = play.stage === 'throw' && play.throw && play.throw.kind !== 'carry';
  const destination = state.phase !== 'live' ? null : play.stage === 'throw' ? play.throw?.base :
    play.stage === 'held' && Number.isFinite(play.transferUntil) && play.transferUntil >= time ? play.throwBase : play.queuedBase;
  const target = BASES[destination] || null;
  const route = throwing && play.throw.from && play.throw.to ? { from: play.throw.from, to: play.throw.to } : null;
  const arrivals = [];
  for (const runner of state.runners || []) for (let base = 1; base <= 4; base++) {
    const at = runner.touchedAt?.[base];
    if (!Number.isFinite(at) || at <= finite(play.hitAt, -1) + .02 || at > time || time - at > .6 || (runner.out && runner.outAt < at)) continue;
    if (!arrivals.some(a => a.base === base)) arrivals.push({ base, point: BASES[base], age: time - at });
  }
  const close = state.closePlay, lastOut = play.outs?.at(-1);
  let call = close && Number.isFinite(close.at) ? close : null;
  if (lastOut && (!call || lastOut.time > call.at + .01)) {
    const runner = (state.runners || []).find(r => r.id === lastOut.runnerId);
    if (runner) call = { id: `out:${lastOut.runnerId}:${lastOut.time}`, at: lastOut.time, base: lastOut.base, type: lastOut.type,
      call: 'out', point: { x: finite(runner.outX, runner.x), z: finite(runner.outZ, runner.z) } };
  }
  const age = call ? time - call.at : -1;
  const outcome = age >= 0 && age < (replay ? 2.1 : 1.65) ? { ...call, age, opacity: 1 - smooth((age - 1.1) / (replay ? 1 : .55)) } : null;
  return { holder, target, destination, route, arrivals, outcome, guidance: options.guidance !== 'expert' };
}
