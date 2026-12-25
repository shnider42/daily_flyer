import test from 'node:test'
import assert from 'node:assert/strict'
import {BALL_RADIUS as R,ballDisplay} from './ball.js'

const phone={active:true,shortEdge:428,pixelRatio:1.8,unitsPerPx:.09,sampleY:5,groundY:5,turfY:5.04,lift:0}
const display=changes=>ballDisplay({...phone,...changes})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} vs ${b}`)

test('A distant drive stays visible and settles to under three CSS pixels in either phone orientation',()=>{
  for(const unitsPerPx of [.09,.17]){
    const roll=display({unitsPerPx}),flight=display({unitsPerPx,sampleY:30})
    const diameter=2*roll.radius/unitsPerPx
    assert.ok(diameter>=2.5&&diameter<3)
    assert.ok(flight.radius>roll.radius&&2*flight.radius/unitsPerPx<4)
    near(roll.y-roll.radius,phone.turfY)
    near(flight.y,30+R)
  }
  const low=display({shortEdge:1440,pixelRatio:.51})
  assert.ok(2*low.radius*.51/phone.unitsPerPx>=2.39)
})

test('Address, tee and close putts keep the original ball size and sit on the visible surface',()=>{
  near(display({active:false}).radius,R)
  for(const lift of [0,.042]){
    const shot=display({lift,unitsPerPx:.012})
    near(shot.radius,R)
    near(shot.y,phone.turfY+lift+R)
  }
})

test('Ball rises smoothly through small bounces and the transition from rendered to simulated terrain',()=>{
  for(const turfY of [4.3,4.97,5.04,5.7]){
    let prev=display({turfY})
    for(let i=1;i<=150;i++){
      const ball=display({turfY,sampleY:5+i*.01})
      assert.ok(ball.y>prev.y&&ball.y-prev.y<.02)
      assert.ok(ball.y-ball.radius>=turfY)
      prev=ball
    }
  }
})
