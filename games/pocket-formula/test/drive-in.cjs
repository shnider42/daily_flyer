'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=name=>readFileSync(require.resolve('../public/'+name),'utf8')
const block=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(block.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const {LENGTHS}=require('../server/boards.cjs')
const sim=new Function('module',source+`
  return {reset,drive,score,Pit,canDriveIn,canBox,hit,Bike,
    green(){count=-1;clock=50},get me(){return me},get cars(){return cars},get L(){return L}}
`)(undefined)
const {Pit}=sim
const dt=1/90

function approach(series,track,options={}){
  sim.reset('medium',()=>.6,{series,track,gridSize:6,laps:1,...options})
  sim.green()
  const {me,cars,L}=sim
  for(const car of cars)if(car!==me)car.finished=true
  const s=L+Pit.open+12
  Object.assign(me,{s,v:18,t:Pit.side*(Pit.apronEdge(s)-.45),yaw:.12*Pit.side})
  return me
}
function run(c,until,gas=1,seconds=50){
  for(let i=0;i<seconds/dt&&!until();i++){
    sim.drive(c,dt,0,gas)
    sim.score(c)
  }
  assert.ok(until(),JSON.stringify([c.kind,c.s,c.t,c.v,c.pit,c.d.out]))
}

for(const series of ['formula','stock','prototype','rally','atv','bike','chariot','pod']){
  test(series+' can cross the apron without an order and get service on the final lap of every track',()=>{
    for(const track of Object.keys(LENGTHS)){
      const c=approach(series,track)
      assert.ok(!c.order&&!sim.canBox(c)&&sim.canDriveIn(c),track)
      run(c,()=>c.pit?.manual,1,1)
      run(c,()=>c.pit?.phase==='parked')
      assert.ok(!c.finished&&c.v===0&&c.stops===0,track)
      assert.ok(Math.abs(c.t-Pit.stall)<2.25&&Math.abs(c.s-sim.L-Pit.box(c.id,sim.cars))<=3,track)
      c.d.body=.25
      if(series==='pod'){c.rig.engines=1;c.rig.integrity[1]=0;c.energy=.1}
      if(series==='chariot'){c.rig.horses=11;c.rig.wheels=2;c.chaos.stamina=20}
      assert.ok(!Pit.confirm(c,{box:'fake',repair:true}))
      assert.ok(Pit.confirm(c,{box:c.rig?'medium':'hard',repair:true}))
      assert.ok(!Pit.confirm(c,{box:'soft',repair:true}))
      run(c,()=>c.finished)
      assert.equal(c.d.body,0)
      assert.equal(c.stops,1)
      if(series==='pod'){assert.equal(c.rig.engines,3);assert.deepEqual(c.rig.integrity,[1,1])}
      else if(series==='chariot'){assert.equal(c.rig.horses,15);assert.equal(c.rig.wheels,3)}
      else assert.equal(c.compound,'hard')
    }
  })
}
test('a stop in the wrong bay does not order service, an early brake in the marked stall does',()=>{
  const c=approach('formula','spa',{laps:3})
  run(c,()=>c.pit?.phase==='lane')
  const p=c.pit
  Object.assign(c,{s:p.line+p.stop-19,v:6})
  run(c,()=>!c.v,-1)
  assert.equal(p.phase,'lane')
  assert.equal(c.stops,0)
  assert.ok(!Pit.confirm(c,{box:'hard',repair:true}))
  run(c,()=>p.line+p.stop-c.s<4)
  run(c,()=>p.phase==='parked',-1)
  assert.ok(c.s<p.line+p.stop)
  assert.equal(c.v,0)
  c.d.body=.28
  assert.ok(Pit.confirm(c,{box:'soft',repair:false}))
  run(c,()=>!c.pit)
  assert.equal(c.compound,'soft')
  assert.equal(c.d.body,.28)
  assert.equal(c.stops,1)
})
test('an idle online crew starts the default job after 15 seconds',()=>{
  const c=approach('rally','forest',{online:true,laps:3,noAI:true})
  run(c,()=>c.pit?.phase==='parked')
  for(let i=0;i<14/dt;i++)sim.drive(c,dt,0,0)
  assert.equal(c.pit.phase,'parked')
  run(c,()=>c.pit?.phase==='service',0,1.1)
  assert.ok(c.pit.confirmed)
  run(c,()=>!c.pit,0)
  assert.equal(c.stops,1)
})
test('staying on the track, approaching backwards and running timed laps leave the pit lane alone',()=>{
  const c=approach('formula','monaco')
  c.t=c.yaw=0
  run(c,()=>c.s>sim.L+Pit.limit,0)
  assert.ok(!c.pit)
  const b=approach('rally','forest')
  b.reverse=true;b.t=9
  assert.ok(!Pit.driveIn(b,sim.cars))
  const a=approach('atv','mesa',{mode:'trial'})
  a.t=9
  assert.ok(!sim.canDriveIn(a))
  sim.drive(a,dt,0,1)
  assert.ok(!a.pit)
})
test('a hard ATV impact throws the rider independently, small bumps and timed runs do not',()=>{
  const c=approach('atv','mesa')
  Object.assign(c,{s:100,t:0,v:25,yaw:0})
  sim.hit(c,'front',1,.2,8)
  sim.Bike.after(sim.cars)
  assert.ok(!c.walk)
  sim.hit(c,'front',1,.8,23)
  sim.Bike.after(sim.cars)
  assert.ok(c.walk?.hit&&c.engineOff)
  const t=approach('atv','mesa',{mode:'trial'})
  sim.hit(t,'front',1,.8,23)
  assert.ok(!t.fall&&!t.walk)
})
