'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const files=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race','wreckage']
const source=files.map(name=>readFileSync(join(__dirname,'../public',name+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
 return {reset,simulate,collide,hit,contactHull,barrier,Damage,Strategy,Foot,Wreckage,onlineRace,
   start(){count=-1},get me(){return me},get cars(){return cars}}
`)()
const {Damage,Foot,Strategy}=sim
const dt=1/90
function step(n=1){
  for(let i=0;i<n;i++)sim.simulate(dt,0,0)
}
function grid(level='hardcore',online=false){
  sim.reset(level,()=>.72,{series:'stock',track:'indy',online})
  sim.start()
  for(const c of sim.cars)c.finished=!c.human
  return sim.me
}
function wall(mph,degrees,level,draw=.72){
  const c=grid(level),side=Math.sign(degrees)
  const yaw=degrees*Math.PI/180,v=mph*.44704
  const t=side*(sim.barrier(300,side)-2.6*Math.abs(Math.sin(yaw))-1.17*Math.abs(Math.cos(yaw))-.02)
  Object.assign(c,{s:300,t,v,yaw,u:v*Math.sin(yaw)})
  c.d.random=()=>draw
  step()
  assert.ok(c.wallLock>0)
  return c
}

test('stock wall hits distinguish a brush, a collapsed front clip and destruction to the cage',()=>{
  const brush=wall(180,4)
  assert.ok(brush.d.body>0&&brush.d.body<.3&&!brush.d.out&&!brush.d.broken)
  assert.equal(brush.d.tires[1]<.75,true)
  const clip=wall(60,90)
  assert.equal(clip.d.broken,1)
  assert.equal(clip.breaks[0].parts,19)
  assert.ok(clip.d.engine===1&&clip.d.tires[0]===1&&clip.d.tires[1]===1)
  assert.ok(clip.d.tires[2]===0&&clip.d.tires[3]===0)
  const h=sim.contactHull(clip)
  assert.ok(Math.abs(h.length+h.offset-1.1)<1e-6&&h.length-h.offset>2.59)
  const cage=wall(180,90)
  assert.equal(cage.d.out,'Car destroyed')
  assert.equal(cage.d.broken,31)
  assert.equal(cage.breaks[0].parts,63)
  assert.ok(Damage.report(cage).includes('4 wheels lost'))
  assert.equal(Damage.roll(cage),null)
  assert.equal(Strategy.service(cage,'hard',true),false)
  const shell=sim.contactHull(cage)
  assert.ok(shell.length>1&&shell.length<1.12&&shell.width>.9&&shell.width<1)
})

test('medium spares the driver at lower loads but allows severe crashes, basic caps repeated damage',()=>{
  assert.ok(!wall(70,90,'medium').d.out)
  assert.ok(wall(110,90,'medium').d.broken&1)
  assert.equal(wall(180,90,'medium',0).d.broken,31)
  assert.ok(!sim.me.d.fire&&!Damage.roll(sim.me))
  const c=wall(180,90,'basic',0)
  for(let i=0;i<4;i++)sim.hit(c,'front',1,1,82)
  assert.ok(!c.d.out&&!c.d.broken&&!c.d.fire&&!c.breaks)
  assert.ok(c.d.crush.every(x=>x<=.13))
})

test('stock quarter-panel hits damage the struck axle and repeated frontal hits compromise the rails',()=>{
  for(const side of [-1,1])for(const direction of [1,-1]){
    const c=grid()
    const i=(side>0?1:0)+(direction>0?0:2)
    Damage.impact(c,'side',side,.59,14,0,direction)
    assert.equal(c.d.tires.findIndex(v=>v>=.75),i)
    assert.equal(c.d.suspension.findIndex(v=>v>.45),i)
    assert.ok(c.d.crush[i>1?i+2:i]>.25)
    assert.ok(direction>0?c.d.engine>0:c.d.drive>0)
  }
  const c=grid()
  Damage.impact(c,'front',1,.65,20)
  assert.ok(c.d.engine>0&&c.d.leak>0&&!c.d.out)
  const h=sim.contactHull(c)
  assert.ok(h.length+h.offset<2)
  assert.ok(Strategy.service(c,'medium',true))
  assert.equal(c.d.front,0)
  assert.deepEqual(sim.contactHull(c),h)
  assert.ok(Damage.step(c,dt,1).power<1)
  Damage.impact(c,'front',1,.65,20)
  assert.ok(c.d.broken&1&&c.d.out)
})

test('stock fire is a single energy-dependent roll, even when the engine bay separates',()=>{
  assert.ok(!wall(80,90,'hardcore',.09).d.fire)
  const fire=wall(180,90,'hardcore',.09)
  assert.ok(fire.d.fire&&!fire.d.blast&&fire.d.broken===31)
  assert.ok(!wall(180,90,'hardcore',.13).d.fire)
  const explosion=wall(180,90,'hardcore',0)
  assert.ok(explosion.d.blast&&explosion.d.fire)
  explosion.d.random=()=>assert.fail('a retired wreck cannot reroll a fire')
  sim.hit(explosion,'side',1,1,79)
  assert.equal(explosion.breaks.length,1)
  assert.equal(explosion.d.out,'Engine explosion')
})

test('a high-speed stock quarter impact loads the correct ends even at the end of a physics tick',()=>{
  for(const depth of [.01,.4,.8]){
    grid('hardcore',true)
    const [a,b]=sim.cars.slice(-2)
    Object.assign(a,{s:300,t:0,v:84,yaw:0})
    Object.assign(b,{s:305.2-depth,t:1.94,v:0,yaw:0})
    sim.collide()
    assert.equal(a.d.broken,1)
    assert.equal(b.d.broken,8)
    assert.equal(a.breaks[0].side,1)
    assert.equal(b.breaks[0].side,-1)
    assert.ok(a.v<84&&b.v>20)
    assert.equal(b.d.drive,1)
  }
})

test('a secondary stock wall strike releases only the remaining bodywork and wheels',()=>{
  const c=grid()
  Object.assign(c,{s:300,t:sim.barrier(300,1)-3,v:48,u:48,yaw:-Math.PI/2})
  sim.hit(c,'front',-1,1,26)
  c.slide={along:0,spin:0}
  c.d.random=()=>assert.fail('secondary strike cannot reroll the retirement')
  const first=c.d.out
  step(3)
  assert.equal(c.breaks.length,2)
  const [a,b]=c.breaks
  assert.equal(a.mask&b.mask,0)
  assert.equal(a.parts&b.parts,0)
  assert.equal(a.mask|b.mask,31)
  assert.equal(a.parts|b.parts,63)
  assert.equal(c.d.out,first)
  assert.equal(b.zone,'rear')
  assert.ok(c.u<0&&!Damage.roll(c))
})

test('a tripped stock car can roll once, bounce and settle before the driver leaves',()=>{
  for(const sign of [-1,1]){
    const c=wall(180,30*sign,'hardcore',.18)
    assert.equal(c.breaks[0].roll,-sign)
    assert.ok(Damage.report(c).includes('Rollover'))
    step(55)
    const peak=Damage.roll(c)
    assert.ok(peak.lift>1.9&&Math.abs(Math.PI+sign*peak.angle)<.1)
    assert.ok(!Foot.canExit(c))
    // A side impact can stop road motion before the car lands.
    assert.ok(!Foot.canExit({...c,v:0,u:0}))
    assert.ok(!Foot.canExit({...c,v:0,u:0,retired:1.52}))
    assert.ok(Foot.canExit({...c,v:0,u:0,retired:1.7}))
    step(57)
    const speed=c.v
    step(1)
    assert.ok(c.v<speed*.8&&c.impact>.4)
    step(15)
    assert.ok(Damage.roll(c).lift>0&&Damage.roll(c).lift<.2)
    step(270)
    assert.ok(!Damage.roll(c)&&c.v===0&&Foot.canExit(c))
  }
  assert.ok(!Damage.roll(wall(180,30,'hardcore',.8)))
  assert.ok(!Damage.roll(wall(180,30,'medium',.18)))
})

test('a broadside roll and its detached parts reconstruct from the multiplayer event and retirement clock',()=>{
  const room=sim.onlineRace({series:'stock',track:'indy',level:'hardcore'})
  sim.start()
  for(const c of sim.cars)c.finished=!c.human
  const [a,b]=sim.cars.slice(-2)
  Object.assign(a,{s:300,t:0,v:82,yaw:0})
  Object.assign(b,{s:303.5,t:0,v:0,yaw:Math.PI/2})
  a.d.random=b.d.random=()=>.18
  sim.collide()
  assert.equal(b.breaks[0].zone,'side')
  assert.ok(b.breaks[0].roll&&!a.breaks[0].roll)
  for(let i=0;i<54;i++)room.step(dt,[{},{}])
  const remote=JSON.parse(JSON.stringify(room.snapshot())).cars[b.id]
  assert.ok(Math.abs(Damage.roll(remote).lift-Damage.roll(b).lift)<.002)
  assert.equal(remote.d.broken,b.d.broken)
  assert.deepEqual(remote.breaks,b.breaks)
  const pieces=car=>sim.Wreckage.sample(car,car.breaks[0],.6)
  assert.deepEqual(pieces({...b,...remote}),pieces(b))
})

test('airborne stock wreck clears a car before a fresh landing contact with the same driver',()=>{
  const c=grid('hardcore',true),other=sim.cars.at(-2)
  Object.assign(c,{s:300,t:0,v:55,yaw:0})
  Object.assign(other,{s:305.1,t:0,v:55,yaw:0})
  sim.collide()
  c.d.random=()=>.18
  sim.hit(c,'side',1,1,38,0,0,1)
  c.retired=.625
  assert.ok(Damage.roll(c).lift>1.8)
  Object.assign(other,{s:c.s+3.6,t:0,v:0})
  sim.collide()
  assert.equal(other.d.body,0)
  assert.equal(other.s,c.s+3.6)
  c.retired=1.25
  sim.collide()
  assert.ok(other.d.broken&8)
  assert.equal(other.breaks[0].zone,'rear')
})
