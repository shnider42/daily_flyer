import {test} from 'node:test'
import assert from 'node:assert/strict'
import {origin,simulate,sample,dist} from './physics.js'
import {pros} from './golfer.js'

const flat={height:()=>0,lie:()=> 'fairway',pin:{x:50,d:500}}
const drive={from:origin,wind:origin,pro:pros[0],shape:0,spin:0,power:1,aim:0,club:0,mode:'Full',lie:'tee'}
const shoot=(changes={},h={})=>simulate({...flat,...h},{...drive,...changes})
const run=shot=>shot.total-shot.carry

test('firmness affects fairway bounce and running distance, not airborne carry',()=>{
  const [soft,normal,firm]=[1.24,1,.79].map(firm=>shoot({firm}))
  const ranges=[[soft,13,20],[normal,23,32],[firm,34,48]]
  for(const [shot,min,max] of ranges){
    assert.equal(shot.carry,normal.carry)
    assert.ok(run(shot)>min&&run(shot)<max)
    assert.ok(shot.rollStart>shot.land)
    assert.ok(shot.rollDist>run(shot)*.6)
    assert.ok(Math.abs(dist(sample(shot.path,shot.rollStart),shot.end)-shot.rollDist)<.01)
  }
  assert.ok(soft.rollStart<normal.rollStart&&normal.rollStart<firm.rollStart)
})

test('uphill landings check, downhill landings release and side slopes turn the ball',()=>{
  const grade=m=>shoot({},{height:(_,d)=>m*Math.max(0,d-293)})
  const uphill=grade(.03),level=grade(0),downhill=grade(-.03)
  assert.ok(run(uphill)+3<run(level)&&run(level)+3<run(downhill))
  const cross=m=>shoot({},{height:x=>m*x})
  const left=cross(.03),right=cross(-.03)
  assert.ok(sample(left.path,left.rollStart).x<0)
  assert.ok(left.end.x< -1&&Math.abs(left.end.x+right.end.x)<.01)
  const hill=shoot({firm:.79,spin:-1},{height:(_,d)=>-.18*Math.max(0,d-280)})
  assert.ok(hill.duration<35&&run(hill)<130)
})

test('shallow drives run, spin checks and wedges stop sooner than long irons',()=>{
  const low=shoot({spin:-1}),stock=shoot(),high=shoot({spin:1})
  assert.ok(run(low)>run(stock)+6&&run(high)<run(stock)-6)
  const [long,mid,wedge,lob]=[3,6,9,12].map(club=>run(shoot({club})))
  assert.ok(long>mid&&mid>wedge&&wedge>lob)
  assert.ok(mid<12&&wedge<6&&lob<4)
  const runner=shoot({mode:'Punch',spin:-1,firm:.79})
  assert.ok(run(runner)>run(low)&&run(runner)<80)
})

test('a fairway drive can run into a hazard and slows when it reaches rough or sand',()=>{
  const edge=surface=>shoot({},{lie:(_,d)=>d>315?surface:'fairway'})
  const rough=edge('rough'),bunker=edge('sand'),pond=edge('water')
  assert.ok(bunker.total<rough.total&&rough.total<shoot().total)
  assert.equal(bunker.impacts.at(-1).lie,'sand')
  assert.equal(pond.hazard,'water')
  assert.ok(pond.rollStart<pond.duration&&pond.drop.d<315&&pond.end.d>315)
})

test('the range can repeat a drive on fairway or target greens at the same yardage',async()=>{
  const {makeHole}=await import('./courses.js')
  const {startRound,defaults}=await import('./round.js')
  const r=startRound(defaults,'range')
  const lane=makeHole(...r.order[0]),targets=makeHole(-1,0)
  assert.deepEqual(lane.targets,targets.targets)
  assert.equal(lane.lie(0,300),'fairway')
  assert.equal(targets.lie(0,300),'green')
  const a=simulate(lane,drive),b=simulate(flat,drive)
  assert.equal(a.total,b.total)
  assert.equal(a.impacts[0].lie,'fairway')
  assert.equal(simulate(targets,drive).impacts[0].lie,'green')
})
