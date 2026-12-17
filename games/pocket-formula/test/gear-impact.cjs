'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','ragdoll','scatter-gear',
  'foot','midway','freeride','kart','rescue','music','race']
  .map(file=>readFileSync(require.resolve('../public/'+file+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+
  '\n;return {ScatterGear,Foot,setTrack,footprint,length:()=>L,onlineRace,get cars(){return cars}}')()
const {ScatterGear:gear,Foot,setTrack,footprint,length}=sim
const dt=1/90,q=n=>Math.round(n*1000)/1000
const car=(s,t,v=0,id=1)=>({id,s,t,v,u:0,yaw:0,engineOff:!v,d:{out:'',broken:0}})
function scatter(props,{speed=67,first={},owner={},s=110,t=0}={}){
  const c={...car(s-7,t,0,0),...owner,walk:{s,t,z:0,yaw:0,...props}}
  const impact={...car(s-2,t,speed),...first}
  gear.drop(c,footprint(impact))
  return c
}
function run(c,n,cars=[]){
  for(let i=0;i<n;i++)gear.step(c,cars,dt)
}

test('only equipped items drop, including the correct ride-on toy and active extinguisher',()=>{
  setTrack('indy')
  const empty=scatter({})
  assert.equal(empty.walk.gear,undefined)
  const cases=[
    [{instrument:'guitar'},'guitar'],[{camera:true},'camera'],[{scoot:true},'stool'],
    [{scoot:true},'cooler',{stock:true}],[{},'bottle',{rescue:{spray:.5}}]
  ]
  for(const [props,type,owner] of cases){
    const c=scatter(props,{owner})
    assert.deepEqual(c.walk.gear.map(p=>p.type),[type])
    const first=c.walk.gear
    gear.drop(c,footprint(car(109,0,34)))
    assert.equal(c.walk.gear,first)
  }
  const both=scatter({kit:true,flag:1})
  assert.deepEqual(both.walk.gear.map(p=>p.type),['flag','kit'])
})

test('a drum kit scatters into six tumbling pieces, bounces, slides and comes to rest',()=>{
  setTrack('indy')
  const c=scatter({instrument:'drums'}),parts=c.walk.gear
  assert.deepEqual(parts.map(p=>p.type),['kick','tom','tom','cymbal','stick','stick'])
  const before=gear.snapshot(c.walk,q)
  assert.deepEqual(Object.keys(before[0]),['type','s','t','z','yaw','roll'])
  run(c,32)
  assert.ok(parts.every((p,i)=>p.z>before[i].z&&p.roll&&p.yaw!==before[i].yaw))
  const heights=new Set(parts.map(p=>q(p.z)))
  assert.ok(heights.size>=5)
  assert.ok(parts[1].t<0&&parts[2].t>0&&parts[4].t<parts[1].t&&parts[5].t>parts[2].t)
  let bounces=0,slide=false
  for(let i=0;i<440;i++){
    const z=parts[0].z
    run(c,1)
    if(z&&!parts[0].z&&parts[0].rise>0)bounces++
    if(!parts[0].z&&!parts[0].rise&&Math.abs(parts[0].v)>.5)slide=true
    assert.ok(parts.every(p=>p.z>=0&&Number.isFinite(p.s+p.t+p.z+p.roll+p.yaw)))
  }
  assert.ok(bounces&&slide)
  assert.ok(parts.every(p=>!p.z&&!p.rise&&!p.v&&!p.u&&!p.spin&&!p.roll))
  const after=gear.snapshot(c.walk,q)
  run(c,90)
  assert.deepEqual(gear.snapshot(c.walk,q),after)
  assert.notDeepEqual(before,after)
})

test('gear inherits strike speed and world direction, including sideways slides and reverse',()=>{
  setTrack('indy')
  function toss(speed,first){
    const c=scatter({kit:true},{speed,first})
    run(c,25)
    return c.walk.gear[0]
  }
  const slow=toss(6),fast=toss(71),back=toss(50,{human:true,reverse:true})
  const slide=toss(56,{slide:{along:0},u:-56})
  assert.ok(fast.s>slow.s&&fast.z>slow.z)
  assert.ok(back.s<110)
  assert.ok(slide.t< -2)
  assert.deepEqual(toss(72),toss(120))
})

test('a loose guitar deflects off the wall and stays on the road at a hairpin',()=>{
  setTrack('monaco')
  const t=-Foot.wall(354,-1)+.54
  const c=scatter({instrument:'guitar'},{s:354,t})
  const p=c.walk.gear[0]
  assert.ok(p.u<0)
  let reflected=false
  for(let i=0;i<360;i++){
    run(c,1)
    if(p.u>0)reflected=true
    assert.ok(Math.abs(p.t)<=Foot.wall(p.s,Math.sign(p.t)||1))
  }
  assert.ok(reflected&&!p.z)
})

test('moving vehicles can bat settled gear across a lap seam, with no feedback or repeated impulse',()=>{
  setTrack('indy')
  const c=scatter({camera:true})
  run(c,440)
  const p=c.walk.gear[0]
  assert.equal(p.z,0)
  const vehicle=car(p.s+length(),p.t,55,6)
  for(const flags of [{finished:true},{park:true},{burst:.1},{comet:true,z:3},{v:0}]){
    run(c,1,[{...vehicle,...flags}])
    assert.equal(p.rise,0)
  }
  const frozen=structuredClone(vehicle)
  run(c,1,[vehicle])
  assert.ok(p.rise>0)
  const first=p.rise
  run(c,1,[vehicle])
  assert.ok(p.z>0&&p.rise<first)
  assert.deepEqual(vehicle,frozen)
})

for(const series of ['formula','stock'])test(series+' shares a drum kit breaking apart on the first hit in a room',()=>{
  const room=sim.onlineRace({track:'indy',level:'medium',series,players:2,noAI:true,footStart:true})
  const [guest,host]=sim.cars,idle={throttle:0,turn:0}
  Object.assign(guest.walk,{s:100,t:0})
  Object.assign(host.walk,{s:117,t:0})
  const snap=()=>room.snapshot().cars.at(-1).walk
  const tick=n=>{for(let i=0;i<n;i++)room.step(dt,[idle,idle])}
  room.step(dt,[{...idle,action:'drums',actionSeq:1},{...idle,action:'comet',actionSeq:1}])
  assert.equal(snap().instrument,'drums')
  guest.kart.v=42
  for(let i=0;i<60&&!host.walk.hit;i++)tick(1)
  const first=snap()
  assert.ok(first.hit&&!first.instrument)
  assert.equal(first.gear.length,6)
  assert.ok(first.gear.every(p=>p.roll===0))
  tick(18)
  assert.ok(snap().gear.every(p=>p.roll&&p.z>0))
  assert.ok(first.gear.every(p=>p.roll===0),'published poses stay immutable')
  tick(480)
  const rest=snap().gear
  assert.equal(rest.length,6)
  assert.ok(rest.every(p=>!p.z&&!p.roll))
  assert.equal(new Set(rest.map(p=>p.t)).size,6)
  assert.equal(guest.kart.d.broken,0)
})
