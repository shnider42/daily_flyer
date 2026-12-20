'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','midway','kart','race']
  .map(n=>readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,simulate,Kart,Foot,TrackCrew,hit,collide,vehicles,contactHull,overlap,footprint,
    get cars(){return cars},get me(){return me},get L(){return L}}
`)()
const {Kart,Foot,TrackCrew}=sim
function start(series='formula',track='indy',online=false,level='medium'){
  sim.reset(level,()=>.91,{track,series,online,laps:1,gridSize:6,footStart:true})
  for(const b of sim.cars)if(!b.human)b.finished=true
  return sim.me
}
function command(c,action){
  Foot.step(c,1/90,{action,actionSeq:c.actionSeq+1},sim.cars)
}
function drive(frames,turn=0,throttle=0){
  for(let i=0;i<frames;i++)sim.simulate(1/90,turn,throttle)
}
function apart(a,b){
  const A=sim.footprint(a),B=sim.footprint(b)
  return sim.overlap(A,B,B.p.x-A.p.x,B.p.y-A.p.y).depth<.01
}
for(const series of ['formula','stock']){
  test(series+' puts all four karts in the collision field on every circuit',()=>{
    for(const track of ['spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma']){
      sim.reset('medium',()=>.91,{track,series,online:true,players:4,drivers:Array(4).fill(null),gridSize:6,footStart:true})
      const grid=sim.cars,drivers=grid.filter(c=>c.human).reverse()
      for(const driver of drivers)command(driver,'kart')
      const field=sim.vehicles()
      assert.equal(field.length,grid.length+4,track)
      for(const driver of drivers){
        const k=driver.kart
        assert.ok(driver.walk.kart&&k.occupied)
        assert.equal(field[k.id],k)
        assert.ok(field.every(b=>b===k||apart(k,b)),track+' slot '+driver.slot)
      }
      assert.equal(grid.length,series==='formula'?6:33)
    }
  })
  test(series+' stages two distinct karts clear of both cars on every circuit',()=>{
    for(const track of ['spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma']){
      const c=start(series,track,true),b=sim.cars.at(-2)
      for(const p of [c,b]){
        command(p,'kart')
        assert.ok(p.walk.kart,track)
        assert.ok(p.kart.occupied&&p.kart.id>=sim.cars.length)
        assert.equal(p.kart.ownerId,p.id)
        assert.ok(apart(p.kart,c)&&apart(p.kart,b))
        assert.ok(!Foot.canEnter(p)&&!Foot.canJump(p))
      }
      assert.notEqual(c.kart.id,b.kart.id)
      assert.ok(apart(c.kart,b.kart))
      assert.equal(sim.vehicles().length,sim.cars.length+2)
    }
  })
  test(series+' kart turns freely, backs up, brakes to leave, and resumes with dents intact',()=>{
    const c=start(series)
    const s=c.s
    command(c,'kart')
    const k=c.kart
    drive(95,0,1)
    drive(18,-.4,1)
    assert.ok(k.yaw<-.03&&k.v>9)
    sim.hit(k,'side',-1,.36,8,0,0,-1)
    assert.ok(k.d.body>0&&k.d.crush[2]>0)
    const dent=k.d.body
    command(c,'kart')
    assert.ok(k.stopping)
    drive(100)
    assert.ok(!k.occupied&&!c.walk.kart)
    assert.equal(Foot.contact(c.walk.s,c.walk.t,sim.cars),null)
    command(c,'kart')
    assert.equal(c.kart,k)
    drive(120,0,-1)
    assert.ok(k.reverse&&k.v<=5&&k.v>1)
    const pos=k.s
    drive(20,0,-1)
    assert.ok(k.s<pos)
    command(c,'kart')
    drive(70)
    assert.ok(!k.occupied)
    c.walk.s+=40
    command(c,'kart')
    assert.equal(c.kart.d.body,dent)
    assert.equal(c.s,s)
    assert.equal(c.d.body,0)
    assert.equal(sim.vehicles().length,sim.cars.length+1)
  })
  test(series+' kart interactions never credit the driver with a real lap or transfer damage',()=>{
    const c=start(series),at=c.s
    command(c,'kart')
    const k=c.kart
    Object.assign(k,{s:sim.L-2,v:18,start:sim.L-2})
    drive(30,0,1)
    assert.ok(k.s>sim.L)
    assert.ok(!c.completed&&!c.finished&&!c.d.out)
    assert.equal(c.s,at)
    for(const a of ['jump','exit','throw','return','flag','fun','photo','ride','scoot','dash'])command(c,a)
    assert.ok(c.walk.kart&&!c.walk.scoot&&!c.helmet&&!c.midway&&!c.walk.hail)
    assert.equal(k.occupied,true)
    drive(500,1,1)
    assert.ok(k.d.body>0||k.d.front>0||k.d.rear>0)
    assert.equal(c.d.body,0)
  })
}
test('two karts separate on impact, a small kart solidly blocks a runner and a damaged hull gets smaller',()=>{
  const a=start('formula','indy',true),b=sim.cars.at(-2)
  for(const p of [a,b])command(p,'kart')
  const x=a.kart,y=b.kart
  Object.assign(x,{s:152,t:0,v:27})
  Object.assign(y,{s:154,t:0,v:2})
  sim.collide()
  assert.ok(x.impact&&y.impact&&x.v<27&&y.v>2)
  assert.ok(apart(x,y))
  assert.equal(Foot.contact(y.s,y.t,sim.cars).c,y)
  const intact=sim.contactHull(x)
  sim.hit(x,'front',1,1,32)
  assert.ok(sim.contactHull(x).length<intact.length)
})
test('a kart can be repaired in place and cannot spawn under another player or behind the rail',()=>{
  const c=start('formula','indy',true),b=sim.cars.at(-2)
  Object.assign(c.walk,{s:120,t:0})
  Object.assign(b.walk,{s:120,t:0})
  command(c,'kart')
  assert.ok(!c.kart)
  c.walk.safe=true
  command(c,'kart')
  assert.ok(!c.kart)
  Object.assign(c.walk,{s:166,safe:false})
  command(c,'kart')
  const k=c.kart
  command(c,'kart')
  k.d.front=.6
  c.walk.kit=true;c.walk.elapsed=0
  assert.equal(TrackCrew.target(c.walk,sim.cars),k)
  command(c,'use')
  drive(170)
  assert.ok(k.d.front<.2)
  assert.ok(!c.walk.kit)
  assert.equal(c.crew.runs,1)
  assert.equal(c.crew.assists,0)
})
test('a parked kart does not disappear when returning to the original car',()=>{
  const c=start()
  command(c,'kart');drive(140,0,1);command(c,'kart');drive(250)
  const k=c.kart
  command(c,'return');drive(210)
  assert.ok(!c.walk)
  assert.equal(Foot.contact(k.s,k.t,sim.cars),'blocked')
  assert.equal(Kart.field(sim.cars).at(-1),k)
  assert.equal(sim.cars.length,6)
})

test('grounded bonus vehicles slide on dirt without taking away their existing controls',()=>{
  for(const action of ['kart','comet']){
    const c=start('formula','forest')
    command(c,action)
    const k=c.kart
    Object.assign(k,{s:1570,t:0,yaw:0,v:22,u:0})
    for(let i=0;i<30;i++)Kart.step(c,1/90,{turn:.97,throttle:.8})
    assert.ok(k.slipAngle>.04&&!k.handbrake)
  }
})
