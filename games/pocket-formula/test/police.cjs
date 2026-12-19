'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=n=>readFileSync(join(__dirname,'../public',n),'utf8')
const scripts=Array.from(read('index.html').matchAll(/<script src="([^"?]+)\?v=\d+"><\/script>/g),m=>m[1])
const source=scripts.slice(0,scripts.indexOf('race.js')+1).map(read).join('\n;\n')
const sim=new Function('module','globalThis',source+`
 return {Police,Foot,Combat,onlineRace,get cars(){return cars},start(){count=-3;clock=15}}
`)(undefined,globalThis)
const {Police,Foot}=sim
let room
function setup(series='chaos'){
  room=sim.onlineRace({level:'basic',series,players:2,drivers:[1,0],track:'indy',noAI:true,laps:3})
  sim.start()
  const [b,a]=sim.cars
  Object.assign(a,{s:150,t:2})
  Object.assign(b,{s:225,t:-5})
  return [a,b]
}
function ticks(n,input={}){
  const commands=[{turn:0,throttle:0,...input},{turn:0,throttle:0}]
  for(let i=0;i<n;i++)room.step(1/90,commands)
}
test('a neutral call is edge-triggered, arrives, dismounts, then clears without making the caller wanted',()=>{
  const [c]=setup()
  ticks(590,{police:true})
  assert.equal(c.law.units.length,1)
  assert.ok(c.law.units[0].officer)
  assert.equal(c.law.stars,0)
  const patrol=c.law.units[0]
  c.s+=400
  ticks(90*59-590,{police:true})
  assert.equal(c.law.units[0],patrol)
  assert.ok(patrol.officer&&Math.abs(patrol.officer.s-150)<4)
  assert.equal(c.law.stars,0)
  ticks(91,{police:true})
  assert.equal(c.law.units.length,0)
  ticks(1);ticks(2,{police:true})
  assert.equal(c.law.units.length,1)
})
test('repeat calls renew a nearby response or replace a distant one without stacking units',()=>{
  const [a]=setup()
  ticks(1,{police:true});ticks(90*31)
  const patrol=a.law.units[0]
  assert.ok(Police.call(a,sim.cars))
  assert.equal(a.law.units[0],patrol)
  ticks(90*31)
  assert.deepEqual(Police.vehicles(sim.cars),[patrol])
  a.s+=500
  assert.ok(Police.call(a,sim.cars))
  assert.equal(a.law.units.length,1)
  assert.notEqual(a.law.units[0],patrol)
  assert.equal(a.law.units[0].goal.s,a.s)
  assert.deepEqual(Police.vehicles(sim.cars),a.law.units)
  a.finished=true
  ticks(1)
  assert.equal(Police.vehicles(sim.cars).length,0)
})
test('a quiet driver in view can shake pursuit after 48s and the cruiser stands down for 15s',()=>{
  const [a]=setup()
  Police.provoke(a)
  ticks(90*31)
  const l=a.law,v=l.units[0]
  assert.ok(l.seen&&l.stars===1&&l.fade>16&&l.fade<18)
  ticks(90*16)
  assert.equal(l.stars,1)
  ticks(91)
  assert.equal(l.stars,0)
  assert.ok(!l.seen&&!l.fade&&v.watch&&!v.shot)
  const goal={...v.goal}
  a.s+=400
  ticks(90*14)
  assert.equal(l.units[0],v)
  assert.deepEqual(v.goal,goal)
  assert.ok(v.parked&&!v.shot&&!v.officer)
  ticks(90)
  assert.equal(l.units.length,0)
  assert.equal(Police.vehicles(sim.cars).length,0)
})
test('a new offence during watch reuses the existing cruiser and restarts pursuit',()=>{
  const [a]=setup()
  Police.provoke(a)
  ticks(1)
  const l=a.law,v=l.units[0]
  l.quiet=45;l.fade=.1
  ticks(90)
  assert.equal(l.stars,0)
  assert.ok(v.watch)
  Police.hurt(v,.05,a)
  ticks(90)
  assert.equal(l.stars,1)
  assert.ok(!v.watch&&l.seen)
  assert.deepEqual(l.units,[v])
})
test('a full Chaos field keeps the three-unit AI cap while all four players can call',()=>{
  sim.onlineRace({level:'basic',series:'chaos',track:'indy',players:4,gridSize:22,drivers:[0,1,2,3]})
  sim.start()
  const cars=sim.cars
  assert.equal(cars.length,22)
  for(const c of cars)if(!c.human)c.tactics.input={police:true}
  const calls=Array.from({length:4},()=>({police:true}))
  Police.step(cars,1/90,calls)
  assert.equal(Police.vehicles(cars).length,7)
  for(const c of cars.filter(c=>c.human))assert.equal(c.law.units.length,1)
  for(const c of cars)if(!c.human)c.tactics.input=null
  // Now the original AI crews are still present and the others cannot
  // dispatch over the cap. Each player retains one separate response.
  for(const v of Police.vehicles(cars))v.age=45
  Police.step(cars,1/90,calls)
  assert.equal(Police.vehicles(cars).length,7)
  assert.equal(Police.call(cars[6],cars),false)
  for(const v of Police.vehicles(cars))v.age=60
  Police.step(cars,1/90,calls)
  assert.equal(Police.vehicles(cars).length,0)
})
test('six different responses including tanks, rotor support and physical roadblocks, with bounded traffic',()=>{
  const [c,b]=setup()
  for(let i=1;i<=6;i++){
    Police.provoke(c)
    ticks(78)
    assert.equal(c.law.stars,i)
    assert.equal(b.law.stars,0)
    const u=c.law.units.map(v=>v.role)
    assert.ok(u.includes('patrol'))
    assert.equal(u.includes('interceptor'),i>=2)
    assert.equal(u.includes('heli'),i>=4)
    assert.equal(u.includes('tank'),i>=5)
    assert.equal(u.includes('block'),i>=6)
  }
  const l=room.snapshot().cars[c.id].law
  assert.equal(l.stars,6)
  assert.ok(Police.vehicles(sim.cars).some(v=>v.role==='block'&&v.parked))
  assert.ok(Police.air(sim.cars).every(v=>v.role==='heli'&&v.z>0))
  assert.ok(!Police.vehicles(sim.cars).some(v=>v.role==='heli'))
  assert.equal(room.snapshot().cars.length,2)
  ticks(350)
  assert.ok(c.law.units.length<=5)
  assert.ok(c.law.units.some(v=>v.round>0))
})
test('damaging an officer tags the attacker and uses the same ragdoll ground contact',()=>{
  const [a,b]=setup()
  Police.call(a,sim.cars)
  ticks(600)
  const v=a.law.units[0]
  assert.ok(v.officer)
  Police.hurt(v,1,b,true)
  ticks(3)
  assert.equal(a.law.stars,0)
  assert.equal(b.law.stars,1)
  assert.ok(v.officer.hit&&v.wreck>0)
  assert.ok(JSON.parse(JSON.stringify(room.snapshot())).cars[a.id].law.units[0].officer.hit)
})
test('stars can be lost on foot, police clear on a downed player and a reset isolates rooms',()=>{
  const [a]=setup()
  Foot.startOnFoot(a,sim.cars)
  a.walk.safe=true
  Police.provoke(a,2)
  ticks(920)
  assert.equal(a.law.stars,2)
  ticks(90*18-920+1)
  assert.equal(a.law.stars,1)
  a.walk.safe=false
  Foot.knock(a,sim.cars,{s:a.s-2,t:a.t})
  ticks(238)
  assert.equal(a.law.stars,0)
  assert.equal(a.law.units.length,0)
  const old=sim.cars
  setup()
  assert.equal(Police.vehicles(old).length,0)
  assert.equal(Police.air(sim.cars).length,0)
})
test('service identifiers can pass 255 without collisions and retire cleanly',()=>{
  const [a]=setup()
  for(let i=0;i<64;i++){
    a.law.wait=0
    assert.ok(Police.call(a,sim.cars))
    const v=a.law.units[0]
    v.age=60
    ticks(1)
    assert.equal(Police.vehicles(sim.cars).length,0)
    if(i===63)assert.ok(v.id>255)
  }
})
test('Formula and Stock ignore even a direct police input',()=>{
  for(const series of ['stock','formula']){
    const [a]=setup(series)
    ticks(10,{police:true})
    assert.equal(a.law,undefined)
    assert.equal(Police.canCall(a),false)
  }
})
