'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race'].map(name=>
  readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')).join('\n')
const sim=new Function(source+`
  return {reset,at,traffic,Strategy,Roster,get cars(){return cars},get L(){return L}}
`)()
const drive=c=>sim.traffic(c,sim.at(c.s),1,{load:1,gravity:0})
function field(){
  sim.reset('medium',()=>.7,{gridSize:22,laps:5})
  const [a,b,...rest]=sim.cars
  for(const c of rest)c.finished=true
  Object.assign(a,{s:0,t:3.25,lane:1,pace:1,v:45})
  Object.assign(b,{s:41,t:3.25,v:43})
  return [a,b]
}
test('drivers take different openings without passing into an occupied lane or racing under yellow',()=>{
  const [a,b]=field()
  b.v=sim.at(0).safe-2
  a.v=b.v+1
  b.s=a.v*.9
  a.style=sim.Roster.styles[11]
  drive(a);assert.equal(a.lane,1)
  a.style=sim.Roster.styles[3]
  a.doubleGap=180
  drive(a);assert.equal(a.lane,1)
  a.doubleGap=Infinity
  const other=sim.cars[2]
  Object.assign(other,{finished:false,s:0,t:-3,v:45})
  drive(a);assert.equal(a.lane,1)
  other.finished=true
  drive(a);assert.equal(a.lane,-1)
  assert.ok(a.commitUntil>0)
})
test('brake timing and tire life change decisions with the same hardware',()=>{
  const [a,b]=field()
  b.finished=true
  a.s=120;a.v=sim.at(a.s).safe
  a.style=sim.Roster.styles[3]
  const late=drive(a)
  a.style=sim.Roster.styles[23]
  const early=drive(a)
  assert.ok(late.throttle>early.throttle)
  a.s=sim.L-200
  sim.Strategy.fit(a,'medium')
  a.wear.fill(.68)
  assert.equal(sim.Strategy.plan(a,5),null)
  a.style=sim.Roster.styles[12]
  assert.ok(sim.Strategy.plan(a,5))
})
