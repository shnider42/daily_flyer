/* Local, presentation-only highlights. No simulation snapshots, commands, or events. */
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const meaningful = new Set(['hit', 'homeRun', 'catch', 'groundout', 'fieldersChoice', 'doublePlay', 'sacrificeFly', 'sacrificeBunt', 'error', 'groundRuleDouble', 'stolenBase', 'caughtStealing', 'pickoff', 'pickoffSafe']);
export const REPLAY_CAMERAS = Object.freeze(['broadcast', 'ball', 'field', 'tag']);
export const REPLAY_SPEEDS = Object.freeze([.25, .5, 1, 2]);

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
const motionKeys = ['x', 'y', 'z', 'prevX', 'prevY', 'prevZ', 'speed', 'base', 'fromBase', 'targetBase', 'pathPosition', 'leadDistance', 'lead', 'safe', 'out', 'scored', 'scoredAt', 'stealing', 'stealQueued', 'tagRequired', 'tagQueued', 'sliding', 'slideStartedAt', 'slideUntil', 'slideQuality', 'slideBase', 'slideTouchAt', 'slideDirection', 'outAt', 'outX', 'outZ', 'outBase', 'outType', 'outSliding', 'outFacingX', 'outFacingZ', 'hasBall', 'action', 'actionStartedAt', 'actionUntil', 'tagRunnerId', 'tagReadyAt'];
const appearanceKeys = ['skin', 'hair', 'hairStyle', 'facialHair', 'headShape', 'build', 'height', 'face', 'faceWidth', 'jaw', 'nose', 'brow', 'eyes', 'accessory', 'glasses', 'cap', 'capTrim', 'helmet', 'sleeves', 'socks', 'shoes', 'shirt', 'jersey', 'trim', 'pants', 'accent', 'scale', 'body', 'bodyType', 'freckles', 'hairBuns', 'pompadour', 'rainbow', 'ponytail', 'wheelchair', 'noCap', 'wordmark', 'uniformStyle', 'pinstripe', 'eyeBlack', 'highSocks', 'sockColor', 'sleeveSide', 'sleeveColor', 'wristband', 'battingStance', 'swingStyle', 'battingRoutine'];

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
  return actor ? { ...actorIdentity(actor, cache), ...pick(actor, motionKeys), target: point(actor.target),
    touchedAt: actor.touchedAt ? Object.freeze(Object.fromEntries([1, 2, 3, 4].filter(base => Number.isFinite(actor.touchedAt[base])).map(base => [base, actor.touchedAt[base]]))) : undefined } : null;
}

function captureClosePlay(play) {
  if (!play) return null;
  const evidence = { ...pick(play, ['id', 'runnerId', 'runnerName', 'fielderId', 'base', 'lane', 'shortBy', 'type', 'call', 'at', 'tagAt', 'touchAt', 'touchRecorded', 'margin', 'reviewable', 'status', 'reviewed', 'challengeSide', 'detail']), point: point(play.point) };
  // The on-field call remains the only advertised verdict before a review.
  if (play.reviewed) evidence.correctCall = play.correctCall;
  return evidence;
}

/** Shared policy for the result card and replay; authority still validates commands. */
export function closePlayReviewState(state, { online = false, localSide = state?.options?.localSide ?? 0 } = {}) {
  const play = state?.phase === 'result' ? state.closePlay : null;
  if (!play) return { show: false, canChallenge: false, title: '', detail: '' };
  const base = ['HOME', '1ST', '2ND', '3RD', 'HOME'][play.base] || 'BASE';
  const reviewed = play.reviewed === true;
  const verdict = reviewed ? play.correctCall || play.call : play.call;
  const challengeSide = play.challengeSide ?? (play.call === 'out' ? state.battingSide : 1 - state.battingSide);
  const canChallenge = !online && play.reviewable === true && !reviewed && challengeSide === localSide;
  const title = reviewed ? `${play.status === 'overturned' ? 'OVERTURNED' : 'CALL CONFIRMED'} · ${String(verdict).toUpperCase()}` :
    `${String(play.call).toUpperCase()} AT ${base} · ${play.type === 'force' ? 'FORCE' : 'TAG'}`;
  let detail = `${play.runnerName || 'Runner'} · ${play.type === 'force' ? 'Force play' : 'Tag play'} at ${base.toLowerCase()}.`;
  if (reviewed) {
    detail = play.detail || (verdict === 'safe' ? 'The runner reached the bag first.' : 'The play was completed before the runner reached the bag.');
    // Retiring a runner often means there was never a subsequent base touch.
    // Only compare measured times. For a stopped runner show the remaining gap.
    if (play.touchRecorded && Number.isFinite(play.margin)) {
      const ms = Math.round(Math.abs(play.margin) * 1000);
      detail += ms ? ` ${ms} ms apart.` : Math.abs(play.margin) < 1e-9 ? ' Simultaneous contact.' : ' Less than 1 ms apart.';
    } else if (play.shortBy > 0) {
      const inches = Math.max(1, Math.round(play.shortBy * 39.37));
      detail = `Tag applied ${inches} ${inches === 1 ? 'inch' : 'inches'} short of the base.`;
    }
  } else if (canChallenge) detail += ' Close call. Replay or challenge before the next pitch.';
  else if (online && play.reviewable && challengeSide === localSide) detail += ' Replay available. Challenges are solo only.';
  else detail += ' Watch the recorded play from the base camera.';
  return { show: true, canChallenge, title, detail, reviewed, verdict, base, type: play.type };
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
    ...pick(state.play, ['stage', 'kind', 'ballKind', 'hitAt', 'contactAt', 'age', 'fair', 'fielder', 'receiver', 'heldAt', 'throwBase', 'queuedBase', 'transferUntil', 'catchAt', 'caught', 'catchFielder', 'maxDistance', 'bunt']),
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
    pitch, play, homeRun, closePlay: captureClosePlay(state.closePlay),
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
    this.lastTime = -Infinity; this.context = null; this.identities = new Map(); this.lastPhase = null; this.lastClosePlayId = null; this.tailUntil = null;
  }
  observe(state) {
    if (!state || !Number.isFinite(state.time)) return null;
    if (state.time < this.lastTime - .25) this.reset();
    const key = playKey(state), resultKey = replayResultKey(state);
    if (key !== this.key || state.phase === 'ready' && this.lastPhase !== 'ready') {
      this.frames = []; this.clip = null; this.resultKey = null; this.identities.clear();
      this.key = key; this.context = captureContext(state); this.lastTime = -Infinity; this.lastClosePlayId = null; this.tailUntil = null;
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
    if (this.clip?.closePlay?.id === state.closePlay?.id && state.closePlay?.reviewed) this.refreshReview(state);
    const extending = this.resultKey === resultKey && resultKey;
    if (extending && (!Number.isFinite(this.tailUntil) || state.time > this.tailUntil + 1 / this.hz)) {
      this.tailUntil = null;
      return this.clip;
    }
    if (state.phase === 'result' && !meaningful.has(state.result?.kind)) return null;
    const closePlayChanged = !!state.closePlay && state.closePlay.id !== this.lastClosePlayId;
    const previous = this.frames.at(-1);
    const contact = state.phase === 'live' && previous && (state.play?.stage !== previous.play?.stage ||
      state.runners?.some((r, i) => r.slideTouchAt !== previous.runners[i]?.slideTouchAt || r.base !== previous.runners[i]?.base));
    const tailDone = extending && state.time >= this.tailUntil - 1e-6;
    let sampled = false;
    if (state.time - this.lastTime >= 1 / this.hz - 1e-6 || phaseChanged || closePlayChanged || contact || tailDone) {
      this.frames.push(capture(state, this.context || captureContext(state), this.identities));
      if (this.frames.length > this.maxFrames) this.frames.splice(0, this.frames.length - this.maxFrames);
      this.lastTime = state.time;
      this.lastClosePlayId = state.closePlay?.id ?? null;
      sampled = true;
    }
    if (resultKey && !homeRunPresentationActive(state) && (!this.clip || sampled)) this.finish(state);
    if (tailDone) this.tailUntil = null;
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
    if (key !== this.resultKey) this.tailUntil = state.closePlay && !state.closePlay.reviewed ? state.time + .7 : null;
    this.resultKey = key;
    const closePlay = captureClosePlay(state.closePlay);
    this.clip = { id: key, kind: state.result.kind, title: state.result.title, homeRunId: state.homeRun?.id ?? null, closePlay,
      eventAt: closePlay ? clamp(finite(closePlay.at, frames.at(-1).time) - frames[0].time, 0, duration) : null,
      frames, startAt: frames[0].time, endAt: frames.at(-1).time, duration };
    return this.clip;
  }
  refreshReview(state) {
    const key = replayResultKey(state);
    if (!key || !this.clip || !state.closePlay?.reviewed || this.clip.closePlay?.id !== state.closePlay.id) return false;
    // A corrected result reuses the original evidence. Never record a replacement
    // route, regenerate a play, or expose rollback state to a renderer.
    this.tailUntil = null;
    if (this.clip.id === key && this.clip.closePlay.reviewed && this.clip.closePlay.status === state.closePlay.status) return true;
    this.clip = { ...this.clip, id: key, kind: state.result.kind, title: state.result.title, closePlay: captureClosePlay(state.closePlay) };
    this.resultKey = key;
    return true;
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
  const display = { ...a, time, phaseTime: a.phaseTime + (time - a.time), ball: mixPoint(a.ball, b.ball, alpha), fielders: actors('fielders'), runners: actors('runners'),
    closePlay: captureClosePlay(clip.closePlay || a.closePlay) };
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
    this.speed = automatic ? Math.max(1, clip.duration / 7.5) : this.camera === 'tag' ? .5 : 1;
    if (this.camera === 'tag' && Number.isFinite(clip.eventAt)) this.elapsed = Math.max(0, clip.eventAt - 1.8);
    this.revision++;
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
  manual() { if (this.automatic && !REPLAY_SPEEDS.includes(this.speed)) this.speed = 1; this.automatic = false; }
  toggle() { if (!this.active) return; this.manual(); if (this.elapsed >= this.clip.duration) this.seek(0); this.playing = !this.playing; }
  seek(elapsed) { if (!this.active) return; this.manual(); this.elapsed = clamp(finite(elapsed), 0, this.clip.duration); this.revision++; }
  seekEvent() {
    if (!this.active || !Number.isFinite(this.clip.eventAt)) return false;
    // Contact can occur fractionally inside a simulation step. Pause on the
    // first observed frame after it so possession/out flags show the call too.
    const evidenceTime = this.clip.startAt + this.clip.eventAt;
    const recorded = this.clip.frames.find(frame => frame.time >= evidenceTime - 1e-9);
    this.seek(recorded ? recorded.time - this.clip.startAt : this.clip.eventAt);
    this.playing = false;
    return true;
  }
  setCamera(camera) { if (!this.active || !REPLAY_CAMERAS.includes(camera)) return; this.camera = camera; this.revision++; }
  setSpeed(speed) { if (!this.active || !REPLAY_SPEEDS.includes(speed)) return; this.speed = speed; this.automatic = false; }
  sample() { return this.active ? sampleReplay(this.clip, this.elapsed) : null; }
  get options() { return this.active ? { active: true, camera: this.camera, time: this.elapsed, progress: this.elapsed / this.clip.duration, revision: this.revision, playing: this.playing } : null; }
}
