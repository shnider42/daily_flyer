'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {create,step,LENGTH,canMount}=require('../public/chariot/race.js')
const dt=1/90

function pair(){
  const g=create({humans:[0,1],seed:12,laps:1,foot:true})
  for(const r of g.racers)Object.assign(r,{out:!r.human,x:r.id*4,s:50,speed:17})
  g.retired=6
  return g
}
function drive(g,n,command={}){
  for(let i=0;i<n;i++)step(g,[command],dt)
}

test('a hard broadside throws the struck wheel on each cart, while a light touch keeps both axles intact',()=>{
  for(const side of [-1,1]){
    const g=pair(),[a,b]=g.racers
    b.x=side*4
    step(g,[{bash:side},{bash:-side}],dt)
    assert.equal(a.wheels,side>0?1:2)
    assert.equal(b.wheels,side>0?2:1)
    assert.equal(a.horses,15)
    assert.deepEqual(g.loose.map(f=>f.side),[side,-side])
    drive(g,15)
    assert.ok(g.loose.every(f=>f.z>0&&f.age>0))
    drive(g,360)
    assert.equal(g.loose.length,0)
  }
  const g=pair()
  Object.assign(g.player,{x:11.98,vx:5})
  drive(g,1)
  assert.equal(g.player.wheels,3)
  assert.equal(g.loose.length,0)
})

test('a direct yoke strike releases the correct horse. Banking a wreath refits one harness',()=>{
  for(const side of [-1,1]){
    const g=pair(),r=g.player
    g.wrecks.push({id:4,x:.1*side,s:55,key:1})
    drive(g,1)
    const f=g.loose[0]
    assert.equal(f.horse,side>0?3:0)
    assert.equal(r.horses,15^(1<<f.horse))
    assert.equal(r.wheels,3)
    const position=f.s
    drive(g,1,{action:'toggle'})
    drive(g,65)
    assert.ok(f.s>position&&r.walk)
    Object.assign(r.walk,{laurel:true,source:3})
    g.laurels=g.laurels.filter(l=>l.index!==3)
    drive(g,1,{action:'toggle'})
    assert.equal(r.horses,15)
    assert.equal(r.laurels,1)
  }
})

test('a rear impact ejects one rider, leaves the team coasting and lets the rider return without spending a spare',()=>{
  const g=pair(),[r,b]=g.racers
  Object.assign(r,{speed:0})
  Object.assign(b,{x:0,s:45,speed:22})
  drive(g,1)
  const at=r.s
  assert.ok(r.walk.ejected&&r.runaway&&!r.broken)
  assert.equal(r.wheels,3)
  assert.ok(!canMount(r))
  b.out=true
  drive(g,45,{action:'toggle'})
  assert.ok(r.s>at+1&&r.runaway&&r.walk)
  drive(g,100)
  assert.ok(!r.runaway&&r.speed===0&&r.walk)
  drive(g,1,{action:'recall'})
  drive(g,120)
  assert.ok(!r.walk&&r.spares===1&&r.speed>0)
})

test('a loose team cannot take the finish without its driver or skip the next crossing',()=>{
  const g=pair(),[r,b]=g.racers
  Object.assign(r,{s:LENGTH-.03,speed:.1})
  Object.assign(b,{x:0,s:r.s-5,speed:21})
  drive(g,1)
  b.out=true
  drive(g,165)
  assert.ok(r.walk&&!r.finished&&r.s<LENGTH)
  assert.equal(r.bestLap,0)
  drive(g,1,{action:'recall'})
  drive(g,180)
  assert.ok(r.finished&&r.finishTime>3)
})
