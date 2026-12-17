'use strict'

const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')

const files=['track','roster','damage','skid','strategy','pit','flags','helmet','ragdoll','scatter-gear',
  'foot','midway','freeride','kart','rescue','music','temper','rockets','rocket-art','driver','race']
const source=files.map(name=>readFileSync(require.resolve('../public/'+name+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  const D=1,W=1280,H=720,ground=()=>({x:640,y:360,k:25}),project=()=>true
  let gearOpen=false
  return {reset,onlineRace,Foot,Kart,Rockets,RocketArt,DriverArt,get cars(){return cars},
    get L(){return L},gear(open){gearOpen=open}}
`)()
const {Rockets,Foot,Kart,RocketArt,DriverArt}=sim,dt=1/90
function solo(series='formula',level='hardcore',track='indy'){
  sim.reset(level,()=>.93,{series,track,footStart:true})
  const c=sim.cars.at(-1)
  Object.assign(c.walk,{s:140,t:0,yaw:0})
  return c
}
function run(n){
  for(let i=0;i<n;i++)Rockets.step(sim.cars,dt)
}

for(const series of ['formula','stock']){
  test(series+' · the star crosses the lap seam and a single impact affects the pack once',()=>{
    for(const level of ['basic','medium','hardcore']){
      const c=solo(series,level),[direct,near,far,service,done]=sim.cars
      for(const b of [direct,near,far,service,done]){
        Object.assign(b,{s:sim.L+165,t:0,v:28,u:0,yaw:0})
      }
      near.t=3.7;far.t=8
      service.pit={phase:'service'}
      done.finished=true
      Rockets.act(c,sim.cars)
      const shot=c.rockets
      run(15)
      assert.ok(shot.pop<0&&shot.s>150&&shot.s<162&&!direct.d.body)
      run(15)
      assert.ok(shot.pop>=0)
      assert.ok(direct.d.body>near.d.body&&near.d.body>0)
      assert.equal(direct.temper.target,c.id)
      if(level==='hardcore')assert.ok(direct.d.out&&direct.breaks?.length)
      if(level==='basic')assert.ok(!direct.d.out&&direct.d.body<=.35)
      for(const b of [far,service,done,c])assert.equal(b.d.body,0)
      const value=JSON.stringify(direct.d)
      run(25)
      assert.equal(JSON.stringify(direct.d),value)
      assert.equal(c.crew.points,0)
    }
  })
  test(series+' · foot actions, cooldown and blast reactions survive a room snapshot',()=>{
    const room=sim.onlineRace({series,track:'indy',players:4,noAI:true,level:'medium',footStart:true})
    const [other,guest,friend,host]=sim.cars
    for(const [c,s,t] of [[host,40,0],[friend,55,0],[guest,55,2.1],[other,55,6]]){
      Object.assign(c.walk,{s,t,yaw:0})
    }
    Object.assign(other.walk,{s:50,t:0,shield:2})
    const inputs=sim.cars.map(()=>({turn:0,throttle:0}))
    Object.assign(inputs[host.slot],{action:'rocket',actionSeq:1,walkY:1})
    const tick=n=>{for(let i=0;i<n;i++)room.step(dt,inputs)}
    tick(6)
    const start=room.snapshot().cars[host.id].rockets
    const frozen=structuredClone(start)
    assert.ok(start.s>40&&start.s<55&&start.pop===-1)
    inputs[host.slot].walkY=0
    tick(16)
    const result=room.snapshot().cars
    assert.ok(result[host.id].rockets.pop>0&&result[host.id].rockets.s>54)
    assert.ok(result[friend.id].walk.hit&&result[guest.id].walk.hit)
    assert.ok(!result[other.id].walk.hit&&!result[host.id].walk.hit)
    assert.deepEqual(start,frozen)
    assert.equal(start.pop,-1)
    tick(93)
    assert.deepEqual(Object.keys(room.snapshot().cars[host.id].rockets),['wait'])
    tick(260)
    assert.equal(room.snapshot().cars[host.id].rockets,null)
  })
}

test('no launch while down, in transit, on the rail, carrying supplies or busy with a rescue',()=>{
  const c=solo(),initial={...c.walk}
  for(const flags of [{safe:true},{shield:.6},{hit:true},{jump:.5},{kart:true},{ride:0},{kit:true},{camera:true},{scoot:true}]){
    c.walk={...initial,...flags}
    Rockets.act(c,sim.cars)
    assert.ok(!Rockets.ready(c)&&!c.rockets)
  }
  c.walk={...initial}
  c.rescue={drag:0}
  Rockets.act(c,sim.cars)
  assert.ok(!c.rockets)
  c.rescue=null
  Rockets.act(c,sim.cars)
  const shot=c.rockets
  run(10)
  c.walk=null
  run(60)
  c.walk={...initial}
  Rockets.act(c,sim.cars)
  assert.equal(c.rockets,shot)
  assert.match(Rockets.prompt(c),/ s$/)
  run(290)
  assert.equal(Rockets.ready(c),true)
  assert.equal(Rockets.snapshot(c),null)
})

test('the wall stops the effect and a close pop can knock the caller down',()=>{
  const c=solo('formula','medium','monaco')
  Object.assign(c.walk,{t:Foot.wall(c.walk.s,1)-1.15,yaw:Math.PI/2})
  Rockets.act(c,sim.cars)
  run(3)
  assert.ok(c.rockets.pop>=0&&c.rockets.t<Foot.wall(c.rockets.s,1))
  assert.ok(c.walk.hit)
})

test('karts share crash damage, high Comets stay clear and grounded ones reboot',()=>{
  for(const comet of [false,true]){
    sim.onlineRace({series:'stock',track:'indy',players:2,noAI:true,level:'hardcore',footStart:true})
    const [guest,host]=sim.cars
    Object.assign(guest.walk,{s:140,t:0})
    Object.assign(host.walk,{s:90,t:0,yaw:0})
    Kart.board(guest,sim.cars,comet)
    const k=guest.kart
    Object.assign(k,{s:111,t:0,yaw:0})
    if(comet){
      k.z=4
      Rockets.act(host,sim.cars)
      run(360)
      assert.ok(!k.burst)
      k.z=0
    }
    Rockets.act(host,sim.cars)
    run(32)
    assert.ok(comet?k.burst:k.d.out)
    assert.ok(!guest.d.out&&!guest.d.body)
  }
})

test('direction chevrons, launcher, flight and pop draw finite marks and restore canvas state',()=>{
  const c=solo('stock','medium')
  const cam={x:640,y:360,cr:.65,sr:.76,rot:0,f:770}
  const trace=[]
  let depth=0
  const mark=(...args)=>{assert.ok(args.every(Number.isFinite));trace.push(args)}
  const noop=()=>{}
  const g={save(){depth++},restore(){assert.ok(depth>0);depth--},fill:noop,stroke:noop,beginPath:noop,
    closePath:noop,fillText:noop,setTransform:mark,rotate:mark,translate:mark,scale:mark,moveTo:mark,
    lineTo:mark,arc:mark,ellipse:mark,fillRect:mark,quadraticCurveTo:mark}
  function paint(driver){
    trace.length=0
    RocketArt.draw(g,[driver],driver,.3,cam)
    assert.equal(depth,0)
    return trace.slice()
  }
  sim.gear(true)
  assert.ok(paint(c).length)
  sim.gear(false)
  Rockets.act(c,sim.cars)
  run(4)
  assert.ok(RocketArt.firing(c,c.walk))
  DriverArt.draw(g,c,.3,cam)
  assert.equal(depth,0)
  const flight=paint(c)
  assert.ok(flight.length>30)
  assert.deepEqual(paint(JSON.parse(JSON.stringify(c))),flight)
  run(121)
  assert.ok(paint(c).length>65)
  run(90)
  assert.deepEqual(paint(c),[])
})
