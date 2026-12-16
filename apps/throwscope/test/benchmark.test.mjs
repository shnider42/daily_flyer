import test from 'node:test'
import assert from 'node:assert/strict'
import { compareEvents, parseLabels } from '../site/benchmark.mjs'

const p1 = (time) => ({ time, player: 'P1' })
const p2 = (time) => ({ time, player: 'P2' })

test('unsorted overlapping windows match both throws, even when nearest-first would miss one', () => {
  const predictions = [p1(1.4), p1(1)]
  const truth = [p1(1.1), p1(0.6)]
  assert.equal(compareEvents(predictions, truth).tp, 2)
  assert.deepEqual(predictions, [p1(1.4), p1(1)])
  assert.deepEqual(truth, [p1(1.1), p1(0.6)])
})

test('correct player takes precedence over a closer wrong player, with no double credit', () => {
  assert.deepEqual(compareEvents([p1(1), p2(3), p1(3.05), p1(8)], [p2(1), p1(1.5), p2(3)]), {
    tp: 2,
    fp: 2,
    fn: 1,
    precision: 0.5,
    recall: 2 / 3,
    identityErrors: 0,
    matched: 2,
  })
})

test('wrong player counts as a miss and a false positive, never paired twice', () => {
  assert.deepEqual(compareEvents([p1(2), p1(2.1), p1(3.6)], [p2(2), p2(3)]), {
    tp: 0,
    fp: 3,
    fn: 2,
    precision: 0,
    recall: 0,
    identityErrors: 1,
    matched: 1,
  })
})

test('simultaneous different players and decimal boundaries', () => {
  assert.equal(compareEvents([p1(7), p2(7)], [p2(7), p1(7)], 0).tp, 2)
  assert.equal(compareEvents([p1(3.1)], [p1(3)], 0.1).tp, 1)
  assert.equal(compareEvents([p1(3.101)], [p1(3)], 0.1).tp, 0)
  assert.throws(() => compareEvents([], [], -1), /tolerance/)
})

test('handles missing detections or labels without NaN', () => {
  assert.deepEqual(compareEvents([], [p1(9)]), {
    tp: 0,
    fp: 0,
    fn: 1,
    precision: 0,
    recall: 0,
    identityErrors: 0,
    matched: 0,
  })
  assert.equal(compareEvents([p1(1)], []).recall, 0)
})

test('CSV accepts reordered columns, BOM, quotes, multiline notes, clock times, and player aliases', () => {
  const csv =
    '\uFEFF"Player",note,TIME\r\n p01,"threw, then ""caught""\nagain","01:02.250"\r\n' +
    '2,ok,62.25\n\nPlayer 1,,.5\np 2,ok,100'
  assert.deepEqual(parseLabels(csv), [p1(62.25), p2(62.25), p1(0.5), p2(100)])
})

test('bad labels explain how to fix the offending row', () => {
  assert.throws(() => parseLabels('player,time,time'), /header/)
  assert.throws(() => parseLabels('time,player\n'), /at least one/)
  for (const row of ['1:61,P1', '-1,P1', 'NaN,P1', ',P1', '4s,P1', '1,', '2,P0', '2,P3x', '2', '2,"p1']) {
    assert.throws(() => parseLabels('time,player\n\n' + row), /Line 3/)
  }
  assert.throws(() => parseLabels('time,player\n00:02,P1\n2,1'), /Line 3 duplicates/)
})
