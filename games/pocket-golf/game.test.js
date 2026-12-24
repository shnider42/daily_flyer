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
test('every hole can be completed in calm conditions with the stock shot planner on all three turf settings',()=>{
  for(const [course,c] of courses.entries())for(let i=0;i<18;i++)for(const turf of [0,1,2]){
    const h=makeHole(course,i),prefs={...defaults,course,wind:0,turf},r=startRound(prefs,'round')
    let holed=false
    while(r.strokes<h.par+5){
      const s=plan(r,h,prefs),sh=simulate(h,s)
      assert.ok(sh.duration>0&&sh.duration<40&&Number.isFinite(sh.total)&&Number.isFinite(sh.apex))
      assert.ok(dist(sh.end,sample(sh.path,sh.duration))<.12)
      if(sh.cup){holed=true;break}
      r.strokes+=sh.hazard?2:1
      r.from=sh.hazard?sh.drop:sh.end
    }
    assert.ok(holed,c.name+' '+(i+1)+' turf '+turf)
  }
})
test('green speed adds 60–80% more roll for equal ball speed and preserves level putter pace',()=>{
  const h={...flat,lie:()=> 'green'}
  for(const puttMax of [10/3,10,20,40])for(const power of [.15,.5,1]){
    const sh=shoot({club:13,mode:'Putt',power,lie:'green',puttMax},h)
    const oldRoll=(sh.speed*.489)**2/(2*.63)
    assert.ok(sh.rollDist/oldRoll>1.6&&sh.rollDist/oldRoll<1.8)
    assert.ok(Math.abs(sh.total-puttMax*power)<.01)
    assert.equal(sh.rollStart,0)
    assert.deepEqual(sh.impacts,[])
  }
  // Baselines for the same pro and strikes on the old .63 green.
  const seven=shoot({club:6},h),chip=shoot({club:11,mode:'Chip',power:.7},h)
  assert.ok(seven.rollDist>2.09*1.6&&seven.rollDist<2.09*1.8)
  assert.ok(chip.rollDist>13.5*1.6&&chip.rollDist<13.5*1.8)
  const check=shoot({club:11,mode:'Chip',power:.7,spin:1},h)
  assert.ok(check.rollDist<chip.rollDist*.25)
})
test('caddie adjusts putt power on all three surfaces, slopes and collar crossings',()=>{
  for(const turf of [0,1,2]){
    const prefs={...defaults,turf},r=startRound(prefs,'round')
    let prev=0
    for(const grade of [-.035,-.02,0,.02,.035]){
      const h={...flat,pin:{x:0,d:9},height:(_,d)=>d*grade,lie:()=> 'green'}
      const s=plan(r,h,prefs),pace=s.power*s.puttMax,sh=simulate(h,s)
      assert.ok(pace>prev&&sh.cup&&sh.duration<16)
      prev=pace
      if(!grade)assert.ok(Math.abs(pace-(9*s.firm+.18))<.01)
    }
    const h={...flat,pin:{x:0,d:7},lie:(_,d)=>d<.88?'fringe':'green'}
    assert.ok(simulate(h,plan(r,h,prefs)).cup)
  }
})
test('break is visible and even steep firm greens slow the ball to rest',()=>{
  const h={...flat,lie:()=> 'green',height:x=>x*.025}
  const s={club:13,mode:'Putt',power:.5,lie:'green'}
  const sh=shoot(s,h)
  assert.ok(sh.end.x< -2.8)
  const steep=shoot({...s,firm:.79},{...h,height:(_,d)=>-.04*d})
  assert.ok(steep.total<41&&steep.duration<35)
})
test('impacts follow playback time and distinguish turf, tree strikes and hazards',()=>{
  for(const lie of ['green','sand','water','fairway','rough']){
    const sh=shoot({club:6},{...flat,lie:()=>lie})
    assert.equal(sh.impacts[0].t,sh.land)
    assert.equal(sh.impacts[0].lie,lie)
    assert.ok(sh.impacts[0].speed>1)
    if(lie==='water'){
      assert.equal(sh.rollStart,null)
      assert.equal(sh.impacts[0].t,sh.duration)
    }else{
      assert.equal(sh.impacts.length,sh.bounces)
      assert.equal(sh.impacts.at(-1).t,sh.rollStart)
      assert.ok(sh.rollStart<=sh.duration)
    }
  }
  const tree=shoot({},flat,[{x:0,d:14,r:3,h:14}])
  assert.equal(tree.impacts[0].lie,'tree')
  assert.ok(tree.impacts[0].speed>10&&tree.impacts[1].t>tree.impacts[0].t)
  const pond=shoot({club:13,mode:'Putt',power:.5,lie:'green'},
    {...flat,lie:(_,d)=>d>3?'water':'green'})
  assert.equal(pond.impacts[0].lie,'water')
  assert.equal(pond.impacts[0].t,pond.duration)
})
