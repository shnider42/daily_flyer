'use strict'
const assert = require('node:assert/strict')
const {test} = require('node:test')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {runInNewContext} = require('node:vm')

const code = ['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race'].map(name =>
  readFileSync(join(__dirname, '..', 'public', name + '.js'), 'utf8')
).join('\n')
const sim = runInNewContext(code + `
;({
  reset, simulate, collide, drive, at, barrier, gravel, position, L, point, angle, steeringRate,
  get me(){return me}, get cars(){return cars}, get particles(){return particles},
  get impact(){return impactPulse}, get clock(){return clock},
  start(){count=0},litPairs,get count(){return count}
})`)
const dt = 1/90
test('five red light pairs, a variable hold, then the whole grid can launch together',()=>{
  for(const draw of [0,.25,.99]){
    sim.reset('medium',()=>draw)
    assert.equal(sim.count,5+draw*2)
    const slots=sim.cars.map(c=>c.s)
    for(let tick=0;sim.count>0;tick++){
      assert.equal(sim.litPairs(),Math.min(5,Math.floor((tick+45)/90)))
      assert.equal(sim.clock,0)
      assert.deepEqual(sim.cars.map(c=>c.s),slots)
      sim.simulate(dt,1,1)
    }
    assert.equal(sim.litPairs(),0)
    assert.ok(sim.cars.every((c,i)=>c.v>0&&c.s>slots[i]))
    assert.equal(sim.clock,dt)
  }
})
// The test driver must steer into bends and unwind the wheel on exit.
// Follow a target a short distance ahead using pure pursuit. This code
// runs only in tests and does not supply the player with steering.
function steerBack(c){
  const target=sim.point(c.s+Math.max(6,c.v*.36)),p=sim.point(c.s,c.t)
  const a=sim.angle(Math.atan2(target.y-p.y,target.x-p.x)-p.a-c.yaw)
  const rate=2*Math.sin(a)*c.v/Math.hypot(target.x-p.x,target.y-p.y)
  const desired=Math.min(1,Math.abs(rate)/Math.max(.15,sim.steeringRate(c.v)))
  return Math.sign(rate)*(Math.sqrt(.55**2+4*.45*desired)-.55)/.9
}
function setup(level='hardcore', rivals=0) {
  sim.reset(level, () => .7, {gridSize:6})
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
  for (let i=0; i<540; i++) sim.simulate(dt, steerBack(c), 1)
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
  assert.equal(status, undefined)
  assert.ok(c.retired>4)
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
    sim.reset(mode, () => .7, {gridSize:6})
    assert.equal(sim.cars.length, 6)
    assert.equal(sim.position(), 6)
    let result,turn=0
    for (let i=0; i<90*480 && !result; i++) {
      const c = sim.me
      const p = sim.at(c.s)
      if(i%9===0)turn=Math.round(steerBack(c)*20)/20
      result = sim.simulate(dt, turn, c.v > p.safe ? -1 : 1)
      if (i === 89) assert.equal(sim.clock, 0)
    }
    assert.equal(result, 'done')
    assert.ok(sim.me.s >= sim.L && sim.clock > 75)
    assert.ok(sim.cars.every(c => Number.isFinite(c.s + c.t + c.v + c.u) && c.s > 0))
    assert.ok(sim.position() >= 1 && sim.position() <= 6)
  })
}

function heading(c){return sim.point(c.s).a+c.yaw}
test('neutral steering holds an actual straight line across a curved section',()=>{
  const c=setup()
  Object.assign(c,{s:209,t:0,v:30})
  const start=sim.point(c.s,c.t), a=heading(c)
  for(let i=0;i<90;i++){
    sim.simulate(dt,0,0)
    const p=sim.point(c.s,c.t)
    assert.ok(Math.abs(sim.angle(heading(c)-a))<1e-7)
    assert.ok(Math.abs((p.y-start.y)*Math.cos(a)-(p.x-start.x)*Math.sin(a))<.001)
  }
  assert.ok(c.t < -3 && Math.abs(c.yaw)>.4)
})
test('letting go centers the tires without straightening the car to the course',()=>{
  const c=setup()
  Object.assign(c,{s:60,t:0,v:30})
  const start=heading(c)
  for(let i=0;i<16;i++)sim.simulate(dt,1,0)
  const release=heading(c)
  assert.ok(sim.angle(release-start)>.08)
  for(let i=0;i<60;i++)sim.simulate(dt,0,0)
  assert.equal(c.steer,0)
  assert.ok(Math.abs(sim.angle(heading(c)-release))<1e-7)
  assert.ok(c.t>1.5)
})
test('a direct reversal gets a faster response, releasing still centers instantly',()=>{
  const c=setup()
  Object.assign(c,{s:60,t:0,v:20})
  sim.simulate(dt,1,0)
  const initial=c.steer
  assert.ok(initial>.24&&initial<.3)
  sim.simulate(dt,-1,0)
  assert.ok(c.steer<0)
  assert.ok((initial-c.steer)/(initial+1)>initial)
  const a=heading(c)
  sim.simulate(dt,0,0)
  assert.equal(c.steer,0)
  assert.ok(Math.abs(sim.angle(heading(c)-a))<1e-7)
})
test('throttle alone runs wide at La Source and reaches the gravel',()=>{
  const c=setup('medium')
  for(let i=0;i<900&&!c.gravel;i++)sim.simulate(dt,0,1)
  assert.ok(c.gravel && c.s>210 && c.s<270)
})
test('driving the wrong way cannot advance lap distance',()=>{
  const c=setup()
  Object.assign(c,{s:65,t:1,v:25,yaw:Math.PI})
  for(let i=0;i<90;i++)sim.simulate(dt,0,0)
  assert.ok(c.s<45)
})

test('equal speeds in opposing directions produce a nose-to-nose collision across the line',()=>{
  const c=setup('medium',1)
  const rival=sim.cars[0]
  Object.assign(c,{s:-sim.L+3,t:1,v:40,yaw:Math.PI})
  Object.assign(rival,{s:-2.5,t:1,v:40,yaw:0})
  sim.collide()
  assert.ok(c.d.front>0 && rival.d.front>0 && c.d.rear===0 && rival.d.rear===0)
  assert.ok(c.v<10 && rival.v<10)
  assert.ok(c.s<0 && rival.s<0)
})

test('a wreck stays in view without player input while traffic carries on',()=>{
  const c=setup('medium',5),other=sim.cars[0]
  c.d.out='Engine failure'
  const before=other.s
  for(let i=0;i<900;i++)assert.equal(sim.simulate(dt,1,1),undefined)
  assert.equal(c.s,-47)
  assert.equal(c.v,0)
  assert.ok(other.s>before+100)
  assert.ok(c.retired>9.99)
})

test('ignition cuts thrust without losing steering, braking or the ability to restart',()=>{
  const c=setup()
  const initial=c.s
  c.engineOff=true
  for(let i=0;i<90;i++)sim.simulate(dt,0,1)
  assert.equal(c.s,initial)
  assert.equal(c.v,0)
  assert.equal(c.pedal,0)
  assert.equal(c.d.out,'')
  c.engineOff=false
  for(let i=0;i<90;i++)sim.simulate(dt,0,1)
  assert.ok(c.v>9)
  const speed=c.v,start=c.s
  c.engineOff=true
  for(let i=0;i<20;i++)sim.simulate(dt,.6,1)
  assert.ok(c.v<speed&&c.v>speed*.8&&c.s>start)
  assert.ok(c.steer>0&&c.yaw>0)
  for(let i=0;i<60;i++)sim.simulate(dt,0,-1)
  assert.equal(c.v,0)
  assert.equal(c.pedal,-1)
  c.engineOff=false
  c.d.out='Engine failure'
  sim.simulate(dt,0,1)
  assert.equal(c.v,0)
  assert.equal(c.d.out,'Engine failure')
  assert.equal(setup().engineOff,false)
})

// Place two cars at first contact on the Indy straight. The pursuing
// driver's front corner meets the other car at the specified overlap.
function clipRear({mode='hardcore',ai=false,side=1,v=68,across=5.5,offset=4}={}){
  sim.reset(mode,()=>.74,{track:'indy',gridSize:6,online:!ai})
  sim.start()
  const [lead,chase]=sim.cars.slice(-2)
  for(const b of sim.cars)if(b!==lead&&b!==chase)b.finished=true
  const yaw=Math.asin(across/v)
  const edge=1.43*(1+Math.cos(yaw))+2.88*Math.sin(yaw)
  Object.assign(lead,{s:300,t:0,v,yaw:0})
  Object.assign(chase,{s:300-offset,t:side*(.02-edge),yaw:side*yaw,v,u:side*across})
  sim.collide()
  return [lead,chase]
}
test('the rear quarter rotates with momentum while the front contact can recover on either side',()=>{
  for(const side of [-1,1])for(const ai of [true,false]){
    const [lead,chase]=clipRear({side,ai})
    assert.ok(lead.skating.rate*side< -1)
    assert.ok(Math.abs(chase.skating.rate)<Math.abs(lead.skating.rate))
    for(let i=0;i<82;i++)sim.simulate(dt,0,0)
    assert.ok(lead.yaw*side< -1.25&&lead.s>348&&lead.skating.along>44)
    assert.ok(lead.tireSlip>.85&&lead.hazard===2)
    assert.ok(!lead.d.out&&!chase.d.out)
    assert.ok(!chase.skating&&Math.abs(chase.yaw)<.15)
  }
})
test('leverage, speed and damage level separate a spin from a nudge',()=>{
  for(const settings of [{offset:0},{v:19},{mode:'medium'},{mode:'basic'}]){
    const [c,chase]=clipRear(settings)
    chase.finished=true
    assert.ok(c.impact>0)
    if(settings.mode==='basic'||settings.offset===0)assert.ok(!c.skating)
    for(let i=0;i<75;i++)sim.simulate(dt,0,0)
    assert.ok(!c.d.out&&!c.skating&&Math.abs(c.yaw)<.28)
  }
})
test('a measured countersteer catches a rear slide and heavy braking unloads the rear tires',()=>{
  function run(velocity,input){
    const [c,chase]=clipRear({across:velocity})
    chase.finished=true
    for(let i=0;i<90;i++){
      const turn=input==='save'&&i>=17&&i<30?1:0
      sim.simulate(dt,turn,input==='brake'?-1:0)
    }
    return c
  }
  const caught=run(3.3,'save')
  assert.ok(!caught.skating&&Math.abs(caught.yaw)<.09&&caught.v>53)
  assert.ok(Math.abs(run(3.3).yaw)>.7)
  assert.ok(Math.abs(run(2.5,'brake').yaw)>Math.abs(run(2.5).yaw)+.5)
})
test('a sliding car settles on the road or against a barrier without creating speed',()=>{
  for(const track of ['spa','laguna','nord','indy']){
    const [c]=clipRear()
    const motion={...c.skating},u=c.u
    sim.reset('hardcore',()=>.7,{track,gridSize:6})
    sim.start()
    const car=sim.me
    for(const other of sim.cars)if(car!==other)other.finished=true
    Object.assign(car,{s:125,t:0,u,v:c.v,skating:motion})
    for(let i=0;i<900;i++){
      sim.simulate(dt,0,0)
      assert.ok(Number.isFinite(car.s+car.t+car.yaw+car.u+car.v))
      assert.ok(car.v<75)
    }
    assert.ok(!car.skating)
  }
})
