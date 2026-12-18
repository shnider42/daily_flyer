import { getLineup, getRoster } from './rosters.mjs?v=0.16.0';
import { canCelebrateHomeRun } from './home-run.mjs?v=0.16.0';

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const point = (x, y, z) => ({ x, y, z });

// A new matchup can have identical numbers. Team identity must invalidate both
// the board texture and the compatibility renderer's cached stadium picture.
export function scoreboardRevision(state) {
  return state ? `${getRoster(0,state).id}/${getRoster(1,state).id}/${state.batterIndex}/${state.battingSide}/${state.play?.batter?.id||state.pitch?.batter?.id||""}/${state.score}/${state.hits}/${state.lineScore}/${state.inning}/${state.half}/${state.balls}/${state.strikes}/${state.outs}` : 'menu';
}

// Presentation actors are detached from runners. Scoring and base occupancy
// have already been decided, and neither celebration nor replay can change them.
export function presentationCelebration(state, options = {}) {
  const hr = state?.homeRun;
  if (options.homeRunPresentation === false || state?.phase !== 'result' || !hr || hr.active ||
      !hr.celebrationAllowed || !canCelebrateHomeRun(state.options) || !Number.isFinite(hr.settledAt)) return null;
  const age = state.time - hr.settledAt, duration = hr.celebrationDuration || 3;
  if (age < 0 || age >= duration) return null;
  const style = ['salute', 'point', 'teammates'].includes(hr.celebrationStyle) ? hr.celebrationStyle : 'salute';
  const batter = hr.batter || {}, identity = batter.playerId || batter.id;
  const teammates = getLineup(state, hr.battingSide ?? state.battingSide)
    .filter(person => (person.playerId || person.id) !== identity).slice(0, 2);
  const actors = [batter, ...teammates].map((person, index) => ({
    ...person, playerId: person.playerId || person.id, id: `celebration-${index}`,
    x: index === 0 ? 0 : index === 1 ? -1.4 : 1.4,
    z: index === 0 ? 1.5 : 2.5,
    role: 'runner', moving: false, displayFacing: index === 1 ? -2.2 : index === 2 ? 2.2 : Math.PI,
    celebration: style, celebrationAge: age, celebrationLead: index === 0,
  }));
  return { id: hr.id, style, age, duration, actors };
}

// Shots use reflected render coordinates, like both existing renderers. The
// engine and stored replay frames always keep +x toward first base.
export function broadcastShot(state, portrait = false, options = {}) {
  if (!state || options.menu) return null;
  const celebration = presentationCelebration(state, options);
  if (celebration) {
    const side = celebration.style === 'point' ? 1 : -1;
    return { key: `celebration:${celebration.id}`, eye: point(side * 4.8, 2.9, portrait ? -7.1 : -6.1),
      look: point(0, 1.15, 2.0), fov: portrait ? 53 : 43 };
  }
  const replay = options.replay?.active, camera = options.replay?.camera || 'broadcast';
  const homeRun = options.homeRunPresentation !== false && state.phase === 'result' && state.homeRun?.active;
  if (!replay && !homeRun) return null;
  const ball = state.ball || { x: 0, y: 1, z: 25 }, x = ball.x || 0, y = ball.y || 0, z = ball.z || 0;
  if (camera === 'ball' || (!replay && homeRun)) {
    // Stay on the same side of the flight rather than orbiting or flipping as a
    // bounce changes velocity. A vertical offset keeps rooftops in the picture.
    const radius = Math.hypot(x, z), dx = radius > 8 ? x / radius : 0, dz = radius > 8 ? z / radius : 1;
    const distance = portrait ? 28 : 24;
    return { key: replay ? 'replay:ball' : `flight:${state.homeRun.id}`,
      eye: point(-(x - dx * distance + dz * 11), Math.max(7, y + 10), z - dz * distance - dx * 11),
      look: point(-x, Math.max(.6, y), z), fov: portrait ? 59 : 48 };
  }
  if (camera === 'field') {
    const focusZ = Math.max(12, z * .88), focusX = x * .88;
    return { key: 'replay:field', eye: point(-focusX - (portrait ? 32 : 26), 15 + Math.max(0, y) * .38, focusZ - 19),
      look: point(-focusX, Math.max(1.2, y * .7), focusZ), fov: portrait ? 66 : 52 };
  }
  const fielding = state.phase === 'live' || (state.phase === 'result' && state.play);
  return fielding ? { key: 'replay:broadcast',
    eye: point(-x * .24, 25 + clamp(y * .25, 0, 13), -18 + clamp(z * .18, 0, 20)),
    look: point(-x * .65, Math.max(2, y * .38), Math.max(27, z * .68)), fov: portrait ? 71 : 58 }
    : { key: 'replay:broadcast', eye: point(0, portrait ? 3.5 : 2.9, portrait ? -7.6 : -6.8),
      look: point(0, 1.6, 16), fov: portrait ? 61 : 51 };
}

// One key covers explicit replay discontinuities and natural camera cuts. It
// resets trails too, so a backward seek cannot draw a line across the park.
export function broadcastRevision(state, options, shot) {
  return `${options.replay?.active ? `replay:${options.replay.revision ?? 0}` : 'live'}:${shot?.key || 'standard'}`;
}
