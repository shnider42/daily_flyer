'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','ragdoll','scatter-gear','foot','kart','rescue','temper','rockets','race']
  .map(n=>readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,onlineRace,collide,Temper,Foot,Rescue,TrackCrew,get cars(){return cars},get L(){return L}}
`)()
const {Temper,Foot,TrackCrew}=sim,dt=1/90
function scene(series='stock',track='indy'){
  sim.reset('medium',()=>.8,{track,series,gridSize:6,footStart:true})
  const cars=sim.cars,c=cars[0],rival=cars.at(-1)
  c.style={attack:.5,care:.5}
  c.d.random=()=>0
  Object.assign(c,{s:600,t:0,v:0,u:0,yaw:0,retired:3})
  Object.assign(rival.walk,{s:605,t:2.2})
  return {c,cars,rival}
}
function retire(c,rival){
  Temper.provoke(c,rival)
  c.d.out='Chassis failure'
  Temper.step(sim.cars,dt)
}
function run(n,check=()=>{}){
  for(let i=0;i<n;i++){
    Temper.step(sim.cars,dt)
    check()
  }
}

test('only a recent hard contact can start a dispute and each retired seat decides once',()=>{
  const {c,cars}=scene(),b=cars[1]
  let draws=0
  c.d.random=()=>{draws++;return .99}
  Temper.contact(c,b,5)
  assert.equal(c.temper,undefined)
  Temper.contact(c,b,31)
  run(280)
  assert.equal(c.temper,undefined)
  Temper.contact(c,b,21)
  run(70)
  assert.equal(draws,0)
  c.d.out='FL wheel lost'
  c.v=7
  run(30)
  assert.equal(draws,0)
  c.v=0
  run(400)
  assert.equal(draws,1)
  assert.ok(!c.walk&&!c.temper)
  Temper.contact(c,b,80)
  run(10)
  assert.equal(draws,1)
})

test('comparable incidents rarely provoke a walkout, with Stock more likely to pursue than Formula',()=>{
  function rates(series){
    const {c,cars}=scene(series),b=cars[1]
    let exits=0,chases=0
    for(let i=0;i<1000;i++){
      c.d.random=()=>(i+.5)/1000
      c.d.out=''
      c.walk=c.temper=null
      Temper.contact(c,b,36)
      c.d.out='FL wheel lost'
      Temper.step(cars,dt)
      if(c.walk)exits++
      if(c.temper?.willing)chases++
    }
    return {exits,chases}
  }
  const stock=rates('stock'),formula=rates('formula')
  assert.ok(formula.exits>0&&formula.exits<75)
  assert.ok(stock.exits>3*formula.exits&&stock.exits<240)
  assert.ok(stock.chases>4*formula.chases&&formula.chases>0)
})

test('a rival can be pursued across the lap seam, shoved twice, then left alone behind the rail',()=>{
  for(const series of ['formula','stock']){
    const {c,cars,rival}=scene(series)
    const w=rival.walk
    w.s+=sim.L
    const start=w.s
    retire(c,rival)
    assert.ok(c.walk&&!c.walk.post&&!sim.Rescue.eligible(c))
    assert.equal(Temper.snapshot(c).phase,'argue')
    let peak=0
    run(1600,()=>{
      peak=Math.max(peak,Temper.snapshot(c).swing)
      assert.ok(!Foot.contact(c.walk.s,c.walk.t,cars)||c.walk.safe)
    })
    assert.ok(peak>.98)
    assert.equal(c.temper.swings,2)
    assert.ok(w.s>start+1&&w.s<start+2)
    assert.match(w.notice,/shoved/)
    assert.ok(!w.hit&&c.walk.safe&&!c.walk.jump)
    assert.equal(c.s,600)
    assert.equal(c.completed,0)
    assert.equal(c.d.out,'Chassis failure')
    assert.equal(Temper.snapshot(c).target,rival.id)
  }
})

test('the angry driver goes around their own wreck and never switches to a closer bystander',()=>{
  const {c,cars,rival}=scene()
  const bystander=cars[1]
  bystander.walk={s:600,t:3.1}
  Object.assign(rival.walk,{s:600,t:-2.2})
  retire(c,rival)
  run(900)
  assert.equal(c.temper.swings,2)
  assert.equal(bystander.walk.t,3.1)
  assert.ok(!bystander.stagger)
  assert.ok(TrackCrew.distance(rival.walk,{s:600,t:-2.2})>1.25)
})

test('fires, overturned cars, extractions and active rescue work take priority',()=>{
  for(const modify of [c=>c.d.fire=true,c=>c.breaks=[{roll:.5}],c=>c.rescue={body:{s:602,t:3}}]){
    const {c,rival}=scene()
    modify(c)
    retire(c,rival)
    assert.ok(!c.walk&&!c.temper)
  }
  for(const modify of [b=>b.walk.shield=1,b=>b.walk.hit=true,b=>b.walk.safe=true,
    b=>b.rescue={reviving:0},b=>b.rescue={drag:0},b=>b.rescue={spray:.3}]){
    const {c,rival}=scene()
    modify(rival)
    retire(c,rival)
    run(1400)
    assert.equal(c.temper.swings,0)
    assert.equal(rival.walk.s,605)
    assert.ok(c.walk.safe)
  }
})

test('multiple wrecks admit only two active disputes and AI walkers still obey impact physics',()=>{
  const {c,cars,rival}=scene()
  for(const [i,b] of cars.slice(0,4).entries()){
    Object.assign(b,{s:600+20*i,t:0,v:0,u:0,yaw:0,retired:3})
    b.d.random=()=>0
    retire(b,rival)
  }
  assert.equal(cars.filter(b=>!b.human&&b.walk).length,2)
  const moving=cars[5]
  Object.assign(moving,{s:c.walk.s,t:c.walk.t,v:50})
  run(1)
  assert.ok(c.walk.hit)
  moving.s+=50
  run(180)
  assert.equal(c.walk.fall,1.4)
  assert.equal(c.temper.swings,0)
  assert.equal(c.d.out,'Chassis failure')
})

test('two AI rivals can square up, trade shoves and retire behind the barrier on both types of course',()=>{
  for(const [series,track] of [['stock','talladega'],['formula','monaco']]){
    const {c,cars}=scene(series,track),b=cars[1]
    Object.assign(b,{s:609,t:0,v:0,u:0,yaw:0,retired:3})
    b.d.random=()=>0
    Temper.contact(c,b,39)
    c.d.out=b.d.out='FL wheel lost'
    run(1440)
    for(const [actor,other] of [[c,b],[b,c]]){
      assert.ok(actor.walk.safe)
      assert.equal(actor.temper.target,other.id)
      assert.equal(actor.temper.swings,2)
      assert.equal(actor.d.out,'FL wheel lost')
    }
  }
})

test('a real room impact sends the AI pose, not its future decisions, to both clients',()=>{
  for(const series of ['formula','stock']){
    const race=sim.onlineRace({series,track:'indy',level:'hardcore',gridSize:6,players:2,footStart:true})
    const cars=sim.cars,c=cars[0],rival=cars.at(-1)
    for(const car of cars)if(car!==c&&!car.human)car.finished=true
    Object.assign(c,{s:600,t:0,v:39,u:0,yaw:0})
    Object.assign(rival,{walk:null,s:604.8,t:0,v:0,u:0,yaw:0})
    c.d.random=rival.d.random=()=>.99
    sim.collide()
    assert.ok(c.d.out&&!c.walk)
    const retirement=c.d.out
    assert.equal(race.snapshot().cars[c.id].temper,null)
    c.d.random=()=>0
    const input=[{turn:0,throttle:0},{turn:0,throttle:0}]
    for(let i=0;i<255;i++)race.step(dt,input)
    const packet=race.snapshot().cars[c.id]
    assert.ok(packet.walk&&!packet.walk.post)
    assert.deepEqual(packet.temper,{phase:'argue',target:rival.id,swing:0})
    assert.equal(packet.d.out,retirement)
    assert.equal(packet.completed,0)
    assert.ok(!race.ended())
  }
})

test('a stopped, provoked rival in Basic can walk out and drive away again without gaining a lap',()=>{
  for(const series of ['formula','stock']){
    const race=sim.onlineRace({series,track:'indy',level:'basic',gridSize:6,players:2,footStart:true})
    const cars=sim.cars,c=cars[0],rival=cars.at(-1)
    for(const car of cars)if(car!==c&&!car.human)car.finished=true
    Object.assign(c,{s:600,t:0,v:12,u:0,yaw:0})
    c.d.random=()=>0
    Object.assign(rival.walk,{s:612,t:0,yaw:Math.PI})
    const input=[{turn:0,throttle:0,action:'rocket',actionSeq:1},{turn:0,throttle:0}]
    for(let i=0;i<120;i++)race.step(dt,input)
    assert.ok(c.walk&&c.engineOff&&!c.d.out)
    const parked=c.s
    assert.ok(parked>600&&parked<603)
    for(let i=0;i<300;i++)race.step(dt,input)
    assert.equal(c.s,parked)
    for(let i=0;i<500;i++)race.step(dt,input)
    const after=race.snapshot().cars[c.id]
    assert.ok(!after.walk&&!after.temper&&!after.engineOff&&!after.d.out)
    assert.ok(after.v>5&&after.s>610)
    assert.equal(after.completed,0)
    assert.equal(after.finishTime,0)
    assert.match(rival.walk.notice,/shoved/)
  }
})

test('no voluntary stops in traffic, with a pit order, with a passenger, or for a distant rival',()=>{
  for(const change of [(c,b)=>c.v=38,c=>c.order={box:'soft'},(c,b)=>b.walk.ride=c.id,
    (c,b)=>b.walk.s+=80,c=>c.walkedOut=true]){
    const {c,rival}=scene()
    change(c,rival)
    Temper.provoke(c,rival)
    run(300)
    assert.ok(!c.walk&&!c.engineOff&&!c.temper)
  }
})

test('a second contact can provoke a stopped rival, and a vehicle hit ends the walkout',()=>{
  const {c,cars}=scene(),rival=cars[1],passing=cars[2]
  Object.assign(rival,{s:612,t:3,v:0,u:0})
  c.retired=0
  Temper.contact(c,rival,22)
  run(80)
  assert.ok(!c.walk&&!c.engineOff)
  Temper.contact(c,rival,22)
  run(100)
  assert.ok(c.walk&&c.engineOff)
  Object.assign(passing,{s:c.walk.s,t:c.walk.t,v:40})
  run(1)
  assert.ok(c.walk.hit)
  assert.equal(c.d.out,'Driver hit')
})

test('a human can answer a nearby confrontation using Use once, without shoving bystanders or other players',()=>{
  const {rival,c,cars}=scene()
  retire(c,rival)
  const w=rival.walk
  w.s=c.walk.s+.92;w.t=c.walk.t
  assert.ok(!Temper.challenger(rival,cars),'a gesture alone is not a confrontation')
  c.temper.phase='shove';c.temper.punch=0
  const target=c.temper.target
  c.temper.target=cars[1].id
  assert.ok(!Temper.challenger(rival,cars))
  c.temper.target=target
  w.kit=true
  assert.ok(!Temper.challenger(rival,cars))
  w.kit=false
  assert.equal(Temper.challenger(rival,cars),c)
  const start=c.walk.s
  Foot.step(rival,dt,{action:'use',actionSeq:5},cars)
  assert.ok(w.reply>0)
  assert.equal(c.temper.phase,'cool')
  assert.equal(Temper.reply(rival,cars),false)
  run(14)
  assert.ok(c.walk.s<start-.4)
  run(100)
  assert.ok(!w.reply&&!rival.stagger&&!w.hit)
})
