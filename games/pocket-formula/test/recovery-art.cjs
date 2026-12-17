'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const code=['driver','recovery-art'].map(n=>readFileSync(require.resolve('../public/'+n+'.js'),'utf8')).join('\n')
const roadGap=(a,b)=>a.s-b.s
const {RecoveryArt,DriverArt}=new Function('point','ground','roadGap','CircuitArt','TrackCrew','D','W','H',
  code+';return {RecoveryArt,DriverArt}')(
  (s,t)=>({s,t,a:-Math.PI/2}),
  (cam,p)=>p.s>100?null:{x:cam.x+p.t*cam.k,y:cam.y-p.s*cam.k*cam.cr,k:cam.k},
  roadGap,{otherDeck:(cam,s)=>s===42},{distance:(a,b)=>Math.hypot(roadGap(a,b),a.t-b.t)},1,640,400)
const camera={x:320,y:200,k:32,sr:Math.sqrt(.75),cr:.5,rot:0,f:980}
function scene(){
  const truck={s:-4,t:3,v:0,yaw:0,dir:1,time:0,stage:'park',medic:null}
  const fallen={id:0,human:true,walk:{s:0,t:0,hit:true},recovery:{by:null,progress:0,truck}}
  const me={id:1,human:true,color:'#f10233',number:'42',walk:{s:1,t:1,speed:0}}
  return {truck,fallen,me,cars:[fallen,me]}
}
function draw({cars,me},layer,cam=camera,time=.12){
  let depth=0
  const shapes=[],colors=[],trace=(...values)=>{
    assert.ok(values.every(Number.isFinite))
    shapes.push(values)
  }
  const g={
    beginPath(){},closePath(){},stroke(){},fill(){},fillText(){},
    setTransform:trace,transform:trace,scale:trace,moveTo:trace,lineTo:trace,arc:trace,
    ellipse:trace,rotate:trace,translate:trace,fillRect:trace,
    save(){depth++},restore(){assert.ok(--depth>=0)},
    set fillStyle(c){colors.push(c)},set strokeStyle(c){colors.push(c)}
  }
  if(layer==='helper')DriverArt.draw(g,me,time,cam,RecoveryArt.pose(me,cars))
  else RecoveryArt[layer](g,cars,me,time,cam)
  assert.equal(depth,0)
  return {shapes,colors}
}
test('rescue car faces, beacons and inboard door follow the approach, stop and departure',()=>{
  const world=scene(),{truck}=world
  for(const cam of [camera,{...camera,bank:-.15,k:14},{...camera,sr:0,cr:1}]){
    for(const dir of [-1,1]){
      Object.assign(truck,{dir,yaw:dir*1.07,time:0,stage:'park'})
      const closed=draw(world,'vehicles',cam)
      assert.ok(closed.colors.includes('#ffac21')&&closed.colors.includes('#28adff'))
      assert.notDeepEqual(draw(world,'vehicles',cam,.38),closed)
      truck.time=.53
      const open=draw(world,'vehicles',cam)
      assert.ok(open.colors.includes('#80bacb')&&open.shapes.length>closed.shapes.length)
      assert.deepEqual(open,draw(JSON.parse(JSON.stringify(world)),'vehicles',cam))
      truck.stage='leave'
      assert.deepEqual(draw(world,'vehicles',cam),closed)
    }
  }
  for(const s of [42,105,-80]){
    truck.s=s
    assert.equal(draw(world,'vehicles').shapes.length,0)
  }
})
test('the medic walks, kneels, then stands on the way back without changing the snapshot',()=>{
  const world=scene(),{truck,fallen}=world
  Object.assign(truck,{stage:'walk',medic:Object.freeze({s:1,t:0,yaw:Math.PI,z:0,speed:4,stride:1})})
  const walk=draw(world,'actions')
  assert.ok(walk.colors.includes('#019f91'))
  truck.stage='aid'
  fallen.recovery.progress=.4
  const aid=draw(world,'actions')
  assert.ok(aid.colors.includes('#61ffca')&&!aid.colors.includes('#bdcacf'))
  assert.notDeepEqual(walk.shapes,aid.shapes)
  Object.assign(fallen.walk,{hit:false,shield:3})
  truck.stage='return'
  assert.ok(draw(world,'actions').colors.includes('#61ffca'))
  truck.medic=null
  fallen.walk.shield=0
  assert.equal(draw(world,'actions').shapes.length,0)
})
test('a nearby helper sees the revive badge and kneels for player zero',()=>{
  const world=scene(),{me,fallen}=world
  fallen.recovery.truck=null
  assert.ok(draw(world,'actions').colors.includes('#007c78'))
  const before=draw(world,'helper')
  me.rescue={reviving:0}
  Object.freeze(me.walk)
  fallen.recovery.progress=.17
  const pose=draw(world,'helper')
  assert.notDeepEqual(pose,before)
  assert.ok(!pose.colors.includes('#bdcacf'),'no pit tool')
  fallen.recovery.progress=.33
  assert.notDeepEqual(draw(world,'helper'),pose)
  me.rescue.reviving=null
  assert.deepEqual(draw(world,'helper'),before)
  for(const s of [42,28]){
    fallen.walk.s=s
    assert.equal(draw(world,'actions').shapes.length,0)
  }
  fallen.walk.s=0
  me.walk=null
  assert.equal(draw(world,'actions').shapes.length,0)
})
