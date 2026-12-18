'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {runInNewContext}=require('node:vm')
const source=readFileSync(require.resolve('../public/cockpit.js'),'utf8')

function init(saved){
  const nodes={},element=()=>({lastElementChild:{},setAttribute(){},open:true})
  const document={createElement:element,body:{append(){}},documentElement:{dataset:{},style:{setProperty(){}}},
    getElementById:id=>nodes[id]??=element()}
  const storage={getItem:()=>JSON.stringify(saved),setItem:(_,value)=>saved=JSON.parse(value)}
  const ui=runInNewContext(source+';Cockpit',{document,window:{addEventListener(){}},localStorage:storage,getComputedStyle:()=>({})})
  ui.init({change(){}})
  return {ui,nodes,saved:()=>saved}
}

test('zoom resets to the previous 75% lens and provides wide and close views on either side',()=>{
  const {ui,nodes}=init()
  const check=(percent,scale)=>{
    assert.equal(ui.prefs.zoom,percent)
    assert.equal(nodes['cp-zoomOut'].textContent,percent+'%')
    assert.equal(ui.magnification(ui.prefs.zoom),scale)
  }
  check(100,.75)
  for(let n=0;n<6;n++)ui.zoom(-5)
  check(75,.5625)
  assert.equal(nodes['cp-out'].disabled,true)
  for(let n=0;n<24;n++)ui.zoom(5)
  check(190,1.425)
  assert.equal(nodes['cp-in'].disabled,true)
  nodes['cp-center'].onclick()
  check(100,.75)
  ui.zoom(5)
  nodes['cp-reset'].onclick()
  check(100,.75)
})

test('legacy controls migrate custom lenses once, preserving touch layout and visibility',()=>{
  for(const [legacy,display] of [[75,100],[80,105],[90,120],[100,100],[105,140],[140,185]]){
    const {ui,saved}=init({zoom:legacy,layout:'wide',map:false,controlAlpha:80})
    assert.equal(ui.prefs.zoom,display)
    ui.zoom(-5)
    const next=init(saved()).ui.prefs
    assert.equal(next.zoom,display-5)
    assert.equal(next.layout,'wide')
    assert.equal(next.map,false)
    assert.equal(next.controlAlpha,80)
  }
})
