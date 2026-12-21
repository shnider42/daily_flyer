import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld} from '../public/world.js'
import {createRider,step} from '../public/physics.js'

const w=createWorld(2),dt=1/60
function ride(x,z,yaw,flick=0){
  const s=createRider(w),events=[]
  Object.assign(s,{x,y:w.height(x,z),z,yaw})
  const emit=(name,label)=>events.push({name,label,x:s.x,z:s.z,y:s.y})
  for(let i=0;i<900&&!s.crash&&s.z>410&&s.x<105;i++){
    const d=s.z-flick
    const lean=d>0&&d<25?-1:d<=0&&d> -2?1:0
    step(s,{gas:true,lean},w,dt,emit)
  }
  return {s,events,landings:events.filter(e=>e.name==='land')}
}

test('Coyote Keep has a clean 60 Hz line over two gates and off the roof',()=>{
  assert.ok(w.landmarks.some(p=>p.name==='Coyote Keep'))
  for(const x of [-4,0,4]){
    const {s,events,landings}=ride(x,808,0,624)
    assert.ok(!s.crash&&s.z<=410)
    assert.equal(events.filter(e=>e.name==='preload').length,1)
    assert.deepEqual(landings.slice(0,2).map(e=>e.y),[9,23])
    assert.ok(landings[2].z<456&&landings[2].y>10)
  }
})

test('Missing the upper gate results in a recoverable wall hit',()=>{
  const {s,landings}=ride(0,808,0)
  assert.equal(landings[0].y,9)
  assert.ok(s.crash&&s.z>596)
  for(let i=0;i<210;i++)step(s,{gas:true},w,dt)
  assert.ok(!s.crash&&s.z>596&&s.speed>1)
})

test('The west arch leads to a narrow 36 m rooftop with a full preload',()=>{
  const {s,landings}=ride(-52,675,0,586)
  assert.ok(!s.crash&&s.z<=410)
  assert.equal(landings[0].y,36)
  assert.ok(landings[0].z>504&&landings[0].z<528)
  assert.ok(ride(-52,675,0).s.crash)
})

test('West wall breach and east arch have separate clean jump lines',()=>{
  const west=ride(-205,644,Math.PI/2)
  assert.ok(!west.s.crash&&west.s.x>100)
  assert.equal(west.landings[0].y,9)
  const east=ride(52,675,0)
  assert.ok(!east.s.crash&&east.s.z<=410)
  assert.equal(east.landings[0].y,15)
})
