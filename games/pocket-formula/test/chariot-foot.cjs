'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {create,step,canMount,mountDistance,walkDistance,LENGTH,RESERVE_X,ROLL_TIME}=require('../public/chariot/race.js')
const dt=1/90

function scene(humans=[0],options={}) {
  const g=create({seed:7,foot:true,humans,...options})
  for(const r of g.racers) {
    if(!r.human){r.out=true;g.retired++;continue}
    r.x=0
    r.s=55+humans.indexOf(r.id)*30
  }
  return g
}
function run(g,n,u={}) {
  for(let i=0;i<n&&!g.done;i++)step(g,u,dt)
}
function events(g,type,id=g.player.id) {
  return g.events.filter(e=>e.type===type&&e.id===id)
}
function wreck(g,r) {
  Object.assign(r,{hp:1,x:11.99,speed:18,vx:7})
  step(g,{steer:1},dt)
}

test('human slots respond to their own team ID and missing input stays neutral',()=>{
  const g=scene([5,2,6])
  assert.equal(g.player,g.racers[5])
  assert.deepEqual(g.racers.filter(r=>r.human).map(r=>r.id),[2,5,6])
  const u=[]
  u[5]={steer:1,push:1}
  u[2]={steer:-1}
  run(g,90,u)
  assert.ok(g.racers[5].x>1&&g.racers[2].x< -1)
  assert.equal(g.racers[6].x,0)
  assert.equal(g.racers[6].brain.at,0)
  assert.ok(g.racers[5].speed>g.racers[6].speed)
  u[6]={action:'toggle'}
  step(g,u,dt)
  run(g,60,[])
  assert.ok(g.racers[6].walk)
  assert.equal(g.racers[2].walk,null)
  assert.equal(g.racers[5].walk,null)
})
test('host and guest get the same bash damage and cooldown',()=>{
  function duel(host) {
    const g=scene([0,1],{team:host})
    const [a,b]=g.racers
    a.s=b.s=25
    a.speed=b.speed=16
    b.x=4.5
    step(g,[{bash:1}],dt)
    run(g,15,[])
    assert.ok(a.cooldown>0&&b.hp<80&&a.hp>b.hp)
    return [a.hp,b.hp,a.cooldown,b.cooldown]
  }
  assert.deepEqual(duel(0),duel(1))
})
test('a finish, retirement or disconnect ends only that seat until all humans are done',()=>{
  const g=create({seed:5,foot:true,humans:[7,2,0],laps:1})
  const host=g.player
  host.s=LENGTH-.01
  host.speed=13
  step(g,[],dt)
  assert.ok(host.finished&&!g.done)
  step(g,[{action:'toggle'}],dt)
  assert.ok(g.racers[0].walk)
  step(g,[{disconnected:true}],dt)
  assert.ok(!g.done&&g.racers[0].retired&&!g.racers[0].walk)
  step(g,[{action:'toggle'},null,{action:'retire'}],dt)
  assert.ok(g.done&&g.racers[2].out&&g.racers[2].retired)
  assert.equal(events(g,'retire',0).length,1)
  assert.equal(g.wrecks.length,0)
  const end=g.time
  step(g,[],dt)
  assert.equal(g.time,end)
})

test('front and rear runners can sprint straight to board on mixed and full grids',()=>{
  for(const humans of [[3],[0,5,7],[0,1,2,3,4,5,6,7]])for(let seed=0;seed<16;seed++){
    const g=create({seed,foot:true,footStart:true,humans})
    for(const r of g.racers){
      assert.ok(r.startRun&&!canMount(r))
      assert.ok(Math.abs(walkDistance(r.walk,{x:r.walk.x,s:r.s})-15)<1e-7)
    }
    step(g,g.racers.map(()=>({action:'recall'})),dt)
    assert.ok(g.racers.every(r=>r.startRun&&r.walk&&!r.walk.recall))
    for(let i=0;i<225;i++) {
      step(g,g.racers.map(r=>({walkY:1,push:1,action:canMount(r)?'toggle':null})),dt)
    }
    assert.equal(g.events.filter(e=>e.type==='enter').length,8)
    assert.ok(!g.events.some(e=>e.type==='trample'))
    assert.ok(g.racers.every(r=>!r.startRun&&!r.walk&&r.speed>0))
  }
})
test('stopping can be cancelled, otherwise the chariot parks before its driver steps down',()=>{
  const g=scene(),r=g.player
  r.speed=17
  step(g,{action:'toggle',push:1},dt)
  assert.ok(r.stopping&&!r.walk&&r.speed<17)
  step(g,{action:'toggle'},dt)
  assert.ok(!r.stopping&&!r.walk)
  step(g,{action:'toggle'},dt)
  run(g,120)
  assert.ok(!r.stopping&&r.walk&&r.speed===0)
  assert.ok(canMount(r)&&mountDistance(r)>1)
  const s=r.s
  step(g,{action:'toggle'},dt)
  assert.equal(r.walk,null)
  assert.equal(r.s,s)
  assert.deepEqual(g.events.map(e=>e.type),['stop','cancel','stop','exit','enter'])
})
test('running over the finish cannot advance the axle, movement interrupts recall',()=>{
  const g=scene([0],{laps:1}),r=g.player
  const s=r.s=LENGTH-4
  step(g,{action:'toggle'},dt)
  run(g,60,{walkX:1})
  run(g,160,{walkY:1,push:1})
  assert.ok(r.walk.s>LENGTH&&!canMount(r)&&!r.finished)
  step(g,{action:'toggle'},dt)
  assert.ok(r.walk)
  step(g,{action:'recall'},dt)
  assert.ok(r.walk.recall>1)
  run(g,30,{walkY:-1})
  assert.equal(r.walk.recall,0)
  assert.ok(r.walk.vy<0)
  step(g,{action:'recall'},dt)
  run(g,110)
  assert.ok(r.walk)
  run(g,2)
  assert.equal(r.walk,null)
  assert.equal(r.s,s)
  assert.equal(r.bestLap,0)
  run(g,180)
  assert.ok(r.finished&&g.done)
})
test('sprint drains stamina, a dodge has a cooldown and runners stay on the track',()=>{
  const g=scene(),r=g.player
  step(g,{action:'toggle'},dt)
  const w=r.walk
  run(g,90,{walkY:-1,push:1})
  assert.ok(w.vy< -8&&w.stamina<85&&w.stride>0)
  const stamina=w.stamina
  step(g,{action:'roll',walkX:-1},dt)
  assert.equal(w.roll,ROLL_TIME-dt)
  assert.equal(w.stamina,stamina-20)
  run(g,40)
  assert.ok(!w.roll&&w.cooldown>0)
  step(g,{action:'roll'},dt)
  assert.equal(events(g,'roll').length,1)
  run(g,240,{walkX:-1,push:1})
  assert.ok(w.x< -13&&w.x> -14&&w.vx===0)
  run(g,180)
  assert.ok(w.stamina>35)
  step(g,{action:'roll',walkX:1},dt)
  assert.equal(events(g,'roll').length,2)
})
test('a passing team can trample a runner across the lap seam or miss a timed dodge',()=>{
  for(const roll of [false,true]){
    const g=scene([0,1]),[a,b]=g.racers
    step(g,[{action:'toggle'}],dt)
    Object.assign(a.walk,{s:-1,x:0})
    Object.assign(b,{s:LENGTH-7.6,x:0,speed:18})
    step(g,[roll?{action:'roll',walkX:1}:{}],dt)
    run(g,45,[])
    const hits=events(g,'trample')
    if(roll) {
      assert.equal(hits.length,0)
      assert.equal(a.walk.stun,0)
    } else {
      assert.equal(hits.length,1)
      assert.equal(hits[0].other,b.id)
      assert.ok(a.walk.stun>0&&a.walk.s> -1)
      run(g,90,[])
      assert.equal(a.walk.stun,0)
    }
  }
})

test('a first wreck throws the driver, a spare restores the axle and both wrecks persist',()=>{
  const g=scene(),r=g.player
  wreck(g,r)
  const s=r.s,first={...g.wrecks[0]}
  assert.ok(!g.done&&!r.out&&r.broken&&r.walk.stun>1)
  assert.equal(r.spares,1)
  step(g,{action:'toggle'},dt)
  assert.ok(r.broken)
  run(g,130)
  assert.ok(r.walk.x<RESERVE_X&&!r.walk.stun)
  step(g,{action:'recall'},dt)
  assert.equal(r.walk.recall,0)
  step(g,{action:'toggle'},dt)
  assert.ok(r.broken)
  run(g,45,{walkX:1})
  assert.ok(r.walk.x>=RESERVE_X)
  step(g,{action:'toggle'},dt)
  assert.ok(!r.broken&&!r.walk&&!r.spares)
  assert.equal(r.hp,75)
  assert.equal(r.stamina,80)
  assert.equal(r.s,s)
  assert.equal(events(g,'reserve').length,1)
  // Hit this driver's earlier wreck on the next circuit.
  Object.assign(r,{s:s+LENGTH-5,x:first.x,hp:1,speed:17})
  step(g,{},dt)
  assert.ok(r.out&&g.done&&!r.walk)
  assert.deepEqual(g.wrecks[0],first)
  assert.equal(g.wrecks.length,2)
  assert.notEqual(g.wrecks[1].key,first.key)
  assert.equal(g.wrecks[1].time,r.wreckTime)
  assert.deepEqual(events(g,'wreck').map(e=>e.key),g.wrecks.map(w=>w.key))
})
test('a recoverable crash in the finish tick cannot cost another full lap',()=>{
  const g=scene([0],{laps:1}),r=g.player
  r.s=LENGTH-.01
  wreck(g,r)
  assert.ok(!r.finished&&r.broken)
  run(g,180,{walkX:1})
  step(g,{action:'toggle'},dt)
  run(g,10)
  assert.ok(r.finished&&g.done&&r.finishTime>2)
})
test('a full automatic field can collect spares and finish through pile-ups',()=>{
  for(const seed of [6,12,18]){
    const g=create({foot:true,footStart:true,humans:[0,1,2,3,4,5,6,7],seed})
    run(g,90*180,null)
    assert.ok(g.done&&g.racers.every(r=>r.finished||r.out))
    assert.equal(new Set(g.racers.map(r=>r.place)).size,8)
    assert.equal(new Set(g.wrecks.map(w=>w.key)).size,g.wrecks.length)
    assert.ok(g.wrecks.length<=16)
  }
})
