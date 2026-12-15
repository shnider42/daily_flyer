'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const code=readFileSync(require.resolve('../public/driver.js'),'utf8')

function setup(){
  const point=(s,t)=>({s,t,a:-Math.PI/2})
  const ground=(cam,p)=>({x:200+p.t*32,y:320-p.s*32*cam.cr,k:32})
  const art=new Function('point','ground','D','W','H',code+';return DriverArt')(point,ground,2,400,650)
  const cam={x:200,y:320,sr:Math.sqrt(.75),cr:.5,f:1000,rot:0}
  const c={id:21,color:'#d7ff20',accent:'#ffffff',number:'42',
    walk:{s:0,t:0,stride:0,speed:6,z:0,yaw:0}}
  let depth=0
  const noop=()=>{}
  function draw(layer='draw',time=.8){
    const commands=[],paint=[],labels=[]
    const check=(...args)=>{
      assert.ok(args.every(Number.isFinite))
      commands.push(args)
    }
    const g={save(){depth++},restore(){assert.ok(depth>0);depth--},
      beginPath:noop,stroke:noop,fill:noop,moveTo:check,lineTo:check,
      translate:check,rotate:check,ellipse:check,setTransform:check,
      fillRect:check,scale:check,fillText:text=>labels.push(text),
      set fillStyle(color){paint.push(color)},set strokeStyle(color){paint.push(color)}}
    art[layer](g,c,time,cam)
    assert.equal(depth,0)
    return {commands,labels,paint}
  }
  return {cam,c,draw}
}
test('helmet and race suit follow the driver through a stride, bank and jump',()=>{
  const {cam,c,draw}=setup()
  const start=draw()
  assert.ok(start.paint.includes('#3b96ff')&&start.paint.includes(c.color))
  assert.deepEqual(start.labels,['42'])
  c.walk.stride=Math.PI/2
  const run=draw()
  assert.notDeepEqual(start.commands,run.commands)
  assert.deepEqual(run.commands[0],start.commands[0])
  c.walk.z=1.48
  const hop=draw()
  assert.deepEqual(hop.commands[0],run.commands[0])
  assert.ok(hop.commands.at(-1)[1]<run.commands.at(-1)[1]-1)
  for(const cr of [1,.5]){
    Object.assign(cam,{cr,sr:Math.sqrt(1-cr*cr),bank:-.14})
    for(let j=-4;j<=4;j++){
      c.walk.yaw=j*Math.PI/4
      draw()
    }
  }
  c.walk.hit=true
  const fallen=draw()
  assert.deepEqual(fallen.commands,draw().commands)
  c.walk=null
  assert.ok(draw().commands.length===0)
})

test('the driver tumbles with the hit, then holds a fixed pose regardless of race time',()=>{
  const {cam,c,draw}=setup()
  for(const cr of [1,.5]){
    Object.assign(cam,{cr,sr:Math.sqrt(1-cr*cr),bank:-.1})
    for(const thrown of [false,true]){
      Object.assign(c.walk,{hit:true,speed:0,fall:0,roll:.96,z:0,thrown})
      const start=draw()
      c.walk.fall=.34
      const turning=draw()
      assert.notDeepEqual(turning.commands,start.commands)
      c.walk.roll=-.96
      const opposite=draw()
      assert.notDeepEqual(opposite.commands,turning.commands)
      c.walk.z=.5
      const airborne=draw()
      assert.deepEqual(airborne.commands[0],opposite.commands[0])
      assert.notDeepEqual(airborne.commands,opposite.commands)
      Object.assign(c.walk,{fall:1.4,z:0})
      const resting=draw()
      assert.notDeepEqual(resting.commands,opposite.commands)
      assert.deepEqual(resting,draw('draw',150))
      assert.equal(resting.paint.includes('#3b96ff'),!thrown)
      assert.equal(resting.paint.includes('#edf1ee'),thrown)
    }
  }
})

test('secondary impacts recoil from the current pose without standing up or swapping limbs',()=>{
  const {cam,c,draw}=setup()
  const length=frame=>frame.commands.find(args=>args.length===7)[3] // shadow half-length
  for(const cr of [1,.5]){
    Object.assign(cam,{cr,sr:Math.sqrt(1-cr*cr),bank:-.08})
    for(const thrown of [false,true]){
      const w=Object.assign(c.walk,{hit:true,speed:0,fall:1.4,roll:.98,z:0,thrown,
        rehits:0,tip:1,twist:Math.PI-.12})
      const rest=draw()
      Object.assign(w,{rehits:1,fall:0,roll:-.9})
      assert.deepEqual(draw(),rest)
      w.fall=.085
      const kick=draw()
      w.roll=-.1
      const nudge=draw()
      assert.ok(length(kick)>1&&length(kick)<length(nudge)&&length(nudge)<length(rest))
      w.roll=.9
      const returnHit=draw()
      assert.notDeepEqual(returnHit.commands,kick.commands,'opposite impulse changes the limb swing')
      w.twist=.4
      assert.notDeepEqual(draw().commands,returnHit.commands)
      w.twist=Math.PI-.12
      w.fall=1.4
      assert.deepEqual(draw(),rest)
    }
  }
})

test('a second contact mid-fall keeps the current tip and airborne pose',()=>{
  const {c,draw}=setup()
  const w=Object.assign(c.walk,{hit:true,speed:0,fall:0,roll:-.9,z:.42,
    rehits:2,tip:.64,twist:2.3})
  const air=draw()
  const shadow=air.commands.find(args=>args.length===7)
  assert.ok(Math.abs(shadow[3]-(.33+.72*Math.sin(w.tip*Math.PI/2)))<1e-9)
  w.z=0
  assert.notDeepEqual(draw().commands,air.commands)
})

test('throwing changes the arm pose and leaves a separate helmet with a stationary ground shadow',()=>{
  const {c,draw}=setup()
  Object.assign(c.walk,{thrown:true,throwTime:0})
  const release=draw()
  assert.ok(!release.paint.includes('#3b96ff')&&release.paint.includes('#edf1ee'))
  c.walk.throwTime=.25
  assert.notDeepEqual(release.commands,draw().commands)
  c.walk=null
  c.helmet={s:2,t:-1,z:1.4,angle:1.2}
  const air=draw('debris')
  assert.ok(air.paint.includes('#3b96ff'))
  c.helmet.z=0
  const ground=draw('debris')
  assert.deepEqual(air.commands[0],ground.commands[0])
  const transform=frame=>frame.commands.filter(args=>args.length===6).at(-1)
  assert.ok(transform(air)[5]<transform(ground)[5])
  c.helmet.angle+=1
  assert.notDeepEqual(ground.commands,draw('debris').commands)
  c.helmet=null
  assert.equal(draw('debris').commands.length,0)
})
