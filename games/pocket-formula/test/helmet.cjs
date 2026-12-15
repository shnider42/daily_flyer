'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race']
  .map(name=>readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+
  ';return {reset,simulate,Helmet,get me(){return me},get cars(){return cars},start(){count=0}}')()
const dt=1/90
const tick=(action,actionSeq,walkY=0)=>sim.simulate(dt,0,0,null,{action,actionSeq,walkY})
function launch(level='hardcore'){
  sim.reset(level,()=>.7,{track:'indy',gridSize:6,laps:3})
  sim.start()
  const c=sim.me
  for(const b of sim.cars)if(b!==c)b.finished=true
  Object.assign(c,{s:350,t:0,engineOff:true})
  assert.equal(sim.Helmet.canThrow(c),false)
  tick('exit',1)
  assert.equal(sim.Helmet.canThrow(c),true)
  tick('throw',2,1)
  assert.ok(c.helmet&&c.helmetThrown&&c.walk.thrown)
  return c
}

test('a running throw arcs forward, bounces, rolls to a stop and stays put',()=>{
  const c=launch(),h=c.helmet,start=h.s
  let peak=0,bounces=0
  for(let i=0;i<450;i++){
    const rise=h.rise
    tick()
    peak=Math.max(peak,h.z)
    assert.ok(h.z>=0)
    if(rise<0&&h.rise>0){
      bounces++
      assert.equal(h.z,0)
      assert.ok(h.rise<-rise)
    }
  }
  assert.ok(peak>2&&bounces>=2&&h.s>start+10)
  assert.deepEqual([h.z,h.rise,h.u,h.v,h.spin],[0,0,0,0,0])
  const resting=[h.s,h.t,h.angle]
  tick()
  assert.deepEqual([h.s,h.t,h.angle],resting)
})

test('one helmet per race even after re-entry, debris cleanup and a second exit',()=>{
  const c=launch(),h=c.helmet
  tick('throw',3)
  assert.equal(c.helmet,h)
  tick('enter',4)
  assert.ok(!c.walk)
  assert.equal(c.helmet,h)
  const age=h.age
  tick()
  assert.ok(h.age>age)
  h.age=90
  tick()
  assert.equal(c.helmet,null)
  tick('exit',5)
  assert.equal(c.walk.thrown,true)
  assert.equal(sim.Helmet.canThrow(c),false)
  tick('throw',6)
  assert.equal(c.helmet,null)
})

// Place the helmet beside a rival's nose. Step just the debris pass so
// steering, ordinary damage and driver collisions cannot mask its effect.
function encounter(level,side=-1){
  const c=launch(level),h=c.helmet,b=sim.cars[0]
  Object.assign(b,{finished:false,s:420,t:0,v:90})
  Object.assign(h,{s:b.s+2,t:side*.7,z:0,rise:0,v:0,u:0})
  return {h,b,step:()=>sim.Helmet.step(c,dt,sim.cars)}
}
test('a strike scuffs the correct side, deflects the helmet and suppresses immediate repeat hits',()=>{
  for(const side of [-1,1]){
    const {h,b,step}=encounter('hardcore',side)
    step()
    assert.equal(b.d.frontSide,side)
    assert.ok(Math.abs(b.d.front-.05)<1e-8)
    assert.ok(h.rise>0&&side*h.u>0&&b.impact>0)
    const damage=b.d.front
    step()
    assert.equal(b.d.front,damage)
    assert.ok(!b.d.out)
  }
})
test('high or protected helmets and ineligible cars cannot trigger a strike',()=>{
  for(const [helmet,car] of [[{z:1.55},{}],[{safe:true},{}],[{},{pit:{}}],[{},{finished:true}],
      [{},{v:0}],[{},{d:{out:'Engine'}}]]){
    const {h,b,step}=encounter()
    Object.assign(h,helmet)
    if(car.d)b.d.out=car.d.out
    else Object.assign(b,car)
    step()
    assert.equal(b.d.front,0)
    assert.equal(b.impact,0)
    assert.ok(h.rise<=0)
  }
})
test('Basic reduces the scuff and a strike can neither destroy nor restore a damaged wing',()=>{
  for(const [level,before,after] of [['basic',0,.015],['medium',.94,.95],['hardcore',.99,.99],['hardcore',1,1]]){
    const {b,step}=encounter(level)
    b.d.front=before
    step()
    assert.ok(Math.abs(b.d.front-after)<1e-8)
    assert.ok(!b.d.out)
  }
})

test('the field can still kick up a helmet after its owner finishes',()=>{
  const c=launch(),h=c.helmet
  tick('enter',3)
  c.finished=true
  const age=h.age
  tick()
  assert.ok(h.age>age)
  h.age=90
  tick()
  assert.equal(c.helmet,null)
})
