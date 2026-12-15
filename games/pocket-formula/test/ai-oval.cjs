'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race']
  .map(n=>readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {Speedway,Pit,Strategy,simulate,onlineRace,
    get L(){return L},
    start(track,random){
      reset('medium',random,{track,series:'stock',laps:5})
      count=-1
      clock=24
      for(const c of cars)c.finished=true
      return cars
    },
    plan(time){clock=time;Speedway.prepare(1/90)}
  }
`)()
const dt=1/90
function lineup(track='talladega',random=()=>.5){
  const cars=sim.start(track,random)
  return (number,lane,distance=0,speed=84)=>{
    const c=cars.find(c=>Number(c.number)===number)
    Object.assign(c,{s:1450+distance,t:lane*3.8,lane,v:speed,finished:false})
    return c
  }
}

test('the number 4 builds a run, pulls out when closing and holds throttle in clear air',()=>{
  const place=lineup()
  const c=place(4,-1),leader=place(9,-1,10)
  sim.plan(24)
  assert.equal(c.lane,-1)
  assert.ok(c.ovalPlan.liftUntil>24)
  const gap=c.ovalPlan.buffer
  for(let i=1;i<=180;i++)sim.plan(24+i*dt)
  assert.ok(c.ovalPlan.buffer>gap+3)
  leader.v=82.8
  sim.plan(27.5)
  assert.equal(c.lane,0)
  assert.ok(c.ovalPlan.sendUntil>28)
  c.t=0
  sim.plan(28)
  assert.ok(c.tow===0&&c.stockPedal>.95)
  const pedal=c.stockPedal
  sim.plan(32)
  assert.ok(c.stockPedal<pedal)
})

test('a team draft is preferable to an equally fast stranger in an adjacent lane',()=>{
  function choose(number){
    const place=lineup()
    const c=place(11,-1)
    place(number,0,20)
    sim.plan(24)
    return c.lane
  }
  assert.equal(choose(14),-1)
  assert.equal(choose(91),0)
})

test('a fast car closing from behind vetoes a move, and a caution cancels an attack',()=>{
  const place=lineup()
  const c=place(4,-1)
  place(9,-1,12,79)
  const rival=place(7,0,-13,91)
  sim.plan(24)
  assert.equal(c.lane,-1)
  rival.s-=19
  sim.plan(24.5)
  assert.equal(c.lane,0)
  assert.ok(c.ovalPlan.sendUntil>25)
  rival.d.out='Incident'
  sim.plan(25)
  assert.equal(c.ovalPlan.sendUntil,0)
  assert.ok(c.stockPedal<0)
})

test('late in the race a drafting partner will pull out to challenge the leader',()=>{
  function attempt(metresToGo){
    const place=lineup()
    const c=place(18,-1)
    const leader=place(4,-1,8)
    place(37,-1,-8)
    for(const b of [c,leader])b.s+=5*sim.L-1450-metresToGo
    sim.plan(24)
    sim.plan(29)
    return c.lane
  }
  assert.equal(attempt(3000),-1)
  assert.equal(attempt(220),0)
})

test('Indianapolis corner pace reflects wear and race form is sampled once',()=>{
  let calls=0
  const place=lineup('indy',()=>{calls++;return .5})
  const c=place(4,-1,0,75)
  c.s=640
  sim.plan(24)
  const baseline=c.stockPedal
  const prior=calls
  c.wear.fill(.88)
  sim.plan(25)
  assert.ok(c.stockPedal<baseline)
  assert.equal(calls,prior)
})

for(const track of ['indy','talladega']){
  test(track+' crew signals early and the AI moves from high to low in stages',()=>{
    const place=lineup(track),c=place(4,1)
    const entry=sim.L+sim.Pit.entry
    c.s=entry-710
    c.wear.fill(.94)
    sim.plan(24)
    assert.ok(c.order)
    assert.equal(c.lane,0)
    for(let i=0;i<90*12&&!c.pit;i++)sim.simulate(dt,0,0,[])
    assert.equal(c.pit?.phase,'entry')
    assert.equal(c.lane,-1)
    assert.ok(c.t< -6.5&&c.v>68)
  })

  test(track+' pit assistant waits for a queue slot instead of stopping a car in a fast lane',()=>{
    const place=lineup(track)
    const car=place(18,1),ahead=place(4,1),through=place(9,0)
    car.s=sim.L+sim.Pit.entry
    car.order={box:'medium',repair:false}
    ahead.s=car.s+7.21
    ahead.pit={phase:'entry',line:sim.L,start:sim.Pit.entry+35}
    through.s=car.s-30
    const pack=[car,ahead,through]
    assert.equal(sim.Pit.step(car,dt,pack,5),false)
    assert.equal(car.v,84)
    assert.ok(car.order)
    ahead.s+=4
    assert.equal(sim.Pit.step(car,dt,pack,5),true)
    assert.ok(car.v>80)
  })
}

test('a driver leaving Talladega waits on the apron for a safe merge',()=>{
  const place=lineup(),c=place(4,1)
  c.t=-9.3;c.v=55;c.pit={phase:'exit'}
  sim.plan(24)
  c.pit=null
  sim.plan(25)
  assert.equal(c.lane,-1)
  assert.ok(c.stockTurn<.15)
  c.v=73
  const faster=place(9,-1,-12,86)
  sim.plan(26)
  assert.ok(c.stockTurn<.15)
  faster.s+=50
  sim.plan(27)
  assert.ok(c.stockTurn>.4)
})
