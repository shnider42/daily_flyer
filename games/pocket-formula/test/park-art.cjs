'use strict'

const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const code=['freeride','stunt-park'].map(name=>readFileSync(join(__dirname,'../public',name+'.js'),'utf8')).join('\n;\n')

function scene(W,H,angled=true){
  const captures={skies:0,cars:[],scales:[],rings:[],balls:[],shadows:[],effects:[],stack:0,pads:0,spent:0}
  const noop=()=>{}
  const trace=(...args)=>{if(!args.every(Number.isFinite))assert.fail('non-finite projection '+args)}
  const gradient=()=>({addColorStop:noop})
  const g={fillRect:trace,lineTo:trace,moveTo:trace,arc:trace,ellipse:trace,rotate:trace,
    beginPath:noop,closePath:noop,stroke:noop,translate:trace,drawImage:(_, ...args)=>trace(...args),
    fill(){
      if(this.fillStyle==='#fff4ae')captures.pads++
      if(this.fillStyle==='#716452')captures.spent++
    },
    createLinearGradient:gradient,createRadialGradient:gradient,setTransform:trace,
    save(){captures.stack++},restore(){assert.ok(captures.stack>0);captures.stack--},
    fillText(n,x,y){trace(x,y);captures.rings.push(n)}}
  const document={createElement:()=>{captures.skies++;return {getContext:()=>g}}}
  const CarArt={
    cometShadow(g,k){captures.shadows.push(k.z)},
    draw(g,k,t,view){
      const {x,y,z}=view.center
      trace(x,y,z)
      captures.cars.push(k)
      captures.scales.push(view.center.k)
    },
    effects(g,k){captures.effects.push(k)}
  }
  const Midway={paintBall(g,b){captures.balls.push(b)}}
  const [park,geometry]=new Function('document','W','H','angled','CarArt','Midway',code+
    '\n;const D=1,Kart=Freeride,chaseHeading=yaw=>yaw;return [StuntPark,Kart]')(document,W,H,angled,CarArt,Midway)
  function draw(k,others=[],zoom){
    park.draw(g,k,[{kart:k},...others],1.4,undefined,zoom)
    assert.equal(captures.stack,0)
  }
  return {draw,geometry,captures}
}

const car=()=>({s:-190,t:-6,z:0,v:0,yaw:0,park:true,nextRing:0})
test('the local pilot sees glowing pads or dark sockets according to their own cooldown mask',()=>{
  for(const [w,h,angled] of [[390,844,true],[844,390,true],[1280,720,false],[2560,1440,true]]){
    const {draw,geometry,captures}=scene(w,h,angled)
    const {s,t}=geometry.pads[0]
    const a={...car(),s:s-5,t},b={...a,t:t+4,padMask:(1<<geometry.pads.length)-1}
    draw(a,[{kart:b}])
    const lit=captures.pads
    assert.ok(lit>0&&!captures.spent)
    draw(b,[{kart:a}])
    assert.ok(captures.spent>0)
    assert.equal(captures.pads,lit)
  }
})

test('the stunt camera shows the correct jump, pilots and beach balls in its own world',()=>{
  const {draw,captures}=scene(1280,720)
  const a=car(),b={...car(),t:-2},other={...car(),park:false}
  const ball={s:-181,t:-4,z:2.3,age:1,rise:2,park:true}
  draw(a,[{kart:b,midway:{ball}},{kart:other,midway:{ball:{...ball,park:false}}}])
  assert.ok(captures.rings.includes('1'))
  assert.deepEqual(captures.balls,[ball])
  assert.deepEqual(captures.cars,[a,b])
  assert.deepEqual(captures.effects,[a,b])
  assert.deepEqual(captures.shadows,[0,0])
  draw(a)
  assert.equal(captures.skies,1)
})

test('the park projects a complete lap of ramps and hoops through the near plane',()=>{
  for(const [w,h,angled] of [[320,568,true],[926,428,true],[1280,720,false]]){
    const {draw,captures,geometry}=scene(w,h,angled)
    for(const [i,r] of geometry.ramps.entries()){
      const k={...car(),...r,nextRing:i,z:r.h/2,v:48}
      draw(k)
      assert.equal(captures.cars.at(-1),k)
      assert.equal(captures.shadows.at(-1),0,'wheels rest on the ramp')
      const ring=geometry.rings[i]
      const flying={...k,...ring,flip:.34,boosting:true}
      draw(flying)
      assert.equal(captures.cars.at(-1),flying)
    }
    for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){
      const pilot={...car(),s:239,t:164,yaw,z:25,pilot:{z:27}}
      draw(pilot)
      assert.equal(captures.effects.at(-1),pilot)
    }
  }
})

test('the personal camera zoom follows the Comet into the airfield',()=>{
  for(const angled of [true,false]){
    const {draw,captures}=scene(393,852,angled)
    const k=car()
    for(const zoom of [undefined,.75,1.4,1])draw(k,[],zoom)
    const [base,wide,near,reset]=captures.scales
    assert.ok(Math.abs(wide/base-.75)<1e-6)
    assert.ok(Math.abs(near/base-1.4)<1e-6)
    assert.equal(base,reset)
  }
})
