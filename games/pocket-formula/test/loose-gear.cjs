'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const source=readFileSync(require.resolve('../public/loose-gear.js'),'utf8')
const world=new Function('point','ground','CircuitArt','D','W','H',source+';return LooseGear')(
  (s,t)=>({s,t,a:-Math.PI/2}),
  (cam,p)=>p.s>100?null:{x:cam.x+cam.k*p.t,y:cam.y-cam.k*p.s*cam.cr,k:cam.k,z:1+p.s*.01},
  {otherDeck:(cam,s)=>s===42},1,400,640)
const cam={x:200,y:320,sr:Math.sqrt(.75),cr:.5,k:32,f:1000,rot:0}
const item=(type,extra)=>({type,s:0,t:0,z:0,roll:0,yaw:0,...extra})
const noop=()=>{}
function render(gear,camera=cam,stock=false){
  const calls=[],paint=[]
  let depth=0
  function trace(...coords){
    assert.ok(coords.every(Number.isFinite))
    calls.push(coords)
  }
  const g={
    beginPath:noop,closePath:noop,fill:noop,stroke:noop,
    moveTo:trace,lineTo:trace,arc:trace,fillRect:trace,
    setTransform:trace,transform:trace,scale:trace,
    save(){depth++},restore(){assert.ok(depth>0);depth--},
    set strokeStyle(v){paint.push(v)},set fillStyle(v){paint.push(v)}
  }
  world.draw(g,{walk:{gear},stock},camera)
  assert.equal(depth,0)
  return {calls,paint}
}

test('each dropped item keeps its own silhouette, colour and contact shadow',()=>{
  const colors={guitar:'#fa5331',kick:'#eff6fa',tom:'#ffc15a',cymbal:'#ffe699',stick:'#ffe39c',
    flag:'#ffe83e',kit:'#ce3021',camera:'#52a6b9',stool:'#db2229',cooler:'#1976c2',bottle:'#e42924'}
  const paths=new Set()
  for(const [type,color] of Object.entries(colors)){
    const ground=render([item(type)])
    assert.ok(ground.paint.includes(color),type)
    assert.ok(ground.paint.includes('#050810a8'),type)
    paths.add(JSON.stringify(ground.calls))
    const raised=render([item(type,{z:2})])
    assert.ok(raised.paint.includes('#08112442'))
    assert.notDeepEqual(raised.calls,ground.calls)
    assert.deepEqual(raised.calls.slice(0,2),ground.calls.slice(0,2))
  }
  assert.equal(paths.size,11)
  const stock=render([item('kit')],cam,true)
  assert.ok(stock.paint.includes('#ffd84a')&&!stock.paint.includes('#ce3021'))
})

test('resting, edge-on and inverted parts render on banked turns from compact snapshots',()=>{
  for(const pose of [cam,{...cam,sr:0,cr:1,k:14,bank:-.23}]){
    for(const roll of [0,Math.PI/2,-Math.PI/2,Math.PI]){
      const gear=['guitar','kick','tom','tom','cymbal','stick','stick','camera','kit','flag','bottle','stool','cooler']
        .map((type,i)=>Object.freeze(item(type,{roll,yaw:i*.42,z:i*.23,t:(i-6)*.65})))
      const frame=render(Object.freeze(gear),pose)
      assert.deepEqual(frame,render(JSON.parse(JSON.stringify(gear)),pose))
    }
  }
})

test('near gear overlaps distant gear after shadows, retaining the original array order',()=>{
  const near=item('guitar',{s:-1}),far=item('bottle',{s:1})
  const gear=[near,far]
  const {paint}=render(gear)
  assert.equal(gear[0],near)
  assert.ok(paint.lastIndexOf('#050810a8')<paint.indexOf('#e42924'))
  assert.ok(paint.indexOf('#e42924')<paint.indexOf('#fa5331'))
  for(const hidden of [undefined,[],[item('guitar',{s:42})],[item('kit',{t:80})],
    [item('tom',{s:109})],[item('unknown')]])assert.equal(render(hidden).calls.length,0)
})
