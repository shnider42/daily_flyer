'use strict'
const assert=require('node:assert/strict')
const {test}=require('node:test')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race'].map(name=>
  readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')
).join('\n')
const sim=new Function(source+`
return {
  reset,drive,hillForces,at,point,angle,get me(){return me},get L(){return L}
}`)()
const dt=1/90

// Isolate longitudinal grade from vertical curvature on the main straight.
function sample({grade=0,vertical=0,v=60,yaw=0,turn=0,pedal=0}={}){
  sim.reset('medium',()=>.7,{gridSize:6})
  const c=sim.me
  Object.assign(c,{s:72.5,t:0,v,yaw,u:v*Math.sin(yaw)})
  const before=sim.point(c.s).a+c.yaw
  const road=[sim.at(72),sim.at(73)]
  const saved=road.map(p=>({grade:p.grade,vertical:p.vertical}))
  try{
    for(const p of road)Object.assign(p,{grade,vertical})
    const hill=sim.hillForces(c)
    sim.drive(c,dt,turn,pedal)
    return {...hill,acceleration:(c.v-v)/dt,rotation:sim.angle(sim.point(c.s).a+c.yaw-before)}
  }finally{
    road.forEach((p,i)=>Object.assign(p,saved[i]))
  }
}

test('gravity follows the actual direction of travel without turning the car',()=>{
  const grade=.15,flat=sample(),up=sample({grade}),down=sample({grade:-grade})
  const reverse=sample({grade,yaw:Math.PI}),cross=sample({grade,yaw:Math.PI/2})
  const expected=9.81*grade/Math.sqrt(1+grade*grade)
  assert.ok(Math.abs(flat.acceleration-up.acceleration-expected)<1e-8)
  assert.ok(Math.abs(down.acceleration-reverse.acceleration)<1e-8)
  assert.ok(Math.abs(down.acceleration-flat.acceleration-expected)<1e-8)
  assert.ok(Math.abs(cross.acceleration-flat.acceleration)<1e-8)
  for(const c of [up,down,reverse,cross])assert.ok(Math.abs(c.rotation)<1e-8)
})

test('compressions increase grip and braking, crests reduce both without spikes',()=>{
  const flat=sample({turn:1,pedal:-1})
  const crest=sample({vertical:-.002,turn:1,pedal:-1})
  const dip=sample({vertical:.002,turn:1,pedal:-1})
  assert.ok(crest.rotation<flat.rotation&&dip.rotation>flat.rotation)
  assert.ok(crest.acceleration>flat.acceleration&&dip.acceleration<flat.acceleration)
  assert.equal(sample({v:0,vertical:.003}).load,1)
  assert.equal(sample({yaw:Math.PI,vertical:-.002}).load,crest.load)
  for(const vertical of [-.01,.01]){
    const {load}=sample({v:91,vertical})
    assert.ok(load>=.84&&load<=1.16)
  }
})

test('a stopped car holds on a steep descent until asked to launch',()=>{
  assert.equal(sample({v:0,grade:-.2}).acceleration,0)
  assert.equal(sample({v:0,grade:-.2,pedal:-1}).acceleration,0)
  assert.ok(sample({v:0,grade:-.2,pedal:1}).acceleration>0)
  assert.ok(sample({v:0,grade:.2,pedal:1}).acceleration>0)
})

test('grid idle and pit service stay stationary, even on a downhill profile',()=>{
  sim.reset('medium',()=>.7)
  const c=sim.me
  Object.assign(c,{s:3020,t:0,v:0})
  assert.ok(sim.at(c.s).grade<0)
  for(let i=0;i<90;i++)sim.drive(c,dt,0,0)
  assert.equal(c.s,3020)
  c.pit={phase:'service',remaining:2}
  for(let i=0;i<90;i++)sim.drive(c,dt,1,1)
  assert.equal(c.s,3020)
  assert.equal(c.v,0)
  assert.ok(Math.abs(c.pit.remaining-1)<1e-8)
})

for(const track of ['spa','laguna'])test(track+' has smooth high-speed loads through the timing seam and hills',()=>{
  sim.reset('medium',()=>.7,{track})
  let light=1,heavy=1,prev=sim.hillForces({s:-1,v:91,yaw:0}).load
  for(let s=0;s<sim.L;s++){
    const {gravity,load}=sim.hillForces({s,v:91,yaw:0})
    assert.ok(Math.abs(gravity)<2)
    assert.ok(Math.abs(load-prev)<.035)
    light=Math.min(light,load)
    heavy=Math.max(heavy,load)
    prev=load
  }
  assert.ok(light<.95&&heavy>1.05)
})
