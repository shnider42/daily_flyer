'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {LENGTHS}=require('../server/boards.cjs')
const read=name=>readFileSync(require.resolve('../public/'+name),'utf8')
const block=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(block.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,simulate,drive,point,angle,gravel,
    green(){count=-1},get me(){return me},get cars(){return cars},
    get track(){return circuit},get length(){return L}}
`)(undefined)
const dt=1/90

for(const series of ['prototype','rally','atv','tuner']){
  test(series+' launches a full single-class field on every circuit',()=>{
    for(const [track,length] of Object.entries(LENGTHS)){
      sim.reset('medium',()=>.6,{series,track,drivers:[10],gridSize:22})
      assert.equal(sim.track,track)
      assert.equal(sim.length,length)
      const {cars,me}=sim
      assert.equal(cars.length,22)
      assert.equal(new Set(cars.map(c=>c.number)).size,22)
      assert.ok(cars.every(c=>c.kind===series&&!c.stock&&(c.human||c.style?.note)),track)
      const grid=cars.map(c=>c.s)
      sim.simulate(dt,0,1)
      assert.deepEqual(cars.map(c=>c.s),grid)
      sim.green()
      for(let i=0;i<60;i++)sim.simulate(dt,0,1)
      assert.ok(me.human&&me.v>0,track)
      for(const [i,c] of cars.entries()){
        assert.ok(c.s>grid[i]&&c.v>0&&!c.d.out,track+' #'+c.number)
        assert.ok([c.s,c.t,c.v,c.u,c.yaw].every(Number.isFinite),track)
      }
    }
  })
}

// Test actual road sections. Keep the starting speed, tires, damage, driver
// and pedal input identical. Read world heading so a tighter bend cannot
// masquerade as extra steering authority.
const sections={
  asphalt:['endurance',120],
  gravel:['forest',1100],
  dirt:['forest',1570],
  sand:['mesa',1760]
}
function solo(series,track,s,v){
  sim.reset('medium',()=>.5,{series,track,mode:'sprint'})
  sim.green()
  return Object.assign(sim.me,{s,v,t:0,u:0,yaw:0})
}
function sample(series,surface,throttle,v=24){
  const [track,s]=sections[surface]
  const c=solo(series,track,s,v)
  const before=sim.point(s).a
  sim.drive(c,dt,.9,throttle)
  assert.equal(c.surface,surface)
  assert.ok(!c.gravel&&!c.jumpZ&&!c.d.out)
  return {accel:(c.v-v)/dt,turn:sim.angle(sim.point(c.s).a+c.yaw-before)/dt}
}
function response(series,surface){
  const coast=sample(series,surface,0)
  const full=sample(series,surface,1)
  const stop=sample(series,surface,-1)
  // Subtract coasting losses so sand drag never counts as better brakes.
  return {accel:full.accel,brake:coast.accel-stop.accel,turn:coast.turn}
}

test('rally keeps drive, braking and steering on loose roads and still works on asphalt',()=>{
  const road=response('rally','asphalt')
  assert.ok(road.accel>7&&road.brake>15&&road.turn>0)
  for(const surface of ['dirt','gravel']){
    const rally=response('rally',surface),formula=response('formula',surface)
    assert.ok(rally.accel>formula.accel+2)
    assert.ok(rally.brake>formula.brake*1.2)
    assert.ok(rally.turn>formula.turn*1.4)
    assert.ok(rally.accel>road.accel*.65&&rally.turn>road.turn*.7)
  }
})

test('the prototype favors paved straights and stays responsive at high speed',()=>{
  const paved=response('prototype','asphalt'),dirt=response('prototype','dirt')
  assert.ok(paved.accel>dirt.accel+3&&paved.brake>dirt.brake*1.4&&paved.turn>dirt.turn*1.4)
  const fast=sample('prototype','asphalt',1,85)
  const formula=sample('formula','asphalt',1,85)
  assert.ok(fast.accel>formula.accel&&fast.turn>formula.turn)
})

test('quad tires keep pulling and turning in the sand at Red Mesa',()=>{
  const quad=response('atv','sand'),formula=response('formula','sand')
  assert.ok(quad.accel>2&&quad.accel>formula.accel)
  assert.ok(quad.brake>formula.brake&&quad.turn>formula.turn*1.8)
})

test('a hovering pod ignores road materials, grades, slicks and off-track gravel',()=>{
  for(const throttle of [-1,0,1]){
    const reference=sample('pod','asphalt',throttle)
    for(const name of ['gravel','dirt','sand']){
      const current=sample('pod',name,throttle)
      assert.ok(Math.abs(reference.accel-current.accel)<1e-8,name)
      assert.ok(Math.abs(reference.turn-current.turn)<1e-8,name)
    }
  }
  const run=t=>{
    const c=solo('pod','spa',200,40)
    c.t=t
    if(t)c.slick=2
    assert.equal(sim.gravel(c.s,c.t),!!t)
    const start=sim.point(c.s).a
    sim.drive(c,dt,.7,1,true)
    assert.ok(!c.gravel&&c.boosting&&c.wear.every(w=>w===0))
    return [c.v,sim.angle(sim.point(c.s).a+c.yaw-start)]
  }
  const center=run(0),trap=run(-11)
  assert.ok(center.every((x,i)=>Math.abs(x-trap[i])<1e-8))
})

test('both Mesa lips launch a moving ATV, disconnect tire forces in flight and restore them on landing',()=>{
  for(const lip of [164,2472]){
    const c=solo('atv','mesa',lip,28)
    sim.simulate(dt,0,1)
    assert.ok(c.jumpZ>0&&c.jumpPitch>0)
    const wear=c.wear.slice(),heading=sim.point(c.s).a+c.yaw
    let peak=0,descending=false
    for(let i=0;i<180&&c.jumpZ>0;i++){
      peak=Math.max(peak,c.jumpZ)
      if(c.jumpPitch<0)descending=true
      const speed=c.v
      sim.simulate(dt,1,1)
      if(c.jumpZ>0){
        assert.ok(c.v<=speed)
        assert.ok(Math.abs(sim.angle(sim.point(c.s).a+c.yaw-heading))<1e-8)
        assert.deepEqual(c.wear,wear)
      }
    }
    assert.ok(peak>.25&&descending&&!c.jumpZ&&!c.jumpPitch&&!c.d.out)
    const landed=c.v
    sim.simulate(dt,0,-1)
    assert.ok(c.v<landed&&c.wear.some((w,i)=>w>wear[i]))
    for(const [series,speed] of [['pod',28],['atv',7]]){
      const other=solo(series,'mesa',lip,speed)
      sim.simulate(dt,0,1)
      assert.ok(!other.jumpZ)
    }
  }
})

function corner(series,compound='medium',track='forest',s=1570,v=25){
  sim.reset('medium',()=>.6,{series,track,compounds:[compound],gridSize:6,laps:3})
  sim.green()
  return Object.assign(sim.me,{s,v,t:0,u:0,yaw:0})
}
function pulse(c,ticks,turn,gas,handbrake=false){
  for(let i=0;i<ticks;i++)sim.drive(c,dt,turn,gas,false,{handbrake})
  return c.slipAngle
}

for(const series of ['formula','stock','prototype','rally']){
  test(series+' rotates over its velocity vector on loose ground, with or without a handbrake',()=>{
    for(const surface of ['asphalt','dirt','gravel','sand']){
      const [track,s]=sections[surface]
      const run=(lock,side)=>{
        const c=corner(series,'medium',track,s)
        pulse(c,30,side*.94,.85,lock)
        assert.ok(!c.wallLock&&!c.skating&&!c.d.out)
        assert.equal(c.handbrake,lock)
        assert.ok(Number.isFinite(c.slipAngle))
        // Measure actual displacement independently of yaw and the HUD.
        const p=sim.point(c.s,c.t)
        pulse(c,1,side*.94,.85,lock)
        const q=sim.point(c.s,c.t)
        const path=Math.atan2(q.y-p.y,q.x-p.x)
        const body=q.a+c.yaw
        const slip=sim.angle(body-path)
        assert.ok(Math.abs(slip-c.slipAngle)<.04,JSON.stringify([surface,slip,c.slipAngle]))
        return {angle:slip*side,speed:c.v}
      }
      for(const side of [1,-1]){
        const power=run(false,side),locked=run(true,side)
        if(surface==='asphalt')assert.ok(Math.abs(power.angle)<.02)
        else assert.ok(power.angle>.075,surface)
        assert.ok(locked.angle>power.angle+.17)
        assert.ok(locked.speed<power.speed-1)
      }
    }
  })
}
test('Rally tread shares the slide but grips sooner on release and cedes grip on pavement',()=>{
  function result(tire,steer){
    const c=corner('rally',tire)
    const turn=pulse(c,30,.94,.85),speed=c.v
    const slide=pulse(c,10,.94,.85,true)
    const recovered=pulse(c,18,steer,0)
    assert.ok(!c.handbrake&&turn>.08&&slide>turn)
    return {turn,speed,slide,recovered}
  }
  const road=result('medium',0),rally=result('rally',0),caught=result('rally',-.45)
  assert.ok(rally.turn<road.turn&&rally.speed>road.speed)
  assert.ok(rally.recovered/rally.slide<.8*road.recovered/road.slide)
  assert.ok(Math.abs(caught.recovered)<.62*rally.recovered)
  const asphalt=tire=>pulseHeading(corner('rally',tire,'endurance',120))
  function pulseHeading(c){
    const start=sim.point(c.s).a
    pulse(c,20,.86,.2)
    return sim.angle(sim.point(c.s).a+c.yaw-start)
  }
  assert.ok(asphalt('medium')>asphalt('rally'))
})
test('locking the rear axle straight ahead slows to a hold without steering or selecting reverse',()=>{
  const c=corner('rally','rally','endurance',120,12)
  const start=sim.point(c.s).a
  pulse(c,90,0,1,true)
  assert.ok(c.v<2&&c.handbrake)
  pulse(c,125,0,-1,true)
  assert.ok(!c.reverse&&!c.v&&!c.slipAngle)
  assert.ok(Math.abs(sim.angle(sim.point(c.s).a+c.yaw-start))<.001)
  assert.ok(c.wear[2]>c.wear[0])
  pulse(c,12,0,1)
  assert.ok(c.v>0&&!c.handbrake)
})
test('air, reverse, a pit visit and unsupported vehicles never retain a rear lock',()=>{
  const jump=corner('rally','rally','mesa',164,28)
  pulse(jump,1,.95,.8,true)
  assert.ok(jump.jumpZ>0&&!jump.handbrake&&!jump.slipAngle)
  const rev=corner('formula')
  rev.reverse=true;rev.v=3
  pulse(rev,2,.9,-1,true)
  assert.ok(rev.reverse&&!rev.handbrake&&!rev.slipAngle)
  for(const series of ['bike','pod','chariot','atv']){
    const c=corner(series)
    pulse(c,22,1,.9,true)
    assert.ok(!c.handbrake)
    if(series==='bike'){
      // A powered bike can slide on gravel. An unsupported handbrake
      // request must make no difference to either tire or to its path.
      const free=corner(series)
      pulse(free,22,1,.9,false)
      assert.ok(free.moto.slip>0&&free.slipAngle>0)
      for(const key of ['s','t','yaw','v','u','slipAngle','moto'])assert.deepEqual(c[key],free[key])
    }else assert.ok(!c.slipAngle)
  }
  const pit=corner('rally','rally','forest',0)
  Object.assign(pit,{s:sim.length-150,t:9,v:15,yaw:.12,slipAngle:.08,handbrake:true})
  pulse(pit,1,0,0,true)
  assert.ok(pit.pit?.manual&&!pit.handbrake&&!pit.slipAngle)
})
