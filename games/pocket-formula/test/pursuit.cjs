'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=n=>readFileSync(join(__dirname,'../public',n),'utf8')
const scripts=Array.from(read('index.html').matchAll(/<script src="([^"?]+)\?v=\d+"><\/script>/g),m=>m[1])
// Feed one unit at a time, independently of dispatch and weapons.
const source=scripts.slice(0,scripts.indexOf('race.js')+1).map(read).join('\n;\n')
const sim=new Function('module','globalThis',source+`
  return {reset,Pursuit,Foot,Damage,roadGap,Police,go(){count=-1;clock=10},get cars(){return cars},get L(){return L}}
`)(undefined,globalThis)
const dt=1/90
function scene(role='patrol',stars=0,track='indy'){
  sim.reset('medium',()=>.45,{series:'chaos',track,online:true,players:2,noAI:true,drivers:[0,1]})
  const [other,c]=sim.cars
  Object.assign(c,{s:300,t:0,law:{stars}})
  other.s=640
  const v={isPolice:true,id:121,stock:true,role,s:272,t:0,v:13,u:0,age:0,yaw:0,parked:false,officer:null}
  if(!stars)v.goal={s:300,t:0}
  sim.Damage.init(v,'medium',()=>.56)
  return {v,c,other}
}
function run(v,c,seconds,check=()=>{}){
  for(let i=0;i<Math.round(seconds/dt);i++){
    v.age+=dt
    sim.Pursuit.step(v,c,sim.cars,dt)
    check()
  }
}
test('a responding patrol stops and approaches the fixed call site on foot',()=>{
  for(const track of ['indy','monaco','spa']){
    const {v,c}=scene('patrol',0,track)
    c.s=460
    let arrival
    run(v,c,7,()=>{
      if(!arrival&&v.officer&&Math.hypot(v.officer.s-v.goal.s,v.officer.t)<1.6)arrival=v.age
      assert.ok(Math.abs(v.t)<sim.Foot.wall(v.s,Math.sign(v.t)||1))
    })
    assert.ok(arrival>=3&&arrival<6.6,track+' '+arrival)
    assert.ok(v.parked&&v.v===0&&v.u===0&&v.officer.speed===0)
  }
})
test('the officer walks around a wreck and returns to drive after the suspect takes off',()=>{
  const {v,c,other}=scene('patrol',2)
  Object.assign(other,{s:293,t:0})
  other.d.out='Suspension'
  c.s=340
  c.walk={s:300,t:0,yaw:0,speed:0}
  run(v,c,9,()=>{
    if(v.officer)assert.ok(!sim.Foot.contact(v.officer.s,v.officer.t,sim.cars))
  })
  assert.ok(v.officer&&v.parked)
  assert.ok(Math.hypot(v.officer.s-300,v.officer.t)<2.3)
  c.walk=null;c.v=35
  run(v,c,5,()=>{c.s+=c.v*dt})
  assert.ok(!v.officer&&!v.parked&&v.v>24)
})
test('moving targets can be tracked through the lap seam and on a kart',()=>{
  const {v,c}=scene('interceptor',4)
  v.s=sim.L-14
  c.walk={kart:true}
  c.kart={s:17,t:-3,v:30,u:0,yaw:0,park:true}
  run(v,c,4,()=>{c.kart.s+=c.kart.v*dt})
  assert.ok(v.s>sim.L&&Math.abs(sim.roadGap(c.kart,v))<8)
  assert.ok(Math.abs(v.t+3)<.7)
})
test('a patrol follows a moving car at low heat and closes the gap after escalation',()=>{
  const {v,c}=scene('patrol',1)
  c.v=23
  run(v,c,6,()=>{c.s+=c.v*dt})
  assert.ok(c.s-v.s>=6)
  c.law.stars=4
  run(v,c,4,()=>{c.s+=c.v*dt})
  assert.ok(Math.abs(c.s-v.s)<3)
})
test('a helicopter maintains altitude and tracks a driver without moving roadblocks',()=>{
  const {v,c}=scene('heli',5)
  const block={...v,role:'block',yaw:Math.PI/2}
  c.v=42
  run(v,c,8,()=>{
    c.s+=dt*c.v
    assert.ok(v.z>=8&&v.z<=10)
  })
  assert.ok(Math.abs(sim.roadGap(c,v))<20&&Number.isFinite(v.yaw))
  run(block,c,4)
  assert.equal(block.s,272)
  assert.ok(block.parked&&!block.v&&block.yaw===Math.PI/2)
})

test('a real roadside call deploys a pedestrian, then the officer remounts when a wanted driver flees',()=>{
  const {c}=scene()
  sim.go()
  sim.Police.reset(sim.cars)
  c.t=3
  assert.ok(sim.Police.call(c,sim.cars))
  const v=c.law.units[0]
  for(let i=0;i<560;i++)sim.Police.step(sim.cars,dt,[],null)
  assert.ok(v.parked&&v.officer&&!v.officer.hit)
  assert.ok(Math.hypot(v.officer.s-c.s,v.officer.t-c.t)<4)
  sim.Police.provoke(c)
  c.v=27
  for(let i=0;i<360;i++){
    c.s+=c.v*dt
    sim.Police.step(sim.cars,dt,[],null)
  }
  assert.ok(!v.parked&&!v.officer&&v.v>20)
})
