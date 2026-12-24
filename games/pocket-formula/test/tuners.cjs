'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=name=>readFileSync(require.resolve('../public/'+name),'utf8')
const block=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const code=Array.from(block.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module',code+';return {reset,drive,contactHull,Drift,Roster,Strategy,steeringRate,traffic,at,Damage,get car(){return me},get field(){return cars}}')()
const {Roster}=sim
const audio=require('../public/audio.js')
const gearbox=require('../public/gearbox.js')
const ids=['supra','viper','sti','evo','rx7','z32','s2000','integra']
const mph=.44704,dt=1/90
function solo(id){
  sim.reset('medium',()=>.5,{series:'tuner',track:'indy',mode:'sprint',tuners:[id]})
  return Object.assign(sim.car,{s:50,t:0})
}
// Sample the same flat straight each tick with real drag, tires, shift
// behavior, throttle and grip. Never overwrite velocity or boost.
function tick(c,steer=0,gas=1,command=null){
  c.s=50;c.t=0
  sim.drive(c,dt,steer,gas,false,command)
  assert.ok(!c.d.out&&!c.gravel&&!c.wallLock)
  return c.s-50
}

test('the Supra leads the list and each model has its own transmission, mass and footprint',()=>{
  assert.deepEqual(Roster.tuners.map(t=>t.id),ids)
  assert.equal(solo('unknown').tunerModel,'supra')
  for(const [i,id] of ids.entries()){
    const t=Roster.tuner(id),c=solo(id)
    assert.equal(sim.contactHull(c).length,t.length/2)
    assert.ok(Math.abs(t.mass*800-t.lb*.45359237)<.1)
    assert.deepEqual(gearbox.ratios('tuner',id),t.gears)
    assert.equal(audio.limitFor(c.kind,false,id),t.redline)
    const m=audio.transmission({},false,c.kind,id)
    assert.deepEqual(m.profile.shifts,t.gears)
    tick(c,0,1,{transmission:'clutch'})
    assert.equal(c.trans.gears,[6,6,6,5,5,5,6,5][i])
    assert.ok(sim.Drift.supports(c))
    c.d.front=1
    assert.ok(sim.Damage.report(c).includes('Front bumper lost'))
  }
})

test('model assignment is stable, uses the full roster and distinguishes repeated cars',()=>{
  for(const n of [6,12,22]){
    const field=Roster.grid([null],n,'suzuka','tuner',0,null,['viper'])
    assert.equal(new Set(field.map(c=>c.tunerModel)).size,Math.min(n,8))
    assert.equal(field.at(-1).tunerModel,'viper')
    assert.equal(new Set(field.map(c=>c.tunerModel+c.color)).size,n)
  }
  assert.equal(Roster.local('tuner').tunerModel,undefined)
  assert.equal(Roster.chaosEntries[8].tunerModel,undefined)
})

test('unrestricted acceleration preserves launches, high-speed separation and road-car caps',()=>{
  const runs={}
  for(const id of ids){
    const c=solo(id),run=runs[id]={}
    for(let i=1;i<=90*85;i++){
      tick(c)
      if(c.v>=60*mph&&!run.sixty)run.sixty=i*dt
      if(i===90*12)run.speed=c.v
      if(c.v===Roster.tuner(id).top)break
    }
    assert.equal(c.v,Roster.tuner(id).top,id)
  }
  assert.ok(runs.viper.sixty<4.2&&runs.supra.sixty>4.4&&runs.supra.sixty<5.1)
  assert.ok(runs.sti.sixty<runs.supra.sixty&&runs.evo.sixty<runs.z32.sixty)
  assert.ok(runs.viper.speed>runs.supra.speed+5&&runs.supra.speed>runs.integra.speed+4)
  assert.ok(runs.s2000.sixty>runs.rx7.sixty)
})

test('the Supra has road tire grip, finite stopping distance and turbo lag after a lift',()=>{
  const c=solo('supra')
  while(c.v<70*mph)tick(c)
  for(const speed of [20,35,55])assert.ok(Math.abs(sim.steeringRate(speed,1,c)*speed/9.81-.95)<.001)
  let distance=0
  for(let i=0;i<400&&c.v>0;i++)distance+=tick(c,0,-1)
  assert.equal(c.v,0)
  assert.ok(distance>47&&distance<51)
  assert.ok(c.boostPressure<.01)
  tick(c)
  assert.ok(c.boostPressure>0&&c.boostPressure<.1)
})

test('excess throttle rotates the Viper, AWD pulls through and front drive pushes wide',()=>{
  function corner(id,gas){
    const c=solo(id)
    while(c.v<40*mph)tick(c)
    for(let i=0;i<90&&!c.skating;i++)tick(c,.75,gas)
    return c
  }
  assert.ok(corner('viper',1).skating)
  const eased=corner('viper',.45)
  assert.ok(!eased.skating&&Math.abs(eased.slipAngle)<.13)
  for(const id of ['sti','evo','integra'])assert.equal(corner(id,1).slipAngle,0)
  assert.ok(corner('integra',1).yaw<corner('integra',0).yaw*.85)
  const c=solo('integra')
  for(let i=0;i<160;i++)tick(c)
  assert.ok(c.wear[0]>c.wear[2])
})

test('AI eases off when the tail slides and resumes when straight, including a mixed race',()=>{
  for(const series of ['tuner','chaos']){
    sim.reset('medium',()=>.5,{series,track:'indy',gridSize:22,drivers:[0]})
    const c=sim.field.find(v=>v.kind==='tuner'&&!v.human)
    for(const v of sim.field)if(v!==c)v.finished=true
    Object.assign(c,{tunerModel:'viper',v:20,s:100,t:0,surface:'asphalt'})
    const drive=()=>sim.traffic(c,sim.at(c.s),1,{load:1,gravity:0}).throttle
    const normal=drive()
    assert.ok(normal>0)
    c.slipAngle=.41
    assert.ok(drive()<normal*.5)
    c.slipAngle=0
    assert.ok(drive()>normal*.9)
  }
})
