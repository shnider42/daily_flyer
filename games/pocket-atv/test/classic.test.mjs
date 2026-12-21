import test from 'node:test'
import assert from 'node:assert/strict'
import {assign,combine,label,layout,profile,read} from '../public/gamepad.js'
import {createRider,respawn,step} from '../public/physics.js'
import {createWorld} from '../public/world.js'

const flat={surface:()=>'dirt',height:()=>0,gates:[{x:0,z:0}],limit:500}
const dt=1/60,pad=()=>({id:'Xbox Wireless Controller',axes:[0,0,0,0],buttons:Array(17).fill(0)})
const empty={gas:false,brake:false,steer:0,lean:0}
function gamepad(p){
  return combine(empty,read(p,layout(null,true),profile()),false)
}
function run(){
  const s=createRider(flat),events=[]
  const ride=(input,n=1)=>{
    for(let i=0;i<n;i++)step(s,{classic:true,...input},flat,dt,(...e)=>events.push(e))
  }
  return {s,ride,events}
}

test('Classic uses separate bindings, face pedals, rear and thrill triggers and both camera modifiers',()=>{
  const p=pad(),controls=layout(null,true)
  assert.equal(label(p,controls.gas),'A')
  assert.equal(label(p,controls.brake),'X')
  p.id='DualSense Wireless Controller'
  assert.equal(label(p,controls.gas),'×')
  assert.equal(label(p,controls.brake),'□')
  assert.equal(label(p,controls.camera),'Share')
  assert.equal(label(p,controls.pause),'Options')
  assign(controls,'trick2',controls.brake)
  assert.equal(controls.trick2,2)
  assert.equal(controls.brake,1)
  assert.deepEqual(layout(controls,true),controls)
  assert.deepEqual(layout(controls),layout())
  p.axes[3]=-1
  p.buttons[6]=1
  assert.ok(gamepad(p).look.rear&&!gamepad(p).brake)
  p.buttons[6]=0;p.buttons[7]=1
  assert.ok(gamepad(p).look.thrill&&!gamepad(p).gas)
  p.buttons[5]=1
  assert.equal(gamepad(p).look.zoom,-1)
  assert.equal(gamepad(p).look.y,0)
  p.buttons[5]=0;p.buttons[4]=1
  assert.equal(gamepad(p).look.dolly,-1)
  assert.equal(gamepad(p).look.zoom,0)
})

test('Braking alone stops indefinitely, holding both pedals backs up even from rest',()=>{
  const {s,ride}=run(),p=pad()
  p.buttons[0]=1
  ride(gamepad(p),60)
  assert.ok(s.speed>10)
  p.buttons[0]=0;p.buttons[2]=1
  ride(gamepad(p),150)
  assert.equal(s.speed,0)
  p.buttons[0]=1
  ride(gamepad(p),30)
  assert.ok(s.speed< -3&&!s.drifting)
  assert.ok(!combine({...empty,brake:true},null,true,true).reverse)
})

test('Clutch decouples throttle until release, including at a standing start',()=>{
  const {s,ride}=run(),p=pad()
  p.buttons[0]=p.buttons[4]=1
  ride(gamepad(p),40)
  assert.ok(s.clutch>.5&&!s.speed)
  p.buttons[4]=0;ride(gamepad(p))
  assert.ok(s.speed>3)
  const first=s.speed
  ride(gamepad(p))
  assert.ok(s.speed<first+1)
})

test('Suspension distinguishes quick flicks from delayed or uncharged pushes and never pumps midair',()=>{
  function attempt(back,gap,quick=false){
    const {s,ride,events}=run()
    ride({gas:1},65)
    ride({gas:1,lean:-1},back)
    ride({gas:1},gap)
    ride(quick?{flick:true}:{lean:1})
    const lift=s.kick
    if(s.air){
      ride({lean:-1},10);ride({lean:1})
      assert.equal(events.filter(e=>e[0]==='preload').length,1)
    }
    return lift
  }
  assert.equal(attempt(0,0),0)
  assert.equal(attempt(25,19),0)
  assert.ok(attempt(25,0)>attempt(7,0))
  assert.equal(attempt(25,4,true),attempt(25,0))
})

test('A ramp rewards a late flick, allows a short takeoff grace and clears preload on reset',()=>{
  const w=createWorld(2)
  function jump(delay){
    const s=Object.assign(createRider(w),{x:34,z:-1060,y:w.height(34,-1060)})
    const events=[]
    let airborne=0,peak=0
    for(let i=0;i<485;i++){
      const lean=s.z> -1120?0:s.z> -1152?-1:!delay?1:airborne===delay?1:0
      step(s,{classic:true,gas:true,lean:airborne>delay?0:lean},w,dt,(...e)=>events.push(e))
      if(s.air)airborne++
      peak=Math.max(s.y,peak)
      if(airborne&&!s.air)break
    }
    respawn(s,w)
    assert.equal(s.kick+s.spring+s.flickTime+s.preload,0)
    return {peak,events}
  }
  const lip=jump(0),near=jump(3),late=jump(11)
  assert.ok(lip.events.some(e=>e[1]==='Perfect preload'))
  assert.ok(lip.peak>late.peak+6&&near.peak>late.peak+5)
  assert.ok(!late.events.some(e=>e[0]==='preload'))
})
