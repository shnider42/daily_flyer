'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','midway','freeride','kart','rescue','music','race']
  .map(n=>readFileSync(require.resolve('../public/'+n+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {Midway,Kart,Foot,onlineRace,reset,get cars(){return cars}}
`)()
const dt=1/90
const {Midway,Kart,Foot}=sim

function room(){
  sim.reset('medium',()=>.93,{track:'indy',series:'formula',online:true,players:4,noAI:true,footStart:true})
  const cars=sim.cars,[driver,rival,runner]=cars
  for(const c of [driver,rival]){
    Foot.step(c,dt,{action:'comet',actionSeq:1},cars)
    Object.assign(c.kart,{park:true,s:-90,t:-60,yaw:0})
  }
  const tick=(n=1)=>{for(let i=0;i<n;i++)Midway.step(cars,dt)}
  return {driver,rival,runner,cars,tick}
}

test('a park serve follows the nose and carries a sideways dodge through the turn',()=>{
  const {driver,tick}=room(),k=driver.kart
  Object.assign(k,{yaw:Math.PI/2,v:18,u:4,vz:3,z:4})
  Midway.serve(driver)
  const b=driver.midway.ball,snap=Midway.snapshot(driver).ball
  assert.ok(b.park&&snap.park)
  assert.equal(b.s,k.s)
  assert.ok(b.t>k.t+2&&b.v< -3&&b.u>18&&b.rise>6)
  tick(8)
  Midway.serve(driver)
  assert.equal(driver.midway.ball,b)
  assert.ok(b.s<snap.s&&b.t>snap.t)
  // The track renderer must skip the ball even when its owner changes worlds.
  Midway.draw(null,[driver],driver,0,null)
  tick(630)
  assert.equal(Midway.snapshot(driver),null)
})

test('park and circuit balls do not hit drivers, race cars or Comets in the other world',()=>{
  const {driver,rival,runner,cars,tick}=room()
  Midway.serve(driver)
  const b=driver.midway.ball
  Object.assign(b,{s:15,t:0,z:2,v:0,u:0,rise:-1,age:1,lock:0})
  Object.assign(runner.walk,{s:15,t:0,speed:4})
  assert.equal(Midway.prompt(runner,cars).label,'Beach ball')
  tick()
  assert.equal(b.hits,0)
  assert.equal(runner.crew.points,0)
  Object.assign(rival.kart,{s:15,t:0,v:20,park:false})
  Object.assign(runner,{s:15,t:0,v:25})
  b.z=1
  tick()
  assert.equal(b.lock,0)
  assert.equal(rival.crew.points,0)
  // Reverse the roles. A ball launched by a person stays on their circuit.
  driver.midway=null
  runner.v=0
  Midway.toss(runner,cars)
  const roadBall=runner.midway.ball
  Object.assign(roadBall,{v:0,u:0,z:1})
  rival.kart.park=true
  tick()
  assert.equal(roadBall.lock,0)
  assert.equal(rival.crew.points,0)
})

test('a park volley credits the hitter, rewards a directional flip and obeys the contact lock',()=>{
  const {driver,rival,tick}=room(),k=rival.kart
  Midway.serve(driver)
  const b=driver.midway.ball
  Object.assign(k,{s:15,t:0,v:20,z:3,vz:3,yaw:Math.PI/2})
  function strike(){
    Object.assign(b,{s:k.s,t:k.t,z:4,v:0,u:0,rise:0,lock:0})
    tick()
    assert.equal(b.last,rival.id)
  }
  strike()
  const ordinary=b.u,lift=b.rise
  Object.assign(k,{flip:.4,flipX:.6,flipY:.8})
  strike()
  assert.ok(b.v< -8&&b.u>ordinary+10&&b.rise>lift)
  tick(3)
  assert.equal(k.hits,2)
  assert.equal(k.aerials,2)
  assert.equal(rival.crew.points,6)
  assert.equal(driver.crew.points,0)
})

test('empty, rebooting and ejected Comets cannot launch or strike balls',()=>{
  const {driver,rival,tick}=room(),k=rival.kart
  Midway.serve(driver)
  const b=driver.midway.ball
  Object.assign(k,{s:15,t:0,v:30})
  for(const state of [{burst:.05},{pilot:{}},{reboot:1},{occupied:false}]){
    Object.assign(k,{occupied:true,burst:0,pilot:null,reboot:0},state)
    Midway.serve(rival)
    assert.ok(!rival.midway?.ball)
    Object.assign(b,{s:15,t:0,v:0,u:0,rise:0,z:1,lock:0})
    tick()
    assert.equal(b.lock,0)
  }
  assert.equal(k.hits,0)
})

test('both pairs of park fences rebound the ball without wrapping onto the circuit',()=>{
  const {driver,tick}=room()
  Midway.serve(driver)
  const b=driver.midway.ball
  for(const a of [-1,1])for(const d of [-1,1]){
    Object.assign(b,{s:a*(Kart.parkS-.6),t:d*(Kart.parkT-.6),v:a*34,u:d*26,z:6})
    tick()
    assert.ok(b.v*a<0&&b.u*d<0)
    assert.ok(Math.abs(b.s)<Kart.parkS&&Math.abs(b.t)<Kart.parkT)
    tick(20)
    assert.ok(Math.abs(b.s)<Kart.parkS-3&&Math.abs(b.t)<Kart.parkT-3)
  }
})

test('ramp contact adds lift and counts as a ground strike until airborne',()=>{
  const {driver,rival,tick}=room()
  Midway.serve(driver)
  const b=driver.midway.ball,k=rival.kart,r=Kart.ramps[0]
  const floor=Kart.floor(r.s,r.t)
  assert.ok(floor>.75)
  Object.assign(b,{s:r.s,t:r.t,z:floor+.561,v:14*Math.cos(r.yaw),u:14*Math.sin(r.yaw),rise:-1})
  tick()
  assert.ok(b.z>=Kart.floor(b.s,b.t)+.56&&b.rise>1)
  Object.assign(k,{s:r.s,t:r.t,z:floor,v:12})
  Object.assign(b,{s:r.s,t:r.t,z:floor+1,v:0,u:0,rise:0,lock:0})
  tick()
  assert.equal(k.hits,1)
  assert.equal(k.aerials,0)
  assert.equal(rival.crew.points,1)
})

test('low shots ricochet from the rear and side faces of every launch ramp',()=>{
  const {driver,tick}=room()
  Midway.serve(driver)
  const b=driver.midway.ball
  for(const r of Kart.ramps){
    const c=Math.cos(r.yaw),d=Math.sin(r.yaw)
    for(const [nx,ny,length] of [[c,d,r.length],[-d,c,r.width],[d,-c,r.width]]){
      Object.assign(b,{s:r.s+nx*(length*.5+.1),t:r.t+ny*(length*.5+.1),
        v:-18*nx,u:-18*ny,z:.9,rise:0})
      tick()
      assert.ok(b.v*nx+b.u*ny>10&&b.z<1)
      assert.equal(Kart.floor(b.s,b.t),0)
    }
  }
})

test('a high Comet serve can clear the circuit wall before dropping back into play',()=>{
  const {driver,tick}=room(),k=driver.kart
  const s=140,wall=Foot.wall(s,1)
  Object.assign(k,{park:false,s,t:wall-1.9,v:18,yaw:Math.PI/2,z:3})
  Midway.serve(driver)
  const b=driver.midway.ball
  assert.ok(!b.park&&b.t>wall)
  tick(15)
  assert.ok(b.t>wall&&b.t<Kart.airLimit(s,1))
  Object.assign(b,{z:1.39,rise:-2})
  tick()
  assert.ok(b.t<wall&&b.u<0)
})

test('a parked pilot can serve and follow with throttle, boost or a flip in the room simulation',()=>{
  for(const follow of ['drive','boost','flip'])for(const wait of [0,18,36]){
    const game=sim.onlineRace({track:'indy',series:'stock',players:2,noAI:true,footStart:true,level:'medium'})
    const idle={turn:0,throttle:0}
    let seq=1
    const tick=(action=null,throttle=0,boost=false)=>game.step(dt,[{action,actionSeq:seq++,turn:0,throttle,boost},idle])
    tick('comet');tick('park');tick('fun')
    assert.ok(game.snapshot().cars.at(-1).midway.ball.park)
    for(let i=0;i<wait;i++)tick()
    for(let i=0;i<115;i++)tick(i===0&&follow==='flip'?'flip':null,1,follow==='boost')
    const c=game.snapshot().cars.at(-1)
    assert.ok(c.kart.hits>=1,follow+' after '+wait+' ticks')
    assert.equal(c.kart.aerials>0,follow!=='drive',follow+' after '+wait+' ticks')
  }
})
