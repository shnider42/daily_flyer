'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { setup,chaosRoom } = require('./room-fixture.cjs')

for(const series of ['formula','stock','tuner','chaos']){
  test(series+' validates combat and police calls, ignores invented hits and expires stalled controls',{timeout:5000},async t=>{
    const {connect,advance,engine}=await setup(t)
    const host=await connect(),guest=await connect()
    const caps={maxPlayers:4,series,singleClass:true,stock:true,chaos:true,foot:true,karts:true,extras:true,stunts:true,theft:true,combat:true,police:true,helicopter:true,football:true,motors:true,drift:true,tuner:'supra'}
    host.send({type:'create',noAI:true,...caps})
    const {code,combat}=await host.read('room')
    assert.equal(!!combat,series==='chaos')
    guest.send({type:'join',code,...caps})
    await host.read('room')
    await guest.read('room')
    host.send({type:'start'})
    await host.read('state')
    await guest.read('state')
    const input={type:'input',turn:0,throttle:0,...(combat?{vehicleId:1}:{})}
    host.send({...input,seq:1,handbrake:true,slipAngle:2,...(combat?{weapon:'machine',fire:true,police:true}:{}),
      shot:{target:0},traps:[{kind:'mine'}],damage:100,law:{stars:5,units:[{role:'tank'}]}})
    const rejected=combat?[{weapon:'rocket'},{weapon:['machine']},{fire:1},{fire:'yes'},{police:1}]:
      [{weapon:'pistol'},{fire:true},{weapon:'oil',fire:true},{police:true},{action:'helicopter',actionSeq:1}]
    for(const invalid of rejected){
      host.send({...input,...invalid,seq:2})
      assert.match((await host.read('error')).message,/Invalid/)
    }
    if(!combat)for(const action of ['ritmo','football','five','snap','receiver']){
      guest.send({...input,action,actionSeq:1})
      assert.match((await guest.read('error')).message,/Invalid/)
    }
    advance(100)
    const current=engine.inputs[0]
    assert.equal(current.weapon,combat?'machine':undefined)
    assert.equal(!!current.fire,!!combat)
    assert.equal(!!current.police,!!combat)
    assert.equal(current.handbrake,true)
    for(const field of ['shot','damage','traps','law','slipAngle'])assert.equal(current[field],undefined)
    advance(400)
    assert.equal(engine.inputs[0].handbrake,false)
    assert.equal(engine.inputs[0].fire,false)
    assert.equal(engine.inputs[0].police,false)
  })
}

test('both drivers see a motorcycle wheelie, lean and kick alongside a stock car',{timeout:15000},async t=>{
  const {peers:[rider,driver],tick}=await chaosRoom(t,[4,1],{footStart:false})
  for(const p of [rider,driver])p.controls.throttle=1
  await tick(39)
  rider.controls.boost=true
  await tick(2)
  for(const p of [rider,driver]){
    const [car,bike]=p.app.cars
    assert.equal(car.kind,'stock')
    assert.equal(bike.kind,'bike')
    assert.ok(car.v>0&&bike.v>0)
    assert.ok(bike.boosting&&bike.energy<1)
  }
  rider.controls.boost=false
  rider.controls.turn=-.4
  await tick()
  assert.equal(driver.app.cars[1].drift,rider.app.me.drift)
  assert.ok(rider.app.me.drift<0)
  rider.controls.boost=true
  rider.controls.turn=-.7
  await tick()
  assert.equal(driver.app.cars[1].bash,rider.app.me.bash)
  assert.ok(rider.app.me.bash<0&&!rider.app.me.boosting)
})

test('four compact clients agree on all three road hazards and firearm selection',{timeout:20000},async t=>{
  const {peers,tick}=await chaosRoom(t,[1,4,3,0],{footStart:false})
  await tick(63)
  const equipment=['mine','oil','spikes','machine']
  for(const [i,p] of peers.entries())Object.assign(p.controls,{weapon:equipment[i],fire:true})
  await tick()
  const [host,,,gunner]=peers
  function compare(){
    for(const p of peers){
      assert.deepEqual(p.app.cars.map(c=>c.combat),host.app.cars.map(c=>c.combat))
      for(const [i,weapon] of equipment.entries()){
        const state=p.app.cars.at(-1-i).combat
        assert.equal(state.weapon,weapon)
        if(i<3)assert.equal(state.traps.length,1)
        else assert.ok(state.wait>0||state.shot)
      }
    }
  }
  compare()
  await tick(13)
  compare()
  for(const p of peers)p.controls.fire=false
  await tick(3)
  Object.assign(gunner.controls,{weapon:'pistol',fire:true})
  equipment[3]='pistol'
  await tick()
  compare()
})

test('both clients see a pistol knockdown, the medic vehicle explode and a replacement crew revive the caller',{timeout:20000},async t=>{
  const {peers:[host,guest],tick}=await chaosRoom(t,[1,0])
  const a=host.app.me,b=guest.app.me
  // Move both players clear of their parked cars and face across the road.
  host.controls.walkY=guest.controls.walkY=1
  await tick(18)
  host.controls.walkY=guest.controls.walkY=0
  Object.assign(host.controls,{walkX:-.1,weapon:'pistol',fire:true})
  await tick()
  assert.ok(b.walk.hit&&host.app.cars[b.id].walk.hit)
  Object.assign(host.controls,{walkX:0,fire:false})
  guest.app.Online.action('medic')
  await tick()
  assert.equal(b.recovery.truck.stage,'drive')
  await tick(17)
  const parked=b.recovery.truck
  assert.equal(parked.stage,'park')
  host.controls.walkY=(parked.s-a.walk.s)/7.4
  await tick(5)
  Object.assign(host.controls,{walkY:0,walkX:Math.sign(parked.t-a.walk.t)*.1})
  await tick()
  host.controls.walkX=0
  host.app.Online.action('rocket')
  await tick(2)
  assert.deepEqual(host.app.cars[b.id].recovery,b.recovery)
  assert.equal(b.recovery.truck.stage,'wreck')
  assert.ok(b.recovery.truck.d.blast&&b.recovery.queued)
  await tick(30)
  assert.equal(b.recovery.truck.stage,'drive')
  assert.ok(!b.recovery.truck.d.blast&&!b.recovery.queued)
  await tick(45)
  assert.ok(!b.walk.hit&&!host.app.cars[b.id].walk.hit)
})

test('new room inputs require a decision about AI use and mode boundaries',()=>{
  const {actions,weapons}=require('./server.cjs')
  const source=require('node:fs').readFileSync(require.resolve('../public/combat.js'),'utf8')
  const Combat=new Function(source+';return Combat')()
  const shared=['ritmo','football','snap','receiver','enter','exit','jump','return','dash','flag','use','ride','throw','pickup',
    'photo','scoot','fun','kart','comet','flip','eject','spray','rescue','medic','rocket',
    'guitar','drums','lead1','lead2','lead3','lead4','invade','chute',
    'marshal','pitCrew','roleUse','towTruck','safetyCar','ambulance','fireEngine',
    'cruiser','helicopter','bicycle','fleetUse']
  // AI volunteers pick their own target and leave duty automatically.
  // The broadcast microphone, spectator selection and private stunt
  // park stay under player control.
  // Only players organize or join a match. AI fills vacancies after opt-in.
  const playerOnly=['five','park','commentator','rolePrev','roleNext','offDuty']
  assert.deepEqual(actions.slice().sort(),[...shared,...playerOnly].sort())
  assert.deepEqual(weapons.slice().sort(),Combat.tools.slice().sort())
})

test('two players share one Don Ritmo call, acknowledge duplicates, and clear the compact baseline',{timeout:18000},async t=>{
  const {peers:[host,guest],tick}=await chaosRoom(t,[0,0],{footStart:false})
  await tick(37)
  guest.app.Online.action('ritmo')
  await tick()
  const first=host.app.cars[0].ritmo
  assert.equal(first.owner,guest.app.me.id)
  assert.deepEqual(guest.app.cars[0].ritmo,first)
  assert.equal(guest.app.me.actionSeq,1)
  host.app.Online.action('ritmo')
  await tick()
  assert.equal(host.app.me.actionSeq,1)
  assert.deepEqual(host.app.cars[0].ritmo,first)
  await tick(122)
  for(const p of [host,guest])assert.equal(p.app.cars[0].ritmo,null)
  host.app.Online.action('ritmo')
  await tick()
  assert.equal(guest.app.cars[0].ritmo.owner,host.app.me.id)
  assert.ok(guest.app.cars[0].ritmo.start>first.start+24)
})
