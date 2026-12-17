'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=n=>readFileSync(join(__dirname,'../public',n),'utf8')
const scripts=Array.from(read('index.html').matchAll(/<script src="([^"?]+)\?v=\d+"><\/script>/g),m=>m[1])
const code=scripts.slice(0,scripts.indexOf('race.js')+1).map(read).join('\n;\n')
const sim=new Function('module','globalThis',code+`
  return {onlineRace,Bike,ChaosDrive,Foot,Temper,Recovery,contactHull,hit,canBox,
    green(){count=-10;clock=10},get cars(){return cars},get length(){return L}}
`)(undefined,globalThis)
const {Bike,ChaosDrive,Temper,Foot}=sim,dt=1/90
const idle={turn:0,throttle:0}
function fixture(noAI=true){
  const race=sim.onlineRace({series:'chaos',track:'indy',players:2,drivers:[4,4],level:'medium',laps:3,gridSize:12,noAI})
  sim.green()
  const cars=sim.cars,a=cars.at(-1),b=cars.at(-2)
  Object.assign(a,{s:210,t:0,v:20})
  Object.assign(b,{s:250,t:0,v:20})
  return {race,cars,a,b}
}
function ride(c,n,turn,boost,throttle=1){
  let controls
  for(let i=0;i<n;i++)controls=ChaosDrive.step(c,dt,turn,throttle,1,1,boost)
  return controls
}
test('a motorcycle is narrow and wheelies for extra speed at the expense of steering',()=>{
  const {race,a,b}=fixture()
  assert.equal(a.kind,'bike')
  assert.equal(sim.contactHull(a).width,.44)
  assert.ok(!sim.canBox(a))
  const lifted=ride(a,90,0,true),level=ride(b,90,0,false)
  assert.ok(a.v>b.v+4&&a.energy<.7&&a.boosting&&lifted.grip<level.grip)
  assert.ok(race.snapshot().cars[a.id].boosting)
  ride(a,190,0,true)
  assert.ok(a.winded&&!a.boosting)
  ride(a,180,-1,false,-1)
  assert.ok(!a.winded&&a.drift<-.6&&a.energy>.4)
})
test('a kick transfers a single sideways impulse, obeying side, reach and cooldown across a seam',()=>{
  for(const side of [-1,1]){
    const {cars,a,b,race}=fixture()
    b.s=a.s+sim.length;b.t=1.45*side
    ride(a,14,-side,true)
    Bike.after(cars,dt)
    assert.equal(b.u,0)
    ride(a,50,side,true)
    assert.ok(!a.bash&&a.cooldown>0)
    ride(a,75,side,true)
    const p=race.snapshot().cars[a.id]
    assert.ok(p.bash*side>0&&p.drift*side>0)
    Bike.after(cars,dt)
    const impulse=b.u
    assert.ok(impulse*side>6&&b.energy<1)
    Bike.after(cars,dt)
    assert.equal(b.u,impulse)
  }
})
test('server inputs can knock a wheelie rider off, leaving a revivable driver beside a parked bike',()=>{
  const {cars,a,b,race}=fixture()
  Object.assign(b,{s:a.s,t:1.65})
  for(let i=0;i<16;i++)race.step(dt,[{turn:1,throttle:1,boost:true},{turn:0,throttle:1,boost:true}])
  assert.ok(b.walk?.hit&&b.walk.motion&&b.engineOff&&!b.v&&!a.walk)
  assert.equal(b.d.out,'Driver hit')
  assert.ok(!race.ended()&&race.snapshot().cars[b.id].walk.hit)
  a.v=a.u=a.yaw=0;a.s=b.s+15
  assert.ok(Foot.startOnFoot(a,cars))
  for(let i=0;i<155;i++)race.step(dt,[idle,idle])
  Object.assign(a.walk,{s:b.walk.s+.5,t:b.walk.t})
  a.rescue??={}
  assert.ok(sim.Recovery.assist(a,b))
  for(let i=0;i<145;i++)race.step(dt,[idle,idle])
  assert.ok(!b.walk.hit&&b.walk.shield&&!b.d.out)
})
test('a serious impact can throw a rider but cannot repair a wreck',()=>{
  const {a,cars}=fixture()
  Bike.impact(a,8)
  Bike.after(cars,dt)
  assert.ok(!a.walk)
  sim.hit(a,'front',1,1,45)
  a.d.out='Axle failure'
  Bike.after(cars,dt)
  assert.ok(a.walk.hit&&a.walk.motion)
  assert.equal(a.d.out,'Axle failure')
})
test('an AI rider can attack and remount an intact bike after an impact',()=>{
  const {cars,b}=fixture(false)
  const rider=cars.find(c=>c.kind==='bike'&&!c.human)
  Object.assign(rider,{s:b.s,t:-1.6,v:24})
  ride(rider,1,0,false)
  assert.ok(rider.bash>0)
  Bike.impact(rider,28)
  Bike.after(cars,dt)
  assert.ok(rider.walk.hit&&!rider.walk.post)
  b.s+=20
  for(let i=0;i<850;i++)Temper.step(cars,dt)
  assert.ok(!rider.walk&&!rider.d.out&&!rider.engineOff)
})

test('a side kick can damage the responding medic vehicle once per swing',()=>{
  const {cars,a,b}=fixture()
  Bike.impact(b,23)
  Bike.after(cars,dt)
  sim.Recovery.dispatch(b,cars)
  const truck=b.recovery.truck
  Object.assign(truck,{s:a.s,t:2.25})
  ride(a,14,1,true)
  Bike.after(cars,dt)
  assert.ok(truck.damage>0)
  const damage=truck.damage
  Bike.after(cars,dt)
  assert.equal(truck.damage,damage)
})
