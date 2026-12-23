import {test} from 'node:test'
import assert from 'node:assert/strict'
import {center,clamp,deploy,fixed,glide,makeCourse,pad,predict,runs,spawn,step} from './public/flight.js'
import {ground} from './public/ground.js'

// The test pilot only moves the two control axes and pulls the canopy. Decisions
// are refreshed at 10 Hz, independently of the 120 Hz flight integration.
function flyCourse(i){
  const course=makeCourse(i),s=spawn(course,ground(i)),events=[]
  const record=(name)=>events.push(name)
  const stick=axis=>Math.round(clamp(axis,-1,1)*50)/50
  let controls={}
  for(let tick=0;tick<180/fixed&&(s.phase==='fly'||s.phase==='chute');tick++){
    if(tick%12===0){
      if(s.phase==='fly'&&s.next===course.gates.length&&predict(s).d>=pad.d){
        assert.equal(deploy(s),true)
      }
      const flying=s.phase==='fly',look=flying?92:52
      const x=flying?center(i,s.d+look):pad.x
      const altitude=glide(s.d)-(i?18:6)*clamp(s.d/1350,0,1)
      const heading=Math.atan2(x-s.x,look)
      controls={
        bank:stick((heading-s.yaw)*(flying?4:2.6)),
        pitch:flying?stick(clamp((altitude-s.y)*.015,-.20,.15)):(s.clearance<7?1:0)
      }
    }
    step(s,controls,fixed,record)
  }
  return {s,events}
}
for(const [i,run] of runs.entries()){
  test(run.name+' can be flown through every gate to the pad',t=>{
    const {s,events}=flyCourse(i)
    assert.equal(s.phase,'land',s.reason||'Timed out')
    assert.equal(s.gates,s.course.gates.length)
    assert.equal(s.bestChain,s.gates)
    assert.equal(s.miss,0)
    assert.equal(events.filter(x=>x==='gate').length,s.gates)
    assert.equal(events.filter(x=>x==='land').length,1)
    assert.ok(s.distance<=pad.r,'Landed '+s.distance+' m from center')
    assert.equal(s.y,pad.y+1)
    assert.ok(s.vy> -4,'Finished with a flare')
    assert.ok(Number.isFinite(s.score)&&s.score>s.landing)
    const score=s.score
    step(s,{pitch:1},fixed)
    assert.equal(s.score,score)
    t.diagnostic(s.gates+' gates, '+s.distance.toFixed(1)+' m from pad center, '+s.time.toFixed(1)+' s')
  })
}

function empty(altitude=0){
  return spawn({gates:[],solids:[]},{height:()=>altitude})
}
function advance(s,controls,seconds){
  for(let i=0;i<Math.round(seconds/fixed);i++)step(s,controls,fixed)
}
test('a dive builds speed, pulling up trades speed for height, a long flare stalls',()=>{
  const dive=empty(),glider=empty(),pull=empty()
  advance(dive,{pitch:-1},4);advance(glider,{},4);advance(pull,{pitch:1},4)
  assert.ok(dive.y<glider.y&&glider.y<pull.y)
  assert.ok(dive.speed>glider.speed&&glider.speed>pull.speed)
  advance(pull,{pitch:1},10)
  assert.ok(pull.vy<0&&pull.speed<35)
})
test('release levels the wings without pulling the pilot onto the route',()=>{
  const s=empty(),mirror=empty()
  advance(s,{bank:1},2);advance(mirror,{bank:-1},2)
  assert.ok(s.yaw>0&&s.bank>0&&s.x>0)
  assert.ok(Math.abs(s.x+mirror.x)<1e-5)
  const x=s.x,heading=s.yaw
  advance(s,{},3)
  assert.ok(Math.abs(s.bank)<.001&&s.yaw>=heading&&s.x>x)
})
test('deployment takes time, can only be initiated once, and cannot rescue a late pull',()=>{
  const s=empty(1410)
  assert.ok(deploy(s))
  advance(s,{},.3)
  assert.ok(s.open>0&&s.open<.5)
  assert.equal(deploy(s),false)
  advance(s,{},1)
  assert.equal(s.phase,'crash')
  assert.equal(s.reason,'Late pull')
  assert.equal(s.landing,0)
  assert.equal(deploy(s),false)
})
test('tumbling carries impact momentum and bounces without sinking below the terrain',()=>{
  const s=empty(1418)
  s.yaw=.7
  advance(s,{},.3)
  assert.equal(s.phase,'crash')
  assert.equal(s.reason,'Terrain')
  const {x,d}=s
  for(let i=0;i<300;i++){
    step(s,{},fixed)
    assert.ok(s.y>=1418)
  }
  assert.ok(s.x>x&&s.d>d&&s.fall>2)
})
test('physical structures stop flight even when the ground is far below',()=>{
  for(const [i,type,reason] of [[0,'bridge','Viaduct'],[1,'arch','Rock arch'],[2,'tower','Tower']]){
    const s=spawn(makeCourse(i),{height:()=>-100})
    const obj=s.course.solids.find(a=>a.type===type)
    s.x=obj.x;s.y=obj.y;s.d=obj.d-obj.l/2-1
    advance(s,{},.12)
    assert.equal(s.phase,'crash')
    assert.equal(s.reason,reason)
  }
})
test('proximity scores only when skimming terrain or obstacles and missing resets the chain',()=>{
  const high=empty(),low=empty(1380)
  advance(high,{},.5);advance(low,{},.5)
  assert.ok(low.score>high.score&&low.low>0&&high.low===0)
  const s=empty()
  s.course.gates=[{x:0,d:8,y:1417,r:12},{x:200,d:19,y:1414,r:12}]
  advance(s,{},1)
  assert.equal(s.gates,1);assert.equal(s.miss,1)
  assert.equal(s.bestChain,1);assert.equal(s.chain,0)
})
