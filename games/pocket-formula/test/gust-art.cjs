'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const source=readFileSync(require.resolve('../public/gust-art.js'),'utf8')
const render=new Function('point','ground','CircuitArt',`
  const {sin,cos,PI,min}=Math,D=1,W=1280,H=720
  ${source}
  return GustArt.draw
`)

function paint(age,side=1,hidden=false){
  const traces=[],points=[],stack=[]
  const record=(...args)=>{
    assert.ok(args.every(Number.isFinite))
    traces.push(args)
  }
  const noop=()=>{}
  let opacity=1
  const g={
    save(){stack.push(opacity)},restore(){assert.ok(stack.length);opacity=stack.pop()},
    set globalAlpha(a){assert.ok(a>=0&&a<=1);opacity=a},
    beginPath:noop,stroke:noop,fill:noop,ellipse:record,quadraticCurveTo:record,
    bezierCurveTo:record,moveTo:record,setTransform:record,rotate:record,scale:record
  }
  const draw=render((s,t)=>{points.push([s,t]);return {x:s,y:t,a:0}},
    ()=>({x:640,y:360,k:24}),{otherDeck:()=>hidden})
  const gust={age,air:2,side,startS:84,startT:14*side,endS:90,endT:-7*side}
  const me={walk:{gust,s:87,t:4,z:12}}
  draw(g,[me,{walk:null},{}],me,3,{cr:.54,rot:.2})
  assert.equal(stack.length,0)
  assert.equal(opacity,1)
  assert.equal(gust.age,age)
  return {traces,points}
}
test('gust curls and landing dust are fixed to their own track positions on either side',()=>{
  for(const dir of [1,-1]){
    const start=paint(.23,dir),end=paint(2.13,dir)
    assert.deepEqual(start.points,[[84,dir*14]])
    assert.deepEqual(end.points,[[90,-dir*7]])
    assert.ok(start.traces.length>end.traces.length&&end.traces.length>=10)
    assert.deepEqual(start,paint(.23,dir))
    assert.ok(start.traces.some(t=>t.length===2&&t[0]===-dir&&t[1]===1))
  }
})
test('no drawing at the apex, on the wrong deck, or once the landing settles',()=>{
  for(const r of [paint(1),paint(.2,-1,true),paint(2.7)])assert.deepEqual(r.traces,[])
})
