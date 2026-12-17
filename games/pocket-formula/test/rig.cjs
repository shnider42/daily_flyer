'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=n=>readFileSync(join(__dirname,'../public',n),'utf8')
const scripts=Array.from(read('index.html').matchAll(/<script src="([^"?]+)\?v=\d+"><\/script>/g),m=>m[1])
const source=scripts.slice(0,scripts.indexOf('race.js')+1).map(read).join('\n;\n')
const sim=new Function('module','globalThis',source+`
  return {Rig,Foot,collide,hit,onlineRace,get cars(){return cars},get L(){return L},start(){count=-1;clock=5}}
`)(undefined,globalThis)
const {Rig}=sim
let room
function setup(drivers=[2,3],level='medium'){
  room=sim.onlineRace({drivers,track:'indy',level,noAI:true,players:2,laps:3,series:'chaos'})
  sim.start()
  const [b,a]=sim.cars
  Object.assign(a,{s:220,t:0})
  Object.assign(b,{s:80,t:-5})
  return [a,b]
}
function run(n,action={}){
  const inputs=[{turn:0,throttle:0,...action},{turn:0,throttle:0}]
  for(let i=0;i<n;i++)room.step(1/90,inputs)
}
test('a front snag releases an outer horse, the cart carries on and the loose horse clears the road',()=>{
  for(const side of [-1,1]){
    const [c]=setup()
    c.v=13
    sim.hit(c,'front',side,.62,11)
    assert.equal(c.rig.horses,side<0?14:7)
    assert.equal(c.rig.wheels,3)
    const h=c.rig.loose[0],s=h.s
    run(90,{throttle:1})
    assert.ok(side*h.t>2&&h.s>s&&c.s>220)
    assert.equal(c.d.out,'')
    assert.equal(room.snapshot().cars[c.id].rig.loose.length,1)
    run(560)
    assert.equal(c.rig.loose.length,0)
  }
})
test('the correct wheel detaches, arcs and bounces once per side. Losing the axle stops the cart',()=>{
  const [c]=setup()
  sim.hit(c,'side',-1,.6,13)
  sim.hit(c,'side',-1,.6,13)
  assert.equal(c.rig.horses,15)
  assert.equal(c.rig.wheels,2)
  assert.equal(c.rig.debris.length,1)
  assert.ok(!c.d.out)
  run(26)
  const snap=room.snapshot().cars[c.id].rig
  assert.ok(snap.debris[0].z>1)
  assert.equal(snap.debris[0].side,-1)
  sim.hit(c,'side',1,.6,13)
  assert.equal(c.rig.wheels,0)
  assert.equal(c.d.out,'Axle collapsed')
  assert.equal(c.d.fire,false)
  assert.equal(c.d.blast,false)
  assert.equal(c.breaks,undefined)
  run(580)
  assert.equal(c.rig.debris.length,0)
})
test('a thrown driver can be revived while a loose cart travels independently without scoring a lap',()=>{
  const [c]=setup()
  c.s=sim.L-5;c.v=19
  sim.hit(c,'rear',1,.9,23)
  run(2)
  assert.ok(c.walk.hit&&c.rig.runaway>0)
  assert.equal(c.d.out,'Driver hit')
  assert.ok(!sim.Foot.canEnter(c))
  run(1,{action:'medic',actionSeq:1})
  run(145)
  assert.ok(c.s>sim.L&&c.v>2&&c.s-c.walk.s>9)
  const snap=room.snapshot().cars[c.id]
  assert.ok(snap.rig.runaway>0&&snap.walk.hit)
  assert.equal(snap.completed,0)
  run(940)
  assert.equal(c.rig.runaway,0)
  assert.equal(c.v,0)
  assert.equal(c.walk.hit,false)
  assert.equal(c.d.out,'')
  assert.equal(c.completed,0)
  run(210,{action:'return',actionSeq:2})
  assert.equal(c.walk,null)
  assert.equal(c.completed,0)
})
test('a damaged pod loses one independent engine and boost, then dies with a second turbine hit',()=>{
  const [,c]=setup()
  c.v=45
  sim.hit(c,'side',1,.7,15)
  assert.equal(c.rig.engines,1)
  assert.ok(c.rig.integrity[0]>.8&&c.rig.integrity[1]===0)
  assert.equal(c.rig.debris.length,1)
  assert.ok(!c.d.out)
  run(5)
  assert.equal(room.snapshot().cars[c.id].rig.engines,1)
  sim.hit(c,'side',-1,.7,15)
  assert.equal(c.rig.engines,0)
  assert.equal(c.d.out,'Turbines lost')
  assert.ok(c.d.fire)
  assert.equal(c.rig.debris.length,2)
  assert.ok(!c.d.broken)
})
test('a hard impact with Formula, Stock or a pod loads the cart more, regardless of pair order',()=>{
  for(const type of [0,1,3])for(const order of [[2,type],[type,2]]){
    const pair=setup(order)
    const team=pair[order.indexOf(2)],car=pair[order.indexOf(type)]
    Object.assign(team,{s:400,t:0,v:14})
    Object.assign(car,{s:395,t:0,v:39})
    sim.collide()
    assert.ok(team.d.body>.35,'cart '+order+' '+team.d.body)
    assert.ok(team.d.body>car.d.body)
    assert.ok(!car.d.out)
  }
})
test('wreck escalation is deterministic, bounded and uses no car wing or tire events',()=>{
  for(const level of ['basic','medium','hardcore']){
    const [c,p]=setup([2,3],level)
    for(let i=0;i<12;i++){
      sim.hit(c,'front',1,1,44)
      sim.hit(p,'side',1,1,44)
    }
    assert.equal(c.rig.loose.length,4)
    assert.equal(c.d.out,'Team broke loose')
    assert.equal(p.d.out,'Pod ruptured')
    assert.ok(p.d.blast&&!c.d.blast)
    assert.equal(c.d.events.length+p.d.events.length,0)
    assert.equal(c.rig.loose.length,new Set(c.rig.loose.map(h=>h.index)).size)
  }
})
