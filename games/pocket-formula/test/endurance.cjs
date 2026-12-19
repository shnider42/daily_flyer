'use strict'
const assert=require('node:assert/strict')
const {test}=require('node:test')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')

const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race'].map(name=>
  readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')
).join('\n')
const sim=new Function(source+`
return {
  reset,simulate,onlineRace,point,angle,steeringRate,at,lapOf,position,canBox,
  get L(){return L}, get me(){return me}, get cars(){return cars},
  get clock(){return clock}, start(){count=0}
}`)()
const dt=1/90

// Pure pursuit for the test driver only, as in race.cjs. Throttle,
// braking and steering go through the ordinary player controls.
function turnTowardsRoad(c){
  const p=sim.point(c.s,c.t),target=sim.point(c.s+Math.max(6,c.v*.36))
  const dx=target.x-p.x,dy=target.y-p.y
  const angle=sim.angle(Math.atan2(dy,dx)-p.a-c.yaw)
  const rate=2*Math.sin(angle)*c.v/Math.hypot(dx,dy)
  const desired=Math.min(1,Math.abs(rate)/Math.max(.15,sim.steeringRate(c.v)))
  return Math.sign(rate)*(Math.sqrt(.55**2+4*.45*desired)-.55)/.9
}

for(const track of ['spa','laguna','indy','nord'])test(track+' full grid completes three laps with a tire stop and a timed finish',()=>{
  sim.reset('medium',()=>.7,{track,gridSize:22,laps:3,compounds:['soft']})
  const c=sim.me,times=[],phases=new Set()
  assert.equal(c.compound,'soft')
  c.order={box:'hard',repair:true}
  let result,turn=0
  for(let i=0;i<90*(track==='nord'?1800:900)&&!result;i++){
    if(i%9===0)turn=Math.round(turnTowardsRoad(c)*20)/20
    result=sim.simulate(dt,turn,c.v>sim.at(c.s).safe?-1:1)
    if(c.pit)phases.add(c.pit.phase)
    if(c.completed>times.length){
      assert.equal(c.completed,times.length+1)
      assert.ok(c.s>=sim.L*c.completed)
      assert.equal(c.finished,c.completed===3)
      assert.ok(c.lastLap>sim.L/91)
      times.push(c.lastLap)
    }
  }
  assert.equal(result,'done')
  assert.equal(times.length,3)
  assert.equal(c.bestLap,Math.min(...times))
  assert.equal(c.finishTime,sim.clock)
  assert.ok(Math.abs(times.reduce((a,b)=>a+b)-c.finishTime)<1e-6)
  assert.equal(c.stops,1)
  assert.equal(c.compound,'hard')
  assert.equal(c.order,null)
  assert.equal(c.pit,null)
  assert.deepEqual([...phases],['entry','lane','service','exit'])
  assert.ok(c.place>=1&&c.place<=sim.cars.length)
  // Give the backmarkers time to complete the same proportion of a lap.
  const grace=180*Math.max(1,sim.L/7004)
  for(let i=0;i<90*grace&&!sim.cars.every(b=>b.finished);i++)sim.simulate(dt,0,0)
  assert.equal(sim.cars.length,22)
  assert.ok(sim.cars.every(b=>b.finished&&b.completed===3))
  assert.equal(new Set(sim.cars.map(b=>b.place)).size,22)
})

for(const laps of [5,10])test(laps+' laps require a distinct crossing for each lap',()=>{
  sim.reset('medium',()=>.7,{track:'laguna',laps})
  sim.start()
  const c=sim.me
  assert.equal(sim.L,3602)
  for(let lap=1;lap<=laps;lap++){
    // Skip the middle of the lap and drive the last few centimetres.
    Object.assign(c,{s:lap*sim.L-230,t:0,u:0,yaw:0,v:34})
    assert.equal(sim.lapOf(c),lap)
    assert.equal(sim.canBox(c),true)
    c.s=lap*sim.L-.15
    assert.equal(sim.canBox(c),lap<laps)
    const result=sim.simulate(dt,0,0)
    assert.equal(c.completed,lap)
    assert.equal(c.finished,lap===laps)
    assert.equal(result,lap===laps?'done':undefined)
    sim.simulate(dt,0,0)
    assert.equal(c.completed,lap)
    assert.equal(sim.lapOf(c),Math.min(laps,lap+1))
  }
})

function room(gridSize=6){
  const race=sim.onlineRace({
    level:'medium',track:'spa',gridSize,laps:3,compounds:['soft','hard'],drivers:[0,0]
  })
  sim.start()
  return race
}
const idle={turn:0,throttle:0}

test('two drivers have separate controls, compounds and pit orders on the shared grid',()=>{
  const race=room(22),host=sim.cars.at(-1),guest=sim.cars.at(-2)
  assert.equal(host.slot,0)
  assert.equal(guest.slot,1)
  assert.notEqual(host.number,guest.number)
  assert.equal(host.team,guest.team)
  const before=race.snapshot()
  assert.equal(before.cars.length,22)
  assert.deepEqual(before.cars.at(-1).d.crush,[0,0,0,0,0,0])
  assert.equal(before.cars.at(-1).compound,'soft')
  assert.equal(before.cars.at(-2).compound,'hard')
  const inputs=[{turn:1,throttle:1,box:'medium',repair:true},idle]
  for(let i=0;i<90;i++)race.step(dt,inputs)
  const moving=race.snapshot()
  assert.ok(moving.cars.at(-1).v>0&&moving.cars.at(-1).steer>0)
  assert.equal(moving.cars.at(-2).v,0)
  assert.deepEqual(moving.cars.at(-1).order,{box:'medium',repair:true})
  assert.equal(moving.cars.at(-2).order,null)
  Object.assign(host,{s:sim.L-225,t:0,yaw:0,u:0,v:60})
  race.step(dt,inputs)
  const entering=race.snapshot()
  assert.equal(entering.cars.at(-1).pit.phase,'entry')
  assert.equal(entering.cars.at(-2).pit,null)
  for(let i=0;i<90*35&&host.pit;i++)race.step(dt,inputs)
  const after=race.snapshot()
  assert.equal(after.cars.at(-1).stops,1)
  assert.equal(after.cars.at(-1).completed,1)
  assert.equal(after.cars.at(-1).compound,'medium')
  assert.equal(after.cars.at(-2).compound,'hard')
  assert.equal(after.cars.at(-1).pit,null)
  race.step(dt,inputs)
  assert.equal(race.snapshot().cars.at(-1).order,null,'a held request must not book another stop')
  race.step(dt,[idle,idle])
  race.step(dt,inputs)
  assert.equal(race.snapshot().cars.at(-1).order.box,'medium')
  assert.equal(race.ended(),false)
})

test('two retired drivers can watch the remaining field through the finish',()=>{
  const race=room()
  for(const c of sim.cars.filter(c=>c.human))c.d.out='Engine failure'
  const inputs=[idle,idle]
  for(let i=0;i<90*8;i++)race.step(dt,inputs)
  const snap=race.snapshot()
  assert.equal(race.ended(),false)
  assert.ok(snap.cars[0].s>100)
  for(const c of snap.cars.slice(-2)){
    assert.equal(c.d.out,'Engine failure')
    assert.equal(c.finished,false)
    assert.ok(c.retired>7.9)
    assert.equal(c.v,0)
  }
  for(const c of sim.cars.slice(0,-2))Object.assign(c,{
    completed:2,s:sim.L*3-.1-c.id*9,t:0,v:36
  })
  for(let i=0;i<180&&!race.ended();i++)race.step(dt,inputs)
  assert.equal(race.ended(),true)
  assert.ok(race.snapshot().cars.slice(0,-2).every(c=>c.finished))
})

test('a late disconnect is excluded from classification without changing a recorded finish',()=>{
  const race=room(12),host=sim.cars.at(-1),guest=sim.cars.at(-2)
  Object.assign(host,{completed:2,s:sim.L*3-.2,t:0,v:36})
  Object.assign(guest,{completed:2,s:sim.L*3-.1,t:5,v:35})
  assert.equal(sim.position(host),2)
  const gone={...idle,disconnected:true}
  race.step(dt,[idle,gone])
  const result=race.snapshot()
  assert.equal(result.cars.at(-2).d.out,'Disconnected')
  assert.equal(result.cars.at(-2).finishTime,0)
  assert.equal(result.cars.at(-1).place,1)
  assert.ok(result.cars.at(-1).finishTime>0)
  assert.equal(race.ended(),true)
  race.step(dt,[gone,gone])
  const final=race.snapshot().cars.at(-1)
  assert.equal(final.d.out,'')
  assert.equal(final.finishTime,result.cars.at(-1).finishTime)
  assert.equal(final.place,1)
})

test('a full multiplayer race keeps the room active until both drivers finish',()=>{
  const race=room()
  const pair=[sim.cars.at(-1),sim.cars.at(-2)]
  const inputs=pair.map(()=>({turn:0,throttle:0}))
  let sawLeaderFinish=false
  for(let i=0;i<90*900&&!race.ended();i++){
    for(const [slot,c] of pair.entries()){
      const input=inputs[slot]
      if(i%9===0)input.turn=Math.round(turnTowardsRoad(c)*20)/20
      input.throttle=c.v>sim.at(c.s).safe?-1:1
      if(slot===0)input.box=c.completed===0?'hard':null
    }
    race.step(dt,inputs)
    if(pair[0].finished!==pair[1].finished){
      sawLeaderFinish=true
      assert.equal(race.ended(),false)
    }
  }
  assert.ok(sawLeaderFinish)
  assert.equal(race.ended(),true)
  const snap=race.snapshot(),host=snap.cars.at(-1),guest=snap.cars.at(-2)
  assert.equal(host.stops,1)
  assert.equal(guest.stops,0)
  assert.ok(host.finished&&guest.finished)
  assert.equal(host.completed,3)
  assert.equal(guest.completed,3)
  assert.equal(host.finishTime<guest.finishTime,host.place<guest.place)
})

test('a single-lap stop on either side of the timing line includes service exactly once',()=>{
  for(const track of ['indy','talladega']){
    const race=sim.onlineRace({level:'medium',series:'stock',track,players:2,noAI:true,
      gridSize:33,drivers:[0,1],laps:1,compounds:['soft','hard']})
    sim.start()
    const c=sim.cars.find(b=>b.slot===1),other=sim.cars.find(b=>b.slot===0)
    const inputs=[idle,{...idle,box:'hard',repair:true}]
    Object.assign(other,{s:sim.L/2,v:0,t:2})
    Object.assign(c,{s:sim.L-(track==='talladega'?900:440),v:42,t:0,yaw:0})
    c.d.front=.24
    assert.ok(sim.canBox(c))
    race.step(dt,inputs)
    assert.equal(c.pit.phase,'entry')
    assert.equal(c.pit.stop>0,track==='indy')
    assert.equal(other.order,null)
    let stationary=0
    for(let i=0;i<90*100&&!c.finished;i++){
      if(c.pit?.phase==='service'){
        stationary++
        assert.equal(c.completed,0)
        assert.equal(c.place,0)
        if(track==='indy'&&stationary===1){
          // The other car crosses during the stop and must win.
          Object.assign(other,{s:sim.L-.01,v:22})
        }
      }
      race.step(dt,inputs)
    }
    assert.ok(stationary>=90*12)
    assert.equal(c.finished,true)
    assert.equal(c.place,track==='indy'?2:1)
    assert.equal(c.pit,null)
    assert.equal(c.d.front,0)
    assert.equal(c.stops,1)
    assert.equal(c.completed,1)
    assert.equal(sim.canBox(c),false)
    assert.equal(race.ended(),track==='indy')
    assert.ok(c.finishTime>stationary*dt)
    assert.equal(race.snapshot().cars.find(b=>b.id===c.id).finishTime,c.finishTime)
  }
})

test('a late call on the penultimate lap carries over only until the last entry',()=>{
  const race=room(),c=sim.cars.at(-1)
  const inputs=[{...idle,box:'hard',repair:false},idle]
  Object.assign(c,{s:2*sim.L-100,completed:1,t:0,v:35})
  race.step(dt,inputs)
  assert.deepEqual(c.order,{box:'hard',repair:false})
  assert.equal(c.pit,null)
  Object.assign(c,{s:3*sim.L-179,completed:2})
  race.step(dt,inputs)
  assert.equal(c.order,null)
  assert.equal(c.pit,null)
  assert.ok(!sim.canBox(c))
})
