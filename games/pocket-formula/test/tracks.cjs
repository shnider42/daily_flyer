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

test('minimaps leave room for the largest marker on both circuits',()=>{
  for(const name of ['laguna','spa']){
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
