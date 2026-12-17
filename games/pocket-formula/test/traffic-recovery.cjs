'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=n=>readFileSync(join(__dirname,'../public',n),'utf8')
const scripts=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(scripts.matchAll(/<script src="([^"?]+)/g),m=>read(m[1])).join('\n;\n')
// Run just the driving and collision phases so combat, services and
// wandering mechanics cannot move the obstruction during a trial.
const sim=new Function('module',source+`
  return {
    grid(series,track){
      reset('hardcore',()=>.7,{track,series,laps:5,gridSize:22})
      count=-1;clock=36
      for(const c of cars)c.finished=true
      return {cars,L}
    },
    tick(drivers){
      const dt=1/90
      clock+=dt
      if(stockSeries)Speedway.prepare(dt)
      for(const c of drivers)drive(c,dt,0,0)
      collide()
      Flags.step(vehicles(),clock,L)
      return contacts.size
    },
    plan:c=>traffic(c,at(c.s),1,hillForces(c))
  }
`)()
function stage(series='chaos',track='indy'){
  const {cars,L}=sim.grid(series,track)
  function car(i,s,t=0,v=0){
    return Object.assign(cars[i],{s,t,v,lane:t<0?-1:1,finished:false})
  }
  return {car,cars,L}
}

for(const [series,track] of [['chaos','indy'],['formula','spa'],['stock','indy'],['stock','sonoma']]){
  test(series+' at '+track+' can split a queue around a stopped rival with no retirement flag',()=>{
    const {car,L}=stage(series,track)
    const pack=Array.from({length:8},(_,i)=>car(i,400-9*(i>>1),i%2?-3.25:3.25))
    const stopped=car(8,440+L)
    stopped.engineOff=series==='chaos'
    const sides=new Set()
    for(let i=0;i<12*90;i++){
      sim.tick(pack)
      for(const c of pack)if(Math.abs(c.s-440)<1)sides.add(Math.sign(c.t))
    }
    assert.equal(sides.size,2)
    for(const c of pack)assert.ok(c.s>450&&!c.d.out,c.id+' should clear the obstruction')
  })

  test(series+' at '+track+' backs out of a nose-to-tail stop before steering past',()=>{
    const {car,L}=stage(series,track)
    const c=car(0,400),wreck=car(1,406.3+L)
    wreck.d.out='Engine failure'
    let starts=0,back=false,minimum=c.s
    for(let i=0;i<7*90;i++){
      assert.equal(sim.tick([c]),0)
      if(c.reverse&&!back)starts++
      back=c.reverse
      minimum=Math.min(minimum,c.s)
    }
    assert.equal(starts,1)
    assert.ok(minimum<399&&minimum>394)
    assert.ok(c.s>420&&!c.reverse)
  })
}

test('a closing car, pedestrian or new obstacle behind cancels the reverse request',()=>{
  const {car,L}=stage('formula')
  const c=car(0,400),wreck=car(1,406.3),other=car(2,L+374,0,42)
  wreck.d.out='Engine failure'
  assert.ok(!sim.plan(c).reverse)
  other.s=900
  other.walk={s:395+L,t:0,speed:0,yaw:0}
  assert.ok(!sim.plan(c).reverse)
  other.walk=null
  for(let i=0;i<80;i++)sim.tick([c])
  assert.ok(c.reverse&&c.v>0)
  other.s=c.s-6.7+L
  other.v=0
  const command=sim.plan(c)
  assert.ok(!command.reverse&&command.throttle>0)
  for(let i=0;i<30;i++)assert.equal(sim.tick([c]),0)
  assert.ok(!c.reverse)
})

for(const type of ['mine','oil','spikes']){
  test('Chaos notices a visible '+type+' across the lap seam and takes a clear line',()=>{
    const {car,L,cars}=stage()
    const c=car(0,-35,0,24)
    const trap={s:L+2,t:0,type,pop:-1,age:1}
    cars.at(-1).combat.traps=[trap]
    let cleared=false
    for(let i=0;i<4*90;i++){
      sim.tick([c])
      trap.age+=1/90
      if(Math.abs(c.s-2)<4.6){
        assert.ok(Math.abs(c.t)>3.2)
        cleared=true
      }
    }
    assert.ok(cleared&&c.s>10)
  })
}

test('a spent, distant or freshly dropped device does not trigger a swerve',()=>{
  const {car,L,cars}=stage()
  const c=car(0,400,3.25,26)
  const owner=cars.at(-1),trap={s:L+430,t:3.25,type:'mine',pop:-1,age:0}
  const baseline=sim.plan(c)
  owner.combat.traps=[trap]
  assert.deepEqual(sim.plan(c),baseline)
  trap.age=1
  trap.pop=.1
  assert.deepEqual(sim.plan(c),baseline)
  trap.pop=-1
  trap.t=-8
  assert.deepEqual(sim.plan(c),baseline)
  trap.t=c.t
  assert.notEqual(sim.plan(c).turn,baseline.turn)
})
