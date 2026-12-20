'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const Damage = require('../public/damage.js')
const Strategy = require('../public/strategy.js')

const lap = 7004
function car(compound='medium', id=0) {
  const c={id, v:60, steer:0, s:0}
  Damage.init(c, 'hardcore', () => .6)
  Strategy.fit(c, compound)
  return c
}
function raceLap(c) {
  for (let i=0; i<120; i++) Strategy.step(c, lap/(120*c.v), .75)
  c.s += lap
}

test('a fresh medium has neutral handling throughout a clean first lap', () => {
  const c = car()
  const expected = {grip:1, braking:1, traction:1}
  assert.deepEqual(Strategy.step(c, 0, 0), expected)
  raceLap(c)
  assert.deepEqual(Strategy.step(c, 0, 0), expected)
  assert.ok(Strategy.life(c) < .8 && Strategy.life(c) > .7)
})

test('Rally tread sacrifices some paved grip and wears like medium rubber',()=>{
  const road=car(),rally=car()
  rally.kind='rally'
  assert.equal(Strategy.available(rally,'rally'),true)
  assert.equal(Strategy.fit(rally,'rally'),true)
  assert.equal(rally.compound,'rally')
  for(const surface of ['dirt','gravel','sand','asphalt']){
    rally.surface=road.surface=surface
    const a=Strategy.step(rally,0,0),b=Strategy.step(road,0,0)
    if(surface==='asphalt')assert.ok(a.grip===.96&&a.traction<b.traction&&a.braking<b.braking)
    else assert.deepEqual(a,b)
  }
  raceLap(rally);raceLap(road)
  assert.deepEqual(rally.wear,road.wear)
  for(const kind of ['formula','stock','prototype','atv','bike','pod','chariot']){
    road.kind=kind
    assert.equal(Strategy.available(road,'rally'),false)
    assert.equal(Strategy.service(road,'rally',true),false)
    assert.deepEqual(road.wear,rally.wear)
    assert.equal(road.compound,'medium')
  }
})

test('locking the rear axle increases rear tire wear only while moving',()=>{
  const braked=car(),released=car()
  braked.handbrake=true
  braked.v=0
  Strategy.step(braked,10,0)
  assert.equal(Strategy.life(braked),1)
  braked.v=released.v=26
  braked.tireSlip=released.tireSlip=.7
  for(const c of [braked,released])Strategy.step(c,1,0)
  assert.deepEqual(braked.wear.slice(0,2),released.wear.slice(0,2))
  for(const i of [2,3])assert.ok(braked.wear[i]>1.5*released.wear[i])
})

test('fresh grip trades off against expected life, with all compounds drivable at zero life', () => {
  const group = ['soft','medium','hard'].map(t => car(t))
  const initial = group.map(c => Strategy.step(c, 0, 0))
  for (const key of ['grip','braking','traction']) {
    assert.ok(initial[0][key] > initial[1][key] && initial[1][key] > initial[2][key])
  }
  group.forEach(raceLap)
  assert.ok(Strategy.life(group[0]) < Strategy.life(group[1]))
  assert.ok(Strategy.life(group[1]) < Strategy.life(group[2]))
  group.forEach((c,i) => {
    for (let j=0; j<10; j++) raceLap(c)
    assert.equal(Strategy.life(c), 0)
    const worn = Strategy.step(c, 1/90, 1)
    for (const key of Object.keys(worn)) assert.ok(worn[key] > .5 && worn[key] < initial[i][key])
    assert.equal(c.d.out, '')
    assert.deepEqual(c.d.tires, [0,0,0,0])
  })
})

test('wear follows speed and distance independently of simulation frequency', () => {
  const fast = car(), slow = car(), fine = car(), idle = car()
  slow.v = 30
  idle.v = 0
  Strategy.step(idle, 500, 1)
  assert.equal(Strategy.life(idle), 1)
  Strategy.step(fast, 50, .7)
  Strategy.step(slow, 100, .7)
  for (let i=0; i<4500; i++) Strategy.step(fine, 1/90, .7)
  assert.ok(Strategy.life(fast) < Strategy.life(slow))
  assert.ok(Math.abs(Strategy.life(fast)-Strategy.life(fine)) < 1e-10)
})

test('outer wheels, braking fronts, accelerating rears and slipping tires wear independently', () => {
  const right = car(), left = car(), lockup = car(), spin = car()
  right.steer=1
  left.steer=-1
  Strategy.step(right, 30, 1)
  Strategy.step(left, 30, 1)
  assert.ok(right.wear[0] > right.wear[1] && right.wear[2] > right.wear[3])
  assert.ok(left.wear[0] < left.wear[1] && left.wear[2] < left.wear[3])
  assert.ok(right.wear[2] > right.wear[0])
  spin.tireSlip = 1
  Strategy.step(spin, 30, 1)
  Strategy.step(lockup, 30, -1)
  assert.ok(lockup.wear[0] > lockup.wear[2] && spin.wear[2] > right.wear[2])
  const c = car()
  c.wear[0] = .9
  const front = Strategy.step(c, 0, 0)
  c.wear = [0, 0, .9, 0]
  const rear = Strategy.step(c, 0, 0)
  assert.ok(front.braking < rear.braking && front.traction > rear.traction)
})

test('tire-only service clears impact flats and wear while leaving bodywork damaged', () => {
  const c = car()
  raceLap(c)
  Damage.impact(c,'side',-1,.56)
  assert.equal(Strategy.life(c), 0)
  const body = c.d.body
  assert.ok(body > 0)
  assert.equal(Strategy.serviceTime(c,false), 2.5)
  assert.equal(Strategy.service(c,'soft',false), true)
  assert.equal(c.d.body, body)
  assert.equal(c.compound, 'soft')
  assert.deepEqual(c.d.tires, [0,0,0,0])
  assert.equal(Strategy.life(c), 1)
})

test('repair time reflects work and only restores serviceable parts', () => {
  const c = car()
  assert.equal(Strategy.serviceTime(c,true), 2.5)
  Object.assign(c.d, {front:1, engine:.45, drive:.58, electric:.29, phase:2, remaining:804})
  assert.equal(Strategy.serviceTime(c,true), 7.5)
  Object.assign(c.d, {rear:1, body:1})
  assert.equal(Strategy.serviceTime(c,true), 22.5)
  assert.equal(Strategy.service(c,'hard',true), true)
  assert.equal(c.d.front + c.d.rear + c.d.body, 0)
  assert.equal(c.compound, 'hard')
  assert.deepEqual([c.d.engine,c.d.drive,c.d.electric,c.d.phase,c.d.remaining],[.45,.58,.29,2,804])
  assert.equal(Strategy.serviceTime(c,true), 2.5)
})

test('neither tire fitting nor repairs resurrect a missing wheel or a retired car', () => {
  for (const defect of [{out:'Powertrain failure'},{tires:[1,0,0,0]},{fire:true}]) {
    const c = car()
    raceLap(c)
    Object.assign(c.d, defect, {body:.7})
    const before = JSON.stringify(c)
    assert.equal(Strategy.fit(c,'hard'), false)
    assert.equal(Strategy.service(c,'soft',true), false)
    assert.equal(Strategy.plan(c,10), null)
    assert.equal(JSON.stringify(c), before)
  }
})

test('AI recognizes front wing loss and flat tires, skipping the final pit entry', () => {
  const c=car()
  c.s=lap-350
  assert.equal(Strategy.plan(c,5), null)
  c.d.front = .99
  assert.deepEqual(Strategy.plan(c,5), {box:'medium',repair:true})
  c.d.front = 0
  c.d.tires[3] = .88
  assert.deepEqual(Strategy.plan(c,3), {box:'soft',repair:false})
  assert.equal(Strategy.plan(c,1), null)
  c.s=10*lap-350
  assert.equal(Strategy.plan(c,10), null)
})

test('AI staggers stops and selects viable stints across 1, 3, 5 and 10 laps', () => {
  function schedule(laps, compound, id) {
    const c = car(compound, id)
    c.s = -350
    const stops = []
    for (let n=1; n<=laps; n++) {
      raceLap(c)
      assert.ok(Strategy.life(c)>0)
      const order = Strategy.plan(c,laps)
      if (n === laps) assert.equal(order, null)
      if (order) {
        stops.push([n,order.box])
        Strategy.service(c,order.box,order.repair)
      }
    }
    return stops
  }
  assert.deepEqual(schedule(1,'soft',0), [])
  assert.deepEqual(schedule(3,'medium',1), [])
  assert.deepEqual(schedule(3,'soft',0), [[2,'soft']])
  assert.deepEqual(schedule(5,'hard',2), [])
  assert.equal(schedule(5,'medium',1).length, 1)
  const long = schedule(10,'soft',0)
  const attack = schedule(10,'soft',3)
  assert.ok(long.length>=2 && attack.length>=2)
  assert.notDeepEqual(long, attack)
  assert.ok(schedule(10,'hard',2).length>=1)
})

test('Laguna changes pit windows and remaining race distance, retaining wear per kilometre', () => {
  const {readFileSync} = require('node:fs')
  const {runInNewContext} = require('node:vm')
  const script = readFileSync(require.resolve('../public/strategy.js'), 'utf8')
  const context = {L:7004}
  const strategy = runInNewContext(script + '\nStrategy', context)
  const spa = car('medium'), laguna = car('medium')
  strategy.step(spa, 60, .75)
  assert.match(strategy.compounds.soft.description, /2 laps/)
  context.L = 3602
  strategy.step(laguna, 60, .75)
  assert.deepEqual(spa.wear, laguna.wear)
  assert.match(strategy.compounds.soft.description, /4 laps/)
  laguna.s = 3602 - 180
  laguna.wear.fill(.75)
  assert.equal(strategy.plan(laguna, 5), null)
  laguna.wear.fill(.90)
  assert.equal(strategy.plan(laguna, 5).box, 'soft')
  assert.equal(strategy.plan(laguna, 10).box, 'hard')
  laguna.s = 4*3602 - 180
  assert.equal(strategy.plan(laguna, 10).box, 'medium')
  laguna.s = 10*3602 - 180
  assert.equal(strategy.plan(laguna, 10), null)
  context.L = 7004
  assert.match(strategy.compounds.soft.description, /2 laps/)
})

test('bent suspension scrubs the corresponding tire even after a tire-only stop',()=>{
  const c=car()
  c.d.suspension[1]=.3
  Strategy.service(c,'medium',false)
  raceLap(c)
  assert.ok(c.wear[1]>c.wear[0]*1.3)
  assert.equal(Strategy.serviceTime(c,true),6)
  Strategy.service(c,'medium',true)
  raceLap(c)
  assert.equal(c.wear[1],c.wear[0])
  assert.equal(Strategy.serviceTime(c,true),2.5)
})

test('service estimate charges for minor alignment and leaves structural and mechanical issues',()=>{
  const c=car()
  Object.assign(c.d,{suspension:[.2,.45,.74,0],floor:.4,leak:.6,heat:.49,engine:.2,drive:.3,electric:.5})
  assert.equal(Strategy.serviceTime(c,true),5.5)
  Strategy.service(c,'hard',true)
  assert.deepEqual(c.d.suspension,[0,.45,.74,0])
  assert.deepEqual(Strategy.persistent(c),['Suspension','Floor','Cooling','Engine','Powertrain','Electrical'])
  assert.equal(c.d.heat,.49)
  assert.equal(Strategy.serviceTime(c,true),2.5)
})

test('service replaces panels without straightening permanently crushed structure',()=>{
  const c=car()
  Damage.impact(c,'front',1,.62)
  const before=[...c.d.crush]
  assert.ok(before.some(v=>v>0))
  assert.equal(Strategy.service(c,'hard',true),true)
  assert.equal(c.d.front,0)
  assert.deepEqual(c.d.crush,before)
  assert.ok(Strategy.persistent(c).includes('Chassis'))
})

test('the Nordschleife has endurance tires with usable one, two and three lap stints',()=>{
  const {readFileSync}=require('node:fs'),{runInNewContext}=require('node:vm')
  const L=20832
  const strategy=runInNewContext(readFileSync(require.resolve('../public/strategy.js'),'utf8')+'\nStrategy',{L})
  for(const [type,laps] of [['soft',1],['medium',2],['hard',3]]){
    const c={id:2,d:{tires:[0,0,0,0],suspension:[0,0,0,0],front:0,rear:0,body:0},v:67}
    strategy.fit(c,type)
    assert.match(strategy.compounds[type].description,new RegExp(laps+' lap'))
    for(let lap=1;lap<=laps;lap++){
      c.s=lap*L-230
      strategy.step(c,L/c.v,.8)
      assert.ok(strategy.life(c)>0)
      assert.equal(!!strategy.plan(c,laps+1),lap===laps)
    }
  }
})
