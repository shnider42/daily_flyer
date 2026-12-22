import {Flight} from '../dist/flight.js'
import assert from 'node:assert/strict'
const dt=1/60,options={assist:true,shake:false,view:0},silent={fx(){},engine(){}}
function testFlight(id){
 const f=new Flight(id,options,silent)
 const limit=x=>Math.min(1,Math.max(-1,x))
 for(let j=0;j<70/dt&&!f.done;j++){
  const e=f.goal
  const v=e.pos.clone().sub(f.pos)
  const gate=e.kind==='gate'
  const desired=-Math.atan2(v.x,-v.z)
  const off=Math.atan2(Math.sin(desired-f.yaw),Math.cos(desired-f.yaw))
  const pitch=Math.atan2(v.y,Math.hypot(v.x,v.z))
  const aligned=Math.abs(off)<.36,dist=v.length()
  let drive=aligned&&(gate||dist>150)?1:0
  let lift=f.blocked&&f.pos.y<220?1:0
  if(gate){assert.equal(e.m.position.distanceTo(e.pos),0)}
  f.update(dt,{turn:limit(-off*6),tilt:limit((pitch-f.pitch)*6),drive,lift,fire:!gate,missile:!gate&&aligned&&!!f.aim},16/9)
  assert.ok(Number.isFinite(f.pos.length()))
 }
 console.log(f.spec.name,f.win?'CLEARED':'FAILED',f.time.toFixed(1),'seconds',f.points,'pts',f.step,'objectives',Math.round(f.hull),'hull',f.pos.toArray().map(Math.round),f.goal?.pos.toArray().map(Math.round))
 assert.equal(f.win,true)
 f.encore()
 assert.equal(f.wave,1)
 for(const e of f.enemies.slice())if(e.goal)f.hurt(e,10000)
 assert.equal(f.wave,2)
 for(let i=0;i<32;i++)f.update(dt,{drive:1},16/9)
 assert.ok(f.goal)
 f.clear()
}
for(let id=0;id<3;id++)testFlight(id)
const f=new Flight(0,options,silent)
assert.equal(f.aim.kind,'relay')
for(let i=0;i<110;i++)f.update(dt,{fire:true},16/9)
assert.equal(f.step,1)
const before=f.shield
f.update(dt,{roll:true},16/9)
f.damage(28,f.goal.pos)
assert.equal(f.shield,before)
for(let i=0;i<60;i++)f.update(dt,{boost:true},16/9)
assert.ok(f.boost<80)
f.damage(240,f.goal.pos)
assert.equal(f.done,true)
assert.equal(f.win,false)
f.clear()
