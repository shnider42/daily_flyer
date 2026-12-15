'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const code=readFileSync(join(__dirname,'../public/cars.js'),'utf8')

function render(){
  const panels=[],colors=[],numbers=[],arcs=[],rotations=[],alpha=[]
  const points=[],matrices=[],translations=[]
  let depth=0
  const noop=()=>{}
  const g={
    save(){depth++},restore(){assert.ok(depth>0);depth--},
    transform(...m){assert.ok(m.every(Number.isFinite));this.last=m;matrices.push(m)},
    drawImage(image,...args){panels.push({m:this.last,args})},
    set fillStyle(color){colors.push(color)},set strokeStyle(color){colors.push(color)},
    fillText(n){numbers.push(n)},
    arc(x,y,r){arcs.push(r)},
    beginPath:noop,moveTo:(x,y)=>points.push([x,y]),lineTo:(x,y)=>points.push([x,y]),
    closePath:noop,fill:noop,stroke:noop,clearRect:noop,
    fillRect:noop,translate(x,y){translations.push([x,y])},rotate(a){rotations.push(a)},scale:noop,setTransform:noop,
    get globalAlpha(){return 1},set globalAlpha(a){alpha.push(a)}
  }
  const document={createElement:()=>({getContext:()=>g})}
  const art=runInNewContext(code+'\nCarArt',{document})
  const car={id:5,color:'#fa3635',accent:'#ffe783',number:'16',compound:'soft',
    d:{front:0,rear:0,body:0,engine:0,electric:0,tires:[0,0,0,0]}}
  const cam={cr:.5,sr:Math.sqrt(.75),f:1000,x:200,y:500,rot:.4}
  const center={x:200,y:500,z:1,k:42}
  function draw(rotation=0,flat=false){
    translations.length=points.length=matrices.length=panels.length=colors.length=arcs.length=rotations.length=0
    art.draw(g,car,0,flat?undefined:{cam,center,rotation})
    assert.equal(depth,0)
  }
  function effects(){
    colors.length=alpha.length=0
    art.effects(g,car,0)
    assert.equal(depth,0)
    assert.ok(alpha.every(a=>a>=0&&a<=1))
  }
  return {car,draw,cam,center,panels,colors,numbers,arcs,effects,rotations,alpha,points,matrices,translations}
}

test('raised rear wing follows vertical perspective at two different headings',()=>{
  const {draw,cam,center,panels}=render()
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9)
  draw()
  assert.equal(panels.length,5)
  near(panels.at(-1).m[5],2.09-.72*cam.sr/cam.cr)
  center.x+=150
  center.z=1.15
  center.y+=cam.f*cam.cr*(1-center.z)/(cam.sr*center.z)
  const turn=.52
  draw(turn)
  const [, , , ,x,y]=panels.at(-1).m
  const dx=x*Math.cos(turn)-(y-2.09)*Math.sin(turn)
  const dy=x*Math.sin(turn)+(y-2.09)*Math.cos(turn)
  const u=(center.x-cam.x)/cam.f,v=(center.y-cam.y)/cam.f
  near(dx+dy*u*cam.sr,.72*u*cam.cr)
  near(dy*cam.cr/center.z,.72*(v*cam.cr-cam.sr))
  draw(0,true)
  near(panels.at(-1).m[5],2.09)
})

test('sidewalls, tire markings, and removed wings follow the current car state',()=>{
  const {draw,car,colors,panels,arcs}=render()
  draw(Math.PI/2)
  assert.equal(arcs.filter(r=>r===.072).length,4)
  assert.equal(colors.filter(c=>c==='#ff535d').length,8)
  car.d.front=car.d.rear=1
  car.d.tires=[1,.9,0,0]
  car.wear=[0,0,.99,.96]
  car.compound='hard'
  draw(Math.PI/2)
  assert.equal(panels.length,3)
  assert.equal(arcs.filter(r=>r===.072).length,2)
  assert.equal(colors.filter(c=>c==='#f0f3fa').length,4)
  assert.ok(colors.includes('#ff8044')&&colors.includes('#ff8235'))
  assert.ok(!colors.includes('#ff535d'))
})

test('a single team skin survives camera and tire changes, then updates after repairs and driver changes',()=>{
  const {draw,car,colors,numbers}=render()
  draw()
  assert.ok(colors.includes(car.accent))
  car.compound='medium'
  draw(.7)
  assert.ok(colors.includes('#ffd641'))
  draw(0,true)
  assert.deepEqual(numbers,['16'])
  car.d.rear=1
  draw()
  car.d.rear=0
  draw()
  car.number='55'
  draw()
  assert.deepEqual(numbers,['16','16','16','55'])
})

test('small cars upgrade their texture once for inspection, even when returning to the race',()=>{
  const {draw,center,numbers}=render()
  center.k=13
  draw()
  center.k=24
  draw()
  assert.equal(numbers.length,1)
  draw(0,true)
  draw()
  assert.equal(numbers.length,2)
})

test('the cockpit updates on exit and re-entry, including the cached distant pose',()=>{
  for(const mode of ['flat','near','distant']){
    const {car,draw,center,colors,panels,numbers}=render()
    if(mode==='distant'){center.k=11;center.z=1.45}
    const helmet='#3b96ff',harness='#435568',hood='#edf1ee'
    function expectSeat(paint){
      draw(0,mode==='flat')
      assert.deepEqual([helmet,harness,hood].filter(c=>colors.includes(c)),[paint])
      assert.ok(panels.length>1)
    }
    expectSeat(helmet)
    car.walk={s:0}
    expectSeat(harness)
    car.walk={s:9,thrown:true}
    car.helmetThrown=true
    draw(0,mode==='flat')
    assert.equal(numbers.length,2)
    if(mode==='distant')assert.equal(panels.length,1)
    car.walk=null
    expectSeat(hood)
    car.helmetThrown=false
    expectSeat(helmet)
  }
})

test('suspension twists the struck wheel, floor and corner sparks stop when stationary',()=>{
  const {draw,car,effects,colors,rotations}=render()
  car.d.suspension=[0,.7,0,0]
  car.d.floor=.55
  draw()
  assert.ok(rotations.some(a=>a>.5))
  assert.ok(colors.includes('#c2b4a4'))
  car.v=44
  effects()
  assert.ok(colors.includes('#ffb233')&&colors.includes('#ff8128'))
  car.v=0
  effects()
  assert.equal(colors.length,0)
})

test('white steam thickens with heat, fire settles to smoke and scorched bodywork',()=>{
  const {draw,car,effects,colors,alpha}=render()
  car.d.leak=.28
  effects()
  const cold=alpha[0]
  car.d.heat=.94
  effects()
  assert.ok(colors.includes('#d5f6ff')&&alpha[0]>cold)
  car.d.fire=true
  effects()
  assert.ok(colors.includes('#ff4713'))
  car.retired=18
  effects()
  assert.ok(!colors.includes('#ff4713')&&colors.includes('#302c30'))
  draw()
  assert.ok(colors.includes('#1b191a'))
})

test('front crush shortens the nose and folds it away from the strike while the driver stays put',()=>{
  const {car,draw,points,panels,colors}=render()
  car.d.front=1
  const tip=()=>points.reduce((a,b)=>a[1]<b[1]?a:b)
  for(const flat of [false,true]){
    car.d.crush=[0,0,0,0,0,0]
    draw(0,flat)
    const original=tip(),seat=panels[1].m
    for(const side of [-1,1]){
      car.d.crush=[side<0?.94:.28,side>0?.94:.28,0,0,0,0]
      draw(0,flat)
      assert.ok(tip()[1]>original[1]+.8)
      assert.ok(tip()[0]*side<-.2)
      assert.ok(colors.includes('#c4985f'))
      assert.deepEqual(panels[1].m,seat)
    }
  }
})

test('independent crushed pods expose fins and bent tail displaces the rain light',()=>{
  const {car,draw,matrices,colors}=render()
  car.d.crush=[0,0,.85,0,0,0]
  draw()
  assert.ok(colors.includes('#bc784d'))
  assert.ok(!colors.includes('#d07b3b'))
  car.d.crush[5]=.94
  draw()
  assert.ok(colors.includes('#bc784d')&&colors.includes('#d07b3b'))
  assert.ok(matrices.some(m=>m[4]<-.4&&m[5]<-.65))
  assert.ok(colors.includes('#251a21'))
})

test('heavy compression folds both ends toward the seat, while Basic dents keep the shell intact',()=>{
  const {car,draw,colors,points,matrices,rotations}=render()
  Object.assign(car.d,{front:.34,rear:.34,body:.35,crush:Array(6).fill(.13)})
  draw(0,true)
  assert.ok(rotations.every(a=>Math.abs(a)<.1))
  assert.ok(!colors.includes('#e5e6d9')&&!colors.includes('#bac2c1'))
  assert.ok(Math.min(...points.map(p=>p[1]))< -2.5)
  Object.assign(car.d,{front:1,rear:1,crush:[1,1,0,0,1,1]})
  draw(0,true)
  const tip=Math.min(...points.map(p=>p[1]))
  const light=2.77+matrices.at(-1)[5]
  assert.ok(tip> -1.4&&tip< -1.2)
  assert.ok(light<1.7&&light>1.5)
  assert.ok(colors.filter(c=>c==='#e5e6d9').length>=4)
})

test('bent front and rear wheels move inboard and toward the cockpit independently',()=>{
  const {car,draw,colors,translations,rotations}=render()
  car.d.suspension=[0,.9,.9,0]
  draw(0,true)
  assert.ok(translations.some(([x,y])=>x>.7&&x<.85&&y>.55))
  assert.ok(translations.some(([x,y])=>x<-.7&&x>-.85&&y<-.55))
  for(const side of [-1,1]){
    assert.ok(translations.some(([x,y])=>x===side&&y===0))
    assert.ok(rotations.some(a=>side*a>1.2))
  }
  assert.equal(colors.filter(c=>c==='#bac2c1').length,2)
})

test('distant poses reuse one draw until the strike, wheel loss or steering changes',()=>{
  const {car,draw,center,panels}=render()
  center.k=11
  center.z=1.45
  car.d.crush=[0,0,0,0,0,0]
  draw()
  assert.ok(panels.length>1)
  draw()
  assert.equal(panels.length,1)
  car.d.crush[0]=.65
  draw()
  assert.ok(panels.length>1)
  car.d.tires[0]=1
  draw()
  assert.ok(panels.length>1)
  car.steer=.8
  draw()
  assert.ok(panels.length>1)
  draw()
  assert.equal(panels.length,1)
})

function separate(d,mask){
  Object.assign(d,{broken:mask,front:mask&1?1:0,rear:mask&8?1:0,
    tires:[1,1,8,8].map(bit=>mask&bit?1:0),floor:mask&16?1:0,
    crush:[1,1,2,4,8,8].map(bit=>mask&bit?1:0)})
}

test('a stripped cell cants away from either strike and retains the correct occupant in both views',()=>{
  const {car,draw,panels,colors,rotations,numbers}=render()
  separate(car.d,31)
  for(const side of [-1,1]){
    car.d.bodySide=side
    draw()
    assert.ok(rotations.some(a=>a*side<-.2))
    assert.ok(colors.includes(car.color)&&colors.includes(car.accent))
    assert.ok(colors.includes('#3b96ff')&&!colors.includes('#435568'))
    assert.ok(colors.includes('#e58436')&&colors.includes('#e2b476'))
    assert.equal(numbers.length,0)
    const seat=panels[1].args
    draw(Math.PI)
    assert.deepEqual(panels.at(-1).args,seat)
  }
  car.walk={s:9}
  draw()
  assert.ok(colors.includes('#435568')&&!colors.includes('#3b96ff'))
  car.walk=null
  car.helmetThrown=true
  draw()
  assert.ok(colors.includes('#edf1ee')&&!colors.includes('#3b96ff'))
})

test('severed ends disappear from the silhouette, axle hardware and cast shadow independently',()=>{
  for(const flat of [true,false]){
    const {car,draw,points,colors,panels}=render()
    for(const mask of [1,8,31]){
      separate(car.d,mask)
      draw(0,flat)
      assert.equal(colors.includes('#e2b476'),!!(mask&1))
      assert.equal(colors.includes('#e58436'),!!(mask&8))
      assert.equal(colors.includes('#ff3631'),!(mask&8))
      assert.equal(panels.length,mask===31?3:4)
      // No exposed hub left hanging at a detached axle.
      assert.ok(!colors.includes('#ff8044'))
      if(flat){
        const ys=points.map(p=>p[1])
        assert.equal(Math.min(...ys)>-1.2,!!(mask&1))
        // Paths here are captured before the inboard sidepod transform.
        assert.equal(Math.max(...ys)<1.7,!!(mask&8))
        if(mask===31)assert.ok(Math.max(...ys)<1.2)
      }
      assert.ok(colors.includes('#3b96ff')&&colors.includes(car.color))
    }
  }
})

test('changing the missing sidepod invalidates the cached pose even with unchanged crush',()=>{
  const {car,center,draw,colors,panels}=render()
  center.k=11
  center.z=1.4
  car.d.crush=[0,0,1,1,0,0]
  for(const mask of [2,4,6]){
    car.d.broken=mask
    draw()
    assert.equal(colors.includes('#c17546'),!!(mask&2))
    assert.equal(colors.includes('#6eafb9'),!!(mask&4))
    draw()
    assert.equal(panels.length,1)
  }
  separate(car.d,31)
  draw()
  assert.ok(colors.includes('#3b96ff'))
  car.walk={s:0}
  draw()
  assert.ok(colors.includes('#435568')&&!colors.includes('#3b96ff'))
})

test('no phantom exhaust, wheel sparks or coolant plume from a missing drivetrain',()=>{
  const {car,colors,effects}=render()
  separate(car.d,31)
  Object.assign(car.d,{engine:1,drive:1,leak:1,suspension:[1,1,1,1]})
  car.v=22
  effects()
  assert.ok(!colors.includes('#ff9a29')&&!colors.includes('#ff822a'))
  assert.ok(colors.includes('#ffb233')&&colors.includes('#d5f6ff'))
  car.v=0
  car.retired=9
  effects()
  assert.equal(colors.length,0)
  car.d.fire=true
  effects()
  assert.ok(colors.includes('#ff4713'))
})
