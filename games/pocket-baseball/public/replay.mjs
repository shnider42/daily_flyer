/* Local, presentation-only highlights. No simulation snapshots, commands, or events. */
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const meaningful = new Set(['hit', 'homeRun', 'catch', 'groundout', 'fieldersChoice', 'doublePlay', 'sacrificeFly', 'sacrificeBunt', 'error', 'groundRuleDouble', 'stolenBase', 'caughtStealing', 'pickoff', 'pickoffSafe']);
export const REPLAY_CAMERAS = Object.freeze(['broadcast', 'ball', 'field']);

function pick(source, keys) {
  if (!source) return null;
  const out = {};
  for (const key of keys) {
    const value = source[key];
    if (value === null || ['number', 'string', 'boolean'].includes(typeof value)) out[key] = value;
  }
  return out;
}
const point = source => pick(source, ['x', 'y', 'z']);
const copyList = value => Array.isArray(value) ? value.map(item => Array.isArray(item) ? [...item] : item) : [];
const actorKeys = ['id', 'playerId', 'clubId', 'side', 'number', 'name', 'position', 'role', 'bats', 'hand', 'throws', 'delivery'];
const motionKeys = ['x', 'y', 'z', 'prevX', 'prevY', 'prevZ', 'speed', 'base', 'fromBase', 'targetBase', 'pathPosition', 'leadDistance', 'lead', 'safe', 'out', 'scored', 'stealing', 'stealQueued', 'tagRequired', 'tagQueued', 'sliding', 'hasBall', 'action', 'actionStartedAt', 'actionUntil'];
const appearanceKeys = ['skin', 'hair', 'hairStyle', 'facialHair', 'headShape', 'build', 'height', 'face', 'faceWidth', 'jaw', 'nose', 'brow', 'eyes', 'accessory', 'glasses', 'cap', 'capTrim', 'helmet', 'sleeves', 'socks', 'shoes', 'shirt', 'jersey', 'trim', 'pants', 'accent', 'scale', 'body', 'bodyType', 'freckles', 'hairBuns', 'pompadour', 'rainbow', 'ponytail', 'wheelchair', 'noCap', 'wordmark', 'uniformStyle', 'pinstripe', 'eyeBlack', 'highSocks', 'sockColor', 'sleeveSide', 'sleeveColor', 'wristband', 'battingStance'];

function actorIdentity(actor, cache) {
  if (!actor) return null;
  const key = `${actor.playerId || actor.id || actor.name}:${actor.number}:${actor.hand || actor.bats || ''}:${actor.position || actor.role || ''}`;
  let identity = cache.get(key);
  if (!identity) {
    identity = Object.freeze({ ...pick(actor, actorKeys), appearance: actor.appearance ? Object.freeze(pick(actor.appearance, appearanceKeys)) : undefined });
    cache.set(key, identity);
  }
  return identity;
}

function captureActor(actor, cache) {
  return actor ? { ...actorIdentity(actor, cache), ...pick(actor, motionKeys), target: point(actor.target) } : null;
}

function captureContext(state) {
  const options = Object.freeze(pick(state.options, ['mode', 'park', 'team', 'opponentTeam', 'pitcher', 'opponentPitcher', 'localSide', 'innings', 'guidance', 'scenario']));
  const lineupChanges = (state.lineupChanges || [{}, {}]).map(side => Object.freeze({ ...side }));
  const pitching = (state.pitching || []).map(side => Object.freeze({ activeId: side.activeId }));
  return Object.freeze({ options, lineupChanges: Object.freeze(lineupChanges), pitching: Object.freeze(pitching), brawl: null });
}

/** Only fields that the two pictures need are recorded. Context/identity is shared per play. */
function capture(state, context, cache) {
  const pitch = state.pitch ? {
    ...pick(state.pitch, ['id', 'type', 'hand', 'delivery', 'windupAt', 'windupDuration', 'releaseAt', 'contactAt', 'elapsed', 'duration', 'mph', 'resolved', 'hitByPitch']),
    start: point(state.pitch.start), target: point(state.pitch.target),
    batter: actorIdentity(state.pitch.batter, cache),
    flutter: Number.isFinite(state.pitch.flutter?.spinRps) ? {spinRps:state.pitch.flutter.spinRps} : undefined,
  } : null;
  const play = state.play ? {
    ...pick(state.play, ['stage', 'kind', 'ballKind', 'hitAt', 'contactAt', 'age', 'fair', 'fielder', 'receiver', 'heldAt', 'throwBase', 'queuedBase', 'catchAt', 'caught', 'catchFielder', 'maxDistance', 'bunt']),
    batter: actorIdentity(state.play.batter, cache),
    throw: state.play.throw ? { ...pick(state.play.throw, ['startedAt', 'elapsed', 'duration', 'kind', 'base']), from: point(state.play.throw.from), to: point(state.play.throw.to) } : null,
  } : null;
  const homeRun = state.homeRun ? {
    ...pick(state.homeRun, ['id', 'pitchId', 'startedAt', 'active', 'settledAt', 'landedAt', 'maxDistance', 'distance', 'carryDistance', 'impactCount', 'restingOn', 'battingSide', 'runs', 'celebrationAllowed', 'celebrationStyle', 'celebrationDuration']),
    crossing: point(state.homeRun.crossing), batter: actorIdentity(state.homeRun.batter, cache),
    lastImpact: state.homeRun.lastImpact ? { ...pick(state.homeRun.lastImpact, ['id', 'label', 'x', 'y', 'z', 'time']), normal: point(state.homeRun.lastImpact.normal) } : null,
  } : null;
  return {
    ...context,
    ...pick(state, ['time', 'tick', 'phase', 'phaseTime', 'phaseStartedAt', 'inning', 'half', 'outs', 'balls', 'strikes', 'battingSide', 'pending']),
    score: copyList(state.score), hits: copyList(state.hits), errors: copyList(state.errors), lineScore: copyList(state.lineScore), batterIndex: copyList(state.batterIndex),
    ball: pick(state.ball, ['x', 'y', 'z', 'prevX', 'prevY', 'prevZ', 'vx', 'vy', 'vz', 'visible', 'bounced', 'groundBounced', 'wallBounced', 'wallImpactY']),
    fielders: (state.fielders || []).map(actor => captureActor(actor, cache)),
    runners: (state.runners || []).map(actor => captureActor(actor, cache)),
    bases: (state.bases || [null, null, null]).map(actor => captureActor(actor, cache)),
    pitch, play, homeRun,
    swing: state.swing ? { ...pick(state.swing, ['time', 'power', 'bunt']), aim: point(state.swing.aim) } : null,
    result: pick(state.result, ['title', 'detail', 'kind', 'bases', 'runs', 'distance', 'outsOnPlay', 'winner']),
    lastContact: pick(state.lastContact, ['timing', 'timingLabel', 'quality', 'exitVelocity', 'launchAngle', 'distance', 'foul', 'bunt']),
  };
}

function playKey(state) {
  const running = ['pickoff', 'steal'].includes(state.play?.kind) ? `:${state.play.kind}:${state.play.hitAt}` : '';
  return `${state.inning}:${state.half}:${state.pitch?.id ?? 'no-pitch'}${running}`;
}

export function replayResultKey(state) {
  return state?.phase === 'result' && state.result ? `${playKey(state)}:${state.phaseStartedAt}:${state.result.kind}` : null;
}

export function homeRunPresentationActive(state, skippedId = null) {
  const hr = state?.homeRun;
  if (!hr || state.phase !== 'result' || hr.id === skippedId) return false;
  if (hr.active) return true;
  return hr.celebrationAllowed === true && Number.isFinite(hr.settledAt) && state.time < hr.settledAt + finite(hr.celebrationDuration, 3);
}

export class ReplayRecorder {
  constructor({ hz = 20, seconds = 20 } = {}) {
    this.hz = clamp(finite(hz, 20), 5, 30);
    this.maxFrames = Math.ceil(clamp(finite(seconds, 20), 3, 24) * this.hz) + 2;
    this.reset();
  }
  reset() {
    this.frames = []; this.clip = null; this.key = null; this.resultKey = null;
    this.lastTime = -Infinity; this.context = null; this.identities = new Map(); this.lastPhase = null;
  }
  observe(state) {
    if (!state || !Number.isFinite(state.time)) return null;
    if (state.time < this.lastTime - .25) this.reset();
    const key = playKey(state), resultKey = replayResultKey(state);
    if (key !== this.key || state.phase === 'ready' && this.lastPhase !== 'ready') {
      this.frames = []; this.clip = null; this.resultKey = null; this.identities.clear();
      this.key = key; this.context = captureContext(state); this.lastTime = -Infinity;
    }
    // A fresh network packet can replace a short extrapolated segment. Trim that
    // segment before sampling again so seeking always searches ordered frames.
    if (state.time < this.lastTime - 1e-6 && !this.resultKey) {
      const firstFuture = this.frames.findIndex(frame => frame.time > state.time + 1e-6);
      if (firstFuture >= 0) this.frames.splice(firstFuture);
      this.lastTime = this.frames.at(-1)?.time ?? -Infinity;
    }
    const phaseChanged = this.lastPhase !== state.phase;
    this.lastPhase = state.phase;
    if (!['windup', 'pitch', 'live', 'result'].includes(state.phase)) return this.clip;
    if (this.resultKey === resultKey && resultKey) return this.clip;
    if (state.phase === 'result' && !meaningful.has(state.result?.kind)) return null;
    if (state.time - this.lastTime >= 1 / this.hz - 1e-6 || phaseChanged) {
      this.frames.push(capture(state, this.context || captureContext(state), this.identities));
      if (this.frames.length > this.maxFrames) this.frames.splice(0, this.frames.length - this.maxFrames);
      this.lastTime = state.time;
    }
    if (resultKey && !homeRunPresentationActive(state)) this.finish(state);
    return this.clip;
  }
  finish(state) {
    const key = replayResultKey(state);
    if (!key || !meaningful.has(state.result?.kind) || this.frames.length < 2) return null;
    if (this.frames.at(-1).time < state.time) this.frames.push(capture(state, this.context, this.identities));
    if (this.frames.length > this.maxFrames) this.frames.shift();
    // Include the swing and launch, without making viewers sit through the ready period.
    const actionAt = state.play?.hitAt ?? state.pitch?.releaseAt ?? this.frames[0].time;
    const startAt = Math.max(this.frames[0].time, actionAt - .85);
    let first = this.frames.findIndex(frame => frame.time >= startAt);
    first = Math.max(0, first - 1);
    const frames = this.frames.slice(first), duration = frames.at(-1).time - frames[0].time;
    if (duration < .15) return null;
    this.resultKey = key;
    this.clip = { id: key, kind: state.result.kind, title: state.result.title, homeRunId: state.homeRun?.id ?? null,
      frames, startAt: frames[0].time, endAt: frames.at(-1).time, duration };
    return this.clip;
  }
  availableFor(state) { return this.clip && this.clip.id === replayResultKey(state) ? this.clip : null; }
}

function mixPoint(from, to, alpha, { motion = false } = {}) {
  if (!from) return null;
  const result = { ...from };
  if (!to) return result;
  for (const key of ['x', 'y', 'z', 'pathPosition', 'leadDistance']) {
    if (Number.isFinite(from[key]) && Number.isFinite(to[key])) result[key] = from[key] + (to[key] - from[key]) * alpha;
  }
  if (motion) for (const [key, previous] of [['x', 'prevX'], ['y', 'prevY'], ['z', 'prevZ']]) {
    if (Number.isFinite(from[key]) && Number.isFinite(to[key])) {
      // Motion poses consume a simulation-step displacement, not a 20 Hz recording gap.
      result[previous] = result[key] - (to[key] - from[key]) / Math.max(1, motion * 120);
    }
  }
  return result;
}

export function sampleReplay(clip, elapsed = 0) {
  if (!clip?.frames?.length) return null;
  const time = clip.startAt + clamp(finite(elapsed), 0, clip.duration), frames = clip.frames;
  let low = 0, high = frames.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (frames[middle].time <= time) low = middle; else high = middle - 1;
  }
  const a = frames[low], b = frames[Math.min(low + 1, frames.length - 1)], span = b.time - a.time;
  const alpha = span > 0 ? clamp((time - a.time) / span, 0, 1) : 0;
  const actors = key => a[key].map(actor => mixPoint(actor, b[key].find(next => next.id === actor.id && next.playerId === actor.playerId), alpha, { motion: span }));
  const display = { ...a, time, phaseTime: a.phaseTime + (time - a.time), ball: mixPoint(a.ball, b.ball, alpha), fielders: actors('fielders'), runners: actors('runners') };
  display.ball.prevX = display.ball.x; display.ball.prevY = display.ball.y; display.ball.prevZ = display.ball.z;
  if (a.pitch) display.pitch = { ...a.pitch, elapsed: a.pitch.elapsed + (time - a.time) };
  if (a.play?.throw) display.play = { ...a.play, throw: { ...a.play.throw, elapsed: finite(a.play.throw.elapsed) + (time - a.time) } };
  return display;
}

export class ReplayController {
  constructor() { this.revision = 0; this.stop(); }
  start(clip, { automatic = false, camera = 'broadcast' } = {}) {
    if (!clip?.frames?.length || clip.duration <= 0) return false;
    this.clip = clip; this.active = true; this.playing = true; this.automatic = automatic;
    this.elapsed = 0; this.realElapsed = 0; this.camera = REPLAY_CAMERAS.includes(camera) ? camera : 'broadcast';
    this.speed = automatic ? Math.max(1, clip.duration / 7.5) : 1; this.revision++;
    return true;
  }
  stop() { this.active = false; this.playing = false; this.clip = null; this.elapsed = 0; this.realElapsed = 0; this.automatic = false; this.speed = 1; this.camera = 'broadcast'; }
  currentFor(state) { return this.active && this.clip.id === replayResultKey(state); }
  update(dt, { paused = false, wallDt = dt } = {}) {
    if (!this.active || paused || !this.playing) return false;
    const step = clamp(finite(dt), 0, .25);
    this.realElapsed += Math.max(0, finite(wallDt));
    this.elapsed = Math.min(this.clip.duration, this.elapsed + step * this.speed);
    if (this.automatic && (this.realElapsed >= 8 || this.elapsed >= this.clip.duration)) { this.stop(); return true; }
    if (this.elapsed >= this.clip.duration) this.playing = false;
    return false;
  }
  manual() { if (this.automatic && ![.5, 1, 2].includes(this.speed)) this.speed = 1; this.automatic = false; }
  toggle() { if (!this.active) return; this.manual(); if (this.elapsed >= this.clip.duration) this.seek(0); this.playing = !this.playing; }
  seek(elapsed) { if (!this.active) return; this.manual(); this.elapsed = clamp(finite(elapsed), 0, this.clip.duration); this.revision++; }
  setCamera(camera) { if (!this.active || !REPLAY_CAMERAS.includes(camera)) return; this.camera = camera; this.revision++; }
  setSpeed(speed) { if (!this.active || ![.5, 1, 2].includes(speed)) return; this.speed = speed; this.automatic = false; }
  sample() { return this.active ? sampleReplay(this.clip, this.elapsed) : null; }
  get options() { return this.active ? { active: true, camera: this.camera, time: this.elapsed, progress: this.elapsed / this.clip.duration, revision: this.revision, playing: this.playing } : null; }
}
