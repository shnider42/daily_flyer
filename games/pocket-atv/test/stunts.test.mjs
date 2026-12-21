import test from 'node:test'
import assert from 'node:assert/strict'
import {combine,layout,profile,read} from '../public/gamepad.js'
import {packState,readState} from '../public/net.js'
import {createRider,step} from '../public/physics.js'
import {stunt,stuntBits} from '../public/stunts.js'

// A level landing below the airtime bonus threshold isolates pose scoring.
const world={gates:[{x:0,z:0}],height:()=>0,surface:()=>'dirt',limit:100}
const dt=1/60
const neutral={classic:true,gas:false,brake:false,steer:0,lean:0}
const heel={...neutral,trick1:true,lean:1}
const heart={...neutral,trick2:true,lean:1}
function jump(){
  const rider=Object.assign(createRider(world),{air:dt,y:3.6,speed:22,vz:-22})
  const events=[]
  function hold(control=neutral,ticks=60){
    for(let i=0;i<ticks && rider.air;i++)
      step(rider,control,world,dt,(...e)=>events.push(e))
  }
  return {rider,events,hold}
}

const sectors=[
  ['heel','barhop','split','seat','lazy','scissors','nac','kneel'],
  ['heart','cordova','airwalk','wrap','tail','superman','cancan','cliff']
]
test('both stunt buttons select the same eight directions on touch, keys, and gamepad',()=>{
  const map=layout(undefined,true),t=profile()
  const wireIds=new Set()
  for(const [bank,ids] of sectors.entries())for(const [i,id] of ids.entries()){
    const x=Math.sin(i*Math.PI/4),y=Math.cos(i*Math.PI/4)
    const button=bank?'trick2':'trick1'
    for(const [steer,lean] of [[x,y],[Math.round(x),Math.round(y)]]){
      const control=combine({...neutral,steer,lean,[button]:true},null,false,true)
      assert.equal(stunt(control),id)
    }
    // Use real standard indices rather than looking up the actions under test.
    const pad={axes:[x,-y,0,0],buttons:Array(17).fill(0)}
    pad.buttons[bank?1:3]=1
    const input=combine(neutral,read(pad,map,t,39),false)
    pad.axes.fill(0)
    if(Math.round(x))pad.buttons[x<0?14:15]=1
    if(Math.round(y))pad.buttons[y<0?13:12]=1
    assert.equal(stunt(read(pad,map,t,39)),id)
    const {rider,hold}=jump()
    hold(input,10)
    assert.equal(rider.trick,id)
    assert.equal(rider.stunts,stuntBits[id])
    assert.equal(rider.spin,0)
    assert.equal(rider.crossUp,0)
    const packet=packState(rider)
    assert.equal(readState(packet).trick,id)
    wireIds.add(packet[0])
  }
  assert.equal(wireIds.size,16)
  assert.equal(stunt({...heel,lean:.1,steer:.11}),'')
})

test('an airborne cross-up animates remotely until the stick is used to select a trick',()=>{
  const {rider,hold}=jump()
  hold({...neutral,steer:-1},10)
  assert.equal(readState(packState(rider)).crossUp,-1)
  hold({...neutral,steer:-1,trick1:true},1)
  const remote=readState(packState(rider))
  assert.equal(remote.trick,'nac')
  assert.equal(remote.crossUp,0)
})

test('legacy network indices remain readable and unknown poses are rejected',()=>{
  const {rider}=jump()
  const packet=packState(rider)
  for(const [index,id] of ['','nac','superman','nohands'].entries()){
    packet[0]=index
    assert.equal(readState(packet).trick,id)
  }
  packet[0]=999
  assert.equal(readState(packet),null)
})

test('a short tap cannot bank a trick or carry its hold time into a different move',()=>{
  const {rider,hold,events}=jump()
  hold(heel,9)
  assert.equal(rider.stunts,0)
  hold(heart,1)
  assert.equal(rider.pose,dt)
  hold(heart,8)
  assert.equal(rider.stunts,0)
  hold()
  assert.deepEqual(events,[['land','',0]])
})

test('a released trick scores once on touchdown even if repeated during the jump',()=>{
  const {rider,hold,events}=jump()
  hold(heel,11)
  assert.ok(rider.pose>.16)
  hold(neutral,2)
  assert.equal(rider.pose,0)
  assert.equal(rider.trick,'')
  assert.equal(rider.stunts,stuntBits.heel)
  hold(heel,11)
  assert.equal(rider.score,0)
  hold()
  assert.deepEqual(events,[['land','Heel Clicker',205]])
  assert.equal(rider.score,205)
  assert.equal(rider.stunts,0)
  assert.equal(rider.crash,0)
})

test('two different moves earn the combo multiplier only on a clean landing',()=>{
  const {rider,hold,events}=jump()
  hold(heel,11)
  hold(heart,11)
  assert.equal(rider.stunts,stuntBits.heel|stuntBits.heart)
  assert.equal(rider.score,0)
  hold()
  assert.deepEqual(events,[['land','Heel Clicker + Heart Attack',675]])
  assert.equal(rider.score,675)
})

test('holding the second trick through touchdown loses the entire combo',()=>{
  const {rider,hold,events}=jump()
  hold(heel,11)
  hold(heart)
  assert.deepEqual(events,[['damage','ATV 90%'],['crash','Held too long',0]])
  assert.ok(rider.crash>0)
  assert.equal(rider.score,0)
  assert.equal(rider.stunts,0)
})
