'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const code=['rescue','driver'].map(name=>readFileSync(require.resolve('../public/'+name+'.js'),'utf8')).join('\n')
const art=new Function('point','ground','D','W','H','Foot','Kart',code+';return DriverArt')(
  (s,t)=>({s,t,a:-Math.PI/2}), (cam,p)=>({x:200+p.t*32,y:320-p.s*32*cam.cr,k:32}),
  1,400,640,{canExit:c=>!c.v},{stopped:c=>!c.v})
const camera={x:200,y:320,sr:Math.sqrt(.75),cr:.5,f:1000,rot:0}
const driver=()=>({id:0,color:'#d7ff20',accent:'#ffffff',number:'42',walk:{s:0,t:0,yaw:0}})

function render(me,cars,cam=camera){
  const commands=[],paint=[]
  let depth=0
  function trace(...args){
    assert.ok(args.every(Number.isFinite))
    commands.push(args)
  }
  const g={save(){depth++},restore(){assert.ok(depth>0);depth--},
    beginPath(){},closePath(){},stroke(){},fill(){},fillText(){},
    moveTo:trace,lineTo:trace,translate:trace,rotate:trace,ellipse:trace,
    setTransform:trace,fillRect:trace,scale:trace,
    set fillStyle(color){paint.push(color)},set strokeStyle(color){paint.push(color)}}
  if(cars)art.actions(g,cars,me,.25,cam)
  else art.draw(g,me,.25,cam)
  assert.equal(depth,0)
  return {commands,paint}
}

test('instruments follow the shared beat and manual accents, then disappear on impact',()=>{
  for(const cam of [camera,{...camera,sr:0,cr:1,bank:-.12}]){
    for(const [instrument,paint] of [['guitar','#fa5331'],['drums','#ca2825']]){
      const me=driver(),w=Object.assign(me.walk,{instrument,beat:.5,yaw:-1.4})
      const draw=()=>render(me,null,cam)
      const strike=draw()
      assert.ok(strike.paint.includes(paint))
      w.beat+=.125
      const rest=draw()
      assert.notDeepEqual(strike.commands,rest.commands)
      w.accent=.4
      assert.notDeepEqual(rest.commands,draw().commands)
      w.hit=true
      assert.ok(!draw().paint.includes(paint))
    }
  }
})

test('the extinguisher stream advances to the target and ceases after the burst',()=>{
  const me=driver(),r=me.rescue={spray:.95,yaw:Math.PI/2,range:5}
  const start=render(me)
  assert.ok(start.paint.includes('#e42924'))
  r.spray=.55
  const burst=render(me)
  assert.ok(burst.paint.includes('#f1fdff')&&burst.commands.length>start.commands.length)
  r.range=2
  assert.notDeepEqual(render(me).commands,burst.commands)
  r.spray=0
  assert.deepEqual(render(me),render(driver()))
})

test('a driver pulled by player zero appears exactly once and stands up at the rail',()=>{
  const me=driver(),victim={...driver(),id:1,walk:null,rescue:{by:0,body:{s:1.15,t:0,yaw:Math.PI}}}
  const ai=render(me,[victim])
  const human={...victim,walk:victim.rescue.body,rescue:{by:0}}
  assert.deepEqual(ai,render(human))
  assert.equal(render(me,[human]).commands.length,0)
  Object.assign(victim.rescue,{by:null,safe:true})
  const safe=render(me,[victim])
  assert.ok(safe.paint.includes('#79efb1'))
  me.walk=null
  const standing=render(me,[victim])
  assert.ok(standing.paint.includes(victim.color)&&!standing.paint.includes('#79efb1'))
  assert.notDeepEqual(standing.commands,ai.commands)
})

test('a stopped kart shows distress at the kart, only for people on foot',()=>{
  const me=driver(),kart={s:1,t:2,isKart:true,occupied:true,d:{out:'Engine fire',fire:true}}
  const field=[{s:0,t:-3,walk:{kart:true},kart}]
  const marker=render(me,field)
  assert.ok(marker.paint.includes('#ffb852'))
  assert.equal(marker.commands[0][4],200+2*32)
  me.walk=null
  assert.equal(render(me,field).commands.length,0)
})
