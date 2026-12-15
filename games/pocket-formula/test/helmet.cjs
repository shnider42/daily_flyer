'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race']
  .map(name=>readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+
  ';return {reset,simulate,Helmet,Foot,Pit,get L(){return L},get me(){return me},get cars(){return cars},start(){count=0}}')()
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

test('the same helmet survives re-entry and can be worn and thrown again after a second exit',()=>{
  const c=launch(),h=c.helmet
  tick('throw',3)
  assert.equal(c.helmet,h)
  tick('enter',4)
  assert.ok(!c.walk)
  assert.equal(c.helmet,h)
  assert.equal(sim.Helmet.canPickup(c),false)
  const age=h.age
  tick()
  assert.ok(h.age>age)
  h.age=90
  for(let i=0;i<450;i++)tick()
  assert.equal(c.helmet,h)
  tick('exit',5)
  assert.equal(c.walk.thrown,true)
  assert.equal(sim.Helmet.canThrow(c),false)
  assert.equal(sim.Helmet.pickup(c),false)
  Object.assign(c.walk,{s:h.s-sim.L,t:h.t})
  assert.equal(sim.Helmet.pickup(c),true)
  assert.equal(c.helmet,null)
  assert.ok(!c.helmetThrown&&!c.walk.thrown&&sim.Helmet.canThrow(c))
  assert.equal(sim.Helmet.pickup(c),false)
  // Run back to the parked car and leave it again with the helmet on.
  for(let i=0;i<190;i++)tick(undefined,undefined,-1)
  tick('enter',6)
  assert.ok(!c.walk&&!c.helmetThrown)
  tick('exit',7)
  assert.ok(sim.Helmet.canThrow(c))
  tick('throw',8,1)
  assert.ok(c.helmet&&c.helmet!==h&&c.helmetThrown&&c.walk.thrown)
})

test('pickup rejects airborne, fast, distant and protected debris, jumps and fallen drivers',()=>{
  const c=launch(),h=c.helmet,w=c.walk
  assert.equal(sim.Helmet.pickup(c),false)
  const ground={s:w.s,t:w.t,z:0,rise:0,v:0,u:0}
  for(const state of [{z:.1},{rise:2},{v:5},{u:-6},{s:w.s+2.5}]){
    Object.assign(h,ground,state)
    assert.equal(sim.Helmet.pickup(c),false)
  }
  const wall=sim.Foot.wall(w.s,1)
  Object.assign(h,ground,{t:wall+.2,safe:true})
  w.t=wall-.9
  assert.equal(sim.Helmet.pickup(c),false)
  Object.assign(w,{safe:true,t:wall+1,jump:.4})
  assert.equal(sim.Helmet.pickup(c),false)
  Object.assign(w,{jump:0,hit:true})
  assert.equal(sim.Helmet.pickup(c),false)
  w.hit=false
  assert.ok(sim.Helmet.canPickup(c))
  for(const ready of [false,true]){
    const snapshot={...c,helmet:{s:h.s,t:h.t,safe:true,ready}}
    assert.equal(sim.Helmet.canPickup(snapshot),ready)
  }
  assert.equal(sim.Helmet.pickup(c),true)
})

test('throws stay reachable behind either rail, on the pit ledge and through pit openings',()=>{
  for(const track of ['indy','spa']){
    sim.reset('hardcore',()=>.7,{track,gridSize:6,laps:3})
    const pit=sim.Pit.side
    for(const [s,side,offset,yaw,safe] of [
      [350,1,-1,Math.PI/2,true],[350,-1,-1,-Math.PI/2,true],
      [350,1,1,-Math.PI/2,false],[0,pit,-1,pit*Math.PI/2,true],
      [sim.Pit.open+10,pit,-1,pit*Math.PI/2,false],[sim.Pit.release-3,pit,1,0,false]
    ]){
      const w={s,t:side*(sim.Foot.wall(s,side)+offset),yaw,safe:offset>0}
      const c={walk:w}
      assert.ok(sim.Helmet.launch(c))
      for(let i=0;i<450;i++)sim.Helmet.step(c,dt,[])
      const h=c.helmet,wall=sim.Foot.wall(h.s,side),width=sim.Foot.refuge(h.s,side)
      assert.equal(h.safe,safe)
      assert.ok(Math.abs(h.t)<=wall+width)
      w.s=h.s;w.safe=safe
      w.t=safe?side*Math.max(wall+.95,side*h.t)
        :Math.max(.9-sim.Foot.wall(h.s,-1),Math.min(h.t,sim.Foot.wall(h.s,1)-.9))
      assert.ok(sim.Helmet.pickup(c))
    }
  }
})

test('a parked chassis cannot trap a helmet, even with a wall on one side',()=>{
  for(const yaw of [0,Math.PI/3,Math.PI]){
    const c=launch(),h=c.helmet
    c.t=sim.Foot.wall(c.s,1)-1.5
    c.yaw=yaw
    Object.assign(h,{s:c.s,t:c.t,z:0,rise:0,v:0,u:0})
    sim.Helmet.step(c,dt,sim.cars)
    assert.equal(sim.Foot.contact(h.s,h.t,sim.cars),null)
    assert.ok(h.t<=sim.Foot.wall(h.s,1)-.9)
    Object.assign(c.walk,{s:h.s,t:h.t})
    assert.ok(sim.Helmet.pickup(c))
  }
})

// Place the helmet beside a rival's nose. Step just the debris pass so
// steering, ordinary damage and driver collisions cannot mask its effect.
function encounter(level,side=-1){
  const c=launch(level),h=c.helmet,b=sim.cars[0]
  Object.assign(b,{finished:false,s:420,t:0,v:90})
  Object.assign(h,{s:b.s+2,t:side*.7,z:0,rise:0,v:0,u:0})
  return {c,h,b,step:()=>sim.Helmet.step(c,dt,sim.cars)}
}
test('a strike scuffs the correct side, deflects the helmet and suppresses immediate repeat hits',()=>{
  for(const side of [-1,1]){
    const {c,h,b,step}=encounter('hardcore',side)
    step()
    assert.equal(b.d.frontSide,side)
    assert.ok(Math.abs(b.d.front-.05)<1e-8)
    assert.ok(h.rise>0&&side*h.u>0&&b.impact>0)
    const damage=b.d.front
    step()
    assert.equal(b.d.front,damage)
    assert.ok(!b.d.out)
    b.finished=true
    for(let i=0;i<450;i++)step()
    Object.assign(c.walk,{s:h.s,t:h.t})
    assert.ok(sim.Helmet.pickup(c))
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
  const b=sim.cars[0]
  Object.assign(b,{finished:false,s:420,t:0,v:90})
  Object.assign(h,{s:422,t:.7,z:0,rise:0,v:0,u:0})
  tick()
  assert.equal(c.helmet,h)
  assert.ok(h.rise>0&&b.d.front>0)
  sim.reset('hardcore',()=>.7,{track:'indy',gridSize:6,laps:3})
  assert.equal(sim.me.helmet,null)
})
