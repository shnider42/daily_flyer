'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')

const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','midway','kart','rescue','race']
  .map(n=>readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,onlineRace,simulate,Rescue,Foot,TrackCrew,get cars(){return cars},get L(){return L}}
`)()
const {Rescue,Foot,TrackCrew}=sim
const dt=1/90
function act(c,action,axes={}){
  Foot.step(c,dt,{action,actionSeq:c.actionSeq+1,...axes},sim.cars)
  Rescue.step(sim.cars,dt)
}
function run(c,n,axes={}){
  for(let i=0;i<n;i++){
    Foot.step(c,dt,axes,sim.cars)
    Rescue.step(sim.cars,dt)
  }
}
function solo(track='indy',series='formula'){
  sim.reset('medium',()=>.9,{track,series,gridSize:6,footStart:true})
  return sim.cars.at(-1)
}
function wreck(c,w,fire=true){
  c.walk=null
  Object.assign(w,{s:600,t:2.5})
  Object.assign(c,{s:w.s,t:0,v:0,u:0,retired:2})
  Object.assign(c.d,{out:fire?'Engine fire':'Chassis failure',fire,broken:fire?0:1})
}
const drills=['spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma']
for(const series of ['formula','stock']){
  test(series+' solo drill stages an existing AI safely and scores the fire and evacuation once',()=>{
    for(const track of drills){
      const c=solo(track,series)
      const before=sim.cars.length
      Rescue.drill(c,sim.cars)
      Rescue.drill(c,sim.cars)
      const burning=sim.cars.filter(b=>b.d.fire)
      assert.equal(burning.length,1,track)
      assert.equal(sim.cars.length,before)
      const b=burning[0],pos=b.s
      assert.ok(!b.human&&Rescue.eligible(b))
      assert.ok(TrackCrew.distance(c.walk,b)<=7,track)
      assert.ok(sim.cars.every(a=>a===b||TrackCrew.distance(a,b)>=6))
      act(c,'spray')
      assert.ok(c.rescue.spray>0&&b.d.fire)
      run(c,90)
      assert.equal(b.d.fire,false)
      assert.equal(b.d.out,'Engine fire')
      assert.equal(c.crew.points,3)
      run(c,36,{walkY:-1})
      assert.match(Rescue.prompt(c,sim.cars).rescue,/Pull/)
      act(c,'rescue')
      assert.equal(c.rescue.drag,b.id)
      const start=Rescue.snapshot(b)
      assert.equal(start.by,c.id)
      const side=Foot.refuge(c.walk.s,1)?1:-1
      run(c,55,{walkX:side})
      assert.ok((b.rescue.body.t-start.body.t)*side>0)
      run(c,1200,{walkX:side})
      run(c,180,{walkY:1})
      assert.equal(c.rescue.drag,null,track)
      assert.ok(b.rescue.safe&&b.rescue.by==null,track)
      assert.ok(side*b.rescue.body.t>Foot.wall(b.rescue.body.s,side))
      assert.equal(Rescue.eligible(b),false)
      assert.equal(c.crew.points,9)
      assert.equal(b.s,pos)
      assert.equal(b.d.out,'Engine fire')
    }
  })
}

test('bursts consume charge only once per tap, require time on target, and refill at a post',()=>{
  const c=solo(),w=c.walk,b=sim.cars[0]
  wreck(b,w)
  b.s+=sim.L
  act(c,'spray')
  assert.equal(c.rescue.range,2.5)
  run(c,28)
  b.s+=20
  run(c,70,{action:'spray',actionSeq:c.actionSeq})
  assert.ok(!c.rescue.spray&&b.d.fire&&c.crew.points===0)
  for(let i=0;i<2;i++){act(c,'spray');run(c,90)}
  assert.ok(c.rescue.charge<.001)
  act(c,'spray')
  assert.equal(c.rescue.spray,0)
  assert.match(w.notice,/Refill/)
  Object.assign(w,{s:w.post.s,t:w.post.t})
  run(c,132)
  assert.equal(c.rescue.charge,1)
  assert.match(w.notice,/full/)
})

test('the server keeps the human driver in control and rejects repeated or competing grabs',()=>{
  const race=sim.onlineRace({track:'indy',series:'formula',gridSize:6,players:3,level:'medium',footStart:true,noAI:true})
  const [b,c,rival]=sim.cars
  const input=sim.cars.map(()=>({turn:0,throttle:0}))
  wreck(b,c.walk,false)
  rival.walk.s=c.walk.s;rival.walk.t=c.walk.t-.8
  for(const helper of [c,rival])Object.assign(input[helper.slot],{action:'rescue',actionSeq:1})
  race.step(dt,input)
  const grid=race.snapshot().cars
  assert.equal(grid[b.id].rescue.by,c.id)
  assert.equal(grid[c.id].rescue.drag,b.id)
  assert.equal(grid[rival.id].rescue.drag,null)
  assert.ok(grid[b.id].walk)
  input[c.slot].walkX=1
  for(let i=0;i<28;i++)race.step(dt,input)
  assert.ok(c.rescue.drag===b.id&&b.walk.t>grid[b.id].walk.t)
  assert.ok(c.walk.speed>2&&c.walk.speed<4)
  input[b.slot].walkY=-1
  race.step(dt,input)
  assert.equal(b.rescue.by,null)
  assert.equal(c.rescue.drag,null)
  assert.ok(b.walk&&!b.walk.hit)
  assert.equal(c.crew.points,0)
  assert.equal(Rescue.eligible(b),false)
  assert.equal(b.d.out,'Chassis failure')
})

test('a human can be pulled out of a burning car, moved and vaulted to safety without erasing retirement',()=>{
  const race=sim.onlineRace({track:'indy',series:'formula',gridSize:6,players:2,level:'medium',footStart:true,noAI:true})
  const [b,c]=sim.cars
  wreck(b,c.walk)
  const input=[{action:'rescue',actionSeq:1,walkX:1,walkY:-.4},{turn:0,throttle:0}]
  for(let i=0;i<460;i++)race.step(dt,input)
  assert.equal(b.d.fire,true)
  assert.equal(b.d.out,'Engine fire')
  assert.ok(b.walk.safe&&!b.walk.hit&&!b.walk.jump)
  assert.equal(b.rescue.safe,true)
  assert.equal(c.crew.points,6)
  const pos=b.walk.s
  input[b.slot].walkY=1
  race.step(dt,input)
  assert.ok(b.walk.s>pos)
})

test('disconnect releases the tether and prevents extracting an empty or moving wreck',()=>{
  const race=sim.onlineRace({track:'indy',series:'formula',gridSize:6,players:2,level:'medium',footStart:true,noAI:true})
  const [b,c]=sim.cars
  Rescue.drill(c,sim.cars)
  assert.ok(sim.cars.every(v=>!v.d.fire))
  b.d.fire=true;b.d.out='Engine fire'
  assert.equal(Rescue.eligible(b),false)
  wreck(b,c.walk)
  b.v=42
  assert.equal(Rescue.eligible(b),false)
  b.v=0
  const command=[{action:'rescue',actionSeq:1},{turn:0,throttle:0}]
  race.step(dt,command)
  assert.equal(c.rescue.drag,b.id)
  command[b.slot].disconnected=true
  race.step(dt,command)
  assert.equal(c.rescue.drag,null)
  assert.equal(c.crew.points,0)
  assert.equal(Rescue.eligible(b),false)
})

test('a helper can drop a driver, come back to their location, and earn one rail transfer',()=>{
  const c=solo(),b=sim.cars[0]
  wreck(b,c.walk)
  act(c,'spray')
  run(c,51)
  assert.ok(c.rescue.spray>0&&!b.d.fire)
  act(c,'rescue')
  assert.equal(c.rescue.spray,0)
  run(c,72,{walkY:1})
  act(c,'rescue')
  const before={...b.rescue.body}
  assert.equal(c.rescue.drag,null)
  assert.equal(b.rescue.by,null)
  run(c,20,{walkY:1})
  act(c,'rescue')
  assert.equal(c.rescue.drag,null)
  assert.deepEqual(b.rescue.body,before)
  run(c,20,{walkY:-1})
  act(c,'rescue')
  assert.equal(c.rescue.drag,b.id)
  for(let i=0;i<550&&!b.rescue.safe;i++)run(c,1,{walkX:1})
  run(c,28)
  assert.ok(Rescue.snapshot(b).body.z>1.4)
  run(c,32)
  assert.equal(b.rescue.body.z,0)
  act(c,'rescue')
  assert.equal(c.rescue.drag,null)
  assert.equal(c.crew.points,9)
})

test('a grounded Comet or kart can be evacuated, leaving the original car parked and intact',()=>{
  for(const action of ['kart','comet']){
    sim.onlineRace({track:'indy',series:'formula',players:2,level:'medium',footStart:true,noAI:true})
    const [b,c]=sim.cars,parked=b.s
    Object.assign(b.walk,{s:600,t:0})
    Object.assign(c.walk,{s:600,t:2.5})
    act(b,action)
    assert.ok(b.walk.kart&&b.kart.occupied)
    Object.assign(b.kart.d,{out:'Engine fire',fire:true})
    b.kart.z=2
    assert.equal(Rescue.eligible(b),false)
    b.kart.z=0
    assert.equal(Rescue.eligible(b),true)
    act(c,'rescue')
    assert.equal(c.rescue.drag,b.id)
    assert.ok(!b.walk.kart&&!b.kart.occupied)
    run(c,450,{walkX:1})
    assert.equal(c.crew.points,6)
    assert.equal(b.kart.d.out,'Engine fire')
    assert.equal(b.s,parked)
    assert.ok(!b.d.out)
  }
})
