import test from 'node:test'
import assert from 'node:assert/strict'
import {createRider} from '../public/physics.js'
import {createWorld} from '../public/world.js'
import {trainAt,trainSpeed,deckHeight} from '../public/rail.js'
import {dismount,mount,runFoot,hitFoot,getUp} from '../public/foot.js'

const dt=1/60
const flat={limit:440,gates:[{x:0,z:0}],surface:()=>'dirt',height:()=>0}
const yard=createWorld(2)
function runner(w=flat,initial={},start=0){
  const s=Object.assign(createRider(w),{hp:100},initial)
  const events=[]
  const emit=(type,label)=>events.push([type,label])
  assert.ok(dismount(s,w,emit))
  let ticks=0
  function run(c={},frames=1){
    for(let i=0;i<frames;i++)runFoot(s,c,w,dt,emit,start+(++ticks)*dt)
  }
  return {s,f:s.foot,run,emit,events}
}

test('A parked quad stays where it was left, with mount checks in three dimensions',()=>{
  const {s,f,run,emit,events}=runner()
  assert.equal(dismount(s,flat),false)
  run({lean:1},60)
  assert.ok(f.z< -6&&!s.z&&!mount(s,flat))
  run({brake:1},85)
  assert.ok(f.z> -2&&f.speed<0)
  f.y=4
  assert.ok(!mount(s,flat))
  f.y=0;s.hp=0
  assert.ok(!mount(s,flat))
  s.hp=38;s.crash=1
  assert.ok(!mount(s,flat))
  s.crash=0
  assert.ok(mount(s,flat,emit))
  assert.equal(s.foot,null)
  assert.equal(s.hp,38)
  assert.deepEqual(events.map(e=>e[0]),['bail','mount'])
})

test('Air bails inherit momentum and permit an immediate midair remount',()=>{
  const {s,f,run}=runner(flat,{y:17,air:.5,speed:28,vz:-28,vy:7})
  assert.ok(f.vy>7&&f.vz===s.vz)
  run()
  assert.ok(f.y>17&&f.z<0&&mount(s,flat))
  assert.ok(s.air===.5&&s.vz===-28)
})

test('A high speed bail slides to rest and waits indefinitely for explicit recovery',()=>{
  const {s,f,run,events}=runner(flat,{speed:31,vz:-31})
  run({},210)
  assert.ok(f.z< -19&&f.down&&!f.air&&!f.speed)
  const resting={...f}
  run({gas:true,jump:true},600)
  assert.deepEqual(f,resting)
  assert.ok(!mount(s,flat)&&getUp(s)&&!f.down)
  run({boost:true},55)
  assert.ok(f.speed>10&&f.z<resting.z-8)
  assert.equal(events.filter(([k])=>k==='fall').length,1)
})

test('Running jump into a dive covers more distance and rolls into a clean run',()=>{
  const a=runner(),b=runner()
  for(const o of [a,b]){
    o.run({gas:1},45)
    o.run({jump:true,gas:1})
    o.run({},22)
    assert.ok(o.f.y>1.45)
    o.run({dive:o===a})
    o.run({gas:1},55)
    assert.ok(!o.f.air&&!o.f.dive&&!o.f.down&&!o.f.tumble)
  }
  assert.ok(a.f.z<b.f.z-1)
  assert.deepEqual(a.events.map(e=>e[0]),['bail','footjump','dive'])
})

test('A rider exits away from walls and can vault onto the abandoned ATV',()=>{
  const w={...flat,obstacles:[{x:2.5,z:0,r:1.3,h:6}]}
  const {f,run}=runner(w)
  assert.ok(f.x<0)
  f.yaw=Math.PI/2
  run({gas:1},50)
  assert.ok(f.x<=-1.08)
  run({jump:true,gas:1})
  run({gas:1},37)
  run({},30)
  assert.ok(f.y>1&&f.y<1.2)
  run({gas:true},120)
  assert.ok(f.x<.88)
})

test('External impacts bounce once, settle, and give brief recovery protection',()=>{
  const {s,f,run,emit}=runner()
  assert.ok(hitFoot(s,-9,-17,17,emit))
  run({},60)
  assert.ok(f.tumble&&f.air&&f.y>7)
  run({},160)
  assert.ok(f.down&&getUp(s)&&!hitFoot(s,10,2,6))
  run({},60)
  assert.ok(hitFoot(s,10,2,6))
})

test('A runaway quad can hit its own dismounted rider',()=>{
  const {s,f,run}=runner()
  run({},30)
  Object.assign(s,{x:f.x,z:1.6,vz:-17,speed:17})
  s.z+=s.vz*dt
  run()
  assert.ok(f.tumble&&f.vy>8&&f.vz< -10)
})

test('Crossing on foot launches only the person and emits one boundary sound',()=>{
  const {s,f,run,events}=runner()
  f.z=-439
  run({lean:1},70)
  assert.ok(f.z> -430&&f.y>18&&f.tumble)
  run({},600)
  assert.ok(f.down&&f.z> -230&&s.z===0)
  assert.equal(events.filter(([e])=>e==='launch').length,1)
})

test('Dismount on a train, ride around the bend, jump and land on the same roof',()=>{
  const start=46,deck=trainAt(start)[2]
  const {s,f,run}=runner(yard,{...deck,speed:0,y:deck.height,deck},start)
  for(let i=1;i<=600;i++){
    const car=trainAt(start+i*dt)[2]
    Object.assign(s,{x:car.x,z:car.z,yaw:car.yaw,deck:car})
    run()
    assert.equal(f.deck?.index,2)
    assert.ok(Math.abs(Math.hypot(f.x-s.x,f.z-s.z)-1.45)<.04)
    assert.ok(Math.abs(Math.hypot(f.vx,f.vz)-trainSpeed)<.01)
  }
  assert.ok(mount(s,yard))
  assert.ok(dismount(s,yard))
  run({jump:1})
  assert.ok(!s.foot.deck&&s.foot.air)
  run({},60)
  assert.equal(s.foot.deck?.index,2)
  assert.equal(s.foot.y,deck.height)
})

test('An oncoming locomotive tosses runners, leaving their quad alone',()=>{
  const {s,f,run,events}=runner(yard,{},5)
  Object.assign(f,{x:0,y:0,z:-1190})
  run({},90)
  assert.ok(f.air&&f.tumble&&f.x>10&&f.y>4)
  assert.ok(!s.crash&&events.some(e=>e[1]==='Train strike'))
})

test('A sprint and a jump off the moving wedge can reach the next boxcar',()=>{
  const start=6,deck=trainAt(start)[3]
  const {s,f,run}=runner(yard,{...deck,speed:0,y:deck.height,deck},start)
  // Run past the parked quad in the outer lane.
  f.z+=1.3
  let jumped=false
  for(let i=1;i<=135;i++){
    const car=trainAt(start+i*dt)[3]
    Object.assign(s,{x:car.x,z:car.z,yaw:car.yaw,deck:car})
    const jump=!jumped&&deckHeight(car,f.x,f.z)>3.5
    jumped||=jump
    run({gas:1,boost:1,jump})
    if(f.deck?.index===2)break
  }
  assert.ok(jumped&&!f.down&&!f.tumble)
  assert.equal(f.deck?.index,2)
})
