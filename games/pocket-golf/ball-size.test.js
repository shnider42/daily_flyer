import test from 'node:test'
import assert from 'node:assert/strict'
import {displayRadius,ballRadius,defaultBallSize} from './ball-size.js'
import {migrateSettings} from './swing.js'

const pixels=({size=defaultBallSize,height=926,width=428,clearance=0,dpr=1.8,scale=.10}={})=>
  2*displayRadius(size,scale,clearance,width,height,dpr)/scale

test('a distant drive shrinks relative to the old ball on phones in both orientations',()=>{
  for(const [width,height] of [[320,568],[390,844],[428,926],[430,932],[926,428],[844,390]]){
    const air=pixels({width,height,clearance:25})
    const roll=pixels({width,height})
    assert.ok(air>2.3&&air<2.65)
    assert.ok(roll>=1.79&&roll<2)
    assert.ok(air<pixels({width,height,size:2})*.5)
    assert.equal(roll,pixels({width:height,height:width}))
  }
})
test('descent tapers continuously and a low bounce does not inflate the ball',()=>{
  let last=pixels({clearance:12})
  for(let i=1200;i>=0;i--){
    const next=pixels({clearance:i/100})
    assert.ok(next<=last && last-next<.001)
    last=next
  }
  assert.equal(pixels({clearance:.95}),pixels())
})
test('close balls stay at physical scale, true scale bypasses all enlargement',()=>{
  for(const size of [0,1,2])assert.equal(displayRadius(size,.005,0,428,926,1.8),ballRadius)
  for(const scale of [.008,.15,.3,1])assert.equal(displayRadius(0,scale,20,428,926,1),ballRadius)
  assert.equal(pixels({size:2}),926*.0064)
})
test('low resolution and desktop defaults stay readable',()=>{
  for(const dpr of [.75,1,1.5,1.8]){
    assert.ok(pixels({dpr})*dpr>=2.099)
    assert.ok(pixels({width:2560,height:1440,dpr,clearance:35})<4.4)
  }
})
test('previous players get small by default, saved size and tracker stay independent',()=>{
  const defaults={ballSize:defaultBallSize,tracker:0}
  const saved={swingRevision:2,follow:1,tracker:2}
  assert.equal(migrateSettings(defaults,saved).ballSize,1)
  for(const ballSize of [0,1,2]){
    assert.deepEqual(migrateSettings(defaults,{...saved,ballSize}),{...saved,ballSize})
  }
})
