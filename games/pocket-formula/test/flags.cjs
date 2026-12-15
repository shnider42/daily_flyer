'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const Flags=require('../public/flags.js')
const lap=4023
function car(id,s=0,t=0){
  return {id,s,t,v:65,u:0,yaw:0,d:{out:'',fire:false}}
}

test('no false starts, pit-lane warnings or yellows for a brief stop',()=>{
  const grid=Array.from({length:22},(_,i)=>({...car(i,-8*i),v:0}))
  for(const time of [0,.7,1.8,2.45]){
    Flags.step(grid,time,lap)
    assert.ok(grid.every(c=>c.hazard===0))
  }
  for(const c of grid)c.v=13
  Flags.step(grid,3,lap)
  grid[0].v=0
  grid[1].v=0;grid[1].pit={phase:'service'}
  grid[2].finished=true;grid[2].d.out='Disconnected'
  grid[3].t=17;grid[3].d.out='Engine failure'
  grid[4].impact=.08
  Flags.step(grid,4,lap)
  Flags.step(grid,4.5,lap)
  assert.ok(grid.every(c=>c.hazard===0))
  Flags.step(grid,4.7,lap)
  assert.equal(grid[0].hazard,2)
  assert.equal(grid[0].v,0)
  assert.equal(Flags.local(grid[0],grid,4.7,lap),null)
  assert.ok(grid.slice(1).every(c=>c.hazard===0))
  grid[0].v=12
  Flags.step(grid,5,lap)
  assert.equal(grid[0].hazard,2)
  Flags.step(grid,5.5,lap)
  assert.equal(grid[0].hazard,0)
})

test('impact, spin, obstruction and fire produce local warnings with a stable edge',()=>{
  const driver=car(0),other=car(1,70),cars=[driver,other]
  function level(now){
    Flags.step(cars,now,lap)
    return Flags.local(driver,cars,now,lap)?.level
  }
  other.impact=.66
  assert.equal(level(.8),1)
  other.impact=0;other.yaw=Math.PI/2
  assert.equal(level(1),2)
  other.t=8.7
  assert.equal(level(1.1),2)
  other.t=10;other.d.out='Wheel lost'
  assert.equal(level(1.2),1)
  other.d.fire=true
  assert.equal(level(2),2)
  driver.pit={phase:'lane'}
  assert.equal(level(2.1),undefined)
  driver.pit=null;driver.d.out='Powertrain failure'
  assert.equal(level(2.2),undefined)
})

test('nearest incident spans the lap seam, then gives a short green to drivers who passed it',()=>{
  for(const length of [3602,4023,7004]){
    const driver=car(1,length*3-80),mild=car(2,10,11),blocked=car(3,length+99)
    mild.d.out=blocked.d.out='Engine failure'
    const cars=[blocked,driver,mild]
    Flags.step(cars,10,length)
    assert.deepEqual(Flags.local(driver,cars,10,length),{level:1,distance:90,id:mild.id})
    driver.s=length*3+26
    assert.deepEqual(Flags.local(driver,cars,12,length),{level:2,distance:73,id:blocked.id})
    driver.s+=80
    assert.equal(Flags.local(driver,cars,14,length).distance,0)
    driver.s+=10
    assert.deepEqual(Flags.local(driver,cars,14.2,length),{level:0})
    assert.equal(Flags.local(driver,cars,16,length),null)
    assert.equal(Flags.local(car(4,500),cars,16,length),null)
  }
})

test('AI reduces speed progressively, never speeds up a slow corner and accelerates once clear',()=>{
  const driver=car(0),wreck=car(1,0),grid=[driver,wreck]
  wreck.d.out='Engine failure'
  function speed(distance,normal=81){
    driver.s=-distance
    Flags.step(grid,10,lap)
    return Flags.pace(driver,normal)
  }
  assert.equal(speed(345),81)
  assert.ok(speed(210)<81&&speed(210)>speed(90))
  assert.ok(speed(90)>speed(5))
  assert.ok(speed(5)>0&&speed(5)<30)
  assert.ok(speed(5,17)>0&&speed(5,17)<17)
  assert.equal(speed(-20),81)
  wreck.t=-11
  assert.ok(speed(5)>30&&speed(5)<50)
  assert.equal(speed(Flags.range(1)+1),81)
  assert.equal(driver.v,65)
})

test('double yellows follow a fallen driver on later laps independently of their car',()=>{
  const driver=car(0,lap*2-43),other=car(1,700)
  const cars=[driver,other]
  other.d.out='Driver hit'
  other.walk={s:7,t:-3,hit:true,safe:false,fall:1.4}
  for(const [now,s] of [[100,7],[101,15],[500,15]]){
    other.walk.s=s
    Flags.step(cars,now,lap)
    assert.equal(driver.doubleGap,43+s)
    assert.deepEqual(Flags.local(driver,cars,now,lap),{level:2,distance:43+s,id:other.id})
  }
  driver.s+=80
  Flags.step(cars,501,lap)
  assert.equal(driver.doubleGap,Infinity)
  assert.deepEqual(Flags.local(driver,cars,501,lap),{level:0})
  driver.s=lap*2+670
  Flags.step(cars,530,lap)
  assert.equal(driver.doubleGap,30)
  assert.equal(Flags.local(driver,cars,530,lap).distance,30)
})

test('both drivers receive the same incident via simulation snapshots and only approaching traffic sees yellow',()=>{
  const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race'].map(name=>
    readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')).join('\n')
  const sim=new Function(source+';return {onlineRace,get cars(){return cars},start(){count=0}}')()
  const race=sim.onlineRace({level:'medium',track:'indy',gridSize:6,laps:3})
  sim.start()
  const wreck=sim.cars[0]
  wreck.d.out='Wheel lost'
  sim.cars[4].s=120
  const input={turn:0,throttle:1}
  race.step(1/90,[input,input])
  const snap=race.snapshot()
  assert.equal(snap.cars[0].hazard,2)
  assert.equal(Flags.local(snap.cars[4],snap.cars,snap.clock,lap),null)
  assert.equal(Flags.local(snap.cars[5],snap.cars,snap.clock,lap).level,2)
  assert.ok(snap.cars[4].v>0&&snap.cars[5].v>0)
})
