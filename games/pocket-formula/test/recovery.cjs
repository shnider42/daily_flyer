'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','ragdoll','scatter-gear','foot',
  'midway','freeride','kart','rescue','recovery','temper','rockets','music','race']
  .map(n=>readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,onlineRace,simulate,hit,Foot,Rescue,Recovery,TrackCrew,get cars(){return cars},get L(){return L},
    get age(){return clock+retireTime}}
`)()
const {Foot,Rescue,Recovery,TrackCrew}=sim,dt=1/90
const idle={turn:0,throttle:0}
const command=(c,action)=>({...idle,action,actionSeq:c.actionSeq+1})
function impact(c){
  Foot.knock(c,sim.cars,{s:c.walk.s-1,t:c.walk.t})
}
function setup(players=3){
  const race=sim.onlineRace({track:'indy',series:'formula',players,level:'medium',footStart:true,noAI:true})
  const inputs=sim.cars.map(()=>idle)
  const [a,b,c]=sim.cars
  Object.assign(a.walk,{s:200,t:0})
  impact(a)
  const tick=(n=1)=>{for(let i=0;i<n;i++)race.step(dt,inputs)}
  tick(144)
  for(const [i,d] of sim.cars.slice(1).entries())Object.assign(d.walk,{s:a.walk.s+sim.L,t:1+i*.5})
  return {race,inputs,a,b,c,tick}
}
for(const series of ['formula','stock']){
  test(series+' medic drives, parks, walks to the driver, revives and departs on all nine tracks',()=>{
    for(const track of ['spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma']){
      sim.reset('medium',()=>.9,{track,series,gridSize:6,footStart:true})
      const c=sim.cars.at(-1)
      for(const b of sim.cars)if(b!==c)b.finished=true
      c.d.body=.29
      const start=c.s
      Object.assign(c.walk,{s:-1,t:2,instrument:'guitar'})
      impact(c)
      assert.ok(c.walk.hit&&c.walk.gear)
      const stages=new Set()
      const call=command(c,'medic')
      let age=0,prev,up=0
      for(let i=0;i<1900;i++){
        sim.simulate(dt,0,0,null,call)
        assert.ok(sim.age>=age,track+' no clock rewind')
        age=sim.age
        const v=c.recovery?.truck
        if(v){
          stages.add(v.stage)
          if(v.stage==='drive'&&prev)assert.ok(v.s>prev.s)
          if(v.stage==='park'||v.stage==='aid')assert.equal(v.v,0)
          if(v.stage==='aid'){
            assert.ok(v.medic&&TrackCrew.distance(v.medic,c.walk)<1.56)
            assert.equal(v.medic.speed,0)
          }
          prev={...v}
        }
        if(!c.walk.hit&&!up){
          up=i
          assert.ok(c.walk.shield>2.99&&!c.walk.gear&&!c.walk.rig&&!c.walk.instrument)
          assert.equal(c.d.out,'')
          assert.equal(c.d.body,.29)
          assert.equal(c.s,start)
          impact(c)
          assert.ok(!c.walk.hit)
        }
      }
      assert.deepEqual([...stages],['drive','park','walk','aid','return','leave'],track)
      assert.ok(up>90*4&&up<90*14)
      assert.ok(!c.recovery&&!c.walk.shield)
      assert.equal(Recovery.vehicles(sim.cars).length,0)
      impact(c)
      assert.ok(c.walk.hit,track+' vulnerable after grace period')
    }
  })
}
test('a player can help across the lap seam, only one helper gets credit and repeated inputs cannot replay',()=>{
  const {race,inputs,a,b,c,tick}=setup()
  assert.equal(a.id,0)
  assert.equal(Rescue.prompt(b,sim.cars).revive,true)
  for(const h of [b,c])inputs[h.slot]=command(h,'rescue')
  tick(65)
  const s=race.snapshot().cars
  assert.equal(s[a.id].recovery.by,b.id)
  assert.equal(s[b.id].rescue.reviving,0)
  assert.ok(s[a.id].recovery.progress>.4&&s[a.id].recovery.progress<.6)
  assert.ok(!Rescue.busy(c))
  tick(76)
  assert.ok(!a.walk.hit&&a.walk.shield)
  assert.ok(!Rescue.busy(b))
  assert.equal(b.crew.points,6)
  assert.equal(c.crew.points,0)
  tick(90)
  assert.equal(b.crew.points,6)
  assert.ok(!race.snapshot().cars[0].recovery)
})
test('move, repeated tap, helper getting hit or disconnect interrupts the revive and frees both sides',()=>{
  for(const reason of ['move','tap','impact','leave']){
    const {inputs,a,b,c,tick}=setup()
    inputs[b.slot]=command(b,'rescue')
    tick(64)
    assert.ok(a.recovery.progress>0)
    if(reason==='impact')impact(b)
    inputs[b.slot]=reason==='move'?{...idle,walkY:1}:reason==='leave'?{...idle,disconnected:true}:
      reason==='tap'?command(b,'rescue'):idle
    tick(3)
    assert.ok(!Rescue.busy(b)&&!a.recovery,a.id+' '+reason)
    // Let the newly hit helper slide clear before selecting the original patient.
    if(reason==='impact')tick(145)
    inputs[c.slot]=command(c,'rescue')
    tick(145)
    assert.ok(!a.walk.hit,reason)
    assert.equal(c.crew.points,6)
  }
})
test('a teammate can beat the medic to the scene without duplicating credit or repairing a wreck',()=>{
  const {inputs,a,b,tick}=setup(2)
  a.d.out='Engine fire';a.d.broken=1
  inputs[a.slot]=command(a,'medic')
  tick(300)
  inputs[b.slot]=command(b,'rescue')
  tick(152)
  assert.ok(!a.walk.hit&&a.walk.shield)
  assert.equal(a.d.out,'Engine fire')
  assert.equal(a.d.broken,1)
  assert.equal(b.crew.points,6)
  tick(1100)
  assert.equal(b.crew.points,6)
  assert.ok(!a.recovery)
})
test('a players-only room can call for simultaneous aid with everyone down',()=>{
  const {race,inputs,a,b,tick}=setup(2)
  impact(b)
  for(const c of [a,b])inputs[c.slot]=command(c,'medic')
  tick(390)
  assert.equal(race.ended(),false)
  assert.equal(Recovery.vehicles(sim.cars).length,2)
  const [v,w]=Recovery.vehicles(sim.cars)
  assert.ok(TrackCrew.distance(v,w)>5)
  tick(680)
  assert.ok(!a.walk.hit&&!b.walk.hit)
  assert.equal(race.ended(),false)
})
test('disconnected patients remain down and an invalid request cannot summon a medic',()=>{
  const {race,inputs,a,b,tick}=setup(2)
  for(const c of [a,b])inputs[c.slot]=command(c,'medic')
  tick(20)
  assert.ok(a.recovery&&!b.recovery)
  inputs[a.slot]={...idle,disconnected:true}
  tick(820)
  assert.ok(a.walk.hit&&!a.recovery&&a.rescue.absent)
  assert.equal(Recovery.nearest(b,sim.cars),undefined)
  assert.ok(!race.ended())
})

test('a parked chassis destroyed after the driver went down stays retired after revival',()=>{
  const {inputs,a,b,tick}=setup(2)
  a.d.level='hardcore'
  a.d.random=()=>.9
  sim.hit(a,'front',1,1,85,0,1)
  assert.ok(a.d.out&&a.d.out!=='Driver hit'&&a.d.broken)
  const cause=a.d.out
  inputs[b.slot]=command(b,'rescue')
  tick(168)
  assert.ok(a.walk.shield)
  assert.equal(a.d.out,cause)
})

test('a new knockdown during departure can request another rescue with a single tap',()=>{
  const {inputs,a,tick}=setup(2)
  inputs[a.slot]=command(a,'medic')
  for(let i=0;i<1400&&(a.walk.hit||a.walk.shield);i++)tick()
  assert.ok(a.recovery.truck)
  impact(a)
  inputs[a.slot]=command(a,'medic')
  tick(1560)
  assert.ok(!a.walk.hit)
})
