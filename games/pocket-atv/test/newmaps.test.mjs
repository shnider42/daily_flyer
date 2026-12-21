import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,tracks,makeRings,throughRing,isRace} from '../public/world.js'
import {createRider,step} from '../public/physics.js'

const dt=1/60
function approach(w,load,offset=0,back=0){
  const {x,z,yaw}=w.spots[0]
  const s=Object.assign(createRider(w),{x:x-back,z:z+offset,yaw,y:w.height(x-back,z+offset)})
  const events=[]
  for(let j=0;j<850&&s.x-x<295&&!s.crash;j++){
    const u=s.x-x
    const lean=load&&u>=72&&u<94?(u<92?-1:1):0
    step(s,{gas:true,lean},w,dt,event=>events.push({event,u:s.x-x,y:s.y}))
  }
  return {s,events}
}

for(const i of [3,4,5]){
  const w=createWorld(i)
  test(tracks[i].name+' supports all modes, eight aerial goals and deterministic terrain',()=>{
    assert.equal(w.index,i)
    assert.equal(w.gates.length,34)
    assert.equal(isRace(i,'race'),true)
    assert.equal(isRace(i,'chaos'),true)
    assert.equal(isRace(i,'free'),false)
    const other=createWorld(i)
    assert.deepEqual(other.gates,w.gates)
    assert.deepEqual(other.obstacles,w.obstacles)
    for(const p of w.obstacles)assert.ok(w.roadDistance(p.x,p.z)>p.r+14,'blocked race line')
    for(const p of w.route)assert.ok(!w.spots[0].contains(p.x,p.z,20))
    const goals=makeRings(w)
    assert.equal(goals.length,8)
    for(const goal of goals){
      const dx=Math.sin(goal.yaw),dz=-Math.cos(goal.yaw)
      const x=goal.x-69*dx,z=goal.z-69*dz
      const s=Object.assign(createRider(w),{x,z,yaw:goal.yaw,y:w.height(x,z),vx:dx*22,vz:dz*22})
      for(let j=0;j<240&&!throughRing(s,goal);j++)step(s,{gas:true},w,dt)
      assert.ok(throughRing(s,goal))
      goal.found=true
      assert.ok(!throughRing(s,goal))
    }
  })
  test(w.spots[0].name+' needs a timed preload to clear the gap',()=>{
    const missing=approach(w,false)
    assert.ok(missing.s.crash)
    for(const back of [0,5])for(const offset of [-2.9,0,2.9]){
      const {s,events}=approach(w,true,offset,back)
      assert.ok(!s.crash && s.x-w.spots[0].x>=295)
      assert.equal(events.filter(e=>e.event==='preload').length,1)
      const landing=events.find(e=>e.event==='land'&&e.u>100)
      assert.ok(landing&&landing.u>166&&landing.y>=9)
    }
  })
}
