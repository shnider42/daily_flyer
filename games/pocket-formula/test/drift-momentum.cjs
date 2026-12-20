'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=name=>readFileSync(require.resolve('../public/'+name),'utf8')
const block=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(block.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,drive,point,angle,green(){count=-1;clock=20},get me(){return me}}
`)(undefined)
const dt=1/90
function car(v=28){
  sim.reset('medium',()=>.6,{series:'rally',track:'forest',compounds:['rally'],gridSize:6,laps:3})
  sim.green()
  return Object.assign(sim.me,{s:1570,v,t:0,yaw:0,u:0})
}
function drive(c,ticks,wheel,pedal,command={}){
  for(let i=0;i<ticks;i++)sim.drive(c,dt,wheel,pedal,false,command)
}
const body=c=>sim.point(c.s).a+c.yaw

test('turn-in carries on after release, then opposite lock catches the slide',()=>{
  for(const side of [-1,1]){
    function run(steer){
      const c=car()
      drive(c,23,.94*side,1,{handbrake:true})
      const yaw=body(c),slip=c.slipAngle,speed=c.v
      const p=sim.point(c.s,c.t)
      drive(c,3,steer*side,0)
      const q=sim.point(c.s,c.t)
      const travel=Math.atan2(q.y-p.y,q.x-p.x)
      // Measure motion in the world so rotating the sprite alone can't pass.
      assert.ok(sim.angle(body(c)-yaw)*side>.03)
      assert.ok((c.slipAngle-slip)*side>.02)
      assert.ok(sim.angle(body(c)-travel)*side>.3)
      assert.ok(c.v<speed&&c.v>.96*speed)
      drive(c,15,steer*side,0)
      assert.ok(!c.handbrake&&!c.skating&&!c.wallLock)
      return {slip:Math.abs(c.slipAngle),speed:c.v,across:c.u*side}
    }
    const free=run(0),caught=run(-.5)
    assert.ok(caught.slip<.5*free.slip)
    assert.ok(caught.across>0&&caught.across<free.across)
    assert.ok(caught.speed>free.speed)
  }
})

test('power holds the tail out only with the clutch engaged',()=>{
  function exit(pedal,clutch){
    const c=car()
    drive(c,23,.94,1,{handbrake:true,transmission:'clutch'})
    drive(c,27,0,pedal,{transmission:'clutch',clutch})
    return {slip:c.slipAngle,speed:c.v}
  }
  const coast=exit(0,true),freeRev=exit(1,true),power=exit(1,false)
  assert.deepEqual(coast,freeRev)
  assert.ok(power.slip>coast.slip*1.4&&power.speed>coast.speed)
})

test('over-rotating transfers both velocity and yaw rate into a spin',()=>{
  const c=car(38)
  for(let i=0;i<75;i++){
    const yaw=body(c),travel=yaw-c.slipAngle,speed=c.v
    drive(c,1,.94,1,{handbrake:true})
    if(!c.skating)continue
    const path=sim.point(c.s).a+Math.atan2(c.u,c.skating.along)
    assert.ok(Math.abs(sim.angle(path-travel))<.02)
    assert.ok(Math.abs(Math.hypot(c.u,c.skating.along)-c.v)<1e-6&&c.v<=speed)
    assert.ok(c.skating.rate>1&&Math.abs(c.skating.rate-sim.angle(body(c)-yaw)/dt)<.01)
    assert.ok(!c.slipAngle&&!c.handbrake&&!c.driftMotion)
    const before=body(c)
    drive(c,3,0,0)
    assert.ok(sim.angle(body(c)-before)>.03)
    return
  }
  assert.fail('held lock never broke rear grip')
})
