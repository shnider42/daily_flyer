'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=n=>readFileSync(join(__dirname,'../public',n),'utf8')
const scripts=Array.from(read('index.html').matchAll(/<script src="([^"?]+)\?v=\d+"><\/script>/g),m=>m[1])
const code=scripts.slice(0,scripts.indexOf('race.js')+1).map(read).join('\n;\n')
const sim=new Function('module','globalThis',code+`
  return {reset,Foot,TheftAI,Temper,TrackCrew,green(){count=-10;clock=10},get cars(){return cars}}
`)(undefined,globalThis)
const {Foot,TheftAI,Temper}=sim,dt=1/90
function fixture(series='chaos'){
  sim.reset('medium',()=>.42,{series,track:'indy',online:true,players:2,gridSize:12})
  sim.green()
  const cars=sim.cars,ai=cars.find(c=>!c.human&&c.stock)||cars[0]
  const by=cars.at(-1),spare=cars.at(-2)
  ai.style={attack:.5,care:.5}
  ai.d.random=()=>0
  Object.assign(ai,{s:600,t:0,v:0,u:0,yaw:0,engineOff:true})
  Object.assign(by,{s:920,t:0})
  Object.assign(spare,{s:745,t:0})
  assert.ok(Foot.startOnFoot(ai,cars))
  return {ai,by,spare,cars}
}
function run(ticks,check=()=>{}){
  for(let i=0;i<ticks;i++){
    Temper.step(sim.cars,dt)
    check()
  }
}

test('a stolen Stock seat prompts more confrontations than a Formula seat, once per incident',()=>{
  const {ai,by,cars}=fixture()
  let draws=0
  ai.d.random=()=>{draws++;return .4}
  TheftAI.ejected(ai,by,cars)
  assert.ok(ai.temper.willing&&!ai.walk.post)
  ai.stock=false
  TheftAI.taken(ai,by,cars)
  assert.ok(ai.temper.willing)
  assert.equal(draws,1)
  TheftAI.ejected(ai,by,cars)
  assert.ok(!ai.temper.willing)
  const regular=fixture('formula')
  TheftAI.ejected(regular.ai,regular.by,regular.cars)
  assert.equal(regular.ai.temper,undefined)
})

test('an AI owner can recover the same car before a lengthy start finishes',()=>{
  const {ai,by,cars}=fixture()
  TheftAI.ejected(ai,by,cars)
  run(180)
  assert.ok(ai.walk)
  run(100)
  assert.ok(!ai.walk&&!ai.temper&&!ai.engineOff)
  assert.equal(ai.s,600)
  assert.equal(ai.completed,0)
})

function stranded(){
  const f=fixture(),{ai,by,spare,cars}=f
  TheftAI.ejected(ai,by,cars)
  ai.s=780
  ai.engineOff=true
  TheftAI.taken(ai,by,cars)
  Object.assign(spare,{s:610,t:2.2,engineOff:true})
  assert.ok(Foot.startOnFoot(spare,cars))
  return f
}

test('a dispossessed AI walks to a parked car and must finish its normal start delay',()=>{
  const {ai,spare}=stranded(),id=spare.vehicleId
  let held=0
  run(1350,()=>{
    if(ai.walk?.theft){
      assert.equal(ai.walk.theft.phase,'wire')
      assert.equal(ai.walk.theft.target,spare.id)
      held+=dt
    }
  })
  assert.ok(held>5)
  assert.ok(!ai.walk&&!ai.temper&&!ai.engineOff)
  assert.ok(ai.triedTheft&&spare.walk)
  assert.equal(ai.vehicleId,id)
  assert.equal(ai.completed,0)
})

test('a failed attempt is not retried and the driver can return to racing',()=>{
  const {ai,spare}=stranded(),id=ai.vehicleId
  let cancelled=false
  run(1850,()=>{
    if(!cancelled&&ai.walk?.theft){
      spare.d.out='Engine failure'
      cancelled=true
    }
  })
  assert.ok(cancelled&&ai.triedTheft)
  assert.equal(ai.vehicleId,id)
  assert.ok(!ai.walk&&!ai.engineOff&&!ai.temper)
})

test('a pulled driver can shove a thief off an unfinished start after spawn protection expires',()=>{
  const {ai,by,cars}=fixture()
  sim.TrackCrew.leave(ai)
  assert.ok(Foot.startOnFoot(by,cars))
  Object.assign(by.walk,{s:600,t:2.2})
  let pulled=false,interrupted=false
  for(let i=0;i<500;i++){
    Foot.step(by,dt,{steal:true},cars)
    Temper.step(cars,dt)
    if(ai.walk) pulled=true
    if(by.stagger){
      assert.ok(!ai.walk?.shield&&!by.walk.theft)
      interrupted=true
    }
  }
  assert.ok(pulled&&interrupted&&!ai.walk&&!ai.engineOff&&by.walk)
  assert.equal(ai.vehicleId,ai.id)
})
