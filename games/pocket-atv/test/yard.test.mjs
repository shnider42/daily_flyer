import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,rideMode,isRace,makeRings} from '../public/world.js'
import {railLength,trainSpeed,railAt,railDistance,trainAt,meetTrain} from '../public/rail.js'
import {createRider} from '../public/physics.js'
import {yardStep} from '../public/yard-ride.js'
import {readState,packState} from '../public/net.js'

const world=createWorld(2), dt=1/60, quiet=()=>{}
const near=(a,b,epsilon=.001)=>assert.ok(Math.abs(a-b)<epsilon,a+' ≠ '+b)

test('Train Yard is an open map, including in Chaos',()=>{
  assert.ok(world.open && world.limit===1300)
  assert.deepEqual(makeRings(world),[])
  assert.equal(world.route.length,0)
  assert.equal(rideMode(2,'race'),'free')
  assert.equal(rideMode(2,'chaos'),'chaos')
  for(const mode of ['race','chaos','free','style'])assert.ok(!isRace(2,mode))
})

test('A single nine-car consist runs a continuous level loop, including the seam',()=>{
  for(let distance=-1;distance<railLength+5;distance+=3){
    const p=railAt(distance),next=railAt(distance+1)
    near(railDistance(p.x,p.z),0)
    near(Math.hypot(p.x-next.x,p.z-next.z),1)
    near(world.height(p.x,p.z),0)
  }
  for(let t=0;t<400;t+=.5){
    const cars=trainAt(t),lap=trainAt(t+railLength/trainSpeed)
    assert.equal(cars.length,9)
    cars.forEach((p,i)=>{
      near(p.x,lap[i].x);near(p.z,lap[i].z)
      if(i)near(Math.hypot(cars[i-1].x-p.x,cars[i-1].z-p.z),17.5,.005)
    })
  }
})

test('Meet the train gives each rider a distinct, clear spot before the next pass',()=>{
  for(let t=0;t<400;t+=3){
    const riders=Array.from({length:6},(_,i)=>meetTrain(t,i))
    for(const [i,p] of riders.entries()){
      const lead=trainAt(t+6)[0]
      assert.ok(railDistance(p.x,p.z)<-18)
      const d=19+Math.floor(i/3)*4
      near(railDistance(p.x+Math.sin(p.yaw)*d,p.z-Math.cos(p.yaw)*d),0)
      assert.ok(Math.hypot(p.x-lead.x,p.z-lead.z)<25)
      assert.ok(riders.slice(i+1).every(q=>Math.hypot(q.x-p.x,q.z-p.z)>3.5))
      assert.ok(world.obstacles.every(o=>Math.hypot(o.x-p.x,o.z-p.z)>o.r+2))
      near(world.height(p.x,p.z),0)
    }
  }
})

test('Full throttle beats the train, a late crossing ejects, and both ramps clear the cars',()=>{
  for(const [x,delay] of [[0,0],[0,1],[-34,2.5],[34,2.5]]){
    const s=createRider(world)
    s.x=x;s.y=world.height(x,s.z)
    const events=[]
    let height, landed=false
    for(let i=1;i<=410;i++){
      yardStep(s,{gas:true},world,dt,(...args)=>events.push(args),i*dt+delay)
      if(s.z<=-1190 && height==null)height=s.y
      if(s.z<-1192&&!s.air&&!s.crash){landed=true;break}
      if(s.launched)break
    }
    if(delay===1){
      assert.ok(events.some(e=>e[1]==='Train strike'))
      assert.ok(s.launched && s.flight)
    }else{
      assert.ok(landed && !s.launched && !s.crash)
      if(x)assert.ok(height>6)
    }
  }
})

test('A clean landing stays aboard around bends and the rider carries momentum when jumping off',()=>{
  for(const i of [1,3]){
    const s=createRider(world),t=6+(900+i*17.5)/trainSpeed,p=trainAt(t)[i]
    Object.assign(s,{x:p.x,y:p.height+.01,z:p.z,yaw:p.yaw,vx:trainSpeed,vy:-1,vz:0,air:.5})
    yardStep(s,{},world,dt,quiet,t)
    assert.equal(s.deck?.index,i)
    for(let k=1;k<=1200;k++)yardStep(s,{action:k>1180},world,dt,quiet,t+k*dt)
    const car=trainAt(t+1200*dt)[i]
    near(s.x,car.x);near(s.z,car.z);near(s.y,car.height)
    const other=readState(packState(s))
    near(Math.hypot(other.vx,other.vz),trainSpeed,.02)
    yardStep(s,{},world,dt,quiet,t+1201*dt)
    assert.ok(!s.deck && s.air && !s.crash)
    near(Math.hypot(s.vx,s.vz),trainSpeed)
  }
})

test('A charged pop alongside the train can reach a flatbed from ground level',()=>{
  const s=createRider(world),yaw=Math.PI/2-.14
  Object.assign(s,{x:-52.5,y:0,z:-1186,yaw,speed:trainSpeed,charge:1,
    vx:trainSpeed*Math.sin(yaw),vz:-trainSpeed*Math.cos(yaw)})
  for(let k=1;k<=210;k++)yardStep(s,{},world,dt,quiet,6+k*dt)
  assert.equal(s.deck?.index,3)
  assert.ok(!s.crash && !s.air)
})
