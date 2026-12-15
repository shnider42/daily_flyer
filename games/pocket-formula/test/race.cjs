'use strict'
const assert = require('node:assert/strict')
const {test} = require('node:test')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {runInNewContext} = require('node:vm')

const code = ['track','damage','race'].map(name =>
  readFileSync(join(__dirname, '..', 'public', name + '.js'), 'utf8')
).join('\n')
const sim = runInNewContext(code + `
;({
  reset, simulate, collide, drive, at, barrier, gravel, position, L,
  get me(){return me}, get cars(){return cars}, get particles(){return particles},
  get impact(){return impactPulse}, get clock(){return clock},
  start(){count=0}
})`)
const dt = 1/90
const steerBack = c => Math.max(-1, Math.min(1, -c.t))
function setup(level='hardcore', rivals=0) {
  sim.reset(level, () => .7)
  sim.start()
  for (const c of sim.cars) if (c !== sim.me && c.id >= rivals) c.finished = true
  return sim.me
}

test('rear-end impact damages the nose and the car ahead once per contact', () => {
  const back = setup('hardcore', 1)
  const front = sim.cars[0]
  Object.assign(front, {s:200, t:1, v:40})
  const ram = () => {
    Object.assign(back, {s:194.6, t:0, v:55})
    front.v = 40
    sim.collide()
  }
  ram()
  assert.ok(back.d.front > 0 && back.d.rear === 0)
  assert.ok(front.d.rear > 0 && front.d.front === 0)
  assert.ok(back.v < 55 && front.v > 40)
  assert.ok(back.s < front.s - 5.55 && sim.impact > 0)
  const before = back.d.front
  for (let i=0; i<90; i++) ram()
  assert.equal(back.d.front, before)
  back.s -= 4
  sim.collide()
  ram()
  assert.ok(back.d.front > before)
})

test('side contact separates cars and damages only the contacting sides', () => {
  const left = setup('hardcore', 1)
  const right = sim.cars[0]
  Object.assign(left, {s:50, t:-1.2, v:45, u:5})
  Object.assign(right, {s:50, t:1.2, v:45, u:-5})
  sim.collide()
  assert.ok(left.d.tires[1] > 0 && right.d.tires[0] > 0)
  assert.ok(!left.d.tires[0] && !right.d.tires[1])
  assert.ok(right.t - left.t > 2.62 && right.u > left.u)
})

test('barrier bounce, brief wall impact lockout and recovery onto the road', () => {
  const c = setup()
  Object.assign(c, {s:30, t:11.21, v:60, u:5})
  sim.simulate(dt, 0, 1)
  assert.ok(c.t < sim.barrier(c.s,1) - 1.35 && c.u < 0 && c.v < 60)
  assert.ok(c.d.body > 0 && c.wallLock > 0)
  assert.ok(sim.particles.some(p => p.type === 'spark'))
  const body = c.d.body
  for (let i=0; i<20; i++) {
    c.t = 11.24
    c.u = 5
    sim.simulate(dt, 1, 1)
  }
  assert.equal(c.d.body, body)
  for (let i=0; i<300; i++) sim.simulate(dt, steerBack(c), 1)
  assert.equal(c.wallLock, 0)
  assert.ok(Math.abs(c.t) < 8 && c.v > 25 && !c.d.out)
  assert.equal(sim.particles.length, 0)
})

test('a gravel trap slows the car and throws dust, then permits recovery', () => {
  const c = setup()
  Object.assign(c, {s:200, v:60, t:-13})
  assert.ok(sim.gravel(c.s, c.t) && !sim.gravel(c.s, -c.t))
  assert.ok(sim.barrier(c.s, -1) > sim.barrier(c.s, 1))
  for (let i=0; i<30; i++) sim.simulate(dt, 0, 1)
  assert.ok(c.gravel && c.v < 50)
  assert.ok(sim.particles.some(p => p.type === 'sand'))
  for (let i=0; i<360; i++) sim.simulate(dt, steerBack(c), 1)
  assert.ok(!c.gravel && Math.abs(c.t) < 8 && c.v > 20 && !c.d.out)
  assert.ok(!sim.particles.some(p => p.type === 'sand'))
})

test('a forced wall blast sheds a wheel, coasts to rest, retires and resets cleanly', () => {
  const c = setup()
  Object.assign(c, {s:30, t:11.21, v:78, u:21})
  c.d.random = () => 0
  sim.simulate(dt, 0, 1)
  assert.ok(c.d.fire && c.d.blast && c.d.out)
  assert.ok(sim.particles.some(p => p.type === 'wheel'))
  const time = sim.clock
  let status
  for (let i=0; !status && i<400; i++) status = sim.simulate(dt, 0, 1)
  assert.equal(status, 'retired')
  assert.equal(sim.clock, time)
  assert.equal(c.v, 0)
  sim.reset('medium')
  assert.equal(sim.clock, 0)
  assert.equal(sim.particles.length, 0)
  assert.equal(sim.impact, 0)
  assert.ok(sim.cars.every(b => !b.d.out && !b.d.fire && !b.d.blast && !b.finished))
})

test('a forced high-speed car impact can start a fire without a blast', () => {
  const front = setup('hardcore', 1)
  const back = sim.cars[0]
  Object.assign(front, {s:75, t:0, v:35})
  Object.assign(back, {s:69.6, t:0, v:66})
  const draws = [.01, .9]
  front.d.random = () => draws.shift() ?? .5
  sim.collide()
  assert.ok(front.d.fire && !front.d.blast)
  assert.equal(front.d.out, 'Engine fire')
  assert.ok(back.d.front === 1 && !back.d.out)
  assert.ok(sim.impact > .83)
})

for (const mode of ['basic','medium','hardcore']) {
  test(mode + ' six-car sprint reaches the flag with steering and braking', () => {
    sim.reset(mode, () => .7)
    assert.equal(sim.cars.length, 6)
    assert.equal(sim.position(), 6)
    let result
    for (let i=0; i<90*480 && !result; i++) {
      const c = sim.me
      const p = sim.at(c.s)
      const turn = Math.max(-1, Math.min(1, (p.k*c.v*c.v*.37 - c.t*2)/11))
      result = sim.simulate(dt, turn, c.v > p.safe ? -1 : 1)
      if (i === 89) assert.equal(sim.clock, 0)
    }
    assert.equal(result, 'done')
    assert.ok(sim.me.s >= sim.L && sim.clock > 75)
    assert.ok(sim.cars.every(c => Number.isFinite(c.s + c.t + c.v + c.u) && c.s > 0))
    assert.ok(sim.position() >= 1 && sim.position() <= 6)
  })
}
