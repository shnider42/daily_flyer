'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {runInNewContext}=require('node:vm')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const code=readFileSync(join(__dirname,'..','public','viewport.js'),'utf8')

function emitter(props={}){
  const rules={}
  return {
    ...props,
    addEventListener(name,handler,options){rules[name]={handler,options}},
    emit(name,target={},cancelable=true){
      let canceled=false
      const {handler,options}=rules[name]
      handler({target,cancelable,preventDefault(){
        assert.ok(cancelable)
        assert.equal(options.passive,false)
        canceled=true
      }})
      return canceled
    }
  }
}
function setup(noViewport=false){
  const root=emitter({style:{}}),hud={hidden:false}
  const nodes={gameRoot:root,hud,pads:{contains:node=>node.inPads}}
  const vv=noViewport?null:emitter({width:926,height:355,scale:1,offsetLeft:0,offsetTop:0})
  const win=emitter({visualViewport:vv,devicePixelRatio:3})
  const screens=[]
  runInNewContext(code+'\ninstallRaceViewport()',{
    window:win,$:id=>nodes[id],sizeScreen:()=>screens.push([root.style.width,root.style.height])
  })
  return {root,hud,win,vv,screens}
}

test('repeated driving touches block browser zoom and leave native menu and tool clicks intact',()=>{
  const {root,hud,win}=setup()
  const pedal={inPads:true,closest:()=>true},button={closest:()=>true},track={closest:()=>false}
  for(const type of ['touchstart','touchmove','touchend','dblclick']){
    assert.equal(root.emit(type,pedal),true)
    assert.equal(root.emit(type,pedal),true)
    assert.equal(root.emit(type,track),true)
    assert.equal(root.emit(type,button),false)
    assert.equal(root.emit(type,pedal,false),false)
  }
  for(const type of ['gesturestart','gesturechange','gestureend'])assert.equal(win.emit(type),true)
  hud.hidden=true
  assert.equal(root.emit('touchend',button),false)
  assert.equal(root.emit('touchstart',track),false)
  assert.equal(win.emit('gesturestart'),false)
})
test('pan and forced zoom fit the race into the visible rectangle without reallocating the canvas',()=>{
  const {root,vv,screens,win}=setup()
  assert.deepEqual(screens,[['926px','355px']])
  Object.assign(vv,{width:463,height:177.5,scale:2,offsetLeft:201,offsetTop:88.5})
  vv.emit('resize')
  assert.equal(root.style.transform,'translate(201px,88.5px) scale(0.5)')
  vv.offsetLeft=460
  vv.emit('scroll')
  assert.equal(root.style.transform,'translate(460px,88.5px) scale(0.5)')
  assert.equal(screens.length,1)
  Object.assign(vv,{width:214,height:414})
  win.emit('resize')
  assert.deepEqual(screens.at(-1),['428px','828px'])
  Object.assign(vv,{width:428,height:828,scale:1,offsetLeft:0,offsetTop:0})
  win.emit('pageshow')
  assert.equal(root.style.transform,'')
  assert.equal(screens.length,2)
  vv.height=0
  vv.emit('resize')
  assert.equal(root.style.height,'828px')
})
test('browsers without visualViewport retain ordinary resize handling',()=>{
  const {root,win,screens}=setup(true)
  assert.equal(screens.length,1)
  win.emit('resize')
  assert.equal(screens.length,2)
  assert.deepEqual(root.style,{})
})
