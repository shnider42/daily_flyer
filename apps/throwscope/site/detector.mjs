// 2-D coordinates are in units of video height so x/y distances are comparable.
// The compact landmark order is nose, then L/R shoulders, elbows, wrists, hips,
// knees and ankles. Each entry is [x, y, visibility].
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const relative = (a, b) => [a[0] - b[0], a[1] - b[1]]
const clamp = (x) => Math.max(0, Math.min(1, x))
const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]

function describe(p, time) {
  const shoulder = mid(p[1], p[2]),
    hip = mid(p[7], p[8])
  const center = mid(shoulder, hip)
  const scale = Math.max(dist(shoulder, hip), dist(p[0], mid(p[11], p[12])) / 3.2)
  const quality = (p[1][2] + p[2][2] + p[7][2] + p[8][2]) / 4
  return { p, time, center, shoulder, hip, scale, quality }
}

function cost(track, frame) {
  const last = track.frames.at(-1),
    dt = frame.time - last.time
  const predicted = last.center.map((v, k) => v + Math.min(0.25, dt) * track.speed[k])
  const gap = dist(predicted, frame.center) / track.size
  const change = Math.abs(Math.log(frame.scale / track.size))
  if (gap > 1.42 + 1.8 * dt || change > 1.35) return Infinity
  return gap + change * 0.48 + dt * 0.45
}

// Make assignments jointly. Greedy nearest-neighbour matching can strand the
// second player at a crossing. Only four people can be added per frame.
function assign(active, frames) {
  const choices = frames.map((f) =>
    active
      .map((t) => [t, cost(t, f)])
      .filter(([, c]) => c < 2.45)
      .sort((a, b) => a[1] - b[1])
      .slice(0, 4),
  )
  let best = Infinity,
    matches = []
  const used = new Set(),
    path = []
  function step(i, total) {
    if (total >= best) return
    if (i === frames.length) {
      best = total
      matches = path.slice()
      return
    }
    for (const [track, c] of choices[i]) {
      if (used.has(track)) continue
      path[i] = track
      used.add(track)
      step(i + 1, total + c)
      used.delete(track)
    }
    path[i] = null
    step(i + 1, total + 2.45)
  }
  step(0, 0)
  return matches
}

export class Tracker {
  tracks = []
  active = []
  push(time, poses) {
    const frames = []
    for (const f of poses.map((p) => describe(p, time)).sort((a, b) => b.quality - a.quality)) {
      if (
        f.center[1] < 0 ||
        f.center[1] > 1 ||
        f.hip[1] < f.shoulder[1] - 0.1 * f.scale ||
        f.quality < 0.35 ||
        f.scale < 0.027 ||
        !Number.isFinite(f.scale)
      )
        continue
      if (frames.some((o) => dist(o.center, f.center) < Math.max(f.scale, o.scale) * 0.85)) continue
      frames.push(f)
      if (frames.length === 4) break
    }
    this.active = this.active.filter((t) => time - t.frames.at(-1).time <= 1.6)
    const matches = assign(this.active, frames)
    frames.forEach((frame, i) => {
      let t = matches[i]
      if (!t) {
        t = { frames: [], speed: [0, 0], size: frame.scale }
        this.active.push(t)
        this.tracks.push(t)
      } else {
        const prev = t.frames.at(-1),
          dt = time - prev.time
        t.speed = t.speed.map((v, k) =>
          dt > 0.4 ? 0 : v * 0.58 + (0.42 * (frame.center[k] - prev.center[k])) / dt,
        )
        t.size = 0.86 * t.size + 0.14 * frame.scale
      }
      frame.uncertain = frames.some(
        (other) => other !== frame && dist(frame.center, other.center) < 1.2 * t.size,
      )
      t.frames.push(frame)
    })
  }
  finish() {
    // Short isolated detections are often background or duplicates.
    const tracks = this.tracks.filter((t) => t.frames.length >= 6)
    const first = (t) => t.frames[0]
    tracks.sort(
      (a, b) =>
        Math.floor(first(a).time) - Math.floor(first(b).time) ||
        first(a).center[0] - first(b).center[0] ||
        first(a).center[1] - first(b).center[1],
    )
    const events = []
    tracks.forEach((track, i) => {
      track.player = 'P' + (i + 1)
      for (const e of detect(track.frames)) events.push({ ...e, player: track.player })
    })
    return { tracks, events: events.sort((a, b) => a.time - b.time) }
  }
}

// Seek a high hand followed by a sharp change of position relative to the
// shoulders. Separation and a moving torso support the call. This cannot
// prove ball release. Scores rank candidates and are not probabilities.
export function detect(frames) {
  const peaks = []
  for (let i = 1; i < frames.length - 1; i++) {
    const a = frames[i]
    const window = frames.slice(Math.max(0, i - 4), i + 5).filter((f) => Math.abs(f.time - a.time) < 0.46)
    if (window.length < 4) continue
    const size = median(window.map((f) => f.scale))
    // A hard throw can hide the throwing arm for the entire release. Recognize
    // a loaded upper body, wide stride and rapid forward trunk tilt together.
    const stance = Math.max(...window.map((f) => dist(f.p[11], f.p[12]))) / size
    const spread = Math.max(...window.map((f) => dist(f.p[5], f.p[6]))) / size
    const reach = Math.max(...window.map((f) => dist(f.p[3], f.p[4]))) / size
    const lean = (f) => (f.shoulder[0] - f.hip[0]) / size
    const drive = window.some((f) => f.time > a.time && Math.abs(lean(f) - lean(a)) > 0.7)
    if (
      drive &&
      stance > 2 &&
      spread > 1.35 &&
      reach > 1 &&
      Math.abs(lean(a)) < 0.35 &&
      Math.min(a.p[5][1], a.p[6][1]) < a.shoulder[1] + size * 0.14 &&
      dist(a.p[5], a.p[6]) > size
    ) {
      peaks.push({ time: +(a.time + 0.15).toFixed(3), score: 65, uncertain: true, side: null })
    }
    for (const side of [0, 1]) {
      const wrist = 5 + side,
        elbow = 3 + side
      const start = relative(a.p[wrist], a.shoulder)
      const lift = -start[1] / size
      if (lift < -0.12 || a.p[wrist][2] < 0.2 || a.p[elbow][1] - a.shoulder[1] > size * 0.55) continue
      for (let j = i + 1; j < frames.length; j++) {
        const b = frames[j],
          dt = b.time - a.time
        if (dt > 0.32) break
        const end = relative(b.p[wrist], b.shoulder)
        const travel = dist(start, end) / size,
          drop = (end[1] - start[1]) / size
        if (travel < 0.82 || travel / dt < 4 || drop < 0.12) continue
        const shift = Math.max(...window.map((f) => dist(f.shoulder, a.shoulder))) / size
        if (spread < 1.03 || (reach < 0.92 && shift < 0.46)) continue
        const signal =
          0.24 * clamp(travel / 1.8) +
          0.18 * clamp((lift + 0.12) / 0.65) +
          0.18 * clamp((spread - 0.85) / 1.15) +
          0.15 * clamp(shift / 0.95) +
          0.1 * clamp(reach / 1.45) +
          (0.15 * (a.p[wrist][2] + b.p[wrist][2])) / 2
        const tilt = Math.max(...window.map((f) => Math.abs(lean(f))))
        if (signal < 0.63 || (stance < 1.2 && tilt < 0.25 && spread < 1.95)) continue
        peaks.push({
          time: +((a.time + b.time) / 2).toFixed(3),
          score: Math.round(signal * 100),
          uncertain: window.some((f) => f.uncertain),
          side: side ? 'R' : 'L',
        })
      }
    }
  }
  const selected = []
  for (const peak of peaks.sort((a, b) => b.score - a.score)) {
    if (!selected.some((e) => Math.abs(e.time - peak.time) < 0.95)) selected.push(peak)
  }
  return selected.sort((a, b) => a.time - b.time)
}

export function analyze(samples) {
  const tracker = new Tracker()
  for (const [time, poses] of samples) tracker.push(time, poses)
  return tracker.finish()
}
