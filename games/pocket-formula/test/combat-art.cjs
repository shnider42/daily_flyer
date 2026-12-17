'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const source=require('node:fs').readFileSync(require.resolve('../public/combat-art.js'),'utf8')
const render=new Function('point','project','ground','CircuitArt',`
  const W=1280,H=720,D=1
  ${source}
  return CombatArt`)
function paint({type='mine',pop=-1,age=1,hidden=false,kind='bike',hit=false,weapon,layer='road'}={}){
  let depth=0
  const calls=[],record=(...v)=>{assert.ok(v.every(Number.isFinite));calls.push(v)},noop=()=>{}
  const g={save(){depth++},restore(){assert.ok(depth>0);depth--},
    beginPath:noop,fill:noop,stroke:noop,closePath:noop,ellipse:record,
    arc:record,moveTo:record,lineTo:record,setTransform:record,
    set strokeStyle(v){calls.push(v)},set fillStyle(v){calls.push(v)}}
  const art=render((s,t)=>({x:s,y:t,a:0}),()=>true,
    (_,p)=>({x:p.x+640,y:p.y+360,k:31}),{otherDeck:()=>hidden})
  const shot=weapon&&{s:0,t:0,endS:10,endT:3,type:weapon,hit,age}
  const me={kind,combat:{traps:[{type,pop,age,s:23,t:3,yaw:1}],shot}}
  const before=JSON.stringify(me)
  if(layer==='hands')art.hands(g,shot,(x,y,z)=>[x+y,z],.9,.13)
  else art[layer](g,[me],me,3,{sr:.8,cr:.6})
  assert.equal(depth,0);assert.equal(JSON.stringify(me),before)
  return calls
}

test('only active hazards are painted below the cars, then pop above the cars',()=>{
  for(const type of ['mine','oil','spikes']){
    const road=paint({type}),layer='draw'
    assert.ok(road.length)
    assert.deepEqual(paint({type,layer}),[])
    assert.deepEqual(paint({type,pop:.14}),[])
    assert.deepEqual(paint({type,hidden:true}),[])
    assert.deepEqual(paint({type,kind:null}),[])
    assert.ok(paint({type,pop:.14,layer}).length)
    assert.deepEqual(paint({type,pop:.14,hidden:true,layer}),[])
    assert.deepEqual(paint({type,pop:.71,layer}),[])
    assert.notDeepEqual(road,paint({type:type==='mine'?'oil':'mine'}))
  }
})
test('shot colors, impact and hand projection use the same weapon and age',()=>{
  for(const [weapon,color] of [['pistol','#76ffff'],['machine','#ffd64d']]){
    const shot={weapon,age:.07,layer:'draw'}
    const miss=paint(shot)
    assert.ok(miss.includes(color))
    assert.ok(paint({...shot,hit:true}).length>miss.length)
    assert.ok(paint({...shot,layer:'hands'}).includes(color))
    assert.deepEqual(paint({...shot,age:.15}),[])
    assert.deepEqual(paint({...shot,hidden:true}),[])
  }
})
