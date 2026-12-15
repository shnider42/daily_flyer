'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race','rumble']
  .map(file=>readFileSync(join(__dirname,'../public',file+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,simulate,at,point,collide,Speedway,drive,Rumble,
    get track(){return circuit},get L(){return L},get cars(){return cars},
    get me(){return me},get count(){return count},get clock(){return clock},
    get flag(){return caution},get contacts(){return contacts}}
`)()
const dt=1/90
const tracks=['spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma']
function grid(track,series){
  sim.reset('hardcore',()=>.62,{track,series,gridSize:22})
  assert.equal(sim.track,track)
}

for(const track of tracks)test(track+' fields both series with their own launch, car count and start speed',()=>{
  for(const series of ['stock','formula']){
    grid(track,series)
    const stock=series==='stock',oval=track==='indy'||track==='talladega'
    const start=sim.me.s,roll=stock?(oval?48:18):0
    assert.equal(sim.cars.length,stock?33:22)
    assert.equal(sim.count,stock?4:6.24)
    assert.ok(sim.cars.every(c=>!!c.stock===stock&&c.v===roll))
    for(let n=0;n<90;n++)sim.simulate(dt,1,-1)
    assert.equal(sim.clock,0)
    assert.ok(Math.abs(sim.me.s-start-roll)<1e-6)
    assert.equal(sim.me.steer,0)
    while(sim.count>0)sim.simulate(dt,0,1)
    for(let n=0;n<360;n++)sim.simulate(dt,0,1)
    assert.ok(sim.me.v>roll+16)
    assert.ok(sim.cars.every(c=>c.s>start&&!c.d.out&&!c.d.broken&&!c.d.body))
    assert.equal(sim.flag,null)
    if(stock)assert.ok(sim.me.tow>0)
  }
})

test('Suzuka traffic crosses on separate decks but collides on the same road',()=>{
  for(const series of ['stock','formula']){
    grid('suzuka',series)
    let above,below,dist=Infinity
    const bridge=[],under=[]
    for(let s=0;s<sim.L;s++){
      if(sim.at(s).bridge)bridge.push(s)
      if(sim.at(s).underpass)under.push(s)
    }
    for(const i of bridge)for(const j of under){
      const a=sim.point(i),b=sim.point(j)
      const d=Math.hypot(a.x-b.x,a.y-b.y)
      if(d<dist){above=i;below=j;dist=d}
    }
    assert.ok(dist<1.2)
    const [a,b]=sim.cars
    for(const c of sim.cars)c.finished=c.id>=2
    Object.assign(a,{s:above,t:0,v:75})
    Object.assign(b,{s:below,t:0,v:45})
    sim.collide()
    assert.equal(sim.contacts.size,0)
    assert.equal(a.s,above)
    assert.equal(b.s,below)
    b.s=above+4.9
    sim.collide()
    assert.equal(sim.contacts.size,1)
    assert.ok(b.s-a.s>=5.1)
  }
})

test('a stock car on a road course feels the kerb, gravel drag, draft and yellow limiter',()=>{
  grid('spa','stock')
  const a=sim.me,b=sim.cars[0],rumbles=[]
  for(const c of sim.cars)c.finished=c!==a&&c!==b
  Object.assign(a,{s:325,t:7.8,v:52,pedal:.1})
  sim.Rumble.update({id:'pad',index:0,vibrationActuator:{playEffect:(type,power)=>rumbles.push(power)}},a,0,dt)
  assert.ok(rumbles[0].weakMagnitude>.25)
  Object.assign(a,{s:200,t:-11,v:50})
  sim.drive(a,dt,0,0)
  assert.ok(a.gravel&&a.v<49.55)
  Object.assign(a,{s:1500,t:0,yaw:0,v:76})
  Object.assign(b,{s:1508,t:0,v:76})
  sim.Speedway.prepare(dt)
  assert.ok(a.tow>80)
  Object.assign(b,{s:2150,v:0})
  b.d.out='Accident'
  sim.Speedway.prepare(dt)
  sim.drive(a,dt,0,1)
  assert.equal(sim.flag.phase,'yellow')
  assert.equal(a.tow,0)
  assert.ok(a.v<76)
})

test('Monaco only vibrates on the striped side of a bend',()=>{
  grid('monaco','stock')
  const c=sim.me,calls=[]
  const pad={id:'pad',index:1,vibrationActuator:{playEffect:(type,power)=>calls.push(power),reset(){}}}
  const tick=(s,t)=>{
    Object.assign(c,{s,t,v:20,pedal:0,yaw:0,u:0})
    sim.Rumble.update(pad,c,0,dt)
    sim.Rumble.stop()
  }
  tick(1960,5.82)
  tick(1262,5.82)
  assert.equal(calls.length,0)
  tick(1262,-5.82)
  assert.equal(calls.length,1)
})

test('the stock grid makes room for the first street corner without a pileup',()=>{
  grid('monaco','stock')
  const Roster=require('../public/roster.js')
  sim.me.human=false
  sim.me.style=Roster.stockStyles[sim.me.number]
  for(let n=0;n<90*24;n++){
    sim.simulate(dt,0,0)
    assert.equal(sim.contacts.size,0)
    assert.equal(sim.flag,null)
  }
  assert.ok(sim.cars.every(c=>c.s>280))
})

test('a Formula car makes room before another car leaves the Monaco pit exit',()=>{
  grid('monaco','formula')
  const c=sim.cars[13],b=sim.me
  for(const driver of sim.cars)driver.finished=driver!==c&&driver!==b
  Object.assign(c,{s:sim.L+91,t:3.25,v:43})
  Object.assign(b,{s:sim.L+100,t:12.6,v:32,
    pit:{line:sim.L,phase:'exit',served:true,target:4.4}})
  for(let n=0;n<160&&b.pit;n++){
    sim.drive(c,dt,0,0)
    sim.drive(b,dt,0,0)
    sim.collide()
    assert.equal(sim.contacts.size,0)
  }
  assert.equal(b.pit,null)
  assert.ok(c.s>b.s&&c.t<b.t-3)
})
