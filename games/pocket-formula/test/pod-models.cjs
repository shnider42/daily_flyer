'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=name=>readFileSync(require.resolve('../public/'+name),'utf8')
const block=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(block.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module',source+`
  return {Roster,ChaosDrive,CircusRace,Theft,Foot,Combat,canBox,reset,simulate,onlineRace,at,hit,collide,
    green(){count=-1;clock=10},get cars(){return cars},get me(){return me}}
`)(undefined)
const {Roster,ChaosDrive}=sim
const dt=1/90
const models=['vector','dart','hammer','tempest']
const neutral={throttle:0,turn:0}
function solo(id,series='pod'){
  sim.reset('medium',()=>.5,{series,track:'indy',gridSize:6,pods:[id]})
  sim.green()
  return sim.me
}
function run(c,n,boost=false,turn=0,throttle=1){
  let input
  for(let i=0;i<n;i++)input=ChaosDrive.step(c,dt,turn,throttle,1,1,boost)
  return input
}

test('each pod trades off launch, cruise, boost, charge recovery, braking and cornering',()=>{
  assert.deepEqual(Roster.pods.map(p=>p.id),models)
  assert.equal(solo('unknown').podModel,'vector')
  const results={}
  for(const id of models){
    const c=solo(id),spec=Roster.pod(id)
    run(c,90)
    const launch=c.v
    run(c,1500)
    const cruise=c.v
    assert.ok(cruise>91&&cruise<spec.top)
    run(c,Math.floor(89.9/spec.drain),true)
    assert.equal(c.v,spec.top)
    assert.ok(c.boosting&&c.energy<.01)
    run(c,3,true)
    assert.ok(c.winded&&!c.boosting)
    run(c,153)
    const charge=c.energy
    c.v=80
    run(c,90,false,0,-1)
    const brake=80-c.v
    const control=run(c,25,false,.7)
    results[id]={launch,cruise,charge,brake,drift:c.drift,grip:control.grip}
  }
  const {dart,hammer,tempest,vector}=results
  assert.ok(dart.launch>vector.launch&&vector.launch>hammer.launch)
  assert.ok(dart.brake>vector.brake&&vector.brake>hammer.brake)
  assert.ok(dart.drift>vector.drift&&vector.drift>hammer.drift)
  assert.ok(dart.grip>vector.grip&&vector.grip>tempest.grip)
  assert.ok(dart.charge>vector.charge&&vector.charge>tempest.charge)
  assert.ok(tempest.cruise>vector.cruise&&vector.cruise>dart.cruise)
  assert.equal(solo().podModel,'vector')
})

test('turbine armour changes hit thresholds, and all damaged pods lose boost when one turbine tears away',()=>{
  for(const id of models){
    const c=solo(id)
    sim.hit(c,'side',1,.55,14)
    assert.equal(c.rig.engines,id==='hammer'?3:1)
    if(id==='hammer')sim.hit(c,'side',1,.4,6)
    assert.equal(c.energy,.4)
    run(c,100,true)
    assert.equal(c.rig.engines,1)
    assert.equal(c.rig.debris.length,1)
    assert.ok(!c.boosting&&c.energy>.4&&!c.d.out)
  }
})

test('a head-on hit loads the lighter Dart more heavily regardless of grid order',()=>{
  for(const pods of [['dart','hammer'],['hammer','dart']]){
    sim.onlineRace({series:'pod',track:'indy',players:2,noAI:true,drivers:[null,null],level:'medium',pods})
    sim.green()
    const [a,b]=sim.cars
    Object.assign(a,{s:145,t:0,v:6})
    Object.assign(b,{s:150,t:0,v:6,yaw:Math.PI})
    sim.collide()
    const [dart,hammer]=a.podModel==='dart'?[a,b]:[b,a]
    assert.ok(dart.d.body>hammer.d.body&&hammer.d.body>0)
    assert.ok(dart.v<hammer.v)
  }
})

test('rival pods use different reserves, stop for flags and damage, and save Tempest for open straights',()=>{
  solo('vector')
  const bots=sim.cars.filter(c=>!c.human)
  assert.deepEqual(new Set(bots.map(c=>c.podModel)),new Set(models))
  const corner=Array.from({length:4023},(_,i)=>i).find(i=>sim.at(i+20).safe>40&&Math.abs(sim.at(i+20).k)>.001)
  assert.ok(Number.isInteger(corner))
  for(const c of bots){
    Object.assign(c,{v:23,s:150,style:{attack:.5,care:.5},energy:.6})
    run(c,1)
    assert.equal(c.boosting,c.podModel==='dart')
    c.chaos.think=0;c.energy=1
    run(c,1)
    assert.equal(c.boosting,true)
    c.doubleGap=12
    run(c,1)
    assert.equal(c.boosting,false)
    c.doubleGap=Infinity;c.rig.integrity[0]=.38
    run(c,120)
    assert.equal(c.boosting,false)
    c.rig.integrity[0]=1
    Object.assign(c,{v:23,s:corner,energy:1})
    c.chaos.think=0
    run(c,1)
    assert.equal(c.boosting,c.podModel!=='tempest')
  }
})

test('pod choices are private to each grid slot in crowded and players-only rooms',()=>{
  for(const series of ['pod','chaos'])for(const noAI of [true,false]){
    const drivers=Array(4).fill(series==='chaos'?3:null)
    const room=sim.onlineRace({series,noAI,drivers,track:'indy',players:4,gridSize:22,level:'medium',pods:models})
    sim.green()
    room.step(dt,models.map((_,slot)=>({turn:0,throttle:1,boost:slot===1})))
    const field=room.snapshot().cars
    assert.equal(field.length,noAI?4:22)
    assert.deepEqual(field.slice(-4).reverse().map(c=>c.podModel),models)
    assert.deepEqual(field.slice(-4).reverse().map(c=>c.boosting),[false,true,false,false])
    if(!noAI){
      const rivals=field.slice(0,-4).filter(c=>c.kind==='pod')
      assert.equal(new Set(rivals.map(c=>c.podModel)).size,Math.min(rivals.length,4))
    }
    assert.ok(field.every(c=>!('chaos' in c)&&!('motor' in c)))
  }
  assert.equal(Roster.grid([],6,'indy','pod').at(-1).podModel,'vector')
  assert.equal(Roster.local('pod').podModel,undefined)
})

test('a stolen Tempest keeps its tuning, charge and damage, and clears the previous slot on the wire',()=>{
  const room=sim.onlineRace({series:'chaos',track:'indy',players:2,level:'medium',drivers:[0,3],noAI:true,pods:['dart','tempest']})
  sim.green()
  const [b,a]=sim.cars
  Object.assign(a,{s:200,t:0})
  Object.assign(b,{s:250,t:0,energy:.35})
  b.rig.integrity[1]=.81
  for(const c of sim.cars)sim.Foot.startOnFoot(c,sim.cars)
  Object.assign(a.walk,{s:b.s,t:2.3})
  for(let i=0;i<54;i++)room.step(dt,[{...neutral,steal:true},neutral])
  assert.equal(a.kind,'pod')
  assert.equal(a.chaos.motor,Roster.pod('tempest'))
  assert.equal(a.energy,.35)
  assert.equal(a.rig.integrity[1],.81)
  assert.deepEqual(room.snapshot().cars.map(c=>c.podModel),[null,'tempest'])
})

test('circuit chariots use arena teams, no Chaos gear and intact controls across the field',()=>{
  for(const size of [6,12,22]){
    sim.reset('medium',()=>.5,{series:'chariot',track:'indy',gridSize:size,laps:3})
    sim.green()
    const field=sim.cars
    assert.equal(field.length,size)
    assert.equal(new Set(field.map(c=>c.number)).size,size)
    for(const c of field){
      assert.equal(c.kind,'chariot')
      assert.equal(c.team,sim.CircusRace.teams[c.teamIndex].name)
      assert.equal(c.color,sim.CircusRace.teams[c.teamIndex].color)
      assert.ok(c.rig.horses===15&&!sim.canBox(c)&&!c.combat&&!c.law&&!sim.Combat.ready(c))
    }
    for(let i=0;i<90;i++)sim.simulate(dt,0,1,null,{boost:true,fire:true,police:true})
    assert.ok(field.every(c=>c.v>0&&c.v<27&&!c.law&&!c.combat))
    assert.ok(sim.me.boosting)
    assert.ok(field.some(c=>!c.human&&c.boosting))
  }
})

test('circuit chariots can lunge, rivals decline under yellow, and ejection still releases the team',()=>{
  const room=sim.onlineRace({series:'chariot',track:'indy',players:2,noAI:true,drivers:[0,0],level:'medium'})
  sim.green()
  const [b,a]=sim.cars
  Object.assign(a,{s:200,t:-2,v:19})
  Object.assign(b,{s:200,t:2,v:20})
  run(a,1,true,1)
  assert.ok(a.bash>0)
  sim.hit(a,'rear',1,.9,23)
  room.step(dt,[neutral,neutral])
  const snap=room.snapshot().cars[1]
  assert.ok(snap.walk?.hit&&snap.rig.runaway>0)
  assert.ok(!snap.law&&!snap.combat)
  const player=solo(null,'chariot'),bot=sim.cars[0]
  Object.assign(player,{s:200,t:2,v:20})
  Object.assign(bot,{s:200,t:-2,v:19,style:{attack:1,care:0},doubleGap:12})
  run(bot,1)
  assert.equal(bot.bash,0)
  bot.doubleGap=Infinity
  run(bot,30)
  assert.ok(bot.bash>0)
})

test('a timed cart starts at a gallop and a thrown driver ends the run without entering on-foot play',()=>{
  sim.reset('medium',()=>.5,{series:'chariot',track:'indy',mode:'hotlap'})
  const c=sim.me
  assert.ok(c.v>10&&c.v<25)
  sim.hit(c,'rear',1,.9,23)
  sim.green()
  sim.simulate(dt,0,0)
  assert.equal(c.d.out,'Driver thrown')
  assert.equal(c.walk,null)
})

test('the grid can leave together without every rival spending boost at once',()=>{
  for(const series of ['pod','chariot']){
    solo(null,series)
    const bots=sim.cars.filter(c=>!c.human)
    for(const c of bots){
      c.s=150
      run(c,1)
      assert.ok(c.v>0)
    }
    assert.ok(bots.some(c=>c.boosting))
    assert.ok(bots.some(c=>!c.boosting))
    for(const c of bots)run(c,48)
    assert.ok(bots.every(c=>c.boosting))
  }
})
