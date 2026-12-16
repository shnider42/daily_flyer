'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','midway','kart','race']
  .map(f=>readFileSync(require.resolve('../public/'+f+'.js'),'utf8')).join('\n;\n')
function stage(online=false,series='formula'){
  const sim=new Function('module',source+`
    return {Midway,Foot,reset,simulate,onlineRace,get cars(){return cars},get L(){return L}}
  `)()
  sim.reset('medium',()=>.83,{track:'indy',online,series,gridSize:6,footStart:true})
  const cars=sim.cars,owner=cars.at(-1),guest=online?cars.at(-2):null
  const tick=(n=1)=>{for(let i=0;i<n;i++)sim.Midway.step(cars,1/90)}
  return {sim,owner,guest,cars,tick,...sim.Midway}
}
test('the launch is a single action and the road resets the rally',()=>{
  const {owner,cars,prompt,toss,tick,snapshot}=stage()
  const s=owner.s
  assert.equal(snapshot(owner),null)
  toss(owner,cars)
  const ball=owner.midway.ball
  assert.equal(prompt(owner,cars).ready,false)
  tick(19)
  toss(owner,cars)
  assert.equal(owner.midway.ball,ball)
  assert.ok(ball.z>2)
  tick(160)
  assert.ok(ball.bounced)
  assert.equal(ball.hits,0)
  assert.equal(owner.crew.points,0)
  assert.equal(owner.s,s)
  tick(500)
  assert.equal(snapshot(owner),null)
})
test('run under a solo serve to head the ball, chase three and get a parade',()=>{
  const {owner,cars,toss,tick,snapshot}=stage()
  const w=owner.walk
  w.yaw=0
  toss(owner,cars)
  const b=owner.midway.ball
  for(let i=1;i<=3;i++){
    tick(83)
    w.s=b.s+b.v*(1.32-b.age);w.t=b.t
    for(let j=0;j<49&&b.hits<i;j++)tick()
    assert.equal(b.hits,i)
    assert.equal(b.head,owner.id)
  }
  assert.equal(owner.crew.points,3)
  assert.equal(snapshot(owner).ducks.length,3)
  const before=snapshot(owner).ducks[0].s
  w.s+=6
  tick(90)
  assert.ok(snapshot(owner).ducks[0].s>before)
  tick(1100)
  assert.equal(snapshot(owner),null)
})
for(const series of ['formula','stock'])test(series+' passes can cross the lap seam and return without duplicate points',()=>{
  const {sim,owner,guest,cars,toss,tick,prompt,snapshot}=stage(true,series)
  Object.assign(owner.walk,{s:2,t:2})
  Object.assign(guest.walk,{s:sim.L-6,t:-2})
  toss(owner,cars)
  const b=owner.midway.ball
  assert.equal(b.target,guest.id)
  tick(125)
  assert.equal(prompt(guest,cars).label,'Pass')
  toss(guest,cars)
  assert.equal(b.target,owner.id)
  assert.equal(guest.crew.points,2)
  assert.equal(b.hits,1)
  tick(140)
  assert.equal(owner.crew.points,2)
  assert.equal(prompt(owner,cars).label,'Pass back')
  toss(owner,cars)
  assert.equal(owner.crew.points,2)
  assert.equal(b.target,guest.id)
  const snap=snapshot(owner)
  tick(10)
  assert.notEqual(b.s,snap.ball.s)
  assert.equal(snap.ball.age,0)
  tick(136)
  assert.equal(guest.crew.points,4)
  assert.equal(guest.midway.ducks.length,3)
  assert.equal(b.hits,3)
  assert.ok(cars.every(v=>v.completed===0))
})
test('a ball can skim a moving kart or hit a race car without damaging either',()=>{
  for(const kart of [false,true]){
    const {owner,cars,toss,tick}=stage()
    toss(owner,cars)
    const b=owner.midway.ball
    const vehicle={...cars[0],isKart:kart,s:b.s,t:b.t,v:30,u:0}
    if(kart)owner.kart=vehicle
    else cars[0]=vehicle
    const before=JSON.stringify(vehicle)
    Object.assign(b,{z:.9,v:1,u:0,rise:-1,age:2})
    tick()
    assert.ok(b.lock>0&&b.rise>4&&b.pop===2)
    assert.equal(JSON.stringify(vehicle),before)
    tick(10)
    assert.equal(b.pop,2)
  }
})
test('hands stay free for driving, work and photos, and ducks never drive along',()=>{
  const {owner,cars,toss,tick,snapshot}=stage()
  const w=owner.walk
  for(const [key,v] of Object.entries({kart:true,ride:0,hit:true,scoot:true,kit:true,jump:.5,camera:true})){
    const old=w[key]
    w[key]=v
    toss(owner,cars)
    assert.equal(snapshot(owner),null)
    w[key]=old
  }
  owner.crew.hits++
  tick(20)
  assert.equal(snapshot(owner).ducks.length,3)
  w.kart=true
  tick()
  assert.equal(snapshot(owner),null)
  w.kart=false
  tick()
  assert.equal(snapshot(owner),null)
})
test('two stationary players cannot keep an automatic rally going forever',()=>{
  const {owner,guest,cars,toss,tick}=stage(true)
  Object.assign(owner.walk,{s:100,t:0,yaw:0})
  Object.assign(guest.walk,{s:103,t:0,yaw:Math.PI})
  toss(owner,cars)
  tick(1000)
  assert.equal(owner.crew.points,0)
  assert.equal(guest.crew.points,2)
})
test('authoritative room inputs send one ball, reject client scores and clear on disconnect',()=>{
  const {sim}=stage()
  const room=sim.onlineRace({level:'medium',track:'indy',series:'formula',gridSize:6,footStart:true})
  const idle={turn:0,throttle:0}
  const serve={...idle,action:'fun',actionSeq:1,midway:{ball:{hits:600}},crew:{points:500}}
  room.step(1/90,[serve,idle])
  const start=room.snapshot().cars.at(-1)
  assert.equal(start.midway.ball.pop,1)
  assert.equal(start.midway.ball.hits,0)
  assert.equal(start.crew.points,0)
  for(let i=0;i<145;i++)room.step(1/90,[serve,idle])
  const next=room.snapshot().cars
  assert.equal(next.at(-1).midway.ball.hits,1)
  assert.equal(next.at(-2).crew.points,2)
  assert.equal(next.at(-1).midway.ball.last,next.at(-2).id)
  assert.equal(start.midway.ball.hits,0)
  room.step(1/90,[{...idle,disconnected:true},idle])
  assert.equal(room.snapshot().cars.at(-1).midway,null)
})
test('round-trip render uses finite coordinates, balanced context and deck culling',()=>{
  const {owner,cars,toss,tick,snapshot}=stage()
  owner.crew.hits++
  toss(owner,cars)
  tick(77)
  const paint=[]
  let depth=0
  const check=(...values)=>assert.ok(values.every(Number.isFinite))
  const g={save(){depth++},restore(){assert.ok(depth>0);depth--},setTransform:check,scale:check,
    rotate:check,translate:check,ellipse:check,moveTo:check,quadraticCurveTo:check,arc:check,
    beginPath(){},fill(){},stroke(){},set fillStyle(value){paint.push(value)}}
  const js=readFileSync(require.resolve('../public/midway.js'),'utf8')
  const deck={otherDeck:()=>false}
  const render=new Function('ground','point','W','H','D','CircuitArt',js+';return Midway.draw')(
    ()=>({k:20,x:100,y:200}),()=>({}),428,926,2,deck)
  const peer={midway:JSON.parse(JSON.stringify(snapshot(owner))),color:owner.color}
  const cam={sr:.5,cr:.87,x:214,y:475,f:2200}
  render(g,[peer],peer,.4,cam)
  assert.equal(depth,0)
  assert.ok(paint.includes('#ff4053')&&paint.includes('#ffe13f'))
  paint.length=0
  deck.otherDeck=()=>true
  render(g,[peer],peer,.5,cam)
  assert.equal(paint.length,0)
})
test('the lead duck fetches a real bullseye helmet at walking speed and uses the normal pickup',()=>{
  const {sim,owner}=stage()
  Object.assign(owner.walk,{s:owner.walk.post.s-10,t:owner.walk.post.t,yaw:0})
  const run=command=>sim.simulate(1/90,0,0,null,command)
  run({action:'throw',actionSeq:1})
  assert.equal(owner.helmetThrown,true)
  let fetched=0
  for(let i=0;i<800&&owner.helmet;i++){
    const h=owner.helmet,s=h.s
    const settled=!h.rise&&!h.z&&Math.hypot(h.v,h.u)<.35
    run({})
    if(settled){
      assert.ok(Math.abs(h.s-s)<=.065)
      if(h.s<s-.04)fetched++
    }
  }
  assert.equal(owner.crew.hits,1)
  assert.equal(owner.crew.points,5)
  assert.ok(fetched>40)
  assert.equal(owner.helmet,null)
  assert.equal(owner.helmetThrown,false)
  assert.equal(owner.walk.thrown,false)
  assert.match(owner.walk.notice,/Helmet back/)
})
test('a duck does not move a helmet past a car or across the rail, in the air or under impact',()=>{
  const {owner,cars,tick}=stage()
  owner.crew.hits++
  owner.walk.thrown=owner.helmetThrown=true
  const w=owner.walk
  const h=owner.helmet={s:w.s+7,t:w.t,safe:false,v:0,u:0,spin:0,rise:0,z:0,angle:0,lock:0}
  const at=h.s
  for(const [field,v] of Object.entries({z:1,rise:3,lock:.6,safe:true,v:4,s:w.s+15})){
    const old=h[field];h[field]=v
    tick(70)
    assert.equal(h.s,field==='s'?v:at)
    h[field]=old
  }
  Object.assign(cars[0],{s:w.s+3,t:w.t,v:0,yaw:0})
  tick(300)
  assert.equal(h.s,at)
  cars[0].finished=true
  tick(165)
  assert.ok(owner.helmet&&h.s<at)
  h.lock=.3;h.rise=3
  const stop=h.s
  tick(80)
  assert.equal(h.s,stop)
  assert.equal(owner.helmet,h)
})
