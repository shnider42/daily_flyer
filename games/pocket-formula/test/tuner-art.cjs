'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {runInNewContext}=require('node:vm')
const source=['roster','damage','motors-art','cars','landmarks','onboard','wreckage']
  .map(name=>readFileSync(require.resolve('../public/'+name+'.js'),'utf8')).join('\n;')

function scene(){
  let depth=0,paths=[],colors=[],images=0
  const noop=()=>{}
  const record=(...pts)=>{assert.ok(pts.every(Number.isFinite));paths.push(...pts)}
  const g={canvas:{width:280,height:170},globalAlpha:1,
    save(){depth++},restore(){assert.ok(--depth>=0)},
    moveTo:record,lineTo:record,fillRect:record,arc:record,ellipse:record,
    scale:record,rotate:record,translate:record,transform:record,setTransform:record,
    beginPath:noop,closePath:noop,fill:noop,stroke:noop,clearRect:noop,
    strokeText:noop,fillText:noop,drawImage(){images++},
    createLinearGradient:()=>({addColorStop:noop}),
    set fillStyle(v){colors.push(v)},set strokeStyle(v){colors.push(v)}}
  const {Roster,CarArt,Onboard,Wreckage}=runInNewContext(source+';({Roster,CarArt,Onboard,Wreckage})',{
    g,W:1280,H:720,D:1,document:{createElement:()=>({getContext:()=>g})},
    clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),angle:x=>x,barrier:()=>12,
    PI:Math.PI,abs:Math.abs,min:Math.min,max:Math.max,sin:Math.sin,cos:Math.cos})
  const grid=Roster.tuners.map(m=>({kind:'tuner',tunerModel:m.id,number:'42',v:36,steer:.1,
    color:m.color,accent:m.accent,d:{front:0,rear:0,engine:0,broken:0,
      crush:[0,0,0,0,0,0],tires:[0,0,0,0],suspension:[0,0,0,0]}}))
  function draw(c,view='chase',rotation=.28,k=60){
    colors=[];paths=[];images=0
    const cam={x:0,y:0,cr:.5,sr:Math.sqrt(.75),rot:0,f:1100,onboard:1,look:0,slip:0}
    if(view==='onboard')Onboard.draw(g,cam,c,1)
    else if(view==='garage')CarArt.tunerPreview(g,c.tunerModel)
    else CarArt.draw(g,c,1,view==='flat'?undefined:{cam,rotation,center:{x:0,y:0,z:1,k}})
    assert.equal(depth,0)
    return {colors,paths,images}
  }
  return {draw,grid,Wreckage}
}
test('every tuner uses its own geometry in garage, inspection, chase and onboard cameras',()=>{
  const {draw,grid}=scene()
  assert.equal(grid.length,8)
  for(const view of ['garage','flat','chase','onboard']){
    const paths=grid.map(c=>JSON.stringify(draw(c,view).paths))
    assert.equal(new Set(paths).size,grid.length,view)
  }
})
test('braking, airborne poses, crush and panel loss stay visible through rolls',()=>{
  const {draw,grid}=scene()
  for(const c of grid){
    const base=draw(c)
    c.pedal=-1
    assert.ok(draw(c).colors.includes('#ff862f'))
    c.jumpZ=.6;c.jumpPitch=-.08
    assert.notDeepEqual(draw(c).paths,base.paths)
    delete c.jumpZ;delete c.jumpPitch
    c.d.crush=[.5,.03,.6,0,.2,.82]
    assert.notDeepEqual(draw(c).paths,base.paths)
    c.d.broken=31;c.d.tires.fill(1)
    assert.ok(!draw(c).colors.includes('#ff862f'))
    draw(c,'onboard')
    c.breaks=[{roll:1.5,speed:52}]
    for(const t of [.13,.54,.95,2]){
      c.retired=t
      draw(c,'chase',t)
    }
  }
})
test('distant stamps track car exchanges and the open roadster loses its driver',()=>{
  const {grid,draw}=scene(),c=grid[0]
  const distant=()=>draw(c,'chase',0,10)
  assert.equal(distant().images,1)
  assert.equal(distant().paths.length,0)
  c.tunerModel='s2000'
  const occupied=distant()
  assert.ok(occupied.paths.length>0)
  c.walk={}
  const empty=distant()
  assert.ok(empty.paths.length>0&&empty.paths.length<occupied.paths.length)
})
test('tuner wrecks shed a hood, doors and deck at their actual chassis scale',()=>{
  const {grid,Wreckage}=scene()
  const event={mask:31,parts:63,s:33,t:0,yaw:0,speed:55,along:55,across:1,side:1}
  for(const c of grid){
    const parts=Wreckage.sample(c,event,0)
    assert.ok(parts.some(p=>p.type==='hood')&&parts.some(p=>p.type==='deck'))
    assert.equal(parts.filter(p=>p.type==='door').length,2)
    assert.ok(parts.every(p=>Number.isFinite(p.s)&&Math.abs(p.s-event.s)<2.3))
  }
})
