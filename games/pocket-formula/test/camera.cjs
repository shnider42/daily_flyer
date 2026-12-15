'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')

const nodes=new Map()
let rows=[],pivot,matrix
const noop=()=>{}
function node(id){
  if(nodes.has(id))return nodes.get(id)
  const el={style:{},hidden:false,classList:{toggle:noop}}
  const ctx=new Proxy({
    canvas:el,
    setTransform(...args){if(id==='scene'){pivot=args.slice(-2);matrix=args}},
    drawImage(...args){if(id==='scene')rows.push(args)}
  },{get:(target,key)=>target[key]??noop})
  el.getContext=()=>ctx
  nodes.set(id,el)
  return el
}
const ui={document:{getElementById:node,createElement:()=>node('buffer')},
  Path2D:class {lineTo(){} closePath(){}},devicePixelRatio:1,innerWidth:926,innerHeight:428,
  me:{s:195,t:0,v:0,yaw:0,d:{out:''}},state:'run',angled:true,quality:'Low',cars:[],particles:[],
  time:()=>'',position:()=>1,Damage:{status:()=>''},count:-1,clock:0,smoothing:35,colors:['red','blue','cyan','white','yellow','lime'],Garage:{hud:noop}}
const code=['track','pit','terrain','skid','view'].map(name=>
  readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')
).join('\n')
const view=runInNewContext(code+'\n;({camera,project,ground,point,sizeScreen,drawWorld,drawHud})',ui)
const near=(actual,wanted)=>assert.ok(Math.abs(actual-wanted)<1e-7,actual+' vs '+wanted)
function ahead(cam){return cam.y/(cam.k*(cam.cr-cam.y*cam.sr/cam.f))}
test('chase view follows driver heading through a bend without turning early',()=>{
  view.sizeScreen()
  const fixedHeading=.73
  for(const s of [180,210,230,240,250,280,305]){
    const p=view.point(s,-5)
    Object.assign(ui.me,{s,t:-5,v:40,yaw:fixedHeading-p.a})
    const cam=view.camera()
    near(cam.rot,-fixedHeading-Math.PI/2)
    assert.ok(view.project(cam,p,fixedHeading+Math.PI/2))
    near(pivot[0],ui.innerWidth/2)
    near(pivot[1],cam.y)
  }
  const last=view.camera().rot
  ui.me.d.out='Wheel lost';ui.me.yaw+=1.3
  near(view.camera().rot,last)
  ui.me.d.out=''
})
test('smoothing lags the car without changing its heading or moving the pivot',()=>{
  ui.me={...ui.me,yaw:0}
  const start=view.camera()
  ui.me.yaw=.3
  ui.clock+=.1
  const turning=view.camera()
  assert.ok(start.rot-turning.rot>.1 && start.rot-turning.rot<.2)
  near(ui.me.yaw,.3)
  near(start.x,turning.x);near(start.y,turning.y)
  near(view.camera().rot,turning.rot) // paused
  ui.clock+=1.5
  assert.ok(Math.abs(start.rot-view.camera().rot-.3)<.0001)
  ui.smoothing=0
  ui.me.yaw=-.4
  near(view.camera().rot,start.rot+.4)
  ui.smoothing=35
})
test('heading smoothing crosses ±π without a full rotation and resets for a new car',()=>{
  ui.me={...ui.me,yaw:Math.PI-.06-view.point(ui.me.s).a}
  const start=view.camera()
  ui.me.yaw-=Math.PI*2-.12
  ui.clock+=.05
  const crossing=view.camera()
  assert.ok(start.rot>crossing.rot && start.rot-crossing.rot<.12)
  ui.me.yaw+=1.7
  ui.clock+=.02
  assert.ok(Math.abs(view.camera().rot-crossing.rot)<.08)
  ui.me={...ui.me,yaw:0}
  near(view.camera().rot,-view.point(ui.me.s).a-Math.PI/2)
})
test('steeper pitch expands road visibility and flat view remains available',()=>{
  ui.me.v=90;ui.angled=true
  const cam=view.camera()
  near(cam.pitch*180/Math.PI,60)
  assert.ok(ahead(cam)>145)
  ui.angled=false
  const flat=view.camera()
  near(flat.pitch,0)
  assert.ok(ahead(flat)<ahead(cam))
  near(flat.rot,cam.rot)
  ui.angled=true
})
test('projected sprites match the road scale even at the edge of the frame',()=>{
  ui.angled=true
  for(const speed of [0,90]){
    ui.me.v=speed
    const cam=view.camera()
    for(const [u,v] of [[0,0],[-7,-11],[5,5]]){
      const p={x:cam.p.x+cam.co*u+cam.si*v,y:cam.p.y-cam.si*u+cam.co*v}
      assert.ok(view.project(cam,p,-cam.rot))
      const diff=(dx,dy)=>view.ground(cam,{x:p.x+(cam.co*dx+cam.si*dy)*.001,y:p.y+(cam.co*dy-cam.si*dx)*.001})
      const l=diff(-1,0),r=diff(1,0),t=diff(0,-1),b=diff(0,1)
      near(matrix[0],(r.x-l.x)*500);near(matrix[1],(r.y-l.y)*500)
      near(matrix[2],(b.x-t.x)*500);near(matrix[3],(b.y-t.y)*500)
    }
  }
})
test('both projections cover the viewport at speed with no clipped buffer samples',()=>{
  Object.assign(ui.me,{v:91,s:240,t:20,yaw:Math.PI})
  for(const [width,height] of [[926,428],[428,926],[320,810],[1280,720],[2560,1440],[3440,1080]]){
    ui.innerWidth=width;ui.innerHeight=height;ui.quality='Low'
    view.sizeScreen()
    for(const angled of [true,false]){
      ui.angled=angled
      const cam=view.camera()
      assert.ok(cam.radius<=200.000001)
      rows=[]
      view.drawWorld(0)
      assert.ok(node('track').hidden)
      let sum=0
      for(const [src,x,y,w,h,dx,dy,dw,dh] of rows){
        assert.ok(x>=0&&y>=0&&w>0&&h>0)
        assert.ok(x+w<=src.width&&y+h<=src.height)
        assert.equal(dx,0);assert.equal(dy,sum);assert.equal(dw,node('scene').width)
        sum+=dh
      }
      assert.equal(sum,node('scene').height)
    }
    ui.angled=true;ui.quality='High';view.sizeScreen()
    view.drawWorld(0)
    assert.ok(!node('track').hidden)
    assert.match(node('track').style.transform,/perspective\(.*rotateX\(/)
  }
})
test('wrong-way cue tracks real heading and yields to retirement',()=>{
  ui.me.yaw=Math.PI
  view.drawHud();assert.equal(node('warning').textContent,'Wrong way')
  ui.me.d.out='Fire'
  view.drawHud();assert.equal(node('warning').textContent,'Retired')
  ui.me.d.out='';ui.me.yaw=0
  view.drawHud();assert.notEqual(node('warning').textContent,'Wrong way')
})
