/** Short, deterministic pre-pitch presentation for longer exhibitions.
 * These deadlines use simulation time, so pausing also pauses the routine.
 * No cadence choice reads or consumes the game's outcome RNG.
 */
import { resolveBattingRoutine } from './player-styles.mjs?v=0.15.0';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const hash = value => {
  let result = 2166136261;
  for (const letter of value) result = Math.imul(result ^ letter.charCodeAt(0), 16777619) >>> 0;
  return result;
};
export function usesLongCadence(options = {}) {
  return options.mode !== 'practice' && [6, 9].includes(options.innings);
}

export function createPitchCadence(state, batter = {}, { newBatter = false, timeout = false, previousKind = null } = {}) {
  if (!usesLongCadence(state.options)) return null;
  const routine = resolveBattingRoutine(batter);
  const variation = hash(`${state.options.seed}/${batter.id}/${state.inning}/${state.half}/${state.nextPitchId}/${state.balls}/${state.strikes}`);
  // A foul or two-strike count can prompt an occasional reset. Ordinary
  // pitches stay compact; the full signature belongs mainly to a new at-bat.
  const stepOut = !newBatter && (variation % 9 === 0 || (previousKind === 'foul' || state.strikes === 2) && variation % 5 === 0);
  const kind = timeout ? 'timeout' : newBatter ? 'walkup' : stepOut ? 'stepOut' : 'reset';
  const startedAt = state.time;
  const resetDuration = timeout ? .40 : newBatter ? .85 : .65 + variation % 4 * .08;
  const routineDuration = timeout ? 2.75 : newBatter
    ? clamp(Number.isFinite(routine.duration) ? routine.duration : 1.9, 1.65, 2.6) + (variation >>> 3) % 3 * .08
    : stepOut ? 1.95 + (variation >>> 3) % 4 * .10 : .78 + (variation >>> 3) % 4 * .08;
  const setDuration = timeout ? .80 : .70 + (variation >>> 5) % 3 * .08;
  const routineAt = startedAt + resetDuration, routineUntil = routineAt + routineDuration;
  const readyAt = routineUntil + setDuration;
  return {
    kind, routine: routine.id, routineLabel: routine.label, batterId: batter.id || null,
    pitchId: state.nextPitchId, startedAt, resetUntil: routineAt, routineAt, routineUntil,
    setAt: routineUntil, readyAt, ready: false,
    cpuPitchAt: readyAt + .30 + (variation >>> 8) % 4 * .09 + (state.bases.some(Boolean) ? .70 : 0),
    fullRoutine: newBatter || stepOut || timeout,
  };
}

/** Keep old replay/snapshot data harmless and existing deadlines exact. */
export function restorePitchCadence(state, batter = {}) {
  if (!usesLongCadence(state.options) || state.phase !== 'ready') return null;
  const cadence = state.cadence;
  const times = ['startedAt', 'resetUntil', 'routineAt', 'routineUntil', 'setAt', 'readyAt', 'cpuPitchAt'];
  if (cadence && times.every(key => Number.isFinite(cadence[key])) && cadence.readyAt >= cadence.startedAt && cadence.readyAt - cadence.startedAt <= 10 && cadence.pitchId === state.nextPitchId) {
    return { ...cadence, ready: cadence.ready === undefined ? state.time + 1e-9 >= cadence.readyAt : cadence.ready === true };
  }
  const result = createPitchCadence({ ...state, time: state.phaseStartedAt || 0 }, batter, { newBatter: !state.balls && !state.strikes });
  result.ready = state.time + 1e-9 >= result.readyAt;
  return result;
}

export function cadenceStatus(state = {}) {
  const cadence = state.phase === 'ready' ? state.cadence : null;
  if (!cadence) return { active: false, stage: 'ready', label: '', progress: 1, remaining: 0, stepOut: false };
  const now = Number.isFinite(state.time) ? state.time : cadence.startedAt;
  const ready = cadence.ready === true && now + 1e-9 >= cadence.readyAt;
  const stage = ready ? 'ready' : now < cadence.routineAt ? 'reset' : now < cadence.setAt ? 'routine' : 'set';
  const start = stage === 'reset' ? cadence.startedAt : stage === 'routine' ? cadence.routineAt : cadence.setAt;
  const end = stage === 'reset' ? cadence.resetUntil : stage === 'routine' ? cadence.routineUntil : cadence.readyAt;
  const stepOut = cadence.kind === 'stepOut' || cadence.kind === 'timeout';
  const label = ready ? 'Ready for the pitch' : stage === 'set' ? 'Pitcher coming set'
    : cadence.kind === 'timeout' ? 'Time granted · batter resetting'
      : stage === 'reset' ? cadence.kind === 'walkup' ? 'Next batter to the box' : 'Ball back to the mound'
        : stepOut ? 'Batter steps out and resets' : cadence.kind === 'walkup' ? 'Batter settling in' : 'Batter getting set';
  return { active: !ready, stage, label, progress: ready ? 1 : clamp((now - start) / Math.max(.001, end - start), 0, 1), remaining: Math.max(0, cadence.readyAt - now), stepOut };
}
