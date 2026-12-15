'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const source=readFileSync(join(__dirname,'../public/rumble.js'),'utf8')
function fixture(){
  const calls=[],env={circuit:'spa',L:7004,Pit:{side:1,open:-180,exit:150}}
  const api=runInNewContext(source+'\nRumble',env)
  let resets=0
  const pad={index:0,id:'test pad',connected:true,vibrationActuator:{
    effects:['dual-rumble'],
    playEffect(type,options){calls.push({type,...options});return Promise.resolve('complete')},
    reset(){resets++;return Promise.resolve('complete')}
  }}
  const car={id:5,v:65,pedal:1,t:0,s:313,yaw:0,steer:0,d:{tires:[0,0,0,0],suspension:[0,0,0,0]}}
  const tick=(hit=0,strength=1,dt=1/60)=>api.update(pad,car,hit,dt,strength)
  function run(seconds=1,hz=60){
    for(let i=0;i<seconds*hz;i++)api.update({...pad},{...car},0,1/hz,1)
  }
  return {api,env,pad,car,tick,run,calls,get resets(){return resets}}
}

test('clean laps are quiet, braking and spins use different motors, and effects are bounded across refresh rates',()=>{
  for(const hz of [30,60,120,240]){
    const {car,run,calls}=fixture()
    run(1,hz)
    assert.equal(calls.length,0)
    car.pedal=-1
    run(1,hz)
    assert.ok(calls.length>3&&calls.length<=12)
    assert.ok(calls[0].strongMagnitude>calls[0].weakMagnitude)
    calls.length=0
    car.pedal=0;car.sliding=true;car.tireSlip=.95
    run(1,hz)
    assert.ok(calls.length>3&&calls.length<=12)
    for(const effect of calls){
      assert.equal(effect.type,'dual-rumble')
      assert.ok(effect.duration>0&&effect.duration<=65)
      assert.ok(effect.weakMagnitude>effect.strongMagnitude)
      assert.ok(effect.weakMagnitude<=1&&effect.strongMagnitude>=0)
    }
  }
})
test('curbs follow the wheel tracks and exclude apron paint and pit entry',()=>{
  const {car,tick,api,env,calls}=fixture()
  car.t=7.8
  tick()
  assert.ok(calls[0].weakMagnitude>.25)
  api.stop();car.t=-7.8;tick()
  assert.equal(calls.length,2)
  api.stop();car.t=7.8;car.s=7004-96;tick()
  assert.equal(calls.length,2)
  car.t=-7.8;car.s=550
  for(const course of ['indy','talladega']){
    env.circuit=course
    tick()
  }
  assert.equal(calls.length,2)
  car.gravel=true
  tick()
  assert.ok(calls.at(-1).duration>calls[0].duration)
})
test('an impact reaches a retired car once, an online decay stays quiet, and settings scale both motors',()=>{
  const g=fixture(),{tick,api,pad,calls,car}=g
  car.d.out='Chassis failure'
  car.v=0
  car.impact=1
  tick(1,.5)
  assert.equal(calls.length,1)
  assert.equal(calls[0].strongMagnitude,.5)
  assert.equal(calls[0].weakMagnitude,.375)
  assert.ok(calls[0].duration>150)
  for(let i=0;i<90;i++){
    if(i%3===0)car.impact=Math.max(0,1-i/30)
    tick()
  }
  assert.equal(calls.length,1)
  api.stop()
  assert.equal(g.resets,1)
  tick(1,0)
  assert.equal(calls.length,1)
  assert.ok(api.test(pad,.6))
  assert.ok(calls.at(-1).duration>100)
  assert.equal(api.test(pad,0),false)
  assert.equal(g.resets,2)
})
test('punctures beat faster at speed, bent suspension reacts under load and a cut engine stops feedback',()=>{
  const {api,car,tick,run,calls}=fixture()
  car.d.tires[0]=.75;car.tireSlip=.64;car.v=20
  run(2)
  const slow=calls.length
  assert.ok(slow>=5)
  car.v=80;calls.length=0;run(2)
  assert.ok(calls.length>slow)
  api.stop();calls.length=0
  car.tireSlip=0;car.d.tires[0]=0;car.d.suspension[2]=.7
  run()
  assert.equal(calls.length,0)
  car.steer=.8
  tick()
  assert.ok(calls[0].strongMagnitude>.2)
  api.stop();calls.length=0
  car.steer=0;car.d.engine=.76;run()
  assert.ok(calls.length>0&&calls.length<5)
  car.engineOff=true;calls.length=0
  run()
  assert.equal(calls.length,0)
})
test('disconnect, seat changes and entry to pit or foot mode release the active motor',()=>{
  const g=fixture(),{pad,tick,car,calls}=g
  tick(.7)
  pad.connected=false;tick()
  assert.equal(g.resets,1)
  pad.connected=true;tick(.45)
  pad.index=1;tick(1)
  assert.equal(g.resets,2)
  car.walk={};tick()
  assert.equal(g.resets,3)
  car.walk=null;tick(.4)
  car.pit={phase:'entry'};tick(.7)
  assert.equal(g.resets,4)
  assert.equal(calls.length,4)
})
test('legacy pulses and unavailable, disconnected, or rejected actuator methods are safe',async()=>{
  const {api,pad,car,run}=fixture()
  assert.ok(!api.supported(null)&&!api.test({}))
  assert.ok(!api.test({vibrationActuator:{effects:['unsupported'],playEffect(){}}}))
  const effects=[]
  const pulse={hapticActuators:[{pulse(v,ms){effects.push([v,ms])}}]}
  assert.ok(api.test(pulse,.5))
  api.stop()
  assert.deepEqual(effects,[[.325,170],[0,0]])
  const blocked={vibrationActuator:{playEffect(){throw new Error('unavailable')}}}
  assert.equal(api.test(blocked),false)
  api.stop()
  let attempts=0
  pad.vibrationActuator.playEffect=async()=>{attempts++;throw Error('device blocked')}
  pad.vibrationActuator.reset=async()=>{throw Error('unplugged')}
  car.tireSlip=1
  api.update(pad,car,0,.016,1)
  await Promise.resolve()
  run()
  assert.equal(attempts,1)
  api.stop()
})
