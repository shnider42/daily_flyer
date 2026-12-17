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
  ticks(2250,{police:true})
  assert.equal(c.law.units.length,0)
  ticks(1);ticks(2,{police:true})
  assert.equal(c.law.units.length,1)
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
  assert.equal(a.law.stars,1)
  a.walk.safe=false
  Foot.knock(a,sim.cars,{s:a.s-2,t:a.t})
  ticks(238)
  assert.equal(a.law.stars,0)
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
    v.age=25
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
