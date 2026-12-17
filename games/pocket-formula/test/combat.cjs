'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=n=>readFileSync(join(__dirname,'../public',n),'utf8')
const scripts=Array.from(read('index.html').matchAll(/<script src="([^"?]+)\?v=\d+"><\/script>/g),m=>m[1])
const source=scripts.slice(0,scripts.indexOf('race.js')+1).map(read).join('\n;\n')
const sim=new Function('module','globalThis',source+`
  return {reset,simulate,Foot,Kart,Combat,Recovery,onlineRace,get cars(){return cars},get L(){return L},
    go(){count=-1;clock=7}}
`)(undefined,globalThis)
const {Combat,Foot}=sim
const dt=1/90
let room
function setup(series='chaos'){
  room=sim.onlineRace({level:'medium',series,noAI:true,players:2,drivers:[0,1],track:'indy',laps:3})
  sim.go()
  const [b,a]=sim.cars
  Object.assign(a,{s:250,t:0})
  Object.assign(b,{s:270,t:0})
  return [a,b]
}
function step(n,weapon,fire=true){
  const inputs=[{turn:0,throttle:0,weapon,fire},{turn:0,throttle:0}]
  for(let i=0;i<n;i++)room.step(dt,inputs)
}
test('guns hit the facing lane across laps and share an authoritative cooldown',()=>{
  const [a,b]=setup()
  b.s+=sim.L;b.completed=1
  step(1,'pistol')
  assert.ok(b.d.body>0)
  assert.ok(a.combat.shot.hit)
  assert.equal(room.snapshot().cars[a.id].combat.shot.type,'pistol')
  step(35,'machine')
  assert.equal(a.combat.serial,1)
  step(38,'machine')
  assert.ok(a.combat.serial>=5)
  const damage=b.d.body
  b.t=7
  step(30,'machine')
  assert.equal(b.d.body,damage)
})
test('foot weapons work after a revive, giving up protection, and a fallen player cannot fire',()=>{
  const [a,b]=setup()
  for(const c of [a,b]){Foot.startOnFoot(c,sim.cars);Object.assign(c.walk,{t:4,yaw:0})}
  a.walk.shield=2.9
  step(1,'machine')
  assert.equal(a.walk.shield,0)
  assert.ok(b.walk.hit)
  assert.equal(Combat.ready(b),false)
  step(100,'machine')
  assert.ok(b.walk.fall>0)
})
test('mines have a grace period, detonate once and can catch their owner',()=>{
  const [a]=setup()
  step(1,'mine')
  const h=a.combat.traps[0]
  a.s=h.s
  step(60,'mine')
  assert.equal(h.pop,-1)
  step(13,'mine')
  assert.ok(h.pop>=0)
  assert.ok(a.d.body||a.d.out||a.impact)
  step(220,'mine')
  assert.equal(a.combat.traps.length,0)
})
test('oil causes temporary loss of grip and persists. Spikes damage one vehicle and disappear',()=>{
  for(const tool of ['oil','spikes']){
    const [a,b]=setup()
    step(90,tool)
    const h=a.combat.traps[0]
    b.s=h.s-2;b.v=22
    a.t=6
    step(1,tool)
    if(tool==='oil'){
      assert.ok(b.slick&&Math.abs(b.u)>3)
      assert.equal(h.pop,-1)
    }else{
      assert.ok(Math.max(...b.d.tires)>.9)
      assert.equal(h.pop,0)
    }
    b.s=370;b.u=b.v=0
    step(250,tool)
    assert.ok(!b.slick)
    assert.equal(a.combat.traps.length,tool==='oil'?1:0)
  }
})
test('traps have a per-player limit, expire, and a held trigger never drops a second one',()=>{
  const [a]=setup()
  for(let i=0;i<5;i++){step(250,'oil');step(1,'oil',false)}
  assert.equal(a.combat.traps.length,3)
  step(2210,'oil',false)
  assert.equal(a.combat.traps.length,0)
})
test('race and stock ignore Chaos controls even when supplied directly',()=>{
  for(const series of ['formula','stock']){
    const [a,b]=setup(series)
    step(25,'machine');step(1,'oil')
    assert.equal(a.combat,undefined)
    assert.ok(!Combat.ready(a)&&!b.d.body)
    assert.ok(!('combat' in room.snapshot().cars[a.id]))
  }
})
