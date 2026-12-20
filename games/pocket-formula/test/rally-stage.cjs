'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=name=>readFileSync(require.resolve('../public/'+name),'utf8')
const block=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(block.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,simulate,onlineRace,point,angle,steeringRate,at,Flags,worldTracks,canBox,canDriveIn,
    get timed(){return timed},get L(){return L},get cars(){return cars},get me(){return me},
    get clock(){return clock},get circuit(){return circuit},get stage(){return stageRace},
    get laps(){return raceLaps},get activities(){return raceActivities},get event(){return raceEvent},
    green(time){count=-1;clock=time}}
`)(undefined)
const dt=1/90
const setup={series:'rally',track:'spruce',laps:10,gridSize:22,level:'hardcore',event:'endurance',footStart:true}
function solo(options={}){
  sim.reset('hardcore',()=>.6,{...setup,...options})
  return sim.me
}

// Drive the full road with the regular steering and pedals. Aim along
// the current velocity so the test driver can account for rear slip.
function steer(c){
  const p=sim.point(c.s,c.t),target=sim.point(c.s+Math.max(8,c.v*.52))
  const dx=target.x-p.x,dy=target.y-p.y
  const angle=sim.angle(Math.atan2(dy,dx)-p.a-c.yaw+c.slipAngle)
  const rate=2*Math.sin(angle)*c.v/Math.hypot(dx,dy)
  const demand=Math.min(1,Math.abs(rate)/Math.max(.15,sim.steeringRate(c.v)))
  return Math.sign(rate)*(Math.sqrt(.55**2+4*.45*demand)-.55)/.9
}
for(const [track,mode] of [['spruce','hotlap'],['arroyo','trial'],['fjord','sprint']]){
  test(track+' overrides '+mode+' and runs from a standing start through every jump to one finish',()=>{
    const c=solo({track,mode}),layout=sim.worldTracks[track]
    assert.ok(sim.stage&&!sim.timed&&!sim.activities&&!c.walk)
    assert.equal(sim.event,'standard')
    assert.equal(sim.laps,1)
    assert.equal(sim.cars.length,1)
    assert.equal(c.d.level,'medium')
    assert.equal(c.compound,'rally')
    assert.ok(!sim.canDriveIn(c)&&!sim.canBox(c))
    for(let i=0;i<90;i++)sim.simulate(dt,0,1)
    assert.equal(sim.clock,0)
    assert.equal(c.s,0)
    assert.equal(c.v,0)
    const jumps=[],surfaces=new Set()
    let finish
    for(let i=0;i<30000&&!c.finished;i++){
      const target=Math.min(34,sim.at(c.s).safe*.71)
      const gas=Math.max(-1,Math.min(1,(target-c.v)*.5+.35))
      const airborne=c.jumpZ>0
      finish=sim.simulate(dt,steer(c),gas)
      if(!airborne&&c.jumpZ>0)jumps.push(c.s)
      if(c.surface)surfaces.add(c.surface)
    }
    assert.equal(finish,'done')
    assert.equal(jumps.length,layout.jumps.length)
    assert.ok(jumps.every((s,i)=>Math.abs(s-layout.jumps[i][0])<2))
    assert.deepEqual(surfaces,new Set(layout.surfaces.map(([,name])=>name)))
    assert.equal(c.s,layout.length)
    assert.equal(c.completed,1)
    assert.equal(c.place,1)
    assert.equal(c.stops,0)
    assert.equal(c.stageSplits.length,3)
    assert.ok(c.stageSplits.every((ms,i,a)=>Number.isInteger(ms)&&ms>(a[i-1]||0)))
    assert.equal(c.stageSplits[2]/1000,c.finishTime)
    assert.ok(Math.abs(sim.clock-c.finishTime)<dt+.0005)
    const a=sim.point(0),b=sim.point(c.s)
    assert.ok(Math.hypot(b.x-a.x,b.y-a.y)>500)
  })
}

test('backing past the start resets the car and recrossing a split cannot replace it',()=>{
  const c=solo()
  sim.green(10)
  Object.assign(c,{s:-4.99,v:4,reverse:true})
  sim.simulate(dt,0,-1)
  assert.equal(c.s,0)
  assert.ok(!c.v&&!c.reverse&&!c.completed&&!c.finished)
  assert.deepEqual(c.stageSplits,[])
  const line=sim.L/3
  Object.assign(c,{s:line-.13,v:25})
  sim.simulate(dt,0,1)
  const first=c.stageSplits[0]
  assert.ok(first>10011&&first<10022)
  Object.assign(c,{v:4,reverse:true})
  for(let i=0;i<10;i++)sim.simulate(dt,0,-1)
  assert.ok(c.s<line)
  Object.assign(c,{v:16,reverse:false})
  for(let i=0;i<10;i++)sim.simulate(dt,0,1)
  assert.ok(c.s>line)
  assert.deepEqual(c.stageSplits,[first])
  c.d.out='Retired'
  assert.equal(sim.simulate(dt,0,1),'retired')
  assert.ok(c.finished&&!c.place&&!c.completed&&!c.v)
  assert.deepEqual(c.stageSplits,[first])
})

test('four overlapping crews keep separate controls, no contact, flags or pit requests',()=>{
  const room=sim.onlineRace({...setup,players:4})
  sim.green(10)
  const input=[
    {throttle:1,transmission:'clutch',clutch:true,box:'rally'},
    {throttle:1,transmission:'sequential'},
    {throttle:1},
    {throttle:1,transmission:'sequential'}
  ]
  assert.equal(sim.cars.length,4)
  assert.ok(sim.cars.every(c=>c.human&&!c.walk&&!c.s&&!c.t))
  for(let i=0;i<190;i++)room.step(dt,input)
  const [held,one,auto,two]=room.snapshot().cars.reverse()
  assert.ok(held.trans.clutch&&!held.s&&!held.v&&!held.order&&!held.pit)
  assert.ok(one.s>10&&one.s===two.s&&one.v===two.v&&auto.s>one.s)
  assert.equal(one.trans.mode,'sequential')
  assert.ok(!auto.trans)
  assert.ok(sim.cars.every(c=>!c.hazard&&!c.impact&&!c.d.out&&!sim.Flags.local(c,sim.cars,sim.clock,sim.L)))
  assert.ok(!room.ended())
})

test('the host carries slip through a jump without applying airborne steering or handbrake',()=>{
  const room=sim.onlineRace({...setup,players:2})
  sim.green(35)
  Object.assign(sim.me,{s:sim.worldTracks.spruce.jumps[0][0]-7,v:32})
  const input=[{turn:.94,throttle:1,handbrake:true,transmission:'sequential'},{throttle:1}]
  for(let i=0;i<30;i++)room.step(dt,input)
  const takeoff=room.snapshot().cars.at(-1)
  assert.ok(takeoff.jumpZ>0&&takeoff.slipAngle>.2&&!takeoff.handbrake)
  assert.equal(takeoff.trans.mode,'sequential')
  input[0].turn=-1
  for(let i=0;i<20;i++)room.step(dt,input)
  const [other,air]=room.snapshot().cars
  assert.ok(air.jumpZ>0&&air.v<takeoff.v&&!air.handbrake)
  assert.equal(air.slipAngle,takeoff.slipAngle)
  assert.ok(!other.jumpZ&&!other.slipAngle&&!other.trans)
})

test('the host interpolates same-tick finishes independent of grid order and excludes DNFs',()=>{
  const room=sim.onlineRace({...setup,players:4})
  sim.green(100)
  for(const c of sim.cars){
    Object.assign(c,{s:sim.L-(c.slot===0?.04:.24),v:30,stageSplits:[32000,68000]})
  }
  room.step(dt,[{},{},{},{disconnected:true}])
  const [first,a,b,dnf]=room.snapshot().cars.reverse()
  assert.ok(room.ended()&&first.finished&&a.finished&&b.finished&&dnf.finished)
  assert.ok(first.finishTime<a.finishTime&&a.finishTime===b.finishTime)
  assert.deepEqual([first.place,a.place,b.place],[1,2,2])
  assert.equal(first.stageSplits[2],Math.round(first.finishTime*1000))
  assert.ok(first.s===sim.L&&!first.v&&!first.u)
  assert.equal(dnf.d.out,'Disconnected')
  assert.equal(dnf.stageSplits.length,2)
  assert.equal(dnf.completed,0)
})

test('switching vehicles or omitting the next track leaves stage rules behind',()=>{
  for(const next of [{series:'formula'},{series:'prototype'},{track:undefined}]){
    solo()
    const c=solo({...next,event:'standard',mode:'trial'})
    assert.equal(sim.circuit,'spa')
    assert.ok(!sim.stage&&sim.timed?.mode==='trial'&&!c.stageSplits)
  }
})
