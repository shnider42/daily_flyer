import {test} from 'node:test'
import assert from 'node:assert/strict'
import {simulate,origin,dist,maxDistance,sample,clubs} from './physics.js'
import {defaults,plan,startRound,score,nextTurn,standings} from './round.js'
import {pros,createGolfer} from './golfer.js'
import {courses,makeHole} from './courses.js'
const flat={height:()=>0,lie:()=> 'fairway',pin:{x:0,d:450}}
const setup={from:origin,wind:origin,pro:pros[0],shape:0,spin:0,power:1,aim:0,club:0,mode:'Full',lie:'tee'}
const shoot=(options={},hole=flat,trees)=>simulate(hole,{...setup,...options},trees)
test('14 clubs and every pro are playable in either stance',()=>{
  assert.equal(clubs.length,14)
  for(const pro of pros)for(const left of [true,false])for(const [club,c] of clubs.entries()){
    const shot=shoot({club,pro,left})
    assert.ok(Number.isFinite(shot.total)&&shot.total>0)
    if(club<13)assert.ok(Math.abs(shot.carry-maxDistance({...setup,club,pro}))<2)
  }
  for(const left of [true,false]){
    const a=createGolfer(pros[0],left,'7I')
    for(let f of [0,.3,.45,.65,.9,1]){
      a.pose(f,1,0);a.group.updateMatrixWorld()
      a.group.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
    }
    a.dispose()
  }
})
test('draw and fade mirror and stay independent of crosswind',()=>{
  const fade=shoot({shape:1}),draw=shoot({shape:-1})
  assert.ok(fade.end.x>10&&draw.end.x< -10)
  assert.deepEqual(fade.end,shoot({shape:-1,left:true}).end)
  assert.deepEqual(draw.end,shoot({shape:1,left:true}).end)
  assert.ok(shoot({wind:{x:15,d:0}}).end.x>2)
  assert.ok(shoot({wind:{x:0,d:-15}}).carry<shoot().carry)
})
test('wedges check on greens, punch flight stays low and sand costs distance',()=>{
  const green={...flat,lie:()=> 'green'}
  const a=shoot({spin:1,club:10},green),b=shoot({spin:-1,club:10},green)
  assert.ok(a.spin>b.spin&&a.total<a.carry&&b.total>b.carry)
  assert.ok(shoot({mode:'Punch',club:4}).apex<shoot({club:4}).apex)
  assert.ok(shoot({lie:'sand',club:11}).carry<shoot({club:11}).carry)
})
test('water drops on dry turf, OB returns to the last lie, trees knock down a shot',()=>{
  for(const surface of ['water','ob']){
    const h={...flat,lie:(x,d)=>d>=245?surface:'fairway'}
    const sh=shoot({},h)
    assert.equal(sh.hazard,surface)
    assert.equal(h.lie(sh.drop.x,sh.drop.d),'fairway')
    assert.ok(surface==='water'?sh.drop.d>220:sh.drop.d===0)
  }
  const sh=shoot({},flat,[{x:0,d:14,r:3,h:14}])
  assert.ok(sh.hitTree&&sh.total<20)
})
test('putts break, fall into the cup at a catchable speed and roll past if overhit',()=>{
  const h={...flat,pin:{x:0,d:9},lie:()=> 'green'}
  const p={club:13,mode:'Putt',power:.505,lie:'green'}
  assert.ok(shoot(p,h).cup)
  assert.ok(!shoot({...p,power:.99},h).cup)
  assert.ok(shoot(p,{...h,height:(x,d)=>x*.024}).end.x<-.3)
})
test('round order, hot-seat scoring, circuit and stable opponent scores',()=>{
  const prefs={...defaults,roster:[{idx:1,left:false},{idx:2,left:true}],start:17}
  const r=startRound(prefs,'round')
  assert.deepEqual(r.order,[[0,17],[0,0],[0,1]])
  r.players[0].scores.push(3);nextTurn(r)
  assert.equal(r.index,0);assert.equal(r.who,1)
  assert.equal(score(r.players[0],r),-1)
  nextTurn(r);assert.equal(r.index,1);assert.equal(r.who,0)
  for(const type of ['cup','sprint']){
    const c=startRound(prefs,type)
    assert.equal(c.order.length,type==='cup'?72:12)
    assert.equal(c.players.length,1)
    c.players[0].scores.push(4)
    assert.deepEqual(standings(c),standings(JSON.parse(JSON.stringify(c))))
  }
})
test('every hole can be completed in calm conditions with the stock shot planner',()=>{
  for(const [course,c] of courses.entries())for(let i=0;i<18;i++){
    const h=makeHole(course,i),prefs={...defaults,course,wind:0},r=startRound(prefs,'round')
    let holed=false
    while(r.strokes<h.par+5){
      const s=plan(r,h,prefs),sh=simulate(h,s)
      assert.ok(sh.duration>0&&Number.isFinite(sh.total)&&Number.isFinite(sh.apex))
      assert.ok(dist(sh.end,sample(sh.path,sh.duration))<.12)
      if(sh.cup){holed=true;break}
      r.strokes+=sh.hazard?2:1
      r.from=sh.hazard?sh.drop:sh.end
    }
    assert.ok(holed,c.name+' '+(i+1))
  }
})
