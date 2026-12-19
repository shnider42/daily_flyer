import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, tracks } from '../public/world.js'
import { createRider, respawn, step, blast, bump, botControl, trainHit } from '../public/physics.js'
import { packState, readState } from '../public/net.js'

const dt = 1/60
const mesa = createWorld(0)

function openingJump(input) {
  const rider = createRider(mesa)
  const log = []
  for (let i=0; i<480 && !rider.crash && !rider.score; i++) {
    step(rider,{gas:true, ...input(rider.air)},mesa,dt,(...event)=>log.push(event))
  }
  return { rider, log }
}

test('a completed flip scores only after landing, and a reset preserves points', () => {
  const { rider, log } = openingJump(t=>({lean:t>0 && t<1 ? -1 : 0}))
  assert.equal(rider.air,0)
  assert.equal(rider.crash,0)
  assert.ok(rider.score>=500)
  assert.deepEqual(log.map(e=>e[0]),['jump','land'])
  assert.equal(log[1][1],'Backflip')
  respawn(rider,mesa,2)
  assert.equal(rider.score,log[1][2])
  assert.equal(rider.x,mesa.gates[2].x)
  assert.equal(rider.speed,0)
})

test('holding a trick through touchdown wipes out, then the rider remounts', () => {
  const { rider, log } = openingJump(t=>({action:t>0}))
  assert.equal(log.at(-1)[0],'crash')
  assert.equal(rider.score,0)
  assert.ok(rider.crash>0)
  for(let i=0;i<155;i++) step(rider,{},mesa,dt)
  assert.equal(rider.crash,0)
  assert.ok(rider.safety>0)
  assert.equal(rider.y,mesa.height(rider.x,rider.z))
})

test('stationary suspension hops cannot farm points', () => {
  const s=createRider(mesa)
  for(let i=0;i<180;i++) step(s,{action:i%90<48},mesa,dt)
  assert.equal(s.score,0)
})

test('a mirrored head-on impact affects both riders and mine poses survive the wire format', () => {
  const a=createRider(mesa), b=createRider(mesa)
  a.vx=21; b.vx=-21; b.x=1.8
  bump(a,b)
  bump(b,a)
  assert.ok(a.crash>0 && b.crash>0)
  const c=createRider(mesa)
  blast(c)
  for(let i=0;i<30;i++) step(c,{},mesa,dt)
  const remote=readState(packState(c))
  assert.ok(remote.crash>0 && remote.y>mesa.height(c.x,c.z))
  for(const key of ['ragX','ragY','ragZ','impact','hitYaw','crashAge']) {
    assert.ok(Math.abs(c[key]-remote[key])<.006)
  }
})

test('train impacts throw the quad forward and away from the rails on either side', () => {
  const w=createWorld(2)
  for(const sign of [-1,1]) {
    const s=createRider(w)
    s.z+=sign
    trainHit(s,{x:0,z:-1060,speed:26,yaw:Math.PI/2,height:4})
    assert.ok(s.crash && s.launched && s.vx>15 && s.vz*sign>6 && s.vy>12)
    for(let i=0;i<480 && s.crash;i++) step(s,{},w,dt)
    assert.ok(!s.crash && !s.launched && s.safety>0)
    assert.ok(s.x>30 && (s.z+1060)*sign>10)
    s.deck={index:0}; s.offDeckUntil=7
    respawn(s,w,1)
    assert.equal(s.deck,null)
    assert.equal(s.offDeckUntil,0)
    assert.equal(s.z,-1060)
  }
})

for(const [index,track] of tracks.entries()) {
  test(track.name+' ejects rider and quad immediately, then waits for both to settle', () => {
    const w=createWorld(index)
    for(const dir of [-1,1]) {
      const s=createRider(w)
      s.z=dir*(w.limit-.1); s.y=w.height(0,s.z)
      s.yaw=dir===1?Math.PI:0; s.vz=24*dir
      step(s,{gas:true},w,dt)
      assert.ok(s.launched && s.crash && s.crashAge>0)
      assert.ok(s.vz*dir<0 && s.vy>0 && s.ragY>s.y)
      let peak=0, spread=0, contact=0, ragContact=0, recovered=false
      for(let i=0;i<720;i++) {
        assert.ok(s.launched && s.crash>0 && s.crashAge>0)
        const remote=readState(packState(s))
        assert.ok(remote.launched && Math.abs(remote.ragSpin-s.ragSpin)<.006)
        const h=s.y-w.height(s.x,s.z), rh=s.ragY-w.height(s.ragX,s.ragZ)
        const settled=h<.001 && rh<.001 && Math.abs(Math.cos(s.ragSpin))<.02
        peak=Math.max(peak,h,rh)
        spread=Math.max(spread,Math.hypot(s.ragX-s.x,s.ragZ-s.z))
        if(i>120 && h<.001)contact++
        if(i>120 && rh<.001)ragContact++
        step(s,{boost:true,lean:1},w,dt)
        if(!s.launched) {
          recovered=true
          assert.ok(settled && !s.crash && s.safety>0)
          assert.ok(Math.abs(s.z)<w.limit-100)
          assert.ok(w.obstacles.every(o=>Math.hypot(o.x-s.x,o.z-s.z)>o.r+.88))
          break
        }
      }
      assert.ok(recovered && peak>35 && spread>8 && spread<14)
      assert.ok(contact>20 && ragContact>20)
    }
  })
  if(track.open)continue
  test('five solo rivals can finish a lap of '+track.name+' without recovery teleports', () => {
    const w=createWorld(index)
    const bots=Array.from({length:5},(_,i)=>({s:createRider(w,i+1),next:1}))
    for(let i=0; i<180*60 && bots.some(b=>!b.done); i++) {
      for(const b of bots) {
        if(b.done) continue
        const {s,next}=b
        const input=botControl(s,w,next,s.slot)
        assert.equal(s.aiGate,next,'lost route at gate '+next)
        step(s,input,w,dt)
        for(const other of bots) if(b!==other && !other.done) bump(s,other.s)
        const g=w.gates[next]
        if(Math.hypot(s.x-g.x,s.z-g.z)<10) {
          if(next===0) b.done=true
          b.next=(next+1)%w.gates.length
        }
      }
    }
    assert.ok(bots.every(b=>b.done))
  })
}

import { makeRings, throughRing } from '../public/world.js'
for(const track of [0,1])test('all eight rings are reachable by riding the natural ramp on terrain '+track,()=>{
  const w=createWorld(track),rings=makeRings(w)
  assert.equal(rings.length,8)
  for(const r of rings){
    const s=createRider(w),dx=Math.sin(r.yaw),dz=-Math.cos(r.yaw)
    s.x=r.x-dx*69;s.z=r.z-dz*69;s.y=w.height(s.x,s.z)
    s.yaw=r.yaw;s.vx=dx*22;s.vz=dz*22
    for(let i=0;i<240&&!throughRing(s,r);i++)step(s,{gas:true},w,1/60)
    assert.ok(throughRing(s,r))
    r.found=true
    assert.equal(throughRing(s,r),false)
  }
})
