'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race']
  .map(n=>readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,simulate,Foot,TrackCrew,Flags,Pit,get L(){return L},
    get cars(){return cars},get me(){return me},get count(){return count}}
`)()
const {TrackCrew,Foot,Flags}=sim
const dt=1/90
const tracks=['spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma']
function start(series='formula',track='indy',online=false){
  sim.reset('medium',()=>.83,{track,series,online,laps:3,gridSize:6,footStart:true})
  return sim.me
}
function input(c,action,axes={}){
  const cmd=action?{...axes,action,actionSeq:c.actionSeq+1}:axes
  return Foot.step(c,dt,cmd,sim.cars)
}
function run(c,n,axes){
  for(let i=0;i<n;i++)input(c,null,axes)
}
for(const series of ['formula','stock']){
  test(series+' stages both human runners together behind the grid on every circuit',()=>{
    for(const track of tracks)for(const online of [false,true]){
      const a=start(series,track,online),grid=sim.cars,humans=grid.filter(c=>c.human)
      assert.equal(humans.length,online?2:1)
      assert.ok(sim.count<0)
      for(const c of humans){
        assert.ok(c.walk?.post&&Foot.canEnter(c)&&c.engineOff,track)
        assert.equal(c.walk.s,a.walk.s)
        assert.equal(c.v,0)
        const p=c.walk.post
        assert.ok(Math.abs(p.t)<Foot.wall(p.s,Math.sign(p.t))-.9)
        assert.ok(TrackCrew.distance(c,p)>10)
      }
      if(online)assert.ok(TrackCrew.distance(a.walk.post,humans[0].walk.post)>5)
      const positions=humans.map(c=>c.s)
      for(let i=0;i<12;i++)sim.simulate(dt,0,0)
      assert.ok(humans.every(c=>!c.walk.hit&&c.d.out===''&&c.completed===0))
      assert.deepEqual(positions,humans.map(c=>c.s))
    }
  })
  test(series+' can beat the five-second cat from a standing start without advancing any laps',()=>{
    const c=start(series),parked=c.s
    input(c,'scoot')
    assert.ok(c.walk.scoot&&c.walk.horn)
    const up={walkY:1}
    input(c,'dash',up)
    run(c,450,up)
    assert.equal(c.walk.toyDistance,60)
    assert.ok(c.crew.sprint>3000&&c.crew.sprint<5000)
    assert.equal(c.crew.points,5)
    assert.ok(c.walk.coast>0)
    run(c,90,up)
    assert.equal(c.crew.points,5)
    assert.equal(c.s,parked)
    input(c,'scoot')
    input(c,'return')
    run(c,210)
    assert.equal(c.walk,null)
    assert.equal(c.s,parked)
    assert.equal(c.completed,0)
    assert.ok(c.engineOff)
  })
}
test('a flag behind the rail slows local traffic across the timing seam and then expires',()=>{
  const c=start(),ai=sim.cars[0]
  Object.assign(c,{s:900,t:15})
  Object.assign(c.walk,{safe:true,s:1,t:Foot.wall(1,1)+1})
  Object.assign(ai,{s:sim.L-12,v:60})
  const grid=[c,ai]
  input(c,'flag')
  Flags.step(grid,3,sim.L)
  assert.equal(Flags.pace(ai,70),14)
  assert.ok(Flags.local(ai,grid,3,sim.L).marshal)
  ai.s=sim.L+1
  run(c,12)
  assert.equal(c.crew.flags,1)
  run(c,450)
  input(c,'flag')
  assert.equal(c.walk.flag,0)
  Flags.step(grid,9,sim.L)
  assert.equal(Flags.pace(ai,70),70)
})
test('handoff to AI id zero and drop at a pit opening keep the rider out of the lane',()=>{
  const c=start(),b=sim.cars[0],w=c.walk
  input(c,'ride')
  Object.assign(b,{s:w.s,t:w.t,v:28})
  TrackCrew.travel(c,sim.cars)
  assert.equal(w.ride,0)
  b.s=sim.Pit.open;b.t=sim.Pit.side*3
  TrackCrew.travel(c,sim.cars)
  input(c,'ride')
  assert.equal(w.ride,null)
  assert.equal(Math.sign(w.t),-sim.Pit.side)
  assert.ok(w.safe&&Foot.canJump(c))
})
test('photo mode rewards a close pack, ignores duplicates and rejects shots from the road',()=>{
  const c=start(),w=c.walk
  input(c,'photo')
  assert.ok(!w.camera)
  Object.assign(w,{safe:true,t:Foot.wall(w.s,1)+1.5})
  for(const [i,b] of sim.cars.slice(0,3).entries())Object.assign(b,{s:w.s+i,v:28})
  input(c,'photo')
  input(c,'photo')
  assert.ok(w.flash)
  assert.equal(c.crew.photos,1)
  assert.equal(c.crew.points,4)
  run(c,100)
  input(c,'photo')
  assert.equal(c.crew.photos,1)
  assert.equal(c.crew.points,4)
  input(c,'use')
  assert.equal(w.camera,false)
})
test('service is interrupted by movement, puts out a fire and never reverses a DNF',()=>{
  const c=start(),w=c.walk
  Object.assign(c.d,{out:'Engine fire',fire:true,broken:31})
  Object.assign(w,{s:w.post.s,t:w.post.t})
  input(c,'use')
  assert.ok(w.kit)
  Object.assign(w,{s:c.s,t:c.t+2.2})
  input(c,'use')
  run(c,60)
  assert.ok(w.work&&c.d.fire)
  input(c,null,{walkY:1})
  assert.ok(!w.work&&w.kit&&c.d.fire)
  input(c,'use')
  run(c,163)
  assert.ok(!c.d.fire&&!w.kit)
  assert.equal(c.d.out,'Engine fire')
  assert.equal(c.d.broken,31)
  assert.equal(c.crew.runs,1)
})
test('a repeated flag, dash, or return command cannot bypass the current attempt',()=>{
  const c=start(),w=c.walk
  input(c,'dash')
  run(c,120)
  input(c,'dash')
  assert.equal(w.dash,0)
  input(c,'flag')
  run(c,15)
  input(c,'enter')
  input(c,'exit')
  input(c,'flag')
  assert.equal(c.walk.flag,0)
  input(c,'return')
  const actionSeq=c.actionSeq
  input(c,null,{walkY:1})
  for(let i=0;i<240;i++)Foot.step(c,dt,{action:'return',actionSeq},sim.cars)
  assert.ok(c.walk&&!c.walk.returning)
})
test('hail catches a departing field after a short wait and stops when everyone has finished',()=>{
  const c=start(),w=c.walk
  for(const [i,b] of sim.cars.entries())if(!b.human)Object.assign(b,{s:w.s+150+i*90,v:28})
  sim.cars[0].pit={phase:'entry'}
  input(c,'ride')
  run(c,215)
  TrackCrew.travel(c,sim.cars)
  assert.equal(w.ride,null)
  run(c,12)
  TrackCrew.travel(c,sim.cars)
  assert.equal(w.ride,1)
  input(c,'ride')
  for(const b of sim.cars)if(!b.human)b.finished=true
  input(c,'ride')
  TrackCrew.travel(c,sim.cars)
  assert.equal(w.hail,false)
  assert.match(w.notice,/No cars/)
})
test('the nearest runner gets the ride and a second passenger needs another car',()=>{
  sim.reset('medium',()=>.83,{track:'indy',online:true,players:4,gridSize:6,footStart:true})
  const [far,near,driver,second]=sim.cars.slice(-4)
  for(const b of [driver,second])input(b,'enter')
  far.walk.s=driver.s+30
  near.walk.s=driver.s+3
  for(const b of [far,near])input(b,'ride')
  assert.equal(TrackCrew.hail(driver,sim.cars),near)
  input(driver,'ride')
  assert.equal(near.walk.ride,driver.id)
  far.walk.s=second.s+3
  assert.equal(TrackCrew.hail(driver,sim.cars),undefined)
  input(driver,'ride')
  assert.equal(far.walk.ride,null)
  input(second,'ride')
  assert.equal(far.walk.ride,second.id)
})
test('waiting for a human never silently puts the runner in an AI car',()=>{
  const c=start('stock','indy',true),w=c.walk
  Object.assign(sim.cars[0],{s:w.s,v:28,t:0})
  w.safe=true
  input(c,'ride')
  run(c,250)
  TrackCrew.travel(c,sim.cars)
  assert.equal(w.ride,null)
  assert.equal(w.hail,true)
})
