'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const Pad=require('../public/gamepad.js')
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b)
const standard=Pad.layout()
const linear=Pad.profile(false,{dead:0,trigger:0,sensitivity:100,curve:0,speed:0})
function pad(x=0,gas=0,brake=0,id='Xbox Wireless Controller'){
  const buttons=Array.from({length:17},(_,i)=>{
    const value=i===7?gas:i===6?brake:0
    return {value,pressed:value>.5}
  })
  return {id,mapping:'standard',axes:[x,0,0,0],buttons}
}

test('Xbox and DualSense analog triggers work below the digital pressed threshold',()=>{
  for(const [id,gas,brake] of [['Xbox Wireless Controller','RT','LT'],['DualSense Wireless Controller','R2','L2']]){
    const device=pad(.1,.325,.01,id)
    assert.equal(Pad.keyName(device,standard.gas),gas)
    assert.equal(Pad.keyName(device,standard.brake),brake)
    const sample=Pad.read(device,standard,Pad.profile(false,{dead:10,trigger:10}))
    assert.equal(sample.turn,0)
    near(sample.gas,.25)
    assert.equal(sample.brake,0)
  }
})

test('gas and brake stay proportional and braking wins across keyboard, touch and controller',()=>{
  const drive=(gas,brake,x=0,y=0,ty=0)=>Pad.combine(Pad.read(pad(.3,gas,brake),standard,linear),false,x,y,0,ty)
  assert.equal(drive(.4,0).throttle,.4)
  assert.equal(drive(.85,.2).throttle,-.2)
  assert.equal(drive(0,.2,0,1).throttle,-.2)
  assert.equal(drive(.4,0,0,-1).throttle,-1)
  assert.equal(drive(.4,0,0,0,-1).throttle,-1)
  assert.equal(drive(0,0,-1).turn,-1)
  assert.equal(drive(0,0).throttle,0)
})

test('swapping sticks and signed trigger axes keeps walking separate from driving',()=>{
  const map=Pad.layout({...standard,swap:true,gas:'+4',brake:'-5'})
  const device=pad()
  device.axes=[1,0,.3,-.4,-.2,.5]
  const sample=Pad.read(device,map,linear)
  near(sample.gas,.4)
  near(sample.brake,.25)
  near(sample.look.x,1)
  assert.deepEqual(Pad.combine(sample,true,0,0,0,0),{turn:0,throttle:0,walkX:.3,walkY:.4})
  assert.equal(Pad.read(pad(),map,linear).gas,0)
})

test('speed softens intermediate steering, retains both end stops and allows fast countersteer',()=>{
  const settings={...linear,speed:50}
  const steer=(x,v,sliding=false,p=settings)=>Pad.read(pad(x),standard,p,v,sliding).turn
  const demand=x=>x*(.55+.45*Math.abs(x))
  near(demand(steer(.5,18)),.5)
  near(demand(steer(.5,49)),3/7)
  near(demand(steer(-.5,80)),-1/3)
  near(demand(steer(.5,0,false,{...linear,curve:50})),.375)
  near(steer(.5,80,true),.91/1.91)
  for(const p of [Pad.profile(true),Pad.profile(false)])for(const sliding of [true,false]){
    for(const x of [-1,0,1])near(steer(x,91,sliding,p),x)
  }
})

test('linear stick and triggers reach the real steering rate and drive forces proportionally',()=>{
  const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race']
    .map(name=>readFileSync(join(__dirname,'../public',name+'.js'),'utf8')).join('\n;\n')
  const tick=new Function('module',source+`
    reset('medium',()=>.6,{track:'indy',gridSize:6})
    count=-1
    for(const c of cars)c.finished=!c.human
    return ({turn,throttle})=>{
      Object.assign(me,{s:300,t:0,yaw:0,v:18,u:0,steer:0})
      const heading=point(me.s).a
      simulate(1/90,turn,throttle)
      return {steer:me.steer,rate:90*angle(point(me.s).a+me.yaw-heading),v:me.v}
    }
  `)()
  const run=(x,gas,brake)=>tick(Pad.combine(Pad.read(pad(x,gas,brake),standard,linear,18),false,0,0,0,0))
  const coast=run(0,0,0),full=run(1,0,0),partial=run(-.375,0,0)
  assert.ok(full.steer>0&&full.rate>0)
  near(partial.steer,-.375*full.steer)
  near(partial.rate,-.375*full.rate)
  const gas=run(0,1,0).v-coast.v,brake=run(0,0,1).v-coast.v
  assert.ok(gas>0&&brake<0)
  near(run(0,.35,0).v-coast.v,.35*gas)
  near(run(0,0,.42).v-coast.v,.42*brake)
})

test('old button profiles retain assigned bumpers when adding a camera binding',()=>{
  const old={...standard,gas:5,brake:4}
  delete old.camera
  const upgraded=Pad.layout(old)
  assert.equal(upgraded.gas,5)
  assert.equal(upgraded.brake,4)
  assert.equal(upgraded.camera,11)
  assert.equal(Pad.keyName({id:'DualSense'},Pad.layout().camera),'R1')
})

test('every action has one owner per activity after swapping, saving and migrating old pads',()=>{
  function unique(maps){
    for(const [id,{names}] of Object.entries(Pad.contexts)){
      const bindings=Object.keys(names).map(name=>maps[id][name])
      assert.ok(bindings.every(v=>v!=null&&v!==16),id)
      assert.equal(new Set(bindings).size,bindings.length,id)
    }
  }
  const maps=Pad.layouts()
  unique(maps)
  for(const [id,{names}] of Object.entries(Pad.contexts)){
    for(const action of Object.keys(names)){
      for(const key of [0,1,4,7,9,12,13,14,15,17,31]){
        Pad.assign(maps[id],action,key)
        assert.equal(maps[id][action],key)
        unique(maps)
      }
    }
  }
  assert.deepEqual(Pad.layouts(JSON.parse(JSON.stringify(maps))),maps)
  const old=Pad.layouts({...standard,engine:5,camera:1,gas:'+4',swap:true})
  unique(old)
  assert.equal(old.auto.engine,5)
  assert.equal(old.manual.up,5)
  assert.equal(old.manual.engine,13)
  assert.equal(old.foot.engine,5)
  assert.equal(old.kart.gas,'+4')
  assert.equal(old.gear.swap,true)
  assert.equal(Pad.keyName({},12),'D-pad ↑')
  assert.equal(Pad.keyName({id:'DualSense'},old.manual.up),'R1')
  unique(Pad.layouts({manual:{up:1,engine:1,pit:16,down:'bad',gear:-1}}))
})
