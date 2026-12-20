'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {runInNewContext}=require('node:vm')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=file=>readFileSync(join(__dirname,'../public',file),'utf8')
const source=['damage','motors-art','cars','bike-art','chaos-art','landmarks','onboard']
  .map(name=>read(name+'.js')).join('\n;')
const classes=['rally','atv','prototype']
function car(kind){
  return {id:5,number:'42',color:'#da2929',accent:'#f5cc1f',v:28,pedal:1,steer:.35,
    kind,stock:kind==='stock',compound:'soft',d:{tires:[0,0,0,0],suspension:[0,0,0,0],
      front:0,rear:0,body:0,broken:0,crush:[0,0,0,0,0,0],engine:0,electric:0}}
}
function renderer(){
  let paths=[],colors=[],depth=0,stamps=0
  const noop=()=>{}
  function record(...v){assert.ok(v.every(Number.isFinite));paths.push(...v)}
  const g={
    save(){depth++},restore(){assert.ok(depth>0);depth--},
    scale:record,translate:record,rotate:record,transform:record,setTransform:record,
    lineTo:record,moveTo:record,fillRect:record,arc:record,ellipse:record,
    beginPath:noop,closePath:noop,clearRect:noop,fill:noop,stroke:noop,
    fillText:noop,strokeText:noop,drawImage(){stamps++},
    set fillStyle(v){colors.push(v)},set strokeStyle(v){colors.push(v)},
    createLinearGradient:()=>({addColorStop:noop}),globalAlpha:1
  }
  const env={g,W:1280,H:720,D:1,document:{createElement:()=>({getContext:()=>g})},
    sin:Math.sin,cos:Math.cos,min:Math.min,max:Math.max,angle:x=>x,clamp:(x,a,b)=>Math.min(b,Math.max(a,x))}
  const {CarArt,ChaosArt,Onboard}=runInNewContext(source+'\n;({CarArt,ChaosArt,Onboard})',env)
  return function trace(c,rotation=0,cr=.5,k=60,onboard=false){
    paths=[];colors=[];stamps=0
    const cam={x:640,y:430,cr,sr:Math.sqrt(1-cr*cr),f:1100,rot:0,slip:0,look:0,onboard:1}
    const view={cam,center:{x:640,y:430,z:1,k},rotation}
    if(onboard)Onboard.draw(g,cam,c,2)
    else (c.kind==='bike'?ChaosArt:CarArt).draw(g,c,2,view)
    assert.equal(depth,0)
    return {paths,colors,stamps}
  }
}
test('the three class silhouettes and body-mounted cameras use their own geometry',()=>{
  const html=read('index.html')
  assert.match(html,/motors-art\.js\?v=\d+[\s\S]+src="cars\.js/)
  const draw=renderer()
  for(const onboard of [false,true]){
    const poses=classes.map(kind=>draw(car(kind),0,.5,60,onboard))
    assert.equal(new Set(poses.map(({paths})=>JSON.stringify(paths))).size,3)
    for(const pose of poses)assert.ok(pose.colors.includes('#f5cc1f'))
  }
})
test('the quad loses its rider on foot and the distant stamp follows the driver and damage',()=>{
  const draw=renderer(),c=car('atv')
  const initial=draw(c,0,.5,12)
  assert.ok(initial.paths.length>0&&initial.stamps===1)
  assert.equal(draw(c,0,.5,12).paths.length,0)
  c.walk={}
  const parked=draw(c,0,.5,12)
  assert.ok(parked.paths.length>0&&parked.paths.length<initial.paths.length)
  c.d.tires[2]=1
  const damaged=draw(c,0,.5,12)
  assert.ok(damaged.paths.length>0&&damaged.paths.length<parked.paths.length)
})
test('six jumping classes lift from the road and pitch from takeoff to landing',()=>{
  const draw=renderer()
  for(const kind of [...classes,'formula','stock','bike']){
    const c=car(kind)
    const ground=draw(c).paths
    c.jumpZ=1.4;c.jumpPitch=.21
    const rise=draw(c).paths
    c.jumpPitch=-.31
    const land=draw(c).paths
    assert.notDeepEqual(rise,ground,kind)
    assert.notDeepEqual(land,rise,kind)
    for(const cr of [.22,.5,1])for(const yaw of [0,.64,Math.PI/2,Math.PI])draw(c,yaw,cr)
  }
})
test('panels deform and separate across flat, chase and inverted poses',()=>{
  const draw=renderer()
  for(const kind of classes){
    const c=car(kind)
    const intact=draw(c)
    c.d.crush=[.72,.27,.33,0,.7,0]
    const bent=draw(c)
    assert.notDeepEqual(intact.paths,bent.paths)
    c.d.broken=31;c.d.tires.fill(1);c.d.front=c.d.rear=1
    assert.notDeepEqual(bent.paths,draw(c).paths)
    c.breaks=[{roll:1.5,speed:42}]
    for(const age of [.1,.4,.9,1.5]){
      c.retired=age
      for(const cr of [.22,.5,1])draw(c,age,cr)
    }
  }
})
