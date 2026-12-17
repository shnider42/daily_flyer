'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=n=>readFileSync(require.resolve('../public/'+n),'utf8')
const block=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(block.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
function grid(series,ride=0){
  const sim=new Function('module',source+`
    return {onlineRace,hit,contactSpeed,footprint,point,get cars(){return cars},get L(){return L},
      green(){count=-2;clock=12}}
  `)()
  const race=sim.onlineRace({level:'medium',track:'indy',series,players:2,drivers:[ride,0],noAI:true,laps:3})
  const [b,c]=sim.cars
  sim.green()
  Object.assign(c,{s:190,t:0,v:0,u:0,yaw:0})
  Object.assign(b,{s:570,t:0,v:0,u:0,yaw:0})
  const tick=(n,throttle=-1,turn=0,extra={})=>{
    for(let i=0;i<n;i++)race.step(1/90,[{turn,throttle,...extra},{turn:0,throttle:0}])
  }
  return {c,b,race,tick,sim}
}
for(const [mode,ride,cap] of [['formula',0,5],['stock',0,5],['chaos',0,5],['chaos',1,5],
  ['chaos',2,1.8],['chaos',3,5],['chaos',4,2.6]]){
  test(mode+' ride '+ride+' brakes first, holds for reverse and steers backwards with a bounded speed',()=>{
    const {c,b,race,tick}=grid(mode,ride)
    c.v=12
    for(let i=0;i<225&&c.v&&!c.reverse;i++)tick(1)
    assert.equal(c.v,0)
    const stop=c.s
    tick(38)
    assert.ok(!c.reverse&&c.s===stop)
    tick(10,0)
    tick(35)
    assert.ok(!c.reverse&&c.s===stop)
    tick(164,-1,0,{boost:true})
    assert.ok(c.reverse&&c.s<stop-1&&c.v<=cap&&c.v>cap*.65&&!c.boosting)
    assert.equal(race.snapshot().cars[c.id].reverse,true)
    assert.equal(b.reverse,false)
    assert.equal(b.s,570)
    tick(45,-1,.7)
    assert.ok(c.yaw<0&&c.t>0)
    tick(60,1)
    assert.ok(!c.reverse&&c.v>0)
    assert.equal(race.snapshot().cars[c.id].reverse,false)
  })
}
test('brake hold cannot engage a switched off engine, an empty vehicle or a retired chassis',()=>{
  const {c,tick}=grid('chaos',3)
  tick(150,-1,0,{engineOff:true})
  assert.ok(!c.reverse&&!c.v)
  tick(100,-1,0,{action:'exit',actionSeq:1})
  assert.ok(c.walk&&!c.reverse&&!c.v)
  tick(1,0,0,{action:'enter',actionSeq:2})
  assert.ok(!c.walk)
  c.d.out='Engine failure'
  tick(120)
  assert.ok(!c.reverse&&!c.v)
})
test('reverse contact is rearward, braking on release stops the car, recrossing does not score twice',()=>{
  const {c,sim,tick}=grid('chaos')
  c.completed=1;c.s=sim.L+1
  tick(170)
  const p=sim.point(c.s)
  assert.ok(c.s<sim.L&&sim.contactSpeed(sim.footprint(c),Math.cos(p.a),Math.sin(p.a))<0)
  tick(150,0)
  assert.ok(!c.reverse&&!c.v)
  tick(180,1)
  assert.ok(c.s>sim.L&&c.completed===1)
})
