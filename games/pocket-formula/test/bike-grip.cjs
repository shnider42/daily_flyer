'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=name=>readFileSync(require.resolve('../public/'+name),'utf8')
const block=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(block.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,simulate,drive,canBox,canDriveIn,angle,point,Foot,Bike,Flags,ChaosDrive,onlineRace,
    get me(){return me},get cars(){return cars},get timed(){return timed},get L(){return L},
    green(){count=-1;clock=8}}
`)(undefined)
const dt=1/90
function rider(v=55,track='mugello',s=100,t=0){
  sim.reset('medium',()=>.5,{series:'bike',track,mode:'sprint'})
  sim.green()
  return Object.assign(sim.me,{s,v,t})
}
function input(c,n,turn,throttle,boost=false){
  for(let i=0;i<n;i++)sim.drive(c,dt,turn,throttle,boost)
}
test('hard braking before leaning stays upright, grabbing it mid-corner washes out the front',()=>{
  const a=rider()
  input(a,52,0,-1)
  assert.ok(!a.moto.crash&&a.moto.front<.1)
  input(a,32,.72,.3)
  assert.ok(!a.moto.crash)
  for(const side of [-1,1]){
    const b=rider()
    input(b,25,side,-1)
    assert.ok(b.moto.front>.3&&!b.moto.crash)
    input(b,24,side,-1)
    assert.equal(b.moto.crash,'low')
    assert.equal(b.moto.side,side)
    assert.ok(!b.d.out&&!b.walk)
  }
})
test('an early release saves a near washout, sustained lean alone can exceed grip at speed',()=>{
  const a=rider()
  input(a,23,1,-1)
  const front=a.moto.front
  input(a,26,0,0)
  assert.ok(!a.moto.crash&&a.moto.front<front*.25)
  const b=rider(84)
  input(b,72,1,0)
  assert.equal(b.moto.crash,'low')
})
test('snap closure with a spinning rear kicks the rider up, while a measured roll-off saves the bike',()=>{
  for(const abrupt of [false,true]){
    const c=rider(65)
    input(c,55,-1,1)
    assert.ok(c.moto.slip<-.62&&!c.moto.crash)
    assert.ok(c.slipAngle<-.15)
    if(abrupt){
      input(c,14,-1,0)
      assert.equal(c.moto.crash,'high')
      assert.ok(c.moto.rider.z>.85&&c.moto.rider.vz>0)
      assert.ok(Math.abs(c.t-c.moto.rider.t)>.15)
    }else{
      for(let i=0;i<18;i++)input(c,1,0,1-i/18)
      assert.ok(!c.moto.crash&&Math.abs(c.moto.slip)<.32)
    }
  }
})
test('a bike can run straight through a gravel trap, but a loaded tire digs in',()=>{
  const pavement=rider(54,'spa',186)
  input(pavement,43,-1,0)
  assert.ok(!pavement.gravel&&!pavement.moto.crash)
  const straight=rider(54,'spa',186,-10.7)
  input(straight,43,0,0)
  assert.ok(straight.gravel&&!straight.moto.crash&&straight.v<pavement.v-10)
  const loose=rider(54,'spa',186,-10.7)
  input(loose,43,-1,0)
  assert.equal(loose.moto.crash,'low')
})
test('headshake needs a disturbance and can be damped before it grows',()=>{
  for(const v of [35,78]){
    const c=rider(v)
    input(c,40,0,1)
    assert.equal(c.moto.wobble,0)
    for(let i=0;i<24;i++)input(c,1,i%12<6?.85:-.85,1)
    const peak=c.moto.wobble
    assert.ok(v===35?peak===0:peak>.7)
    input(c,46,0,0)
    assert.ok(!c.moto.crash&&c.moto.wobble<.35)
  }
  const shaken=rider(78)
  for(let i=0;i<70;i++)input(shaken,1,i%12<6?.85:-.85,1)
  assert.equal(shaken.moto.crash,'low')
})
test('setting a wheelie down crooked at speed upsets the steering',()=>{
  const a=rider(71)
  input(a,20,0,1,true)
  assert.ok(a.boosting)
  input(a,1,0,1)
  const calm=a.moto.wobble
  const b=rider(71)
  input(b,20,0,1,true)
  input(b,1,.75,1)
  assert.ok(!b.boosting&&b.moto.wobble>calm+.35)
})
test('rider and bike slide under momentum, ignore drive while down, then remount in place',()=>{
  const c=rider(51)
  for(let i=0;i<50;i++)sim.simulate(dt,1,-1)
  assert.equal(sim.timed.dirty,'Rider down')
  assert.ok(c.skating&&c.moto.crash)
  const start=c.s,v=c.v
  for(let i=0;i<48;i++)sim.simulate(dt,-1,1,null,{turn:-1,throttle:1,boost:true})
  assert.ok(c.s>start+7&&c.v<v)
  assert.ok(!c.boosting&&c.pedal===0)
  assert.ok(c.moto.rider.z===0&&Math.hypot(c.t-c.moto.rider.t,c.s-c.moto.rider.s)>.3)
  assert.ok(!sim.canDriveIn(c)&&!sim.canBox(c))
  for(let i=0;i<500&&c.v>0;i++)sim.simulate(dt,0,0)
  const stopped=c.s
  c.engineOff=true
  assert.ok(!sim.Foot.canExit(c))
  c.engineOff=false
  for(let i=0;i<135&&c.moto?.crash;i++)sim.simulate(dt,0,0)
  assert.ok(!c.moto?.crash&&!c.skating&&!c.walk&&!c.d.out)
  assert.ok(Math.abs(stopped-c.s)<.01&&c.v===0)
  sim.simulate(dt,0,1)
  assert.ok(c.v>0)
})
test('traffic is warned and AI abstains from a wheelie or kick while unsettled',()=>{
  sim.reset('medium',()=>.5,{series:'chaos',track:'mugello',gridSize:22,drivers:[4]})
  sim.green()
  const c=Object.assign(sim.me,{s:100,t:0,v:52}),ai=sim.cars.find(b=>!b.human&&b.kind==='bike')
  input(c,54,1,-1)
  assert.ok(c.moto.crash)
  Object.assign(ai,{s:c.s-62,t:0,v:42})
  sim.Flags.step(sim.cars,8,sim.L)
  assert.equal(c.hazard,2)
  assert.ok(ai.doubleGap<70)
  Object.assign(ai,{s:260,t:0,doubleGap:Infinity,yellowGap:Infinity,moto:{wobble:.62,risk:.87}})
  ai.chaos.rush=true;ai.chaos.think=0
  sim.ChaosDrive.step(ai,dt,0,1,1,1,false)
  assert.ok(!ai.boosting&&!ai.bash&&!ai.chaos.rush)
  sim.Bike.impact(c,30)
  assert.ok(!c.chaos.fall,'a second impact cannot eject the same rider twice')
})
test('repeatable inputs give the same crash and recovery with or without network seats',()=>{
  const simulate=online=>{
    const room=online?sim.onlineRace({series:'bike',level:'medium',track:'mugello',noAI:true,players:2}):null
    const c=online?Object.assign(sim.me,{s:100,v:50,t:0}):rider(50)
    sim.green()
    if(room)sim.cars[0].s=540
    const out=[]
    for(let i=0;i<440;i++){
      const cmd=i<55?{turn:1,throttle:-1}:{turn:0,throttle:.4}
      if(room)room.step(dt,[cmd,{turn:0,throttle:0}])
      else sim.simulate(dt,cmd.turn,cmd.throttle)
      if(!(i%10))out.push([c.s,c.t,c.yaw,c.v,c.moto?.crash,c.moto?.down])
    }
    assert.ok(out.some(row=>row[4])&&!c.moto?.crash)
    return out
  }
  assert.deepEqual(simulate(false),simulate(true))
})
