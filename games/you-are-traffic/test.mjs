// Run with Node 22+ in games/you-are-traffic with node test.mjs
import assert from 'node:assert/strict'
import { HZ, TOTAL, districts, complete, frame, replay, rewind, round, step } from './site/sim.js'

for (const [d, [name]] of districts.entries()) {
  const tapes = [], walkers = [], waits = [], failures = new Set()
  for (let i = 0; i < TOTAL; i++) {
    // Keep the earliest safe assisted departure within a 100 ms search grid.
    let win
    for (let wait = 0; wait <= 8 * HZ; wait += 6) {
      const r = round(d, tapes, walkers)
      const tick = () => step(r, d, tapes, walkers,
        r.tick < r.tape.delay + wait ? { brake: 1 } : { gas: 1 })
      let end
      while (!end) end = tick()
      if (end !== 'pass') { failures.add(end); continue }
      const recorded = r.tape.data.slice()
      rewind(r)
      do { end = tick() } while (!end)
      assert.equal(end, 'pass')
      win = complete(r.tape)
      assert.equal(win.ticks, recorded.length - 1)
      assert.equal(replay(win, win.delay - 1), null)
      assert.equal(replay(win, win.delay + win.data.length), null)
      recorded.forEach((pose, n) => assert.deepEqual(frame(replay(win, win.delay + n)), pose))
      waits.push(wait / HZ)
      break
    }
    assert.ok(win, name + ' drive ' + (i + 1))
    tapes.push(win)
  }
  assert.ok(walkers.length >= 1)
  assert.ok(failures.has('walk'))
  assert.ok([...failures].some(f => f.startsWith('car')))
  assert.ok(tapes.some(t => t.delay > 0))
  console.log(name, tapes.length, 'drives,', walkers.length, 'walkers, waits (s)', waits.join(' '))
}
for (const [controls, expected] of [[{gas:1,turn:1},'curb'], [{brake:1},'late']]) {
  const r = round(0, [], [])
  let end
  while (!end) end = step(r, 0, [], [], controls, false)
  assert.equal(end, expected)
}
