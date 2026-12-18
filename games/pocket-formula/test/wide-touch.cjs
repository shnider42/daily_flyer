'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const source=readFileSync(join(__dirname,'../public/cockpit.js'),'utf8')

// Deliberately deny pointer capture and halve the rendered size, like the
// viewport compensation on Safari. The original targets still own touches.
function setup(){
  const listeners={},rails={}
  let reads=0,allowed=true
  function element(){
    return {
      style:{},classList:{toggle(){},add(){},remove(){}},setAttribute(){},
      offsetWidth:46,append(...nodes){this.children=nodes},
      contains(node){return this===node||this.children.includes(node)},
      getBoundingClientRect(){
        reads++
        return {left:15,top:40,width:this.offsetWidth/2,height:this.offsetHeight/2}
      }
    }
  }
  const window={addEventListener:(name,handler)=>{listeners[name]=handler}}
  const cockpit=runInNewContext(source+'; Cockpit',{window,document:{createElement:element}})
  const input={x:0,y:0}
  const wide=cockpit.bindWide({append(el){rails[el.id]=el}},{
    change(x,y){input.x=x;input.y=y},allowed:()=>allowed
  })
  const bar=Object.assign(rails.wideSteer,{offsetWidth:396,offsetHeight:66})
  const power=Object.assign(rails.widePower,{offsetWidth:72,offsetHeight:184})
  const event=(pointerId,clientX,clientY)=>({pointerId,clientX,clientY,pointerType:'touch',preventDefault(){}})
  return {cockpit,wide,bar,power,input,listeners,event,reads:()=>reads,block:()=>{allowed=false}}
}

test('Wide steering scales the control range once per pointer and survives a missed Safari release',()=>{
  const {cockpit,bar,power,input,listeners,event,reads}=setup()
  cockpit.prefs.layout='wide'
  bar.onpointerdown(event(1,114,55))
  power.onpointerdown(event(2,34,86))
  assert.deepEqual(input,{x:0,y:0})
  listeners.pointermove(event(1,114+19.5,900))
  listeners.pointermove(event(2,-500,86-20))
  assert.ok(input.x>.20&&input.x<.22&&input.y>.59&&input.y<.61)
  listeners.pointermove(event(1,114-85,0))
  listeners.pointermove(event(2,0,86+32))
  assert.deepEqual(input,{x:-1,y:-1})
  assert.equal(reads(),2)
  listeners.touchcancel({touches:[{target:bar.children.at(-1)}]})
  assert.deepEqual(input,{x:-1,y:0})
  listeners.orientationchange()
  assert.deepEqual(input,{x:0,y:0})
})

test('wide controls ignore compact layout presses, blocked input and stale pointer events',()=>{
  const {cockpit,bar,power,wide,listeners,input,event,block}=setup()
  for(const layout of ['standard','mirror','stack']){
    cockpit.prefs.layout=layout
    bar.onpointerdown(event(1,0,0))
    power.onpointerdown(event(2,0,0))
    assert.deepEqual(input,{x:0,y:0})
  }
  cockpit.prefs.layout='wide'
  bar.onpointerdown(event(1,0,0))
  bar.onpointerdown(event(3,300,0))
  listeners.pointerup(event(3))
  assert.equal(input.x,-1)
  bar.onpointerdown({...event(4,300,0),isPrimary:true})
  listeners.pointercancel(event(1))
  assert.equal(input.x,1)
  wide.clear()
  block()
  power.onpointerdown(event(2,0,0))
  listeners.pointermove(event(4,0,0))
  assert.deepEqual(input,{x:0,y:0})
})
