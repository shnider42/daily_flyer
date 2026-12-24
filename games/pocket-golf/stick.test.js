import {test} from 'node:test'
import assert from 'node:assert/strict'
import {origin,simulate} from './physics.js'
import {pros} from './golfer.js'
import {SwingStick,stickDefaults,pullPower} from './stick.js'
import {strikeReport,migrateSettings} from './swing.js'

const turf={height:()=>0,lie:()=> 'fairway',pin:{x:0,d:500}}
const drive={from:origin,wind:origin,pro:pros[0],shape:0,spin:0,power:1,aim:0,club:0,mode:'Full',lie:'tee'}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} vs ${b}`)
function fixture(shot=drive,prefs={}){
  const stick=new SwingStick()
  let now=0
  const read=(x,y,t=16,trigger=0)=>stick.read(x,y,now+=t,shot,{...stickDefaults,...prefs},trigger)
  return {read,stick}
}
function stroke(samples,shot=drive,prefs={}){
  const {read}=fixture(shot,prefs)
  read(0,0)
  const hit=samples.map(a=>read(...a)).at(-1)
  assert.equal(hit.kind,'hit')
  const {miss,pathError}=hit.contact
  const sim=simulate(turf,{...shot,miss,pathError,power:hit.power})
  return {...hit,sim}
}
test('a neutral stick must arm each swing, including after a reset or held follow-through',()=>{
  const {read,stick}=fixture()
  for(const y of [1,-1,.6])assert.equal(read(0,y),null)
  for(const [x,y] of [[0,0],[0,.18],[.5,.24],[0,-1]])assert.equal(read(x,y),null)
  assert.equal(read(0,.57).kind,'move')
  stick.reset()
  assert.equal(read(0,-1),null)
  read(0,0)
  read(0,.7)
  assert.equal(read(0,-.55).kind,'hit')
  for(const y of [-1,-.9,1,-1])assert.equal(read(0,y),null)
})
test('custom dead zone, a released stick and invalid samples do not trigger a shot',()=>{
  const {read}=fixture(drive,{deadZone:22})
  read(.07,-.1)
  assert.equal(read(0,.28),null)
  assert.equal(read(0,.59).kind,'move')
  assert.equal(read(.08,.05).kind,'move')
  assert.equal(read(.02,0,280).kind,'cancel')
  assert.equal(read(0,-1),null)
  read(0,0)
  read(0,.9)
  assert.equal(read(NaN,.4).kind,'cancel')
  assert.equal(read(0,-.7),null)
})
test('a canceled pull can restart on the next frame without inheriting peak power',()=>{
  const {read}=fixture()
  read(0,0)
  read(0,1)
  read(0,0)
  assert.equal(read(0,0,280).kind,'cancel')
  const fresh=read(0,.4)
  assert.equal(fresh.kind,'move')
  near(fresh.power,pullPower(.4,.13))
  assert.equal(read(0,-.8).kind,'hit')
})
test('depth controls power, with time to hold at the top and a separate trigger boost',()=>{
  const partial=stroke([[0,.63],[0,.63,5000],[0,.15],[0,-.7]])
  near(partial.power,pullPower(.63,.13))
  assert.equal(Math.round(partial.power*100),51)
  const normal=stroke([[0,.97],[0,-1]])
  const boost=stroke([[0,1,16,1],[0,-1]])
  assert.equal(normal.power,1)
  near(boost.power,1.06)
  assert.ok(partial.sim.carry<normal.sim.carry && normal.sim.carry<boost.sim.carry)
  for(let y=.21;y<.97;y+=.01)assert.ok(pullPower(y,.13)<pullPower(y+.01,.13))
})
test('a stick putt follows the selected pace range and never gets a trigger boost',()=>{
  const shot={...drive,club:13,mode:'Putt',lie:'green',puttMax:6}
  const hit=stroke([[0,1,16,1],[0,.14],[0,-.8]],shot)
  const green={...turf,lie:()=> 'green'}
  const putt=simulate(green,{...shot,power:hit.power,miss:hit.contact.miss})
  assert.equal(hit.power,1)
  assert.ok(Math.abs(putt.total-6)<.05)
  assert.equal(putt.end.x,0)
})
test('straight swings stay square and mirrored paths miss to the same screen side in either stance',()=>{
  for(const left of [false,true]){
    const shot={...drive,left}
    const pure=stroke([[0,1],[0,.3],[0,0],[0,-1]],shot)
    const right=stroke([[0,1],[.15,.2],[.25,-.65]],shot)
    const mirror=stroke([[0,1],[-.15,.2],[-.25,-.65]],shot)
    assert.equal(strikeReport(pure.contact),'Straight path')
    near(pure.sim.end.x,0)
    assert.ok(right.sim.end.x>5)
    near(mirror.sim.end.x,-right.sim.end.x)
    assert.match(strikeReport(mirror.contact),/left/)
    assert.match(strikeReport(right.contact),/right/)
    assert.ok(right.sim.carry<pure.sim.carry)
  }
})
test('interpolating across center gives matching impact on fast and slow diagonal swings',()=>{
  const fast=stroke([[0,.85],[.32,-.75]])
  const smooth=stroke([[0,.35],[0,.85],...Array.from({length:14},(_,i)=>[(i+1)*.02,.85-(i+1)*.1])])
  for(const k of ['angle','miss','pathError'])near(fast.contact[k],smooth.contact[k])
  near(fast.sim.end.x,smooth.sim.end.x)
})
test('a bowed path that squares up still loses speed, and tolerance changes forgiveness',()=>{
  const pure=stroke([[0,1],[0,-.6]])
  const bent=stroke([[0,1],[.52,.72],[0,.25],[0,-.6]])
  assert.equal(bent.contact.miss,0)
  assert.ok(bent.contact.pathError>0 && bent.sim.carry<pure.sim.carry)
  assert.equal(strikeReport(bent.contact),'Uneven path')
  const [easy,standard,tour]=[0,1,2].map(tolerance=>stroke([[0,1],[.12,0],[.13,-.65]],drive,{tolerance}).contact.miss)
  assert.ok(easy<standard && standard<tour)
})
test('upgrading keeps button and audio choices alongside new controller and tracker defaults',()=>{
  const saved={swing:0,swingRevision:2,airVolume:3,clubVolume:45}
  const p=migrateSettings({...stickDefaults,tracker:0,rollVolume:15},saved)
  assert.deepEqual(p,{...saved,...stickDefaults,tracker:0,rollVolume:15})
})
