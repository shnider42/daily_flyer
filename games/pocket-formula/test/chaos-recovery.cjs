'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=n=>readFileSync(require.resolve('../public/'+n),'utf8')
const shared=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(shared.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const dt=1/90
function setup(series='chaos',level='medium'){
  const sim=new Function('module',source+';return {onlineRace,Recovery,Combat,Foot,collide,get cars(){return cars}}')()
  const {Recovery,Combat,Foot}=sim
  const room=sim.onlineRace({track:'indy',series,level,players:2,drivers:[0,1],noAI:true,footStart:true})
  const {cars}=sim,[b,a]=cars
  const inputs=cars.map(()=>({turn:0,throttle:0}))
  const tick=(n=1)=>{for(let i=0;i<n;i++)room.step(dt,inputs)}
  Object.assign(a.walk,{s:135,t:1})
  Foot.knock(a,cars,{s:130,t:1})
  tick(140)
  Recovery.dispatch(a,cars)
  const v=a.recovery.truck
  const until=fn=>{for(let i=0;i<2400;i++){if(fn())return;tick()}assert.fail('Crew stalled at '+a.recovery?.truck?.stage)}
  return {a,b,v,sim,room,Recovery,Combat,Foot,inputs,tick,until,cars}
}
test('a destroyed crew is replaced while the patient stays down and can revive normally',()=>{
  const {a,b,v,cars,room,Recovery,Combat,tick,until}=setup('chaos','basic')
  assert.ok(v.isMedic&&Combat.field(cars).includes(v))
  assert.equal(cars.length,2)
  until(()=>v.stage==='aid'&&a.recovery.progress>.25)
  Recovery.hurt(v,1,b)
  tick()
  const r=room.snapshot().cars[a.id].recovery
  assert.ok(r.truck.d.fire&&r.truck.d.blast&&r.queued)
  assert.equal(r.truck.stage,'wreck')
  assert.equal(r.progress,0)
  until(()=>a.recovery?.truck!==v)
  assert.ok(a.walk.hit&&a.recovery.truck.isMedic&&!a.recovery.truck.d.out)
  until(()=>!a.walk.hit)
  assert.equal(a.walk.shield,3)
  until(()=>!a.recovery)
  assert.deepEqual(Recovery.vehicles(cars),[])
})
test('the revived player can shoot the returning medic and destroy the truck',()=>{
  const {a,v,room,inputs,tick,until,Recovery}=setup()
  until(()=>!a.walk.hit)
  assert.equal(v.stage,'return')
  assert.ok(a.walk.shield>0)
  assert.match(a.walk.notice,/until you fire/)
  Object.assign(a.walk,{s:v.medic.s-4,t:v.medic.t,yaw:0})
  Object.assign(inputs[a.slot],{weapon:'machine',fire:true})
  tick()
  assert.ok(v.medic.injury)
  assert.equal(a.walk.shield,0)
  for(let i=0;i<64&&!v.medic.hit;i++){
    a.walk.t=v.medic.t
    tick()
  }
  assert.ok(v.medic.hit)
  const r=room.snapshot().cars[a.id].recovery
  assert.ok(r.truck.medic.hit&&r.truck.medic.bones.every(Number.isFinite))
  assert.ok(!r.queued)
  Recovery.hurt(v,1,a)
  tick()
  assert.equal(v.d.blast,true)
  assert.ok(!a.walk.hit)
  until(()=>!a.recovery)
})
test('a collision with a parked rescue car damages both vehicles, without scoring the truck',()=>{
  const {a,b,v,sim,room,tick,until}=setup('chaos','hardcore')
  until(()=>v.stage==='park')
  b.walk=null
  Object.assign(b,{s:v.s-4.8,t:v.t,v:81,yaw:0,engineOff:false})
  sim.collide()
  assert.ok(b.d.body>0&&v.d.body>0)
  tick()
  assert.ok(a.recovery.queued&&v.d.out)
  assert.equal(room.snapshot().cars.length,2)
})
test('the moving ambulance can strike a runner and another car can hit the medic',()=>{
  const {b,v,tick,until}=setup()
  Object.assign(b.walk,{s:v.s+3,t:v.t})
  tick(5)
  assert.ok(b.walk.hit)
  until(()=>v.stage==='walk'&&v.time>.45)
  b.walk=null
  Object.assign(b,{s:v.medic.s-1,t:v.medic.t,v:15,engineOff:false})
  tick()
  assert.ok(v.medic.hit&&v.stage==='wreck')
})
test('spikes, slicks and mines affect the medical vehicle through ordinary combat',()=>{
  const {a,b,v,tick}=setup()
  const trap=type=>b.combat.traps.push({type,s:v.s,t:v.t,age:1,pop:-1,yaw:0})
  trap('spikes');trap('oil')
  tick()
  assert.ok(v.d.tires.some(t=>t>.9)&&v.slick>1&&v.damage>0)
  tick(20)
  assert.ok(Math.abs(v.t-v.lane)>.05)
  trap('mine')
  tick()
  assert.equal(v.d.blast,true)
  assert.ok(a.recovery.queued)
})
for(const series of ['formula','stock']){
  test(series+' crews avoid a late obstruction and remain protected from combat',()=>{
    const {b,v,Recovery,tick,until}=setup(series)
    assert.ok(!v.isMedic)
    Recovery.hurt(v,1,b)
    assert.ok(!v.d.out&&!v.d.blast)
    const stop=v.stop
    Object.assign(b,{s:stop,t:v.t})
    tick()
    assert.ok(v.stop<stop-4)
    until(()=>v.stage==='park')
    assert.ok(v.s<stop-4)
  })
}
