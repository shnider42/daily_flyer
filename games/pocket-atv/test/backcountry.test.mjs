import test from 'node:test'
import assert from 'node:assert/strict'
import {createRider,step} from '../public/physics.js'
import {createWorld,makeRings} from '../public/world.js'

function ride(world,preload,back=0,side=0){
  const spot=world.spots[0], {x,z}=spot.point(-back,side)
  const s=createRider(world)
  Object.assign(s,{x,z,yaw:spot.yaw,y:world.height(x,z)})
  const landings=[]
  for(let i=0;i<900;i++){
    const u=(s.x-spot.x)*spot.d
    if(u>=290)return landings
    // Ride from rest, load on the orange arrows, flick on the lime arrow.
    const lean=preload&&u>=72&&u<94?(u<92?-1:1):0
    step(s,{gas:true,lean},world,1/60,event=>{
      if(event==='land')landings.push({u,y:s.y,air:s.air})
    })
    assert.equal(s.crash,0,`${spot.name} crashed at ${u.toFixed(2)} m`)
  }
  assert.fail('The rider did not reach the runout')
}

test('Needle Gap offers a low slingshot or a charged landing on the caprock',()=>{
  const w=createWorld(0)
  const [low,sling]=ride(w,false)
  const [high]=ride(w,true)
  assert.ok(low.y<0 && low.u<152)
  assert.ok(sling.u>210 && sling.air>2)
  assert.ok(high.y>=8 && high.u>=162 && high.u<190)
  assert.ok(high.air>low.air)
})

test('Sawtooth Trestle chains three gaps or clears the first two at once',()=>{
  const w=createWorld(1)
  for(const [back,side] of [[0,0],[10,-3],[16,3]]){
    const chain=ride(w,false,back,side), skip=ride(w,true,back,side)
    assert.equal(chain.length,3)
    assert.equal(skip.length,2)
    assert.ok(chain[0].u>126 && chain[0].u<156)
    assert.ok(skip[0].u>168 && skip[0].u<216)
    assert.ok(skip[1].u>246)
  }
})

test('the clearings stay off racing lines, ring approaches and existing jumps',()=>{
  for(const index of [0,1]){
    const w=createWorld(index), [spot]=w.spots
    for(const p of [...w.route,...w.gates,...makeRings(w)])assert.ok(!spot.contains(p.x,p.z,24))
    for(const p of w.ramps)assert.ok(!spot.contains(p.x,p.z,Math.max(p.run,p.width+10)))
  }
})

test('riders can drive from a nearby checkpoint to either run-up',()=>{
  for(const [index,gate] of [[0,27],[1,19]]){
    const w=createWorld(index), [spot]=w.spots, {x,z}=w.gates[gate]
    const s=createRider(w)
    const yaw=Math.atan2(spot.x-x,z-spot.z)
    Object.assign(s,{x,z,yaw,y:w.height(x,z)})
    const arrived=()=>!s.air && Math.hypot(s.x-spot.x,s.z-spot.z)<6
    for(let i=0;i<1200&&!arrived();i++){
      step(s,{gas:s.speed<22},w,1/60)
      assert.equal(s.crash,0)
    }
    assert.ok(arrived(),spot.name)
  }
})
