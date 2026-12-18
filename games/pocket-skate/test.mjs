// Run with node test.mjs. No browser or dependencies required.
// Individual lines use a reproducible approach point. Once the line starts,
// only simulated controls advance it. No direct edits to score or airtime.
import assert from 'node:assert/strict'
import {Run, wrap} from './public/run.js'
import {buildPark, names, local, world} from './public/parks.js'
import {goalsFor} from './public/goals.js'
import {tricks} from './public/tricks.js'
import {riders,createRider} from './public/rider.js'
import {Scene} from './public/three.module.js'

const hz=120, dt=1/hz
const parks=names.map((_,i)=>buildPark(i))
const goalKeys=new Set(parks.flatMap(p=>goalsFor(p.id).map(g=>g.key)))
assert.equal(parks.length,5)
assert.equal(riders.length,5)
assert.equal(goalKeys.size,30)
assert.equal(new Set(tricks.map(t=>t.name)).size,60)
tricks.forEach((tr,i)=>assert.equal(tr.id,i))
function simulation(park,rider) {
  const events=[]
  const r=new Run(park,rider,(kind,e)=>events.push({kind,...e}))
  r.events=events
  return r
}
function start(r,x=0,z=27,yaw=0,speed=0) {
  r.spawn()
  r.heading=yaw
  Object.assign(r.p,{x,z,y:r.park.floor(x,z),yaw,speed})
}
function frames(r,n,input={}){
  for(let i=0;i<n;i++)r.step(dt,input)
}
function until(r,test,input={},timeout=4) {
  for(let i=0;i<hz*timeout;i++){
    if(test())return
    r.step(dt,input)
    assert(!r.p.bail,r.park.name+' / '+r.rider.name+': '+r.events?.at(-1)?.why)
  }
  assert.fail('Timeout waiting for '+test+' at '+r.park.name+' with '+r.rider.name)
}
function settle(r) {
  until(r,()=>r.p.ground&&!r.line.names.length,{brake:1})
}
function rampPop(r,shape,fromLip) {
  start(r,...world(shape,0,0),shape.yaw,r.speedMax)
  until(r,()=>local(shape,r.p.x,r.p.z)[1]>=shape.length-fromLip,{push:1,charge:true})
  r.command(0,0)
  assert(r.air)
}
function gaps(r) {
  for(const {ramp} of r.park.zones) {
    const tag=ramp.tag
    rampPop(r,ramp,.5)
    if(tag===0)frames(r,48,{turn:1})
    settle(r)
    assert(r.gaps.has(tag),r.park.name+' gap '+tag+' failed for '+r.rider.name)
    if(tag===1)assert.equal(r.stats.tape,1,r.park.name+' tape missed by '+r.rider.name)
    else assert(r.stats.gapSpin)
  }
  assert(r.completed.has('gaps')&&r.completed.has('tape'))
}
function vert(r,shape,turns) {
  rampPop(r,shape,.9)
  frames(r,Math.round(hz*Math.PI/7.9*turns),{turn:1})
  settle(r)
  assert(r.stats.vert && r.seen.has(55+turns))
  assert(Math.abs(wrap(r.heading-shape.yaw))>3,'Failed to return from vert')
}
function combo(r,pose=0) {
  const rail=r.park.rails[[1,1,1,3,0][r.park.id]]
  start(r,rail.x,rail.z,Math.atan2(-rail.ux,-rail.uz),11)
  r.command(5,pose)
  frames(r,83,{push:1})
  assert(r.p.grind)
  r.command(0,6)
  frames(r,49)
  r.command(6,pose)
  until(r,()=>r.p.manual)
  frames(r,102,{charge:true})
  r.command(0,2)
  frames(r,48,{turn:1})
  r.command(0,0)
  settle(r)
  assert(r.stats.grind>=7&&r.stats.manual>=8)
  assert(r.stats.link&&r.stats.maxTricks>=6)
  assert(r.stats.railFlip&&r.stats.flipManual&&r.stats.manualFlip&&r.stats.flipGrab)
  assert(r.seen.has(40+pose)&&r.seen.has(48+pose))
}
function flat(r,tr) {
  start(r)
  frames(r,60,{charge:true})
  if(tr.group<3)r.command(tr.group,tr.pose)
  else {
    r.command(0,0)
    frames(r,36)
    r.command(tr.group===4?1:0,tr.pose)
  }
  settle(r)
  assert(r.seen.has(tr.id),tr.name)
}
function allTricks(rider) {
  const r=simulation(parks[0],rider)
  for(const tr of tricks.slice(0,40))flat(r,tr)
  for(let pose=0;pose<8;pose++)combo(r,pose)
  for(let spin=1;spin<=4;spin++)vert(r,r.park.shapes.find(s=>s.type==='vert'),spin)
  assert.equal(r.seen.size,60)
}
function ragdoll(index) {
  const r=simulation(parks[3],riders[index])
  const scene=new Scene(),rig=createRider(scene,index)
  flat(r,tricks[6])
  const score=r.stats.score
  start(r,0,28,0,r.speedMax)
  r.command(0,0)
  let crashed=false,reset=false
  for(let i=0;i<400;i++){
    if(i===72)r.command(1,6) // Deliberately too late.
    r.step(dt,{})
    rig.update(r.p,dt,i*dt)
    scene.updateMatrixWorld()
    scene.traverse(n=>assert(n.matrixWorld.elements.every(Number.isFinite)))
    if(r.p.bail)crashed=true
    if(crashed&&!r.p.bail){reset=true;break}
  }
  assert(crashed&&reset)
  assert(r.stats.bailDistance>=8)
  assert.equal(r.stats.score,score,'Failed line should not erase banked score or earn points')
  assert.equal(r.line.names.length,0)
  rig.destroy()
  assert.equal(scene.children.length,0)
}
function edgeCases(park) {
  const r=simulation(park,riders[0])
  for(let i=0;i<8;i++) {
    r.command(6,i)
    frames(r,3)
    r.command(6,i)
    frames(r,3)
  }
  frames(r,hz)
  assert.equal(r.stats.score,0,'Stationary manual taps generated points')
  assert(!r.completed.has('maxTricks'))
  for(const rail of park.rails) {
    start(r,rail.x,rail.z,Math.atan2(-rail.ux,-rail.uz),9)
    r.command(5)
    assert(r.p.grind,park.name+' rail '+rail.id+' could not lock')
  }
  const {ramp}=park.zones.find(z=>z.room)
  start(r,ramp.x,ramp.z,ramp.yaw,r.speedMax)
  frames(r,180,{push:1})
  assert(r.p.bail&&!r.stats.tape,'Secret gap should require a well-timed jump')
}
function challenges(park) {
  const r=simulation(park,riders[0])
  combo(r)
  gaps(r)
  const wall=park.shapes.find(s=>s.type==='vert')
  rampPop(r,wall,.9)
  frames(r,52)
  r.command(0,3)
  settle(r)
  for(const tr of tricks.slice(8,25))flat(r,tr)
  flat(r,tricks[38])
  for(const i of park.items.filter(item=>item.type!=='tape')) {
    start(r,i.x,i.z)
    frames(r,2)
  }
  if(park.id===1)for(const rid of [2,3]) {
    const rail=park.rails[rid]
    start(r,rail.x,rail.z,Math.atan2(-rail.ux,-rail.uz),9)
    r.command(5)
    frames(r,45)
    r.command(5)
    settle(r)
  }
  if(park.id===3) {
    start(r,0,28,0,r.speedMax)
    r.command(0,0)
    frames(r,24,{turn:1})
    frames(r,110)
    assert(r.p.bail,'A sideways landing should bail')
  }
  assert.deepEqual([...r.completed].sort(),r.goals.map(g=>g.key).sort(),park.name)
  assert.equal(r.events.filter(e=>e.kind==='goal').length,10,'Duplicate mission award')
}

for(const [i,rider] of riders.entries()) {
  allTricks(rider)
  ragdoll(i)
  for(const park of parks) {
    const r=simulation(park,rider)
    gaps(r)
    combo(r)
    for(const s of park.shapes.filter(s=>s.type==='vert'))vert(r,s,4)
  }
  console.log(rider.name+' passed 60 tricks, 10 gaps, 5 tapes, all vert 720s, combo and bail checks.')
}
for(const park of parks) {
  edgeCases(park)
  challenges(park)
  console.log(park.name+' awarded all ten missions once.')
}
for(const park of parks)for(const rail of park.rails)for(let i=0;i<=100;i++) {
  const at=(a,b)=>a+(b-a)*i/100
  assert(at(rail.y,rail.y2)>park.floor(at(rail.x,rail.endX),at(rail.z,rail.endZ)),park.name+' rail '+rail.id+' underground')
}
console.log('30 mission types and rail clearance passed.')

// Touch classification includes returning to centre for a same-direction scoop.
import {motion,controls} from './public/input.js'
for(const group of [0,1,2]){
 for(let i=0;i<8;i++){
   const state={group:0,pose:0}
   if(group){motion(0,group===1?1:-1,state);motion(0,0,state)}
   motion(Math.sin(Math.PI*i/4),-Math.cos(Math.PI*i/4),state)
   assert.equal(state.pose,i)
   assert.equal(state.group,group)
 }
}
{
 const r=simulation(parks[0],riders[0])
 frames(r,50,{push:1,turn:.3})
 assert(r.saveMarker())
 const point={...r.marker}
 r.command(0,0)
 assert(!r.saveMarker())
 frames(r,5,{})
 r.returnToMarker()
 assert.equal(r.p.x,point.x)
 assert.equal(r.p.z,point.z)
 assert.equal(r.heading,point.yaw)
 assert.equal(r.p.speed,0)
 assert.equal(r.stats.score,0)
}
{
 const r=new Run(parks[0],riders[0],()=>{},[],Array(5).fill(true))
 assert(r.speedMax>15)
 r.command(0)
 frames(r,hz)
 assert(r.air)
 settle(r)
 r.bail('test')
 assert(r.recover>2.5)
 frames(r,hz*3)
 assert(!r.p.bail)
}
{
 const listeners=new Map(),els=new Map(),queue=[]
 function el(id){
  if(els.has(id))return els.get(id)
  const noop=()=>{}
  const o={style:{},addEventListener:(evt,cb)=>listeners.set(id+evt,cb),classList:{toggle:noop,add:noop,remove:noop},
   setPointerCapture:noop,querySelectorAll:()=>[],querySelector:()=>el('child'),getBoundingClientRect:()=>({x:0,y:0,width:130,height:130})}
  els.set(id,o)
  return o
 }
 globalThis.document={...el('doc'),getElementById:el}
 globalThis.window=el('window')
 globalThis.matchMedia=()=>({matches:true})
 let pad
 Object.defineProperty(globalThis,'navigator',{value:{maxTouchPoints:2,getGamepads:()=>[pad]},configurable:true})
 const ctrl=controls({active:()=>true,mode:()=>{},trick:(...args)=>queue.push(args)})
 const touch=(id,kind,pointerId,clientX=65,clientY=65)=>listeners.get(id+'pointer'+kind)({type:'pointer'+kind,pointerId,clientX,clientY,preventDefault(){}})
 touch('steer','down',1,65,17)
 touch('steer','move',1,115,46)
 assert(ctrl.poll().turn>.76)
 touch('steer','move',1,65,17)
 touch('flick','down',2)
 assert.equal(ctrl.poll().push,1)
 assert(ctrl.poll().charge)
 touch('flick','move',2,15,65)
 touch('flick','up',2,15,65)
 assert.equal(ctrl.poll().push,1)
 assert(!ctrl.poll().charge)
 assert.deepEqual(queue.pop(),[0,6])
 touch('flick','down',2)
 touch('flick','move',2,65,115)
 touch('flick','move',2,65,65)
 touch('flick','up',2,110,25)
 assert.deepEqual(queue.pop(),[1,1])
 touch('flick','down',3)
 touch('flick','up',3)
 assert.deepEqual(queue.pop(),[0,0])
 touch('manualPad','down',4)
 touch('manualPad','up',4,65,127)
 assert.deepEqual(queue.pop(),[6,4])
 touch('railPad','down',5)
 touch('railPad','up',5,127,65)
 assert.deepEqual(queue.pop(),[5,2])
 touch('steer','cancel',1)
 assert.equal(ctrl.poll().push,0)
 pad={buttons:Array.from({length:17},()=>({pressed:false})),axes:[0,-1,0,0]}
 for(const [button,pose,group] of [[0,0,0],[4,6,6],[5,2,5],[7,6,1],[6,2,2]]){
   pad.buttons[button].pressed=true;pad.axes[2]=pose===6?-1:pose===2?1:0
   assert.equal(ctrl.poll().push,1)
   pad.buttons[button].pressed=false;pad.axes[2]=0
   ctrl.poll()
   assert.deepEqual(queue.pop(),[group,pose])
 }
}
console.log('Skate markers, tape modifiers, touch sweeps, two pointers and gamepad bindings passed.')
