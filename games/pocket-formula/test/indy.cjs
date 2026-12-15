'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race'].map(name=>
  readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')
).join('\n')
const sim=new Function(source+`
return {reset,at,point,angle,barrier,gravel,mapTransform,hillForces,drive,Pit,
  get L(){return L},get cars(){return cars},get me(){return me}}
`)()
const {at,angle,point,Pit}=sim
const reset=()=>sim.reset('medium',()=>.7,{track:'indy',gridSize:22,laps:3})
const near=(a,b,epsilon=1e-6)=>assert.ok(Math.abs(a-b)<epsilon,a+' vs '+b)
const dt=1/90

test('Indianapolis closes four banked lefts, two long straights and two short chutes',()=>{
  reset()
  assert.equal(sim.L,4023)
  const runs=[]
  let turn=0,length=0,scale=0
  const marker=sim.mapTransform({scale(x){scale=x}})*115.5*scale
  for(let i=0;i<sim.L;i++){
    const p=at(i),q=at(i+1)
    if(runs.at(-1)?.turn!==p.turn)runs.push({turn:p.turn,meters:0})
    runs.at(-1).meters++
    turn+=angle(q.a-p.a)
    length+=Math.hypot(q.x-p.x,q.y-p.y)
    assert.ok(Math.abs(p.x)*scale+marker<130&&Math.abs(p.y)*scale+marker<150)
    assert.ok(p.safe>73&&p.safe<=89&&p.k<1e-9)
    assert.ok(Math.abs(p.bank-q.bank)<.006&&p.bank>=0)
    assert.equal(sim.gravel(i,-11),false)
    near(sim.barrier(i,1),p.halfWidth+.55)
  }
  near(turn,-2*Math.PI)
  near(length,4023,.01)
  assert.deepEqual(runs.map(r=>r.turn),[0,1,0,2,0,3,0,4,0])
  runs.forEach((r,i)=>near(r.meters,i===0||i===8?503:r.turn?402:i===4?1006:201,1.1))
  near(at(0).halfWidth*2,15.24)
  near(at(700).halfWidth*2,18.288)
  near(at(700).bank,9.2*Math.PI/180)
  near(at(0).a,Math.PI/2)
  assert.equal(at(0),at(sim.L))
})

test('banking loads tires and affects uphill speed without steering the player',()=>{
  reset()
  const c=sim.me
  Object.assign(c,{v:80,s:700,t:0})
  assert.ok(sim.hillForces(c).load>1)
  assert.ok(sim.hillForces({...c,yaw:.5}).gravity<0)
  assert.ok(sim.hillForces({...c,yaw:-.5}).gravity>0)
  const heading=point(c.s).a+c.yaw
  for(let i=0;i<36;i++)sim.drive(c,dt,0,1)
  near(angle(point(c.s).a+c.yaw-heading),0)
  assert.ok(c.t>1.8)
})

test('Indy services the whole field inside the oval and releases to the left',()=>{
  reset()
  assert.equal(Pit.side,-1)
  near(Pit.path(Pit.limit),-16)
  near(Pit.outer(0),-24)
  const cars=sim.cars
  cars.forEach((c,i)=>{
    c.s=sim.L+Pit.entry-14*Math.floor(i/2)
    c.v=80
    c.order={box:'hard',repair:false}
  })
  for(let i=0;i<90*90;i++){
    for(const c of cars)if(!c.finished){
      if(!Pit.step(c,dt,cars,3))c.s+=c.v*dt
      if(c.pit?.phase==='service')near(c.t,-21)
      if(!c.pit&&c.stops){
        near(c.t,-6)
        near(c.u,0)
        c.finished=true
      }
    }
    if(cars.every(c=>c.finished))break
  }
  assert.ok(cars.every(c=>c.finished&&c.stops===1&&c.compound==='hard'))
  sim.reset('medium',()=>.7,{track:'laguna'})
  assert.equal(Pit.side,1)
  near(Pit.stall,21)
  reset()
  near(Pit.stall,-21)
})
