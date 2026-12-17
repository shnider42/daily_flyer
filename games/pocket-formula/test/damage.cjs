'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const Damage = require('../public/damage.js')

function car(mode = 'hardcore', ...draws) {
  const c = {v: 62, t: 0, s: 0}
  Damage.init(c, mode, () => draws.shift() ?? .65)
  return c
}
const tick = (c, throttle = 1) => Damage.step(c, 1/90, throttle)

test('clean car has no penalties and restarting clears every fault', () => {
  const c = car()
  const clean = {power:1, grip:1, drag:0, pull:0, braking:1}
  assert.deepEqual(tick(c), clean)
  Damage.impact(c, 'side', -1, 1)
  assert.ok(c.d.out)
  Damage.init(c, 'basic')
  assert.deepEqual(tick(c), clean)
  assert.deepEqual(c.d.events, [])
  assert.deepEqual(Damage.report(c), [])
  assert.equal(Damage.status(c), '')
})

test('basic mode caps cumulative damage and remains drivable after repeated hits', () => {
  const c = car('basic')
  for (let i=0; i<10; i++) {
    for (const zone of ['front','rear','side']) Damage.impact(c, zone, 1, 1)
  }
  const m = tick(c)
  assert.equal(c.d.out, '')
  assert.ok(c.d.tires.every(t => t < .75))
  assert.ok(c.d.events.every(e => e.type !== 'wheel' && e.type !== 'wing'))
  assert.ok(m.grip > .7 && m.grip < 1 && m.power === 1)
})

test('medium permits a lost wing and puncture but no terminal damage', () => {
  const c = car('medium')
  Damage.impact(c, 'front', -1, .95)
  Damage.impact(c, 'side', 1, .95)
  Damage.impact(c, 'front', -1, 1)
  assert.equal(c.d.front, 1)
  assert.equal(c.d.events.filter(e => e.type === 'wing').length, 1)
  assert.equal(c.d.out, '')
  assert.ok(c.d.tires[1] >= .75 && c.d.tires[1] < 1)
  assert.ok(!c.d.fire && tick(c).power > 0)
  c.v = 0
  assert.equal(tick(c).drag, 0)
})

test('glancing contact has localized, small consequences', () => {
  const c = car()
  Damage.impact(c, 'front', -1, .10)
  assert.equal(c.d.frontSide, -1)
  assert.equal(c.d.bodySide, -1)
  assert.ok(c.d.front > 0 && c.d.front < .10)
  assert.equal(c.d.rear, 0)
  assert.ok(c.d.tires[0] > 0)
  assert.equal(Damage.status(c), 'Front wing chip')
  assert.deepEqual(c.d.events.map(e => e.type), ['spark'])
  assert.ok(tick(c).grip < 1)
})

test('front and rear wing loss generate matching debris and stronger effects at speed', () => {
  for (const zone of ['front', 'rear']) {
    const c = car()
    Damage.impact(c, zone, 1, .66)
    assert.equal(c.d[zone], 1)
    assert.ok(c.d.events.some(e => e.type === 'wing' && e.side === 1 && e.zone === zone))
    const fast = tick(c)
    c.v = 14
    const slow = tick(c)
    assert.ok(fast.grip < slow.grip && fast.braking < slow.braking)
    assert.ok(fast.drag > slow.drag)
    assert.equal(c.d.out, '')
  }
})

test('punctures on either axle pull towards the correct side', () => {
  for (const side of [-1, 1]) {
    for (const rear of [false, true]) {
      const c = car('hardcore', .65, rear ? .2 : .8)
      Damage.impact(c, 'side', side, .56)
      const m = tick(c)
      const idx = (rear ? 2 : 0) + (side > 0)
      assert.ok(c.d.tires[idx] >= .75 && c.d.tires[idx] < 1)
      assert.equal(Math.sign(m.pull), side)
      assert.ok(m.grip < .8 && m.braking < .95 && m.drag > 7)
      assert.match(Damage.status(c), /puncture/)
      assert.equal(c.d.out, '')
    }
  }
})

test('a wheel loss retires only that car and emits one debris event', () => {
  const c = car('hardcore', .6, .3)
  const other = car()
  Damage.impact(c, 'side', -1, .86)
  Damage.impact(c, 'side', -1, .86)
  assert.equal(c.d.tires[2], 1)
  assert.equal(c.d.out, 'RL wheel lost')
  assert.equal(tick(c).power, 0)
  assert.deepEqual(c.d.events.filter(e => e.type === 'wheel'),
    [{type:'wheel', index:2, zone:'side', side:-1}])
  assert.equal(tick(other).power, 1)
  assert.equal(other.d.events.length, 0)
})

test('a severe rear impact may ignite the engine or be survivable', () => {
  const fire = car('hardcore', .6, .01)
  const safe = car('hardcore', .6, .95)
  for (const c of [fire, safe]) Damage.impact(c, 'rear', -1, .95)
  assert.ok(fire.d.fire)
  assert.equal(fire.d.out, 'Engine fire')
  assert.equal(tick(fire).power, 0)
  assert.equal(safe.d.out, '')
  assert.ok(tick(safe).power < 1)
  const level = safe.d.engine
  for (let i=0; i<900; i++) tick(safe, .7)
  assert.equal(safe.d.engine, level)
  for (let i=0; i<9000; i++) tick(safe, 1)
  assert.equal(safe.d.out, 'Engine failure')
})

test('engine, powertrain and electrical faults have both partial and terminal forms', () => {
  for (const [key, draw] of [['engine',.25], ['drive',.56], ['electric',.90]]) {
    const reduced = car('hardcore', 0, draw, .4)
    const m = tick(reduced)
    assert.ok(m.power < 1 && reduced.d[key] > 0 && !reduced.d.out)
    if (key === 'electric') {
      assert.equal(m.power, 0)
      Damage.step(reduced, 1, 1)
      assert.ok(tick(reduced).power > 0)
    }
    const terminal = car('hardcore', 0, draw, .01)
    assert.equal(tick(terminal).power, 0)
    assert.ok(terminal.d.out)
    assert.equal(terminal.d[key], 1)
  }
})

test('mechanical fault exposure follows distance, load and damage independent of step rate', () => {
  const a = car(), b = car(), parked = car(), lifted = car(), worn = car()
  parked.v = 0
  Damage.impact(worn, 'rear', 1, .75)
  for (let i=0; i<900; i++) tick(a)
  for (let i=0; i<300; i++) Damage.step(b, 1/30, 1)
  for (let i=0; i<900; i++) {
    tick(parked)
    tick(lifted, .2)
    tick(worn)
  }
  assert.ok(Math.abs(a.d.remaining - b.d.remaining) < .00001)
  assert.ok(parked.d.remaining > lifted.d.remaining)
  assert.ok(lifted.d.remaining > a.d.remaining && worn.d.remaining < a.d.remaining)
  for (const mode of ['basic', 'medium']) {
    const c = car(mode, 0)
    for (let i=0; i<900; i++) tick(c)
    assert.equal(c.d.remaining, Infinity)
    assert.deepEqual(Damage.report(c), [])
  }
})

test('hardcore fire and blast probability boundaries apply to all hit directions', () => {
  for (const [zone, lo, hi] of [['front', .002, .01], ['side', .006, .02], ['rear', .02, .06]]) {
    function hit(severity, fireDraw, blastDraw, mode='hardcore') {
      const c = car(mode, .6, ...(zone==='side' ? [.6] : []), fireDraw, blastDraw)
      Damage.impact(c, zone, 1, severity)
      return c
    }
    for (const [s, chance] of [[.83, lo], [.915, (lo+hi)/2], [1, hi]]) {
      assert.equal(hit(s, chance + .00001, 0).d.fire, false)
      const flame = hit(s, chance - .00001, .025)
      assert.ok(flame.d.fire && !flame.d.blast)
      assert.equal(flame.d.out, 'Engine fire')
      const explosion = hit(s, chance - .00001, .02499)
      assert.ok(explosion.d.fire && explosion.d.blast)
      assert.equal(explosion.d.out, 'Engine explosion')
      assert.equal(tick(explosion).power, 0)
      if (s === 1 && zone !== 'rear') {
        assert.ok(explosion.d.events.some(e => e.type === 'wheel'))
        assert.ok(Damage.report(explosion).some(item => item.includes('wheel lost')))
      }
      Damage.init(explosion, 'hardcore')
      assert.ok(!explosion.d.blast && !explosion.d.fire)
    }
    assert.equal(hit(.829, 0, 0).d.fire, false)
    for (const mode of ['basic', 'medium']) assert.equal(hit(1, 0, 0, mode).d.fire, false)
  }
})

test('suspension and floor penalties start on medium, cooling leaks only on hardcore',()=>{
  for (const mode of ['basic','medium','hardcore']) {
    const c=car(mode)
    Damage.impact(c,'side',-1,.69)
    const d=c.d
    assert.equal(d.suspension[0]>0, mode!=='basic')
    assert.equal(d.floor>0, mode!=='basic')
    assert.equal(d.leak>0, mode==='hardcore')
    assert.deepEqual(d.suspension.slice(1), [0,0,0])
    assert.ok(!d.out)
  }
  const c=car()
  Damage.impact(c,'rear',1,.77)
  assert.ok(c.d.suspension[3]>0 && c.d.leak>0)
  assert.ok(Damage.report(c).includes('Coolant leak'))
})

test('suspension pulls toward bent corner, floor loss is strongest at speed',()=>{
  for(const i of [0,1,2,3]){
    const c=car()
    c.d.suspension[i]=.65
    const h=tick(c)
    assert.equal(Math.sign(h.pull),i%2?1:-1)
    assert.ok(h.drag>0&&h.braking<1&&h.grip<1)
    assert.match(Damage.status(c),/suspension bent/)
  }
  const c=car()
  c.d.floor=.55
  const fast=tick(c)
  c.v=8
  const slow=tick(c)
  assert.ok(fast.drag>slow.drag&&fast.grip<slow.grip&&fast.braking<slow.braking)
  assert.equal(Damage.status(c),'Floor cracked')
})

test('throttle management controls heat and power loss after a coolant leak',()=>{
  const c=car()
  Damage.impact(c,'side',1,.80)
  const leak=c.d.leak
  for(let i=0;i<90*45;i++)tick(c,1)
  assert.ok(c.d.heat>=.6&&c.d.heat<1)
  assert.equal(Damage.status(c),'Overheating · lift')
  c.d.phase=1
  const hot=tick(c).power
  for(let i=0;i<90*25;i++)tick(c,0)
  c.d.phase=1
  assert.ok(c.d.heat<.1&&tick(c).power>hot)
  assert.equal(c.d.leak,leak)
  for(let i=0;i<90*90;i++)tick(c,1)
  assert.equal(c.d.out,'Cooling failure')
  assert.equal(tick(c).power,0)
})

test('crush follows the struck region, side and selected damage setting',()=>{
  for (const [region,zone] of ['front','side','rear'].entries()) {
    for (const side of [-1,1]) {
      const index=2*region+(side>0)
      const depths=['basic','medium','hardcore'].map(mode=>{
        const c=car(mode)
        Damage.impact(c,zone,side,.21)
        assert.deepEqual(c.d.crush,[0,0,0,0,0,0])
        Damage.impact(c,zone,side,.76)
        assert.ok(c.d.crush[index]>0 && c.d.crush[index]<=1)
        for(let i=0; i<6; i++){
          if(i===index)continue
          if((i^1)===index&&zone!=='side'){
            assert.ok(c.d.crush[i]>0 && c.d.crush[i]<c.d.crush[index])
          } else assert.equal(c.d.crush[i],0)
        }
        return c.d.crush[index]
      })
      assert.ok(depths[0]<depths[1] && depths[1]<depths[2])
      assert.ok(depths[2]>.42)
    }
  }
})

test('repeated hits fold a panel once and a repaired wing does not straighten the chassis',()=>{
  const Strategy=require('../public/strategy.js')
  const c=car('medium')
  for(let i=0;i<8;i++)Damage.impact(c,'front',-1,.59)
  assert.equal(c.d.crush[0],.7)
  assert.equal(c.d.crush[1],0)
  Damage.impact(c,'front',1,.58)
  assert.ok(c.d.crush[1]>0)
  assert.equal(c.d.events.filter(e=>e.type==='panel').length,1)
  const shape=c.d.crush.slice()
  assert.ok(Strategy.service(c,'medium',true))
  assert.equal(c.d.front,0)
  assert.deepEqual(c.d.crush,shape)
  assert.ok(Damage.report(c).includes('Left nose crushed'))
  Damage.init(c,'medium')
  assert.deepEqual(c.d.crush,[0,0,0,0,0,0])
})

test('front, side and tail damage affect different aspects of driving',()=>{
  const damaged=index=>{
    const c=car()
    c.d.crush[index]=.7
    return tick(c)
  }
  const nose=damaged(0), left=damaged(2), right=damaged(3), tail=damaged(4)
  assert.ok(nose.grip<tail.grip && tail.grip<1)
  assert.ok(tail.braking<nose.braking)
  assert.ok(left.drag>nose.drag && left.drag>tail.drag)
  assert.ok(left.pull<0 && left.pull===-right.pull)
})

test('another car hitting a wreck adds deformation without repeating retirements or fire rolls',()=>{
  const c=car('hardcore',.6,.4,.9)
  Damage.impact(c,'side',-1,.9)
  assert.equal(c.d.out,'RL wheel lost')
  const history=JSON.stringify(c.d.tires)
  c.d.random=()=>assert.fail('a wreck cannot roll for further failures')
  c.d.events.length=0
  Damage.impact(c,'rear',1,1)
  Damage.impact(c,'side',1,.9)
  assert.ok(c.d.crush[5]===1 && c.d.crush[3]>.5)
  assert.ok(c.d.events.some(e=>e.type==='panel'))
  assert.equal(c.d.out,'RL wheel lost')
  assert.equal(JSON.stringify(c.d.tires),history)
  assert.ok(!c.d.fire && !c.d.blast)
})

test('chariot reports use the actual team and axle after losing a horse and wheel',()=>{
  const c=Object.assign(car(),{kind:'chariot',rig:{horses:15,wheels:3,runaway:0}})
  assert.equal(Damage.condition(c),'4/4 horses · 2/2 wheels')
  assert.equal(Damage.status(c),'')
  Object.assign(c.rig,{horses:13,wheels:2,runaway:3.1})
  Object.assign(c.d,{front:.52,rear:.1,drive:.14,tires:[1,1,0,0],leak:1})
  assert.equal(Damage.condition(c),'3/4 horses · 1/2 wheels')
  const issues=Damage.report(c)
  assert.equal(Damage.status(c),'One horse loose')
  assert.ok(issues.includes('Left wheel lost')&&issues.includes('Runaway team · 3.1s'))
  assert.doesNotMatch(issues.join(' '),/wing|tire|engine|coolant|sidepod|puncture/i)
  c.d.out='Axle collapsed'
  assert.equal(Damage.status(c),'Axle collapsed')
})

test('pod readouts distinguish reduced turbine output from a missing turbine',()=>{
  const c=Object.assign(car(),{kind:'pod',rig:{engines:3,integrity:[1,1]}})
  assert.equal(Damage.condition(c),'L 100% · R 100%')
  assert.equal(Damage.status(c),'')
  c.rig.integrity=[.48,.34]
  c.rig.engines=1
  assert.equal(Damage.condition(c),'L 48% · R lost')
  assert.deepEqual(Damage.report(c),['Right turbine lost','Left turbine 48%'])
  Object.assign(c.d,{out:'Turbines lost',broken:31,tires:[1,1,1,1],front:1,rear:.2})
  assert.equal(Damage.status(c),'Turbines lost')
  assert.doesNotMatch(Damage.report(c).join(' '),/wheel|tire|wing|puncture|sidepod/i)
})

test('motorcycle reports collapse corner damage into two wheels and fairings',()=>{
  const c=Object.assign(car(),{kind:'bike'})
  assert.equal(Damage.condition(c),'')
  Object.assign(c.d,{tires:[.76,.84,1,1],out:'RR wheel lost',rear:.2,front:.5})
  const issues=Damage.report(c)
  assert.equal(issues.filter(v=>v==='Rear wheel lost').length,1)
  assert.equal(issues.filter(v=>v==='Front puncture').length,1)
  assert.ok(issues.includes('Tail fairing scuffed')&&issues.includes('Front fairing bent'))
  assert.doesNotMatch(issues.join(' '),/wing|sidepod|car /i)
})
