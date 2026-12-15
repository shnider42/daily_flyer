'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')

const source=['track','view'].map(file=>readFileSync(join(__dirname,'..','public',file+'.js'),'utf8')).join('\n')
let now=0
const ui={
  document:{getElementById:()=>({getContext:()=>({})})},
  innerWidth:1440,innerHeight:900,devicePixelRatio:1,quality:'High',
  performance:{now:()=>now},Garage:{sheet:''},cars:[]
}
const view=runInNewContext(source+'\n;({camera,ground,point,angle,setTrack,sizeScreen})',ui)
view.sizeScreen()
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
function start(track='spa'){
  view.setTrack(track)
  now=0
  ui.Controller={look:{x:0,y:0}}
  ui.me={s:500,t:-2,v:58,yaw:.12,d:{out:''},stock:track==='talladega'}
  ui.state='run';ui.clock=0;ui.angled=true;ui.smoothing=35
  return view.camera()
}
function look(x,y,ms=1000){
  ui.Controller.look={x,y}
  now+=ms
  return view.camera()
}

test('right stick points the view left, right and behind the car in both series',()=>{
  for(const track of ['spa','talladega']){
    const base=start(track)
    const before=structuredClone(ui.me)
    for(const [x,y] of [[1,0],[0,1],[-1,0],[-.7,-.7],[0,-1]]){
      const cam=look(x,y)
      const bearing=base.p.a+ui.me.yaw+Math.atan2(x,-y)
      const ahead=view.ground(cam,{x:cam.p.x+6*Math.cos(bearing),y:cam.p.y+6*Math.sin(bearing)})
      near(ahead.x,base.x,.0001)
      assert.ok(ahead.y<base.y)
      const pivot=view.ground(cam,base.p)
      near(pivot.x,base.x);near(pivot.y,base.y)
      near(cam.pitch,base.pitch);near(cam.k,base.k)
    }
    const partial=view.angle(base.rot-look(.2,0).rot)
    assert.ok(partial>0&&partial<Math.PI/2)
    assert.deepEqual(ui.me,before)
  }
})

test('look and return spring match at variable frame rates, including repeated samples',()=>{
  const responses=[]
  for(const frames of [[20,20,20,20,20],[8,17,31,12,32],Array(12).fill(1000/120)]){
    const base=start()
    const move=(x,dt)=>base.rot-look(x,0,dt).rot
    const side=frames.map(dt=>move(1,dt)).at(-1)
    near(move(1,0),side)
    const back=frames.map(dt=>move(0,dt)).at(-1)
    assert.ok(back>0&&back<side&&side<Math.PI/2)
    responses.push([side,back])
    for(let i=0;i<45;i++)move(0,16)
    near(move(0,0),0)
  }
  for(const [side,back] of responses){near(side,responses[0][0]);near(back,responses[0][1])}
})

test('looking across the rear seam takes the short arc without a full turn',()=>{
  const base=start('talladega')
  const right=look(.04,1)
  for(let i=0;i<60;i++){
    const cam=look(-.04,1,1000/60)
    assert.ok(Math.abs(cam.rot-right.rot)<.09)
  }
  near(right.rot-view.camera().rot,2*Math.atan(.04))
  for(let i=0;i<60;i++)look(0,0,1000/60)
  near(view.camera().rot,base.rot)
})

test('the chase filter keeps following while looking, and a frozen retirement clock allows free look',()=>{
  function turn(x){
    start()
    ui.me.yaw+=.7
    ui.clock=.1
    return look(x,0)
  }
  const follow=turn(0),side=turn(1)
  near(follow.rot-side.rot,Math.PI/2)
  ui.me.d={out:'Engine',broken:9}
  ui.me.retired=1;ui.me.yaw+=2
  const rear=look(0,1)
  near(view.angle(follow.rot-rear.rot),Math.PI)
  near(look(0,0).rot,follow.rot)
  near(ui.clock,.1)
})

test('grid, pause, walking, a fresh car and no controller all clear the glance',()=>{
  const base=start()
  ui.angled=false
  for(const state of ['grid','paused']){
    near(base.rot-look(1,0).rot,Math.PI/2)
    ui.state=state
    view.camera()
    ui.state='run'
    near(view.camera().rot,base.rot)
  }
  look(1,0)
  ui.Garage.sheet='pitPlan'
  near(view.camera().rot,base.rot)
  ui.Garage.sheet=''
  look(1,0)
  ui.me.walk={s:520,t:-10}
  near(look(-1,0).rot,-view.point(520).a-Math.PI/2)
  ui.me.walk=null
  near(view.camera().rot,base.rot)
  look(1,0)
  ui.me={...ui.me}
  near(view.camera().rot,base.rot)
  look(-1,0)
  delete ui.Controller
  near(view.camera().rot,base.rot)
})

test('all four views stay on the graded surface and inside the terrain budget at race speed',()=>{
  for(const track of ['sonoma','talladega','monaco','spa','laguna','suzuka','nord','indy','imola']){
    start(track)
    for(const [w,h] of [[393,852],[926,428],[3440,1440]]){
      ui.innerWidth=w;ui.innerHeight=h;view.sizeScreen()
      for(const stock of [true,false]){
        ui.me.stock=stock;ui.me.v=88
        let last=0
        for(const mode of ['flat','angled','chase','onboard']){
          ui.cameraMode=mode;ui.angled=mode!=='flat'
          const cam=view.camera()
          const den=cam.cr-cam.y*cam.sr/cam.f
          const forward=cam.y/den/cam.k
          assert.ok(cam.radius<=200.01&&den>.01)
          assert.ok(forward>42,track+' '+mode+' '+forward)
          if(mode!=='flat')assert.ok(cam.pitch>last)
          last=cam.pitch
          near(view.ground(cam,cam.p).y,cam.y)
          if(cam.hill){
            let prev=-Infinity
            for(let y=-cam.y/den;y<h-cam.y;y+=10){
              const value=cam.hill.projectRow(y)
              assert.ok(value>prev)
              prev=value
            }
          }
        }
      }
    }
    ui.me.d={out:'Crash',broken:9}
    ui.me.retired=.6
    const wreck=view.camera()
    assert.equal(wreck.onboard,0)
    assert.ok(wreck.pitch<1)
    delete ui.cameraMode
  }
})
