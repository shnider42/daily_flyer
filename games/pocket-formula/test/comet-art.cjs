'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')

const code=['track','damage','cars','midway','view'].map(n=>
  readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const ui={document:{getElementById:()=>({getContext:()=>({})})},
  devicePixelRatio:1,quality:'High',state:'run',smoothing:0,clock:0,roadGap:(a,b)=>a.s-b.s}
const {Damage,CarArt,Midway,camera,sizeScreen,setTrack}=runInNewContext(
  code+';({Damage,CarArt,Midway,camera,sizeScreen,setTrack})',ui)
function comet(){
  const c={isKart:true,comet:true,occupied:true,color:'#358aff',accent:'#e5ff32',number:'42',
    v:25,s:20,t:0,yaw:0,z:0,pitch:0,bank:0,steer:0,pedal:0,retired:0}
  Damage.init(c,'hardcore',()=>.93)
  return c
}
const noop=()=>{}
function paint(c,rotation=0,cr=.574,draw=CarArt.draw){
  const path=[],labels=[],colors=[],stack=[],opacity=[]
  const trace=(...pts)=>{assert.ok(pts.every(Number.isFinite));path.push(pts)}
  let alpha=1
  const g={
    save(){stack.push(alpha)},restore(){assert.ok(stack.length);alpha=stack.pop()},
    set globalAlpha(a){assert.ok(a>=0&&a<=1);alpha=a;opacity.push(a)},get globalAlpha(){return alpha},
    set fillStyle(v){colors.push(v)},set strokeStyle(v){colors.push(v)},
    transform:trace,translate:trace,rotate:trace,scale:trace,fillRect:trace,
    moveTo:trace,lineTo:trace,arc:trace,ellipse:trace,fillText(v){labels.push(v)},
    stroke:noop,fill:noop,beginPath:noop,closePath:noop
  }
  const cam={x:0,y:0,cr,sr:Math.sqrt(1-cr*cr),f:1600}
  draw(g,c,.39,{cam,center:{x:0,y:0,z:1,k:36},rotation})
  assert.equal(stack.length,0)
  assert.equal(alpha,1)
  return {path,labels,colors,opacity}
}
test('Comet number, twin jets, ground dust and fading shadow follow the pilot',()=>{
  const c=comet(),body=paint(c),shadow=()=>paint(c,0,.574,CarArt.cometShadow)
  assert.deepEqual(body.labels,['42'])
  assert.ok(!body.colors.includes('#26deff'))
  const parked=shadow()
  c.boosting=true
  assert.equal(paint(c).colors.filter(x=>x==='#26deff').length,2)
  assert.ok(shadow().path.length>parked.path.length)
  c.z=5.5
  assert.deepEqual(shadow().path,parked.path)
  assert.ok(shadow().opacity[0]<parked.opacity[0])
  c.boosting=false
  const high=paint(c)
  assert.ok(high.path[0][1]<-5.5)
  assert.notDeepEqual(high.path,body.path)
  c.pitch=.4
  assert.notDeepEqual(paint(c).path,high.path)
  c.bank=.46
  assert.notDeepEqual(paint(c).path,paint({...c,bank:-.46}).path)
  assert.deepEqual(paint(c),paint(JSON.parse(JSON.stringify(c))))
})
test('Comet planes stay finite when edge-on, inverted or missing a crash box',()=>{
  const c=comet()
  c.steer=-.9
  c.breaks=[{roll:-1.5,speed:30}]
  c.d.tires[1]=1
  for(const cr of [1,.574,.34])for(const dir of [0,Math.PI/2,Math.PI]){
    for(const t of [0,1/6,.5,1]){
      c.retired=t*Damage.roll(c).land
      paint(c,dir,cr)
    }
    paint(c,dir,cr,CarArt.effects)
  }
  c.breaks=null
  c.boosting=true
  c.d.broken=9
  assert.ok(!paint(c).colors.includes('#26deff'))
})
test('Comet camera keeps nearby aerial returns in frame on phones and wide screens',()=>{
  setTrack('indy')
  const k=comet(),ball={s:28,t:0,z:5,rise:4,spin:0,age:1}
  ui.me={walk:{kart:true},kart:k}
  ui.cars=[ui.me,{midway:{ball}}]
  for(const [w,h] of [[428,926],[926,428],[1280,720],[2560,1440]])for(const angled of [false,true]){
    Object.assign(ui,{innerWidth:w,innerHeight:h,angled})
    sizeScreen()
    for(const v of [0,58]){
      k.v=v
      k.z=0
      ball.z=5
      const low=camera()
      for(const [z,height] of [[0,5],[5.5,12]]){
        k.z=z
        ball.z=height
        const cam=camera()
        assert.ok(cam.radius<=116.001)
        if(z&&w>h)assert.ok(cam.k<low.k)
        // Read the ball's actual screen position after both transforms.
        let x,y,scale
        const g=new Proxy({
          setTransform(k,b,c,d,u,v){scale=k;x=u;y=v},
          translate(u,v){x+=u*scale;y+=v*scale}
        },{get:(obj,key)=>obj[key]??noop})
        Midway.draw(g,ui.cars,ui.me,0,cam)
        assert.ok(x>w*.15&&x<w*.85)
        assert.ok(y>h*.2&&y<h*.8)
      }
    }
  }
})

test('all eight dodge directions turn through the underbody and recover the roof',()=>{
  const c=comet()
  c.z=3
  const upright=paint(c,0,1),directions=new Set()
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    c.flipX=Math.sin(a);c.flipY=Math.cos(a)
    c.flip=.125
    const winding=paint(c,0,.574)
    directions.add(JSON.stringify(winding.path))
    assert.ok(winding.colors.includes('#d0ffff'))
    for(const f of [.25,.5,.75])for(const pitch of [1,.574,.34]){
      c.flip=f
      const body=paint(c,0,pitch)
      paint(c,0,pitch,CarArt.cometShadow)
      if(f===.5){
        assert.ok(body.colors.includes('#41e3fc'))
        assert.deepEqual(body.labels,[])
      }
    }
    c.flip=0
    assert.deepEqual(paint(c,0,1),upright)
  }
  assert.equal(directions.size,8)
})

test('a burning Comet sheds its own shell and wheels without changing race damage',()=>{
  const c=comet(),clean=JSON.stringify(c.d)
  const fx=()=>paint(c,.4,.574,CarArt.effects)
  c.blaze=.51
  const fire=fx()
  assert.ok(fire.colors.includes('#ff4713')&&fire.colors.includes('#171a20'))
  c.blaze=0;c.burst=.17;c.occupied=false
  assert.deepEqual(paint(c).path,[])
  assert.deepEqual(paint(c,0,1,CarArt.cometShadow).path,[])
  const flash=fx()
  assert.ok(flash.colors.includes('#fff6d6'))
  assert.equal(flash.colors.filter(x=>x==='#ffab45').length,4)
  assert.ok(flash.colors.includes(c.color))
  c.burst=.66
  const debris=fx()
  assert.notDeepEqual(debris.path,flash.path)
  assert.deepEqual(debris,paint(JSON.parse(JSON.stringify(c)),.4,.574,CarArt.effects))
  c.burst=1.65
  assert.deepEqual(fx().path,[])
  assert.equal(JSON.stringify(c.d),clean)
})

test('a helmeted pilot has independent altitude, forward travel and a landing pose',()=>{
  const c=comet()
  c.occupied=false
  c.z=4
  c.pilot={age:.1,x:1.4,y:2.1,z:5}
  const draw=()=>paint(c,0,1,CarArt.effects)
  const airborne=draw()
  assert.ok(airborne.colors.includes('#3b96ff'))
  assert.ok(airborne.path.some(p=>p.length===2&&p[0]===1.4&&p[1]===-2.1))
  c.z=0
  // The passenger's position should be unaffected by the hull landing.
  assert.deepEqual(draw(),airborne)
  c.pilot.age=.56
  assert.notDeepEqual(draw().path,airborne.path)
  c.pilot.z=0
  c.pilot.landed=true
  c.burst=1.62;c.reboot=.03
  const landed=draw()
  assert.ok(landed.colors.includes('#3b96ff'))
  assert.ok(landed.opacity.some(a=>a>0&&a<.1))
})
