import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld} from '../public/world.js'
import {createRider} from '../public/physics.js'
import {trainAt,trainSpeed,chaseTrain,railLength} from '../public/rail.js'
import {yardStep} from '../public/yard-ride.js'

const world=createWorld(2), dt=1/60
function jump(s,t,hold,gas=true){
  const events=[]
  let peak=0,launchSpeed=0
  for(let i=1;i<=210;i++){
    const lean=!hold?0:i<=hold?-1:i===hold+1?1:0
    const x=s.x
    yardStep(s,{gas,lean,classic:true},world,dt,(...e)=>events.push(e),t+i*dt)
    if(!launchSpeed&&s.air)launchSpeed=Math.hypot(s.vx,s.vz)
    peak=Math.max(peak,s.y)
    if(s.crash)break
    if(events.at(-1)?.[0]==='deck'){
      // On the north straight, no distance should be lost changing frames.
      if(t===6)assert.ok(Math.abs(s.x-x-(trainSpeed+s.vx)*dt)<.02)
      break
    }
  }
  return {events,peak,launchSpeed}
}

test('A flying start and down-up preload boards both flatbeds, through turns and past the seam',()=>{
  for(const t of [6,55,104,158,205,250,300,354,6+railLength/trainSpeed]){
    const spots=Array.from({length:6},(_,i)=>chaseTrain(t,i))
    for(const [i,p] of spots.entries()){
      assert.ok(spots.slice(i+1).every(q=>Math.hypot(q.x-p.x,q.z-p.z)>3.4))
      const s=Object.assign(createRider(world,i),p,{y:world.height(p.x,p.z)})
      const {events}=jump(s,t,24)
      assert.ok(events.some(([event])=>event==='preload'))
      assert.equal(s.deck?.index,i%2?6:3,'time '+t+', slot '+i)
      assert.ok(!s.crash&&!s.air)
    }
  }
})

test('An undercharged side hop strikes the train and separates rider and quad',()=>{
  for(const hold of [0,8]){
    const s=Object.assign(createRider(world),chaseTrain(6),{y:0})
    const {events}=jump(s,6,hold)
    assert.ok(events.some(([,label])=>label==='Train strike'))
    assert.ok(s.launched&&s.flight.rider&&s.flight.quad&&!s.deck)
  }
})

function onCar(index){
  const deck=trainAt(6)[index]
  return Object.assign(createRider(world),{deck,x:deck.x,y:deck.height,z:deck.z,yaw:deck.yaw})
}

test('A rolling launch clears one car end, a timed preload skips a whole car, an early flick misses',()=>{
  for(const index of [3,6]){
    const rolling=onCar(index),loaded=onCar(index),early=onCar(index)
    const normal=jump(rolling,6,0),charged=jump(loaded,6,55)
    assert.equal(rolling.deck?.index,index-1)
    assert.equal(loaded.deck?.index,index-2)
    assert.ok(charged.peak>normal.peak+5)
    assert.ok(charged.launchSpeed>trainSpeed+9)
    assert.ok(charged.events.some(([,name])=>name==='Perfect preload'))
    jump(early,6,30)
    assert.ok(early.crash&&!early.deck)
  }
})

test('Stationary roof hops carry the train speed, accelerating can span a coupler',()=>{
  const idle=onCar(5),moving=onCar(5)
  const {peak,launchSpeed}=jump(idle,6,24,false)
  assert.equal(idle.deck?.index,5)
  assert.ok(peak>6.4&&Math.abs(launchSpeed-trainSpeed)<.001)
  jump(moving,6,42)
  assert.equal(moving.deck?.index,4)
})
