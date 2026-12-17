'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=n=>readFileSync(join(__dirname,'../public',n),'utf8')
const scripts=Array.from(read('index.html').matchAll(/<script src="([^"?]+)\?v=\d+"><\/script>/g),m=>m[1])
const source=scripts.slice(0,scripts.indexOf('race.js')+1).map(read).join('\n;\n')
const sim=new Function('module','globalThis',source+`
  return {reset,simulate,Foot,TrackCrew,Kart,Theft,score,onlineRace,get cars(){return cars},get L(){return L},
    go(t=6){count=-1;clock=t}}
`)(undefined,globalThis)
const {Foot,Kart,Theft}=sim
let room
const hold={steal:true},off={engineOff:true}
function setup(full=false,choice=1){
  room=sim.onlineRace({level:'medium',series:'chaos',noAI:true,players:3,drivers:[0,choice,2],track:'indy',laps:3})
  sim.go()
  const [a,b,c]=[...sim.cars].reverse()
  for(const d of [a,b,c]){d.s=250+40*d.slot;d.t=0}
  for(const d of full?[a,c]:[a,b,c])Foot.startOnFoot(d,sim.cars)
  Object.assign(a.walk,{s:b.s,t:2.3})
  Object.assign(c.walk,{s:b.s,t:-2.3})
  return [a,b,c]
}
function ticks(n,...inputs){
  const commands=[0,1,2].map(i=>({turn:0,throttle:0,...inputs[i]}))
  for(let i=0;i<n;i++)room.step(1/90,commands)
}
test('a single thief can claim a running machine, including from a wreck, without earning the donor laps',()=>{
  for(const type of [0,1,2,3]){
    const [a,b,c]=setup(false,type),da=a.d,db=b.d
    b.completed=2;b.s+=2*sim.L
    da.out='Broken';db.tires[2]=.27
    const kind=b.kind
    ticks(1,hold);ticks(30,hold,{},hold)
    assert.equal(a.walk.theft.phase,'take')
    assert.equal(c.walk.theft,undefined)
    ticks(25,hold,{},hold)
    assert.equal(a.walk,null)
    assert.equal(a.steals,1)
    assert.equal(a.vehicleId,b.id)
    assert.equal(a.kind,kind)
    assert.equal(a.d,db)
    assert.equal(b.d,da)
    assert.equal(a.d.tires[2],.27)
    assert.equal(a.completed,0)
    assert.equal(b.completed,2)
    assert.equal(c.steals,0)
    assert.equal(a.engineOff,false)
    assert.equal(room.snapshot().cars[a.id].vehicleId,b.id)
    ticks(1,{vehicleId:a.id,...off,action:'exit',actionSeq:1})
    assert.equal(a.walk,null);assert.equal(a.engineOff,false)
    ticks(100,{throttle:1,vehicleId:a.vehicleId})
    assert.ok(a.v>3,JSON.stringify([type,a.v,a.u,a.s,a.d.out,a.engineOff,a.walk?.s]))
  }
})
test('engine-off hotwire is continuous, visible, and reclaimable by the owner',()=>{
  const [a,b]=setup(false,3)
  b.engineOff=true
  ticks(300,hold)
  assert.equal(room.snapshot().cars[a.id].walk.theft.phase,'wire')
  ticks(1)
  assert.equal(a.walk.theft,undefined)
  ticks(40,hold)
  ticks(1,hold,{action:'enter',actionSeq:1,...off})
  assert.equal(b.walk,null)
  ticks(2,hold,off)
  assert.equal(a.walk.theft,undefined)
  assert.equal(b.vehicleId,b.id)
})
test('a stationary driver can defend or accelerate out of a pull',()=>{
  for(const input of [hold,{throttle:1}]){
    const [a,b]=setup(true)
    ticks(95,hold)
    assert.equal(a.walk.theft.phase,'pull')
    ticks(150,hold,input)
    assert.equal(b.walk,null)
    assert.equal(a.steals,0)
    assert.equal(a.walk.theft,undefined)
  }
})
test('a pull ejects the driver and stopping the engine during it adds the whole wire phase',()=>{
  for(const shutdown of [false,true]){
    const [a,b]=setup(true,2)
    ticks(224,hold,shutdown?off:{})
    assert.equal(b.walk,null)
    ticks(1,hold,shutdown?off:{})
    assert.ok(b.walk.shield)
    if(shutdown){
      assert.equal(a.walk.theft.phase,'wire')
      ticks(539,hold)
      assert.equal(a.steals,0)
      ticks(1,hold)
    }
    assert.equal(a.steals,1)
    assert.equal(a.kind,'chariot')
    assert.equal(b.kind,'formula')
    assert.equal(a.engineOff,false)
    assert.equal(a.walk,null)
  }
})
test('grid, in-service, moving and wrecked vehicles cannot be claimed',()=>{
  const [a,b]=setup()
  sim.go(3);assert.equal(Theft.target(a,sim.cars),null)
  sim.go();assert.equal(Theft.target(a,sim.cars),b)
  b.v=.51;assert.equal(Theft.target(a,sim.cars),null)
  b.v=0;b.pit={};assert.equal(Theft.target(a,sim.cars),null)
  b.pit=null;b.d.out='Crash';assert.equal(Theft.target(a,sim.cars),null)
  sim.reset('medium',()=>.5,{series:'formula'})
  const f=sim.cars.at(-1)
  assert.ok(!Foot.canExit(f))
  assert.equal(Theft.target(f,sim.cars),null)
})
test('occupied and abandoned karts keep their damage after a theft',()=>{
  for(const full of [false,true]){
    const [a,b]=setup()
    Object.assign(b.walk,{s:190,t:0})
    Kart.board(b,sim.cars)
    const k=b.kart
    k.d.tires[2]=.37
    if(!full)Kart.leave(b,sim.cars)
    Object.assign(a.walk,{s:k.s,t:-2})
    ticks(full?226:361,hold)
    assert.equal(a.kart,k)
    assert.equal(k.ownerId,a.id)
    assert.equal(a.walk.kart,true)
    assert.equal(k.d.tires[2],.37)
    assert.equal(b.kart,null)
    assert.equal(b.walk.kart,false)
    assert.ok(!k.engineOff&&k.occupied)
  }
})
