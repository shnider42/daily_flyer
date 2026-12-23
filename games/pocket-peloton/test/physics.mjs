import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race } from '../public/race.js'
import { stages, createRoad } from '../public/stages.js'
import { release, moveWreck, collideDebris } from '../public/wrecks.js'

const flat={at:()=>({grade:0,curve:0})}
const stage=stages.find(s=>s.theme==='alpine')
const tick=1/60
const near=(x,y,eps=1e-7)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y)
const kinetic=p=>.5*p.mass*(p.v**2+p.vx**2+(p.vy||0)**2)
function eject(overrides={},type='Bail',closing=0){
  const r={v:21,vx:0,s:300,x:0,lean:0,mass:76,...overrides}
  r.wreck=release(r,type,1,closing,0,0,.04)
  return r
}

test('front-wheel taps share momentum and separate gently at any approach speed',()=>{
  for(const speed of [.05,1.8,5,6.9]){
    const race=new Race(stage,flat)
    const rear=race.player,front=race.riders[1]
    const base=speed>6?0:11
    Object.assign(rear,{s:20,x:0,v:base+speed,mass:81})
    Object.assign(front,{s:21.5,x:0,v:base,mass:70})
    const momentum=()=>rear.mass*rear.v+front.mass*front.v
    const before=momentum(),energy=kinetic(front)+kinetic(rear)
    race.contact(front,rear)
    near(momentum(),before)
    assert.ok(kinetic(front)+kinetic(rear)<=energy+1e-8)
    assert.ok(!front.crash&&!rear.crash&&front.v>=rear.v&&rear.v>0)
    const speeds=[front.v,rear.v]
    race.contact(rear,front)
    assert.deepEqual([front.v,rear.v],speeds)
  }
})

test('braking and steering share a traction limit in a fast bend',()=>{
  const curve=.014
  function turn(brake,steer){
    const race=new Race(stage,{at:()=>({grade:0,curve})})
    const r=race.player
    Object.assign(r,{x:0,vx:0,v:20})
    for(const b of race.riders.slice(1))b.s-=200
    race.ride(r,tick,{pedal:0,brake,steer})
    return 20**2*curve+r.vx/tick
  }
  const coasting=turn(0,1),braked=turn(1,1)
  assert.ok(braked<coasting&&braked>0)
  near(coasting,9.5)
  near(Math.hypot(braked,5.9),9.5)
  assert.ok(turn(0,-1)<0)
})

test('body and bike keep their launch directions through left and right bends',()=>{
  for(const direction of [-1,1]){
    const road=createRoad({...stage,hills:[[0,0],[stage.length,0]],
      turns:[[0,0],[260,0],[360,52*direction],[stage.length,52*direction]]})
    const r=eject({vx:direction*1.3})
    const start=road.at(r.s,r.x)
    const parts=[r.wreck.bike,r.wreck.body]
    const angles=parts.map(p=>start.heading+Math.atan2(p.vx,p.v))
    for(let i=0;i<65;i++){
      moveWreck(r,road,stage.length,tick)
      parts.forEach((p,j)=>{
        const pt=road.at(p.s,p.x),angle=angles[j]
        // Distance from the actual starting tangent, including side velocity.
        const offset=(pt.x-start.x)*Math.cos(angle)+(pt.z-start.z)*Math.sin(angle)
        near(offset,0,.001)
        near(pt.heading+Math.atan2(p.vx,p.v),angle,.00001)
      })
    }
    assert.ok(Math.abs(r.wreck.body.turn)>.18)
  }
})

test('a descending road drops away under a flying rider without adding forward speed',()=>{
  const speed=[]
  for(const grade of [0,-.15,.08]){
    const r=eject({},'Bike strike',9)
    const road={at:()=>({curve:0,grade})}
    const {body}=r.wreck
    const initial=body.y,up=body.vy
    for(let i=0;i<18;i++)moveWreck(r,road,3000,tick)
    near(body.y,initial+up*.3-.5*9.81*.3**2,.005)
    assert.ok(body.y>0)
    speed.push(body.v)
  }
  near(speed[0],speed[1]);near(speed[1],speed[2])
})

test('an open shoulder slows a slide while a guardrail deflects it',()=>{
  const road=createRoad(stage)
  const cross=side=>{
    const r=eject({x:side*5.92,s:100,vx:side*5})
    assert.equal(road.railAt(100,side),side===-1)
    moveWreck(r,road,stage.length,tick)
    return r.wreck.body
  }
  const open=cross(1),guarded=cross(-1)
  assert.ok(open.x>5.95&&open.vx>0&&!open.hits)
  assert.ok(guarded.x>=-5.95&&guarded.vx>0&&guarded.hits)
})

test('a sliding rider deflects a lighter bike with opposite impulses and finite energy',()=>{
  const a=eject().wreck,b=eject().wreck
  a.age=b.age=1
  a.bike.x=-5;b.body.x=5
  const p=a.body,q=b.bike
  Object.assign(p,{s:10,x:0,y:0,v:14,vx:0,vy:0})
  Object.assign(q,{s:10.7,x:.24,y:0,v:1,vx:0,vy:0,settled:true})
  const before=kinetic(p)+kinetic(q)
  const longitudinal=p.mass*p.v+q.mass*q.v
  collideDebris(a,b)
  near(p.mass*p.v+q.mass*q.v,longitudinal)
  near(p.mass*p.vx+q.mass*q.vx,0)
  assert.ok(kinetic(p)+kinetic(q)<before)
  assert.ok(q.hits&&!q.settled&&q.vx>0&&q.v-1>14-p.v)
  const after=[q.v,q.vx,p.v,p.vx]
  collideDebris(a,b)
  assert.deepEqual([q.v,q.vx,p.v,p.vx],after)
})

test('a player crossing the barrier between ticks cannot launch through it',()=>{
  const road=createRoad(stage)
  const r=eject({s:112,x:-6,v:19,vx:-4},'Off road')
  moveWreck(r,road,stage.length,tick)
  assert.ok(r.wreck.body.x>=-5.95&&r.wreck.body.vx>0)
})

test('a second impact delays remount even late in the slide',()=>{
  const race=new Race(stage,flat,{autoRemount:false})
  const r=race.player,w=race.fall(r,'Bail')
  for(let i=0;i<385;i++)race.slide(r,tick,false)
  assert.ok(r.canRemount)
  Object.assign(w.body,{settled:false,vx:5,vy:.7,lastHit:w.age})
  race.slide(r,tick,true)
  assert.ok(r.wreck&&!r.canRemount)
  for(let i=0;i<100&&r.wreck;i++)race.slide(r,tick,true)
  assert.equal(r.wreck,null)
})
