import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { analyze, Tracker } from '../site/detector.mjs'
import { compareEvents } from '../site/benchmark.mjs'

const cached = (clip) =>
  JSON.parse(readFileSync(new URL('../site/examples/' + clip + '.json', import.meta.url)))
const mark = (player, time) => ({ player, time })
for (const [clip, truth] of [
  ['infield', [mark('P1', 3.23)]],
  ['bullpen', [mark('P1', 19.86), mark('P1', 34.9), mark('P1', 51.46)]],
  ['four', [mark('P3', 1.46), mark('P1', 3.64), mark('P4', 4.39), mark('P2', 5.46)]],
]) {
  test('cached browser poses reproduce hand-marked development calls for ' + clip, () => {
    const { events, tracks } = analyze(cached(clip))
    const result = compareEvents(events, truth)
    assert.equal(tracks.length, new Set(truth.map((e) => e.player)).size)
    assert.equal(result.tp, truth.length)
    assert.equal(result.fp, 0)
    assert.ok(events.every((e) => e.score >= 0 && e.score <= 100))
  })
}
const template = cached('infield')[2][1][0]
const pose = (x, y = 0) => template.map(([u, v, c]) => [u + x, v + y, c])
test('duplicate detections collapse and short background noise is filtered', () => {
  const r = analyze(
    Array.from({ length: 40 }, (_, i) => [i / 10, [pose(0), pose(0.001), ...(i < 3 ? [pose(0.6)] : [])]]),
  )
  assert.equal(r.tracks.length, 1)
  assert.deepEqual(r.events, [])
})
test('camera translation, empty input and static poses produce no events', () => {
  assert.deepEqual(analyze([]), { tracks: [], events: [] })
  assert.equal(
    analyze(Array.from({ length: 80 }, (_, i) => [i / 10, [pose(Math.sin(i / 12) * 0.24)]])).events.length,
    0,
  )
})
test('two simultaneous releases remain separate when detection order reverses', () => {
  const frames = cached('infield').map(([time, poses], i) => {
    const pair = poses.flatMap((p) => [-0.32, 0.32].map((delta) => p.map(([x, y, c]) => [x + delta, y, c])))
    return [time, i % 2 ? pair.reverse() : pair]
  })
  const r = analyze(frames)
  assert.equal(compareEvents(r.events, [mark('P1', 3.23), mark('P2', 3.23)]).tp, 2)
})
test('maintains IDs through an ordered crossing with an occluded frame', () => {
  const t = new Tracker()
  for (let i = 0; i < 21; i++) {
    const a = pose(-0.4 + i * 0.04),
      b = pose(0.4 - i * 0.04)
    t.push(i / 10, i === 10 ? [a] : i % 2 ? [b, a] : [a, b])
  }
  const { tracks } = t.finish()
  assert.equal(tracks.length, 2)
  assert.ok(tracks[0].frames.at(-1).center[0] > tracks[1].frames.at(-1).center[0])
})
test('ten minutes of generated pose samples with four subjects and intermittent visibility', () => {
  const tracker = new Tracker()
  const poses = [-0.63, -0.21, 0.21, 0.63].map((x) => pose(x))
  for (let i = 0; i < 6000; i++)
    tracker.push(
      i / 10,
      poses.filter((_, j) => i % 100 !== j),
    )
  const { tracks, events } = tracker.finish()
  assert.equal(tracks.length, 4)
  assert.equal(tracks[0].frames.at(-1).time, 599.9)
  assert.equal(events.length, 0)
})
