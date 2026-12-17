'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race']
  .map(n=>readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
// Hold the service car in a fixed spot until a test clears it to leave.
const service=[]
const sim=new Function('Recovery',source+`
  return {
    start(track,series){
      reset('hardcore',()=>.7,{track,series,laps:5})
      count=-1;clock=36
      for(const c of cars)c.finished=true
      return {cars,L}
    },
    tick(){simulate(1/90,0,0,[]);return contacts.size}
  }
`)({vehicles:()=>service,step(){}})

function scene(series,track,s,n=1){
  service.length=0
  const {cars,L}=sim.start(track,series)
  const drivers=cars.slice(0,n)
  for(const c of drivers){
    c.finished=false;c.v=32;c.lane=c.id%2?-1:1
    c.t=3.25*c.lane;c.s=s-13*(c.id>>1)
  }
  function wreck(t,gap,yaw=0){
    const b=cars[n++]
    Object.assign(b,{s:s+gap+L,t,v:0,yaw,retired:3,engineOff:true,finished:false})
    b.d.out='Engine failure'
    return b
  }
  function run(seconds,check){
    for(let tick=0;tick<90*seconds;tick++){
      assert.equal(sim.tick(),0,'contact on step '+tick)
      if(check)for(const c of drivers)check(c,c.s-s)
    }
    for(const c of drivers)assert.ok(!c.d.out&&!c.d.body)
  }
  return {drivers,wreck,run,L}
}
for(const [series,track] of [['formula','spa'],['stock','sonoma'],['stock','indy']]){
  test(series+' at '+track+' merges four cars through the central gap without hitting a wreck',()=>{
    const {drivers,wreck,run}=scene(series,track,300,4)
    wreck(-3.7,70);wreck(3.7,70)
    run(9,(c,d)=>{
      if(Math.abs(d-70)<4)assert.ok(Math.abs(c.t)<1)
    })
    assert.ok(drivers.every(c=>c.s>390))
  })

  test(series+' at '+track+' changes sides between two pileups across the lap seam',()=>{
    const {drivers,wreck,run}=scene(series,track,-95,2)
    // The second blockage is visible first in the roster, but it is too
    // far away to close the only clear path around the first pair.
    wreck(5.5,110,1.25);wreck(0,110)
    wreck(-5.5,70,1.25);wreck(0,70)
    run(10,(c,d)=>{
      if(Math.abs(d-70)<4)assert.ok(c.t>2.7)
      if(Math.abs(d-110)<4)assert.ok(c.t< -2.7)
    })
    assert.ok(drivers.every(c=>c.s>35))
  })
}

test('Monaco waits behind a blocked road and sees the opening once the service car leaves',()=>{
  const {drivers:[c],wreck,run,L}=scene('formula','monaco',400)
  wreck(-5.35,70);wreck(5.35,70)
  service.push({s:L+470,t:0,v:0,u:0,yaw:0,stock:true,d:{out:'Rescue'}})
  run(5)
  assert.ok(c.s>440&&c.s<462&&c.v<.1)
  service.length=0
  run(5)
  assert.ok(c.s>490)
})

test('a dismounted driver and a medic occupy separate gaps beside a wreck',()=>{
  for(const series of ['stock','formula']){
    const {drivers:[c],wreck,run,L}=scene(series,'indy',100)
    const b=wreck(3,70)
    b.walk={s:170+L,t:-1,yaw:0,speed:0}
    service.push({s:165+L,t:6,v:0,u:0,yaw:0,stock:true,d:{out:'Rescue'},
      medic:{s:168+L,t:1.5,speed:0,yaw:0}})
    run(8,(driver,d)=>{
      if(Math.abs(d-70)<4)assert.ok(driver.t< -3.5)
    })
    assert.ok(c.s>190)
  }
})

test('Formula takes the outside of La Source when the inside shoulder pinches out',()=>{
  const {drivers,wreck,run}=scene('formula','spa',175,4)
  wreck(-3.15,70,Math.PI/2);wreck(3.15,70,Math.PI/2)
  run(12,(c,d)=>{
    if(Math.abs(d-70)<4)assert.ok(c.t< -7)
  })
  assert.ok(drivers.every(c=>c.s>260))
})
