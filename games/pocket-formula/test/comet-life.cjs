'use strict'

const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot',
  'midway','freeride','kart','music','rescue','race']
  .map(name=>readFileSync(require.resolve('../public/'+name+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {onlineRace,Kart,barrier,hit,collide,vehicles,get me(){return me},get cars(){return cars}}
`)()
const idle={turn:0,throttle:0},dt=1/90

// Run the actual numbered input path, including the parked car, separate
// kart, crew, flags and interventions that a detached stunt test omits.
function start(series='formula',first='comet',level='hardcore'){
  const room=sim.onlineRace({series,track:'indy',players:2,noAI:true,footStart:true,level})
  const c=sim.me
  c.d.random=()=>.99
  const snap=()=>room.snapshot().cars.at(-1)
  function tick(frames=1,cmd=idle){
    for(let i=0;i<frames;i++)room.step(dt,[cmd,idle])
  }
  const tap=(action,axes={})=>{
    const cmd={...idle,action,actionSeq:c.actionSeq+1,...axes}
    tick(1,cmd)
    return cmd
  }
  tap(first)
  assert.ok(c.walk.kart&&c.kart.occupied)
  return {room,c,k:c.kart,snap,tap,tick}
}
const impact=(k,speed)=>sim.hit(k,'front',1,Math.min(1,speed/25),speed,1)
function parked(c){
  return [c.s,c.t,c.completed,c.finishTime,c.finished,c.d,c.wear,c.crew.kartBest,c.walk.hit]
}

for(const series of ['formula','stock']){
  test(series+' ignites a Comet, removes its collision body, then respawns without retiring the driver',()=>{
    const {c,k,tap,tick,snap,room}=start(series)
    const before=parked(snap())
    impact(k,26)
    assert.ok(k.blaze>1&&!k.burst&&!k.d.fire&&!k.d.out)
    tick(90)
    tap('park')
    assert.equal(c.kart,k)
    assert.ok(k.blaze>0&&!k.park)
    tick(32)
    const lost=snap()
    assert.ok(lost.kart.burst>0&&!lost.kart.blaze&&lost.kart.reboot>1.5)
    assert.ok(!lost.kart.occupied&&lost.walk.kart&&!lost.walk.hit)
    assert.ok(!sim.vehicles().includes(k)&&sim.Kart.field(sim.cars,true).includes(k))
    const late=tap('eject')
    tick(134,late)
    assert.equal(c.kart,k)
    tick(30,late)
    const back=snap()
    assert.ok(back.kart.serial>lost.kart.serial&&back.kart.occupied&&back.kart.comet)
    assert.ok(!back.kart.burst&&!back.kart.reboot&&!back.kart.pilot&&!back.kart.blaze)
    assert.equal(back.kart.boost,1)
    assert.equal(back.actionSeq,late.actionSeq)
    assert.equal(room.ended(),false)
    assert.deepEqual(parked(back),before)
    assert.ok(lost.kart.reboot>1.5,'the old network frame remains immutable')
    impact(c.kart,48)
    assert.ok(!c.kart.burst,'spawn protection')
    tick(110)
    impact(c.kart,48)
    assert.ok(c.kart.burst&&!c.kart.blaze)
  })

  test(series+' destroys only the Comet on impact with the pilot’s parked car',()=>{
    const {c,k,tick,snap}=start(series,'comet','basic')
    const before=parked(snap())
    Object.assign(k,{s:c.s-3.4,t:c.t,v:48})
    sim.collide()
    assert.ok(k.burst&&!k.blaze&&!k.d.out)
    tick(165)
    assert.ok(c.kart!==k&&c.kart.occupied)
    assert.deepEqual(parked(snap()),before)
  })

  test(series+' keeps the kart’s damage and tire wear separate through a Comet loss and replacement',()=>{
    const {c,k,tick,tap,snap}=start(series,'kart')
    const before=parked(snap())
    k.d.body=.24;k.wear[1]=.12
    tap('kart');tap('comet')
    const comet=c.kart
    assert.ok(comet.comet&&comet.occupied&&comet.d!==k.d&&comet.wear!==k.wear)
    assert.equal(comet.d.body,0)
    assert.equal(comet.wear[1],0)
    impact(comet,40)
    tick(152)
    assert.ok(c.kart.occupied&&c.kart.comet&&c.kart!==comet)
    tap('kart');tap('kart')
    assert.ok(c.walk.kart&&!c.kart.comet&&c.kart.occupied)
    assert.equal(c.kart.d.body,.24)
    assert.equal(c.kart.wear[1],.12)
    assert.deepEqual(parked(snap()),before)
  })
}

test('a parked Comet can burn up without teleporting the owner back inside it',()=>{
  const {c,k,tick,tap,snap}=start()
  tap('kart')
  assert.ok(!c.walk.kart&&!k.occupied)
  tick(80,{...idle,walkY:1})
  const before=snap()
  impact(k,28)
  tick(130)
  assert.ok(k.burst&&!k.reseat)
  tap('comet')
  assert.ok(!c.walk.kart&&c.kart===k)
  tick(155)
  assert.equal(snap().kart,null)
  assert.ok(!c.walk.hit&&!c.walk.kart&&!c.finished)
  assert.deepEqual([snap().walk.s,snap().walk.t],[before.walk.s,before.walk.t])
  tap('comet')
  assert.ok(c.kart.occupied&&c.kart.serial>k.serial)
})

test('light knocks accumulate in the Comet alone, and a burning pilot can still eject',()=>{
  const {c,k,tap,tick}=start()
  impact(k,13)
  assert.equal(k.stress,0)
  impact(k,15)
  assert.ok(!k.blaze&&k.stress>0)
  impact(k,15);impact(k,15)
  assert.ok(k.blaze&&!k.d.out&&!k.d.fire)
  tap('eject')
  assert.ok(k.pilot&&!k.occupied&&!c.walk.hit)
  tick(240)
  assert.ok(c.kart!==k&&c.kart.occupied&&!c.d.out)
})

for(const park of [false,true]){
  const place=park?'park':'track'
  test(place+' ejection simulates a fall, then respawns in the same venue without replaying the tap',()=>{
    const {c,tap,tick,snap}=start()
    if(park)tap('park')
    const k=c.kart
    tick(74,{...idle,boost:true})
    assert.ok(k.z>3)
    const eject=tap('eject')
    const startFrame=snap()
    assert.ok(startFrame.kart.pilot.z>k.z&&!startFrame.kart.occupied)
    tick(22,eject)
    assert.ok(k.pilot.age>.2&&Math.abs(k.pilot.x)>.5)
    const before=snap()
    // The park permits higher initial velocities and a longer arc.
    for(let i=0;i<320&&!k.pilot.landed;i++)tick(1,eject)
    const fallen=snap()
    assert.ok(fallen.kart.burst&&fallen.kart.pilot.landed&&!fallen.walk.hit)
    assert.ok(fallen.kart.pilot.age>before.kart.pilot.age&&!before.kart.pilot.landed)
    tick(190,eject)
    assert.ok(c.kart!==k&&c.walk.kart&&c.kart.occupied&&!c.kart.pilot)
    assert.equal(c.kart.park,park)
    assert.equal(c.actionSeq,eject.actionSeq)
    assert.equal(c.d.out,'')
  })

  test(place+' dodge uses the requested direction only once before touchdown',()=>{
    const {c,tick,tap,snap}=start()
    if(park)tap('park')
    const k=c.kart
    Object.assign(k,{s:105,t:0})
    tap('jump')
    tick(18)
    const dodge=tap('flip',{turn:.6,throttle:-.8})
    const first=snap().kart
    assert.ok(first.flip>0&&!first.canFlip&&first.reverse)
    assert.deepEqual([first.flipX,first.flipY],[.6,-.8])
    tick(8,dodge)
    const progress=k.flip
    tap('flip',{turn:-1})
    assert.ok(k.flip>progress&&k.flipX>0&&k.flipY<0)
    tick(50)
    assert.ok(k.z>0&&!k.canFlip&&!k.flip&&k.t>1)
    tap('flip')
    assert.ok(!k.flip)
    tick(150)
    assert.ok(!k.z&&k.canFlip&&k.grounded&&!k.burst)
    tick(15,dodge)
    assert.ok(!k.flip&&k.canFlip)
    tap('flip',{turn:-1})
    assert.deepEqual([k.flipX,k.flipY],[-1,0])
  })
}

test('a Comet can fly beyond the track wall but cannot land out of bounds or clear the outer limit',()=>{
  for(const beyond of [false,true]){
    const {c,k,tick}=start()
    const edge=sim.barrier(125,1),limit=sim.Kart.airLimit(125,1)
    assert.ok(limit>=edge+10)
    Object.assign(k,{s:125,t:edge+6,z:4,vz:0,grounded:false})
    tick(10)
    assert.ok(!k.burst&&k.t>edge&&k.z>3)
    if(beyond)k.t=limit+1
    tick(beyond?1:70)
    assert.ok(k.burst&&!c.d.out)
    tick(165)
    assert.ok(c.kart!==k&&c.kart.occupied&&c.kart.grounded)
  }
})

test('a full-throttle park run earns rings, explodes against the far fence and returns with progress',()=>{
  const {c,tap,tick,snap}=start()
  const before=parked(snap())
  tap('park')
  const k=c.kart
  assert.ok(k.park&&!sim.vehicles().includes(k))
  for(let i=0;i<1150&&!k.burst;i++)tick(1,{...idle,throttle:1})
  assert.ok(k.burst&&k.rings>=2)
  tick(155)
  assert.ok(c.kart.park&&c.kart.occupied&&c.kart!==k)
  assert.deepEqual([c.kart.rings,c.kart.nextRing],[k.rings,k.nextRing])
  tap('kart')
  assert.ok(!c.kart.park&&c.walk.kart&&c.kart.occupied)
  assert.deepEqual(parked(snap()),before)
})

test('a Comet replacement never reverses an existing race retirement',()=>{
  const {c,k,tick,tap,snap}=start('stock')
  c.d.out='Engine failure'
  c.d.engine=.93
  c.finishTime=19.2
  c.retired=8
  const before=parked(snap())
  impact(k,50)
  tick(160)
  assert.ok(c.walk.kart&&c.kart.occupied&&c.kart!==k)
  tap('kart')
  assert.ok(!c.walk.kart&&!c.walk.hit)
  assert.deepEqual(parked(snap()),before)
})

test('a pilot disconnecting mid-ejection does not leave a vehicle or respawn into a vacant slot',()=>{
  const {c,tap,tick,snap}=start()
  tap('park')
  tap('jump')
  tick(28)
  tap('eject')
  assert.ok(c.kart.pilot)
  tick(380,{...idle,disconnected:true})
  assert.equal(snap().kart,null)
  assert.equal(snap().walk,null)
  assert.equal(c.d.out,'Disconnected')
})

for(const series of ['formula','stock']){
  test(series+' keeps the kart replacement clock running while a Comet is in use',()=>{
    const {c,k,tick,tap,snap}=start(series,'kart')
    impact(k,49)
    tick(170)
    assert.ok(k.d.out&&sim.Kart.remaining(k)>6)
    tap('kart')
    assert.ok(!c.walk.kart)
    tap('comet')
    assert.ok(c.walk.kart&&c.kart.comet)
    const comet=c.kart
    tick(90)
    tap('kart')
    tap('kart')
    assert.ok(!c.walk.kart&&c.kart===comet,'switching to the Comet must not repair a wrecked kart')
    const wait=sim.Kart.waitForKart(c)
    assert.ok(wait>5&&wait<6.2)
    assert.ok(Math.abs(sim.Kart.waitForKart(snap())-wait)<.001)
    tap('comet')
    assert.ok(c.walk.kart&&c.kart.comet)
    tick(Math.ceil(wait/dt))
    assert.equal(sim.Kart.waitForKart(c),0)
    assert.equal(sim.Kart.waitForKart(snap()),0)
    tap('kart')
    tap('kart')
    assert.ok(c.walk.kart&&!c.kart.comet&&c.kart!==k&&!c.kart.d.out)
  })
}

test('a four-player park head-on respawns both pilots without affecting either other participant',()=>{
  const room=sim.onlineRace({series:'formula',track:'indy',players:4,noAI:true,footStart:true,level:'medium'})
  const send=(action,actionSeq)=>room.step(dt,Array.from({length:4},()=>({...idle,action,actionSeq})))
  send('comet',1)
  send('park',2)
  for(let i=0;i<50;i++)send(null,2)
  const [a,b,c,d]=sim.cars.map(car=>car.kart)
  Object.assign(a,{s:5,t:0,v:36})
  Object.assign(b,{s:8.7,t:0,v:36,yaw:Math.PI})
  send(null,2)
  assert.ok(a.burst&&b.burst&&!c.burst&&!d.burst)
  assert.ok(sim.vehicles().every(body=>!body.isKart))
  for(let i=0;i<165;i++)send(null,2)
  const after=room.snapshot().cars
  assert.deepEqual(after.map(driver=>driver.kart.serial),[a.serial+1,b.serial+1,c.serial,d.serial])
  assert.equal(new Set(after.map(driver=>driver.kart.t)).size,4)
  assert.ok(after.every(driver=>driver.kart.park&&driver.kart.occupied&&!driver.d.out))
})

for(const park of [false,true]){
  const where=park?'Stunt Park':'circuit'
  function launch(){
    const a=start()
    if(park)a.tap('park')
    const k=a.c.kart
    Object.assign(k,{s:park?-85:210,t:park?-55:0})
    return {...a,k}
  }
  test(where+' jet accelerates without jumping, cuts on empty and rearms on release',()=>{
    const {k,tick,snap}=launch()
    const burn={...idle,jet:true}
    tick(45,burn)
    assert.ok(k.v>10&&k.grounded&&k.jet&&k.boosting&&!k.z)
    assert.ok(snap().kart.jet&&k.boost<.85&&k.boost>.8)
    k.boost=.001
    tick(12,burn)
    assert.ok(!k.jet&&!k.boosting&&k.empty&&k.boost>0)
    tick(20)
    const before=k.boost
    tick(3,burn)
    assert.ok(k.jet&&k.boost<before&&!k.empty)
  })
  test(where+' jump and neutral double jump work on empty, then require a landing',()=>{
    const {k,tick,tap}=launch()
    k.boost=0
    tap('jump')
    k.boost=0
    tick(33)
    const up=k.vz
    const jump=tap('flip')
    assert.ok(!k.flip&&!k.canFlip&&k.vz>up+3&&!k.v)
    const boosted=k.vz
    tick(9,jump)
    tap('flip',{turn:1})
    assert.ok(!k.flip&&k.vz<boosted&&!k.v&&!k.u)
    tick(340)
    assert.ok(k.grounded&&k.canFlip)
  })
  test(where+' nose controls trade speed for height and the aerial dodge window expires',()=>{
    const run=pitchAxis=>{
      const {k,tap,tick}=launch()
      tap('jump')
      tick(40,{...idle,pitchAxis,jet:true})
      return {k,tap,tick}
    }
    const level=run(0).k
    const {k,tap,tick}=run(1)
    assert.ok(k.pitch>.9&&k.v<level.v&&k.z>level.z&&k.canFlip)
    tick(80,{...idle,jet:true,pitchAxis:.5})
    assert.ok(k.z&&!k.canFlip&&!k.dodgeTime)
    tap('flip',{throttle:1})
    assert.ok(!k.flip&&!k.canFlip)
  })
  test(where+' countersteering cancels a diagonal flip without granting a third jump',()=>{
    const {k,tap,tick,snap}=launch()
    tap('jump')
    tick(12)
    tap('flip',{turn:-1,throttle:1})
    assert.ok(k.flipX<-.7&&k.flipY>.7&&k.v>8)
    tick(10)
    tick(2,{...idle,turn:1,pitchAxis:1})
    assert.ok(snap().kart.cancelFlip)
    tick(15)
    assert.ok(!k.flip&&k.v>6&&!k.canFlip&&k.z>0)
    tap('flip',{turn:1})
    assert.ok(!k.flip)
  })
}
