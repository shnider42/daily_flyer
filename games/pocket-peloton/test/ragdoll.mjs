import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ragdoll,bikePose} from '../public/ragdoll.js'
import {release,moveWreck} from '../public/wrecks.js'

const road={at:()=>({grade:0,curve:0})}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
function fall(v,side,reason,closing=0) {
  const r={id:2,v,vx:0,s:300,x:1,lean:.24*side,crashes:1}
  r.wreck=release(r,reason,side,closing,0,0,-.28)
  return r
}
function advance(r,frames) {
  let pose
  for(let i=0;i<frames;i++) {
    moveWreck(r,road,4000,1/60)
    pose=ragdoll(r,1.37)
  }
  return pose
}
function checkPose(q) {
  const measure=(a,b,length)=>assert.ok(Math.abs(distance(a,b)-length)<1e-7)
  measure(q.hip,q.chest,.492)
  measure(q.neck,q.head,.124)
  assert.ok(q.head.y>=.153-1e-7)
  for(const l of q.limbs) {
    measure(l.hip,l.knee,.433)
    measure(l.knee,l.ankle,.429)
    measure(l.shoulder,l.elbow,.309)
    measure(l.elbow,l.hand,.347)
    for(const p of [l.elbow,l.hand,l.knee,l.ankle]) assert.ok(p.y>=p.radius-1e-7)
  }
}

test('joints stay connected and clear the road during launches, rolls and slides',()=>{
  for(const r of [fall(23,1,'Bike strike',7),fall(11,-1,'Lost grip'),fall(14,1,'Bail')]) {
    for(let frame=0;frame<420;frame++) {
      moveWreck(r,road,4000,1/60)
      // Simulate rendering at variable intervals and a late camera cut.
      if(frame>100&&frame<135||frame%5===3)continue
      const q=ragdoll(r,1.01)
      checkPose(q)
      const bike=bikePose(r.wreck.bike)
      const a=bike.point(0,.34,.505), b=bike.point(0,.34,-.525)
      assert.ok(Math.abs(distance(a,b)-1.03)<1e-7)
      const reach=.34*Math.hypot(bike.up.y,bike.back.y)
      assert.ok(Math.min(a.y,b.y)>=reach-1e-7)
    }
  }
})

test('a render-only skeleton is shared across views without advancing the race',()=>{
  const r=fall(24,-1,'Bail')
  const q=advance(r,21)
  const snapshot=structuredClone(q)
  const before=structuredClone(r)
  assert.equal(ragdoll(r,3.2),q)
  bikePose(r.wreck.bike)
  assert.deepEqual(q,snapshot)
  assert.deepEqual(r,before)
  assert.deepEqual(advance(fall(24,-1,'Bail'),21),q)
})

test('a second impact wakes a grounded rider and flings limbs independently of the torso',()=>{
  const r=fall(10,1,'Lost grip')
  const q=advance(r,420)
  const resting=structuredClone(q.limbs)
  advance(r,45)
  assert.deepEqual(q.limbs,resting)
  const hip={...q.hip}
  r.wreck.body.hits++
  r.wreck.body.impulse=.95
  advance(r,5)
  assert.ok(distance(q.hip,hip)<.001)
  assert.ok(q.limbs.some((l,i)=>distance(l.hand,resting[i].hand)>.05))
  checkPose(q)
})

test('the first frame preserves a leaned, tucked rider and both pedal positions',()=>{
  const r={id:0,v:22,vx:0,s:100,x:1,lean:.62,tuck:1,crashes:1}
  r.wreck=release(r,'Lost grip',1,0,0,0,.35)
  const phase=1.37,c=Math.cos(r.lean),s=Math.sin(r.lean)
  const q=ragdoll(r,phase)
  checkPose(q)
  assert.ok(q.hip.x>.5 && q.hip.y<.9)
  for(const l of q.limbs) {
    const x=l.side*.119,y=.379+l.side*.166*Math.cos(phase)
    const pedal={x:c*x+s*y,y:c*y-s*x,z:.14-l.side*.166*Math.sin(phase)}
    assert.ok(distance(pedal,l.ankle)<.005)
  }
})

test('a change in road heading alone cannot accelerate airborne limbs',()=>{
  const flat=fall(20,1,'Bike strike',7),curve=structuredClone(flat)
  const b=flat.wreck.body
  ragdoll(flat,1.37)
  ragdoll(curve,1.37)
  for(let i=1;i<=6;i++) {
    const angle=i*.035,c=Math.cos(angle),s=Math.sin(angle)
    flat.wreck.age=curve.wreck.age=i/60
    Object.assign(curve.wreck.body,{
      turn:angle,yaw:b.yaw-angle,v:c*b.v+s*b.vx,vx:c*b.vx-s*b.v
    })
    const q=ragdoll(flat),u=ragdoll(curve)
    const compare=(a,d)=>{
      const rotated={x:c*a.x+s*a.z,y:a.y,z:c*a.z-s*a.x}
      assert.ok(distance(d,rotated)<1e-6)
    }
    compare(q.head,u.head)
    for(const [j,l] of q.limbs.entries()){
      compare(l.hand,u.limbs[j].hand)
      compare(l.ankle,u.limbs[j].ankle)
    }
  }
})

test('a low-side touchdown loads the shoulder without snapping the head sideways',()=>{
  const r=fall(11,-1,'Lost grip')
  let head={...ragdoll(r,1.37).head}
  for(let i=0;i<90;i++){
    const q=advance(r,1)
    // Local displacement per 60 Hz tick. Exclude race speed along the road.
    assert.ok(distance(head,q.head)<.16)
    assert.ok(distance(q.limbs[0].ankle,q.limbs[1].ankle)>.12)
    head={...q.head}
  }
})
