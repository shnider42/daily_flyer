'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=n=>readFileSync(join(__dirname,'../public',n),'utf8')
const scripts=Array.from(read('index.html').matchAll(/<script src="([^"?]+)\?v=\d+"><\/script>/g),m=>m[1])
const source=scripts.slice(0,scripts.indexOf('race.js')+1).concat('event-art.js').map(read).join('\n;\n')
const sim=new Function('module','globalThis',source+`
 return {reset,onlineRace,simulate,Strategy,Damage,RaceEvents,Police,Pit,EventArt,canBox,
   point,at,angle,steeringRate,drive,start(){count=0},
   get L(){return L},get laps(){return raceLaps},get cars(){return cars},get me(){return me}}
`)(undefined,globalThis)
const {RaceEvents,Strategy,Police,Pit}=sim
const dt=1/90,idle={turn:0,throttle:0}
function reset(event,options={}){
  sim.reset('medium',()=>.51,{track:'indy',series:'formula',gridSize:6,laps:1,event,...options})
  sim.start()
  return sim.me
}

test('event rules never put pursuits into other series or endurance wear into timed laps',()=>{
  for(const series of ['formula','stock','bike','pod','chariot']){
    const c=reset('escape',{series,laps:3})
    assert.equal(c.law,undefined)
    assert.equal(c.event,undefined)
    assert.equal(sim.laps,3)
    assert.equal(RaceEvents.status(c),'')
    assert.equal(reset('endurance',{series,mode:'hotlap'}).event,undefined)
  }
  const c=reset('standard',{series:'chaos'})
  sim.simulate(dt,0,1)
  assert.equal(c.law.stars,0)
  assert.equal(Police.vehicles(sim.cars).length,0)
})

test('rain lowers grip and braking for all entrants and the weather clock never runs backwards',()=>{
  const c=reset('endurance',{series:'chaos',drivers:[3]})
  assert.equal(sim.laps,3)
  const dry=Strategy.step(c,0,0)
  sim.cars[0].s=sim.L*sim.laps*.4
  RaceEvents.step(sim.cars,dt)
  const wet=Strategy.step(c,0,0)
  assert.ok(wet.grip<dry.grip&&wet.braking<dry.braking&&wet.traction<dry.traction)
  assert.ok(sim.cars.every(b=>b.event.progress===c.event.progress))
  assert.match(RaceEvents.status(c),/Rain/)
  sim.cars[0].s=0
  RaceEvents.step(sim.cars,dt)
  assert.equal(RaceEvents.rain(c.event.progress),1)
  c.s=sim.L*sim.laps*.71
  RaceEvents.step(sim.cars,dt)
  assert.equal(RaceEvents.dark(c.event.progress),1)
  assert.match(RaceEvents.status(c),/Night/)
  assert.equal(RaceEvents.dark(1),0)
  assert.equal(RaceEvents.rain(1),0)
})

test('fuel scales to distance, load costs reliability and service never clears a lasting fault',()=>{
  for(const track of ['indy','isleman','canyon'])for(const laps of [3,5,10]){
    const c=reset('endurance',{laps,track}),other=sim.cars[0]
    c.v=other.v=65
    const duration=sim.L/c.v
    RaceEvents.power(c,duration,1)
    RaceEvents.power(other,duration,0)
    assert.ok(c.event.fuel<other.event.fuel&&c.event.stress>other.event.stress)
    assert.ok(c.event.fuel>.54&&c.event.fuel<.74)
    c.event.stress=.95
    const derate=RaceEvents.power(c,0,1)
    assert.ok(derate<1&&derate>.6)
    const reserve=RaceEvents.power(c,duration*5,1)
    assert.ok(reserve>0&&reserve<derate)
    assert.equal(c.event.fuel,0)
    c.d.engine=.23
    const cost=Strategy.serviceTime(c,false)
    assert.ok(Strategy.service(c,'soft',false))
    assert.ok(Strategy.serviceTime(c,false)<cost)
    assert.equal(c.event.fuel,1)
    assert.equal(c.event.stress,0)
    assert.equal(c.d.engine,.23)
  }
})

test('AI declines a needless stop and plans for fuel before tire life in every class',()=>{
  for(const series of ['formula','stock','bike','pod','chariot','chaos']){
    const c=reset('endurance',{series,laps:5}),ai=sim.cars[0]
    assert.ok(sim.canBox(c))
    ai.s=sim.L+Pit.entry-55
    Strategy.fit(ai,'hard')
    assert.equal(Strategy.plan(ai,5),null)
    ai.event.fuel=.18
    assert.ok(Strategy.plan(ai,5)?.box)
    ai.d.out='Engine failure'
    assert.equal(Strategy.plan(ai,5),null)
  }
})

test('an Endurance pod can enter, refuel and rejoin in a players-only room',()=>{
  const room=sim.onlineRace({level:'medium',series:'chaos',event:'endurance',track:'canyon',
    drivers:[3,4],players:2,laps:3,noAI:true})
  sim.start()
  const c=sim.me
  c.event.fuel=.19
  c.event.stress=.83
  Object.assign(c,{s:sim.L+Pit.entry+1,t:Pit.side*5,v:65})
  Object.assign(sim.cars[0],{s:750})
  const order={...idle,box:'hard',repair:false}
  room.step(dt,[order,idle])
  assert.ok(c.pit)
  for(let i=0;i<90*40&&c.pit;i++)room.step(dt,[order,idle])
  const result=room.snapshot().cars[c.id]
  assert.equal(result.stops,1)
  assert.equal(result.pit,null)
  assert.equal(result.compound,'hard')
  assert.equal(result.event.fuel,1)
  assert.equal(result.event.stress,0)
  assert.equal(sim.cars[0].stops,0)
})

test('Junkyard rolls vary but keep the entire grid drivable and repairable',()=>{
  let seed=127
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  for(const series of ['stock','formula','bike','pod','chariot','chaos']){
    sim.reset('hardcore',random,{event:'junkyard',series,track:'lemans',gridSize:22,laps:3})
    assert.ok(new Set(sim.cars.map(c=>c.d.front)).size>1)
    for(const c of sim.cars){
      assert.ok(!c.d.out&&!c.d.broken&&!c.d.fire)
      assert.ok(sim.Damage.step(c,dt,1).power>.8)
      assert.ok(Math.abs(c.d.front+c.d.rear-.42)<1e-6)
      assert.equal(c.d.suspension.reduce((x,y)=>x+y),.12)
      assert.ok(sim.canBox(c))
      assert.ok(Strategy.service(c,'medium',true))
      assert.deepEqual(sim.Damage.report(c),[])
    }
  }
})
test('a small dent can wait for tires and cautious AI repair early',()=>{
  reset('junkyard',{laps:3,series:'chaos'})
  const [careful,aggressive]=sim.cars
  for(const c of [careful,aggressive]){
    c.s=sim.L+Pit.entry-120
    c.d.front=.26
    c.d.rear=.16
  }
  careful.style={...careful.style,care:.95}
  aggressive.style={...aggressive.style,care:.1}
  assert.equal(Strategy.plan(careful,3).repair,true)
  assert.equal(Strategy.plan(aggressive,3),null)
})

test('the single-lap repair gate works once per chassis and skips disabled racers',()=>{
  const c=reset('junkyard'),other=sim.cars[0]
  c.s=other.s=sim.L/3+1
  other.d.out='Chassis failure'
  RaceEvents.step(sim.cars,dt)
  assert.ok(c.d.front===0||c.d.rear===0)
  assert.ok(other.d.front>0&&other.d.rear>0)
  assert.equal(RaceEvents.status(c),'Panel repaired')
  c.s=0
  RaceEvents.step(sim.cars,4)
  c.d.rear=.4;c.s=sim.L/3+1
  RaceEvents.step(sim.cars,dt)
  assert.equal(c.d.rear,.4)
  assert.equal(RaceEvents.status(c),'Junkyard · Pit to repair')
})

test('Escape assigns the pursuit to the AI leader, limits patrols and escalates across six sectors',()=>{
  const c=reset('escape',{series:'chaos',gridSize:22,laps:10})
  assert.equal(sim.laps,1)
  const ai=sim.cars[2]
  ai.s=370
  sim.simulate(dt,0,0)
  assert.equal(c.law.stars,1)
  assert.equal(ai.law.units[0].role,'patrol')
  assert.equal(sim.cars[1].law.units.length,0)
  for(let stage=1;stage<=6;stage++){
    c.s=(stage-.7)*sim.L/6
    c.v=36
    RaceEvents.step(sim.cars,dt)
    for(let i=0;i<360;i++)Police.step(sim.cars,dt)
    assert.equal(c.law.stars,stage)
    assert.ok(sim.cars.filter(b=>!b.human).reduce((n,b)=>n+b.law.units.length,0)<=3)
  }
  assert.ok(c.law.units.some(u=>u.role==='block'))
  c.s=0
  RaceEvents.step(sim.cars,dt)
  assert.equal(c.law.escape,6)
  c.finished=true
  Police.step(sim.cars,dt)
  assert.equal(c.law.units.length,0)
  assert.equal(c.law.stars,0)
})

// Drive the entire lap via the player input path, including a real pit stop.
test('a human pod and the field can finish three laps with weather, fuel and service',()=>{
  const c=reset('endurance',{series:'pod',track:'indy',laps:3})
  let turn=0
  for(let i=0;i<90*255&&!sim.cars.every(b=>b.finished);i++){
    if(i%5===0){
      const p=sim.point(c.s,c.t),target=sim.point(c.s+Math.max(6,c.v*.36))
      const dx=target.x-p.x,dy=target.y-p.y
      const error=sim.angle(Math.atan2(dy,dx)-p.a-c.yaw)
      const rate=2*Math.sin(error)*c.v/Math.hypot(dx,dy)
      const steer=Math.min(1,Math.abs(rate)/Math.max(.15,sim.steeringRate(c.v)))
      turn=Math.sign(rate)*(Math.sqrt(.55**2+4*.45*steer)-.55)/.9
    }
    if(c.event.fuel<.45&&!c.order&&sim.canBox(c))c.order={box:'medium',repair:true}
    sim.simulate(dt,turn,c.v>sim.at(c.s).safe?-1:1)
  }
  assert.ok(sim.cars.every(b=>b.finished&&b.completed===3&&b.stops>=1&&!b.d.out))
})

test('Escape police release a pinned driver and respect the dispatch cooldown for roadblocks',()=>{
  const c=reset('escape',{series:'chaos',online:true,players:2,noAI:true})
  const other=sim.cars[0]
  Object.assign(c,{s:.86*sim.L,v:0})
  other.s=.3*sim.L
  RaceEvents.step(sim.cars,dt)
  for(let i=0;i<390;i++)Police.step(sim.cars,dt)
  assert.equal(c.law.stars,6)
  assert.ok(!c.law.units.some(v=>v.role==='block'||v.shot||v.pursuit?.ram))
  c.v=26
  Police.step(sim.cars,dt)
  const block=c.law.units.find(v=>v.role==='block')
  assert.ok(block)
  c.s=block.s+28
  for(let i=0;i<90*2;i++)Police.step(sim.cars,dt)
  assert.ok(c.law.blockWait>0)
  assert.ok(!c.law.units.some(v=>v.role==='block'))
  c.d.out='Chassis failure'
  Police.step(sim.cars,dt)
  assert.equal(c.law.units.length,0)
  assert.equal(c.law.stars,0)
})
