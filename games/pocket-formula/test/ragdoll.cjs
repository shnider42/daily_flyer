'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const code=['track','roster','damage','skid','strategy','pit','flags','helmet','ragdoll','scatter-gear',
  'foot','midway','freeride','kart','rescue','music','race']
  .map(file=>readFileSync(require.resolve('../public/'+file+'.js'),'utf8')).join('\n;\n')
const {start,step}=new Function('module',code+`
  return {
    start(track,speed,offset){
      reset('medium',()=>.58,{track,series:'formula',players:2,noAI:true,online:true,footStart:true})
      const b=cars[0],w=me.walk
      me.s=50; w.s=150;w.t=offset
      w.instrument='guitar'
      Object.assign(b,{s:w.s-3.02,t:0,yaw:0,v:speed,walk:null})
      if(Foot.step(me,1/90,{},cars)!=='hit')throw Error('missed driver')
      b.finished=true
      return {b,w}
    },
    step(){return Foot.step(me,1/90,{},cars)}
  }
`)()
function length(p,i,j){
  return Math.hypot(...[0,1,2].map(k=>p[3*i+k]-p[3*j+k]))
}
function check(w){
  const p=w.bones
  assert.equal(p.length,45)
  assert.ok(p.every((v,i)=>Number.isInteger(v)&&Math.abs(v)<320&&(i%3!==2||v>=6)))
  for(const [i,j,d] of [[0,1,51],[1,2,29],[3,5,42],[4,6,42],[5,7,42],[6,8,42],
    [9,11,31],[10,12,31],[11,13,28],[12,14,28]]){
    assert.ok(Math.abs(length(p,i,j)-d)<9,'joint '+i+' → '+j+' length '+length(p,i,j))
  }
}
for(const track of ['indy','spa','suzuka','monaco']){
  test(track+' keeps limbs attached and clears the ground across a slide and secondary hit',()=>{
    const {w,b}=start(track,67,.32)
    const first=w.bones.slice()
    for(let i=0;i<230;i++){
      step()
      check(w)
      if(i===32)assert.notDeepEqual(w.bones,first)
    }
    const settled=w.bones
    for(let i=0;i<40;i++)step()
    assert.equal(w.bones,settled)
    const gear=w.gear
    Object.assign(b,{s:w.s,t:w.t,v:36,finished:false})
    assert.equal(step(),'rehit')
    b.finished=true
    for(let i=0;i<30;i++)step()
    assert.notDeepEqual(w.bones,settled)
    assert.equal(w.gear,gear)
    assert.equal(w.gear.length,1)
    assert.equal(w.tip,1)
    assert.equal(w.rehits,1)
  })
}
test('speed and striking side change the pose without introducing client randomness',()=>{
  const impact=(speed,t)=>{
    const {w}=start('indy',speed,t)
    for(let i=0;i<39;i++)step()
    return w.bones
  }
  const a=impact(65,.46)
  assert.deepEqual(a,impact(65,.46))
  assert.notDeepEqual(a,impact(65,-.46))
  assert.notDeepEqual(a,impact(12,.46))
})
