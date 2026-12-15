'use strict'
const assert=require('node:assert/strict')
const {test}=require('node:test')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')

const track=runInNewContext(readFileSync(join(__dirname,'../public/track.js'),'utf8')+`
  ;({setTrack,mapTransform,at,point,gravel,angle,
     get state(){return {circuit,L,road,gravelBeds}}})
`)
const {setTrack,mapTransform,point,at,gravel,angle}=track

test('Spa defaults and cached geometry survive track changes',()=>{
  const spa=track.state
  assert.equal(spa.circuit,'spa')
  assert.equal(spa.L,7004)
  assert.ok(Math.abs(point(0).x-355.82363855)<1e-7)
  assert.equal(gravel(270,-12),true)
  setTrack('laguna')
  const laguna=track.state
  assert.equal(laguna.circuit,'laguna')
  assert.equal(laguna.L,3602)
  assert.equal(laguna.road.length,3602)
  assert.equal(at(-1),laguna.road[3601])
  assert.equal(at(3602),laguna.road[0])
  assert.notEqual(laguna.gravelBeds,spa.gravelBeds)
  assert.equal(gravel(270,-12),false)
  assert.equal(gravel(500,12),true)
  setTrack('laguna')
  assert.equal(track.state.road,laguna.road)
  setTrack('spa')
  assert.equal(track.state.road,spa.road)
  assert.equal(track.state.gravelBeds,spa.gravelBeds)
  assert.equal(at(-1),spa.road[7003])
})

test('Laguna has a continuous lap, a left-right Corkscrew and a clear pit straight',()=>{
  setTrack('laguna')
  let distance=0,turn=0
  for(const [i,p] of track.state.road.entries()){
    const q=at(i+1),d=Math.hypot(q.x-p.x,q.y-p.y)
    assert.ok(d>.9&&d<1.01)
    assert.ok(p.safe>0&&p.safe<=p.limit)
    distance+=d
    turn+=angle(q.a-p.a)
  }
  assert.ok(Math.abs(distance-3602)<4)
  assert.ok(Math.abs(turn+2*Math.PI)<1e-6)
  assert.ok(at(2170).k<-.03&&at(2257).k>.015)
  for(let t=16;t<=32;t+=8){
    const p=point(0,t)
    for(let s=-240;s<=160;s++){
      const q=point(s,t)
      assert.ok(Math.hypot(q.x-p.x-s*Math.cos(p.a),q.y-p.y-s*Math.sin(p.a))<1e-6)
      assert.equal(gravel(s,t),false)
    }
  }
})

test('minimaps leave room for the largest marker on the road courses',()=>{
  for(const name of ['laguna','spa','nord']){
    setTrack(name)
    let a=0,r=1,dx=0,dy=0
    const size=mapTransform({
      rotate(v){a=v},scale(v){r=v},translate(x,y){dx=x;dy=y}
    })
    const radius=(106+19/2)*size*r
    assert.ok(Math.abs(radius-13.629)<1e-6)
    for(const p of track.state.road){
      const x=p.x+dx,y=p.y+dy
      assert.ok(Math.abs(x*Math.cos(a)-y*Math.sin(a))*r+radius<130)
      assert.ok(Math.abs(x*Math.sin(a)+y*Math.cos(a))*r+radius<150)
    }
  }
})

test('elevation and its derivatives are smooth and periodic across the timing line',()=>{
  for(const name of ['spa','laguna','nord']){
    setTrack(name)
    const {road,L}=track.state
    let low=Infinity,high=-Infinity,netRise=0
    for(const [i,p] of road.entries()){
      low=Math.min(low,p.height)
      high=Math.max(high,p.height)
      netRise+=p.grade
      const a=at(i-1),b=at(i+1)
      assert.ok(Math.abs(p.grade-(b.height-a.height)/2)<1e-9)
      assert.ok(Math.abs(p.vertical-(b.grade-a.grade)/2)<.00008)
      assert.ok(Math.abs(b.vertical-p.vertical)<.00025)
      assert.ok(Math.abs(p.grade)<=.181&&Math.abs(p.vertical)<.0035)
      assert.ok(p.safe>0&&p.safe<=p.limit)
    }
    assert.equal(low,0)
    assert.ok(Math.abs(high-(name==='spa'?97:name==='nord'?299:55))<.05)
    assert.ok(Math.abs(netRise)<1e-8)
    for(const s of [-L,-1,0,910,2170,L-1,3*L+10]){
      const expected=at(s).height*.75+at(s+1).height*.25
      assert.ok(Math.abs(point(s+.25,-5).height-expected)<1e-9)
      assert.equal(point(s+.25,-5).height,point(s+L+.25,5).height)
    }
  }
})

test('Spa passes the survey markers and climbs out of Eau Rouge at up to 17%',()=>{
  setTrack('spa')
  for(const [s,alt] of [[0,418],[220,424],[890,391],[1130,415],[1490,446],
    [2470,470],[3110,438],[3600,402],[5100,373],[6540,408]]){
    assert.ok(Math.abs(at(s).height+373-alt)<.1)
  }
  assert.ok(at(690).grade<-.05&&at(900).vertical>.001)
  assert.ok(Math.abs(at(1260).height-at(920).height-40)<.1)
  assert.ok(Math.abs(at(1060).grade-.17)<.003&&at(1170).vertical<-.0005)
})

test('Laguna crests after the T6 dip, then drops 59 ft through the Corkscrew and 109 ft to T9',()=>{
  setTrack('laguna')
  assert.ok(at(1570).height>at(1645).height&&at(1760).grade>.09)
  assert.ok(at(2080).height>54.9&&at(2080).vertical<0)
  assert.ok(Math.abs(at(2170).grade+.12)<.001&&Math.abs(at(2257).grade+.18)<.001)
  const start=at(2147).height
  assert.ok(Math.abs(start-at(2147+137).height-59*.3048)<.1)
  assert.ok(Math.abs(start-at(2420).height-109*.3048)<.1)
})

test('the braking target allows more speed into a climb and less on a descent',()=>{
  for(const [name,climb,descent] of [['spa',1079,3371],['laguna',1831,291]]){
    setTrack(name)
    function flat(s){
      let speed=at(s).limit
      for(let j=4;j<330;j+=4)speed=Math.min(speed,Math.sqrt(at(s+j).limit**2+23*j))
      return speed
    }
    assert.ok(at(climb).safe>flat(climb)+1)
    assert.ok(at(descent).safe<flat(descent)-1)
  }
})

test('Nordschleife closes at T13 with two banked lefts and a clear pit window',()=>{
  setTrack('nord')
  const {L,road}=track.state
  assert.equal(L,20832)
  assert.equal(road.length,L)
  assert.equal(at(-1),at(20831))
  let distance=0,turn=0,bowls=0
  for(const [i,p] of road.entries()){
    const q=at(i+1),d=Math.hypot(q.x-p.x,q.y-p.y)
    assert.ok(Math.abs(d-1)<.001)
    distance+=d
    turn+=angle(q.a-p.a)
    if(p.bank>0&&!at(i-1).bank)bowls++
    if(p.bank>.1)assert.ok(p.k<0)
  }
  assert.ok(Math.abs(distance-L)<.1)
  assert.ok(Math.abs(turn-2*Math.PI)<1e-6)
  assert.equal(bowls,2)
  assert.equal(at(12180).bank,.3)
  assert.ok(at(17335).bank>.15&&at(17335).bank<.25)
  assert.equal(at(8230).section,'Breidscheid')
  assert.ok(at(8230).height<.1&&at(13070).height>294)
  assert.ok(at(4640).grade<-.1&&at(8430).grade>.08)
  assert.ok(at(15590).vertical<0&&at(15690).vertical>0)
  for(let s=18300;s<19500;s+=10){
    assert.equal(at(s).section,'Döttinger Höhe')
    assert.ok(Math.abs(at(s).k)<1e-8&&at(s).safe>88)
  }
  for(let s=-240;s<=160;s++){
    assert.ok(Math.abs(at(s).k)<1e-8)
    assert.equal(gravel(s,16),false)
  }
  const p=at(12180)
  setTrack('indy');setTrack('nord')
  assert.equal(at(12180),p)
})
