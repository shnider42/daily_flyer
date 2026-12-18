'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=n=>readFileSync(require.resolve('../public/'+n),'utf8')
const shared=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(shared.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module',source+'\n;'+read('roles-ui.js')+`
  return {reset,Roles,RolesUI,Flags,Foot,TrackCrew,set rules(value){raceRules=value},
    get cars(){return cars},get L(){return L},green(){count=-1;clock=15}}
`)()
const {Roles,RolesUI,Flags,Foot,TrackCrew}=sim
const dt=1/90
function start(series='formula',options={}){
  sim.reset('medium',()=>.63,{track:'indy',series,laps:3,gridSize:12,...options})
  sim.green()
  const cars=sim.cars,c=cars.at(-1)
  Object.assign(c,{s:630,t:5,v:0,u:0,retired:2})
  c.d.out='Chassis failure'
  return {cars,c,act:action=>Roles.act(c,action,cars),step:(n=1)=>{for(let i=0;i<n;i++)Roles.step(cars,dt)}}
}

test('retired marshals warn traffic through the existing yellow and keep their retirement',()=>{
  const {cars,c,act}=start(),b=cars[0]
  c.v=15
  act('marshal')
  assert.ok(!c.walk&&!c.role)
  c.v=0
  act('marshal')
  assert.ok(c.walk.post)
  act('roleUse')
  assert.equal(c.walk.flag,5)
  Object.assign(b,{s:c.walk.s+sim.L-35,v:50})
  assert.equal(Roles.incoming(c.walk,cars).car,b)
  Flags.step(cars,15,sim.L)
  assert.ok(Flags.pace(b,75)<25)
  assert.ok(Flags.local(b,cars,15,sim.L).marshal)
  b.s+=35.1
  TrackCrew.tick(c,dt,cars)
  assert.equal(c.crew.flags,1)
  act('commentator')
  assert.equal(c.walk,null)
  act('marshal')
  assert.ok(c.walk.flagWait>11)
  act('roleUse')
  assert.equal(c.walk.flag,0)
  act('offDuty')
  assert.equal(c.role,null)
  assert.ok(c.walk&&c.d.out&&!c.completed)
})

for(const series of ['formula','stock'])test(series+' pit help is earned at service, once per stop',()=>{
  const {cars,c,act,step}=start(series,{online:true,players:3})
  const b=cars.at(-3),other=cars.at(-2)
  other.d.out='Out'
  act('pitCrew')
  assert.equal(c.role.target,b.id)
  const tires=b.wear.slice()
  act('roleUse')
  assert.ok(c.role.prepared)
  assert.equal(c.role.call.to,b.id)
  assert.equal(b.order,null)
  assert.deepEqual(b.wear,tires)
  Roles.act(other,'pitCrew',cars)
  Roles.act(other,'roleUse',cars)
  assert.ok(!other.role.prepared)
  b.pit={phase:'entry',remaining:0}
  step()
  assert.ok(!b.pit.assisted)
  Object.assign(b.pit,{phase:'service',remaining:2.5})
  step(4)
  assert.equal(b.pit.remaining,b.stock?1:1.7)
  assert.ok(b.pit.assisted&&!c.role.prepared)
  assert.equal(c.role.assists,1)
  assert.equal(c.crew.points,3)
  assert.equal(c.crew.assists,1)
  assert.match(c.role.call.text,/saved/)
  assert.ok(c.d.out&&!c.walk)
})

test('a pitch to a rider without pit access gives a private gap report only',()=>{
  const {cars,c,act}=start('bike',{laps:1})
  const b=cars[0],rival=cars[1]
  b.s=100
  rival.s=87
  act('pitCrew')
  act('roleUse')
  assert.equal(c.role.call.to,b.id)
  assert.match(c.role.call.text,/13 m behind/)
  assert.ok(!c.role.prepared&&!b.pit&&!b.order)
})

test('commentary uses current race data and cameras follow a live rival without replacing the driver',()=>{
  const {cars,c,act,step}=start('chaos')
  const b=cars[0]
  act('commentator')
  assert.equal(RolesUI.focus(c,cars).car,b)
  const modes=new Set()
  for(let i=0;i<3;i++){
    modes.add(RolesUI.focus(c,cars).mode)
    RolesUI.camera(c)
  }
  assert.equal(modes.size,3)
  act('roleNext')
  const next=c.role.target
  assert.notEqual(next,b.id)
  act('rolePrev')
  act('roleUse')
  const snap=Roles.snapshot(c)
  assert.equal(snap.call.to,null)
  assert.equal(snap.call.text,Roles.report(b,cars))
  act('offDuty')
  act('commentator')
  act('roleUse')
  assert.ok(!c.role.call)
  b.finished=true
  step(902)
  assert.equal(c.role.target,next)
  act('roleUse')
  assert.ok(c.role.call)
  step(370)
  assert.ok(!c.role.call&&snap.call.text)
  for(const x of cars)x.finished=true
  c.finished=false
  step()
  assert.equal(RolesUI.focus(c,cars),null)
  assert.equal(c.role.target,-1)
})

test('active drivers, timed runs and competitive DNFs cannot use jobs to affect the race',()=>{
  const {cars,c,act}=start()
  const b=cars[0]
  for(const action of Roles.actions)Roles.act(b,action,cars)
  assert.ok(!b.walk&&!b.role)
  sim.rules='competitive'
  act('marshal')
  act('pitCrew')
  assert.ok(!c.role&&!c.walk)
  act('commentator')
  act('roleUse')
  assert.ok(RolesUI.focus(c,cars)&&!c.walk&&!c.role.call)
  const timed=start('formula',{mode:'trial'})
  timed.act('commentator')
  assert.ok(!timed.c.role)
})

test('a small staggered subset of Chaos AI takes jobs when safe, with no automated commentary',()=>{
  const {cars,c,step}=start('chaos',{gridSize:22,track:'spa'})
  const [a,b,rival]=cars
  for(const driver of [a,b]){
    Object.assign(driver,{s:450+10*driver.id,t:8,v:0,u:0,yaw:0,retired:3})
    driver.d.out='Chassis failure'
  }
  step(70)
  assert.equal(a.role?.kind,'marshal')
  assert.ok(a.walk.safe&&Foot.canJump(a))
  assert.ok(!b.role)
  Object.assign(rival,{s:380,v:50})
  step()
  assert.ok(a.walk.flag>0)
  a.retired=22
  step()
  assert.ok(!a.walk&&!a.role)
  for(const x of cars)if(x!==c)x.d.out='Crash'
  step(20)
  assert.ok(!cars.some(x=>x.role?.kind==='commentator'))
  assert.ok(cars.filter(x=>x.role).length<3)
})

test('AI only joins a pit already requested, and declines a busy shoulder',()=>{
  const {cars,step}=start('stock')
  const [helper,b]=cars
  Object.assign(helper,{s:452,t:8,v:0,u:0,retired:3})
  helper.d.out='Chassis failure'
  b.order={box:'soft'}
  step()
  assert.ok(helper.role?.prepared)
  assert.equal(helper.role.target,b.id)
  b.pit={phase:'service',remaining:5}
  step()
  assert.equal(b.pit.remaining,3.5)
  const {cars:traffic,step:busy}=start()
  Object.assign(traffic[0],{s:450,t:8,v:0,u:0,retired:3})
  traffic[0].d.out='Chassis failure'
  Object.assign(traffic[1],{s:430,v:40})
  busy()
  assert.ok(!traffic[0].walk&&!traffic[0].role)
})

for(const series of ['bike','chariot'])test(series+' ejection permits spectating without reviving or deleting the fallen driver',()=>{
  const {cars,c,act,step}=start(series,{activities:false})
  c.d.out=''
  assert.equal(Foot.startOnFoot(c,cars),'exit')
  const w=c.walk
  Foot.knock(c,cars,{s:w.s-2,t:w.t})
  assert.ok(w.hit&&c.d.out)
  act('commentator')
  step()
  assert.ok(RolesUI.focus(c,cars))
  assert.equal(c.walk,w)
  act('roleNext')
  act('roleUse')
  assert.ok(!c.role.call)
  act('offDuty')
  assert.ok(!c.role&&c.walk===w&&w.hit)
})
