'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const code=readFileSync(require.resolve('../public/driver.js'),'utf8')

function setup(){
  const point=(s,t)=>({s,t,a:-Math.PI/2})
  const ground=(cam,p)=>({x:200+p.t*32,y:320-p.s*32*cam.cr,k:32})
  let target,stripe
  const project=(_,p)=>{stripe=p.s;return true}
  const TrackCrew={aim:()=>({post:target}),photoTargets:(w,cars)=>cars.filter(b=>b.focus)}
  const art=new Function('point','ground','D','W','H','TrackCrew','Foot','project',code+';return DriverArt')(
    point,ground,2,400,650,TrackCrew,{wall:()=>12},project)
  const cam={x:200,y:320,sr:Math.sqrt(.75),cr:.5,f:1000,rot:0}
  const c={id:21,color:'#d7ff20',accent:'#ffffff',number:'42',
    walk:{s:0,t:0,stride:0,speed:6,z:0,yaw:0}}
  let depth=0
  const noop=()=>{}
  function draw(layer='draw',time=.8,field=[c]){
    const commands=[],paint=[],labels=[]
    const check=(...args)=>{
      assert.ok(args.every(Number.isFinite))
      commands.push(args)
    }
    const g={save(){depth++},restore(){assert.ok(depth>0);depth--},
      beginPath:noop,closePath:noop,stroke:noop,fill:noop,moveTo:check,lineTo:check,
      translate:check,rotate:check,ellipse:check,setTransform:check,
      fillRect:check,scale:check,fillText:text=>labels.push(text),
      set fillStyle(color){paint.push(color)},set strokeStyle(color){paint.push(color)}}
    if(layer==='trackside'||layer==='photo')art[layer](g,field,c,time,cam)
    else art[layer](g,c,time,cam)
    assert.equal(depth,0)
    return {commands,labels,paint}
  }
  return {cam,c,draw,aim:post=>{target=post},get stripe(){return stripe}}
}
test('supply pads distinguish both players, respond to aim and bell, and hide for fallen drivers',()=>{
  const {c,draw,aim}=setup()
  c.walk.post={s:2,t:3}
  const guest={...c,id:20,walk:{post:{s:-1,t:-2}}}
  const pads=()=>draw('trackside',.4,[c,guest])
  const initial=pads()
  assert.ok(initial.paint.includes('#dcff39')&&initial.paint.includes('#61ddfa'))
  aim(guest.walk.post)
  assert.ok(pads().commands.length>initial.commands.length)
  guest.walk.post.bell=1
  assert.ok(pads().paint.includes('#15875c'))
  guest.walk.hit=true
  assert.ok(!pads().paint.includes('#61ddfa'))
  c.walk.hit=true
  assert.equal(pads().commands.length,0)
  c.walk=null
  assert.equal(pads().commands.length,0)
})

test('marshal signals and carried equipment follow the runner into service',()=>{
  const {c,draw,cam}=setup()
  for(const stock of [false,true]){
    c.stock=stock
    for(const cr of [.67,1]){
      Object.assign(cam,{cr,sr:Math.sqrt(1-cr*cr)})
      Object.assign(c.walk,{speed:7,stride:1.3,work:0,kit:false,flag:0,dash:0})
      const jog=draw()
      c.walk.dash=1
      assert.notDeepEqual(draw().commands,jog.commands)
      Object.assign(c.walk,{kit:true,flag:2})
      const haul=draw()
      assert.ok(haul.paint.includes(stock?'#ffd84a':'#ce3021'))
      assert.notDeepEqual(haul.commands,draw('draw',.9).commands)
      c.walk.work=.2
      const work=draw()
      assert.ok(work.paint.includes('#fff7be'))
      c.walk.work=.4
      assert.notDeepEqual(work.commands,draw().commands)
      c.walk.hit=true
      assert.ok(!draw().paint.includes('#fff7be'))
      c.walk.hit=false
    }
  }
})

test('trackside photography hides the supply pad, focuses only eligible cars and flashes at the camera',()=>{
  const {c,draw}=setup()
  const field=[c,{id:4,s:2,t:-2,yaw:.45,focus:true}]
  const finder=()=>draw('photo',.55,field)
  assert.equal(finder().commands.length,0)
  Object.assign(c.walk,{post:{s:4,t:0},camera:true,t:-3})
  assert.equal(draw('trackside').commands.length,0)
  assert.ok(finder().paint.includes('#abff54'))
  field[1].focus=false
  assert.ok(!finder().paint.includes('#abff54'))
  const camera=draw()
  assert.ok(camera.paint.includes('#52a6b9'))
  c.walk.flash=.2
  assert.ok(draw().paint.includes('#cdfbff5c'))
  c.walk.hit=true
  assert.equal(finder().commands.length,0)
  assert.ok(!draw().paint.includes('#cdfbff5c'))
})

test('the passenger joins the host badge instead of appearing on the road, even for carrier id zero',()=>{
  const {c,draw}=setup()
  const host={id:0,s:0,t:1,number:'13',color:'#26bda4'}
  Object.assign(c.walk,{ride:0,post:{s:4,t:3},flag:4})
  assert.equal(draw().commands.length,0)
  assert.equal(draw('trackside').commands.length,0)
  const badge=()=>draw('photo',.4,[host,c])
  assert.deepEqual(badge().labels,['#42'])
  const start=badge().commands
  host.t=2
  assert.notDeepEqual(badge().commands,start)
  assert.equal(draw('photo').commands.length,0)
})

test('stool and cooler sit on the track, turn with the driver and disappear on impact',()=>{
  const {c,draw,cam}=setup()
  for(const stock of [false,true]){
    c.stock=stock
    const paint=stock?'#1976c2':'#ff5033'
    for(const cr of [.67,1]){
      Object.assign(cam,{cr,sr:Math.sqrt(1-cr*cr),bank:-.1})
      Object.assign(c.walk,{yaw:0,scoot:true,stride:0,speed:8,hit:false})
      const straight=draw()
      assert.ok(straight.paint.includes(paint))
      c.walk.stride=.45
      assert.notDeepEqual(straight.commands,draw().commands)
      c.walk.yaw=-Math.PI/2
      assert.notDeepEqual(straight.commands,draw().commands)
      c.walk.hit=true
      assert.ok(!draw().paint.includes(paint))
    }
  }
})
test('the toy finish is 60 m ahead and the solo pace ghost keeps rolling after an early win',()=>{
  const scene=setup(),{c,draw}=scene
  Object.assign(c.walk,{line:-60,scoot:true,startT:-3,toyTime:4.5})
  const first=draw('trackside')
  assert.equal(scene.stripe,0)
  assert.ok(first.paint.includes('#f3cf61'))
  const anchor=frame=>frame.commands.find(args=>args.length===6)
  assert.deepEqual(anchor(first).slice(4),[336,832])
  c.walk.coast=.5
  assert.deepEqual(anchor(draw('trackside')).slice(4),[336,640])
  const shared=draw('trackside',1,[c,{human:true}])
  assert.equal(anchor(shared),undefined)
  assert.ok(shared.paint.includes('#dcff39'))
  c.walk.coast=1
  assert.equal(anchor(draw('trackside')),undefined)
})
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

test('the solo cat starts beside the parked car on either side of the grid',()=>{
  for(const side of [-1,1]){
    const {c,draw}=setup()
    c.s=0
    c.t=side*3.2
    Object.assign(c.walk,{line:c.s,scoot:true,startT:c.t+side*2.2,toyTime:0})
    const x=draw('trackside').commands.find(args=>args.length===6)[4]
    assert.ok(Math.abs((x/2-200)/32-c.t)>2)
  }
})
