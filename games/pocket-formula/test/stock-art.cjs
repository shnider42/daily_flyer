'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const source=['roster','damage','historic-art','cars','wreckage'].map(name=>
  readFileSync(join(__dirname,'../public',name+'.js'),'utf8')).join('\n;\n')
function fixture(cache=false){
  const points=[],colors=[],numbers=[],layers=[]
  let depth=0
  const record=(...args)=>{assert.ok(args.every(Number.isFinite));points.push(args)}
  const empty=()=>{}
  const g={
    save(){depth++},restore(){assert.ok(--depth>=0)},
    scale:record,transform:record,setTransform:record,rotate:record,
    translate:record,lineTo:record,moveTo:record,fillRect:record,arc:record,ellipse:record,
    clip:empty,clearRect:empty,beginPath:empty,closePath:empty,stroke:empty,fill:empty,
    drawImage(image,...args){layers.push(image);record(...args)},
    strokeText:empty,fillText(value){numbers.push(value)},
    set fillStyle(value){colors.push(value)},set strokeStyle(value){colors.push(value)},
    canvas:{width:280,height:158},globalAlpha:1
  }
  const document=cache?{createElement:()=>({getContext:()=>g})}:undefined
  const {CarArt,Roster,Wreckage,Damage}=runInNewContext(source+';({CarArt,Roster,Wreckage,Damage})',{
    document,barrier:()=>12,clamp:(n,a,b)=>Math.min(b,Math.max(a,n)),
    point:(s,t)=>({x:s,y:t,a:0}),roadGap:(a,b)=>a.s-b.s,project:()=>true,
    sin:Math.sin,cos:Math.cos,PI:Math.PI,min:Math.min,max:Math.max,abs:Math.abs
  })
  const c={...Roster.stockHome,id:32,v:81,pedal:0,
    d:{tires:[0,0,0,0],suspension:[0,0,0,0],broken:0,front:0,rear:0,body:0,crush:[0,0,0,0,0,0]}}
  const draw=(rotation,k=30)=>{
    numbers.length=colors.length=points.length=layers.length=0
    const cam={x:0,y:0,f:900,rot:0,cr:.5,sr:Math.sqrt(.75)}
    const view={cam,center:{x:0,y:0,z:k<19?1.32:1,k},rotation}
    CarArt.draw(g,c,1,rotation===undefined?undefined:view)
    assert.equal(depth,0)
  }
  return {draw,g,c,CarArt,Roster,Wreckage,Damage,numbers,colors,points,layers}
}

test('stock roof, door, cockpit and brake lamps follow the car in flat and chase views',()=>{
  const {c,draw,numbers,colors}=fixture()
  draw()
  assert.deepEqual(numbers,['42'])
  assert.ok(colors.includes('#3b96ff'))
  draw(Math.PI/2)
  assert.deepEqual(numbers,['42','42'])
  c.walk={}
  draw()
  assert.ok(!colors.includes('#3b96ff')&&colors.includes('#435568'))
  c.walk=null;c.helmetThrown=true
  draw()
  assert.ok(colors.includes('#edf1ee'))
  draw(0)
  assert.ok(!colors.includes('#ffc889'))
  c.pedal=-1
  draw(0)
  assert.ok(colors.includes('#ffc889'))
  c.d.broken=8
  draw(0)
  assert.ok(!colors.includes('#ffc889'))
})

test('stock field has eight liveries and reuses small projected poses until something visible changes',()=>{
  const {c,draw,numbers,points,layers}=fixture(true)
  const looks=new Set()
  for(let i=0;i<8;i++){
    c.livery=i
    draw(0,12)
    assert.deepEqual(numbers,['42','42'])
    looks.add(JSON.stringify(points))
    draw(0,12)
    assert.equal(numbers.length,0)
    assert.equal(layers.length,1)
  }
  assert.equal(looks.size,8)
  c.pedal=-1
  draw(0,12)
  assert.ok(layers.length>1)
  c.walk={}
  draw(0,12)
  assert.equal(numbers.length,2)
  c.d.tires[2]=1
  draw(0,12)
  assert.equal(numbers.length,2)
})

test('stock damage can shorten either end, buckle glass, expose a wheel and leave only the cage',()=>{
  const {draw,c,colors,points}=fixture()
  const range=()=>points.filter(p=>p.length===2).map(p=>p[1])
  draw()
  assert.ok(Math.min(...range())<=-2.5&&Math.max(...range())>=2.5)
  c.d.crush=[1,.51,.6,0,.3,.9]
  c.d.front=c.d.rear=1
  c.d.tires[0]=1
  draw()
  assert.ok(colors.includes('#f18543')&&colors.includes('#dbeaf6'))
  assert.ok(Math.min(...range())> -2.2&&Math.max(...range())<2.3)
  c.d.broken=31
  c.d.tires.fill(1)
  draw()
  assert.ok(!colors.includes('#f18543'))
  assert.ok(Math.min(...range())> -1.17&&Math.max(...range())<1.13)
  for(const mask of [1,2,4,8,16,21,23,31]){
    c.d.broken=mask
    for(let i=0;i<12;i++)draw(i*Math.PI/6)
  }
})

test('stock wreckage replaces Formula parts, repaints both doors and matches between clients',()=>{
  const {Wreckage,CarArt,g,c,numbers}=fixture()
  const event={mask:31,parts:63,s:45,t:0,yaw:.4,along:72,across:9,side:-1,speed:82}
  const parts=Wreckage.sample(c,event,.44)
  const types=parts.map(p=>p.type)
  for(const type of ['hood','deck','bumper','lip','axle','radiator','block','splinter'])assert.ok(types.includes(type))
  assert.equal(types.filter(n=>n==='fender').length,4)
  for(const type of ['wing','nose','pod','tail'])assert.ok(!types.includes(type))
  assert.equal(types.filter(n=>n==='door').length,2)
  for(const p of parts)CarArt.debris(g,p)
  assert.deepEqual(numbers,['42','42'])
  assert.deepEqual(parts,Wreckage.sample(structuredClone(c),event,.44))
})

test('a hard rear impact folds the same shell upward in chase view and shortens it in plan',()=>{
  const {draw,c,Damage,colors,points}=fixture()
  const tail=()=>Math.max(...points.filter(p=>p.length===2).map(p=>p[1]))
  Damage.init(c,'hardcore',()=>.91)
  draw()
  const straight=tail()
  Damage.impact(c,'rear',-1,.55,18)
  assert.ok(!c.d.broken&&c.d.crush[4]>.6)
  draw()
  assert.ok(tail()<straight-.5)
  draw(0)
  assert.ok(colors.includes('#f1ebdc')&&colors.includes('#dbeaf6'))
  Damage.impact(c,'rear',-1,1,35)
  draw(0)
  assert.ok(c.d.broken&8)
  assert.ok(!colors.includes('#f1ebdc')&&!colors.includes('#ffc889'))
  assert.ok(colors.includes('#647381'))
})

test('a rolling stock wreck lifts, exposes its underside, then returns to its cached upright pose',()=>{
  for(const dir of [-1,1]){
    const {draw,c,colors,layers,Damage,points,CarArt,g}=fixture(true)
    Damage.init(c,'hardcore',()=>.91)
    Damage.impact(c,'side',-dir,.9,37)
    c.breaks=[{roll:dir}]
    const pose=t=>{c.retired=t;draw(.08,12)}
    pose(0)
    assert.ok(!colors.includes('#14191f'))
    pose(.625)
    assert.ok(colors.includes('#14191f')&&layers.length>1)
    assert.ok(points.some(p=>p.length===6&&p[0]<-.99&&p[5]<-3))
    const inverted=JSON.stringify(points)
    pose(.625)
    assert.equal(JSON.stringify(points),inverted)
    c.d.engine=1
    const view={cam:{x:0,y:0,f:900,rot:0,cr:.5,sr:Math.sqrt(.75)},center:{x:0,y:0,z:1,k:12},rotation:0}
    CarArt.effects(g,c,0,view)
    assert.ok(!colors.includes('#ffb233')&&!colors.includes('#ff822a'))
    for(let j=0;j<16;j++)pose(j*1.25/16)
    pose(1.6);pose(1.61)
    assert.equal(layers.length,1)
  }
})

test('front and rear debris release independently and the impact cloud clears',()=>{
  const {c,g,Wreckage,colors}=fixture()
  const event={mask:1,parts:19,s:18,t:0,yaw:.09,along:67,across:9,side:1,speed:37,time:1,zone:'front'}
  const second={...event,time:2,mask:8,parts:44,zone:'rear'}
  c.breaks=[event,second]
  const first=Wreckage.sample(c,event,.1),last=Wreckage.sample(c,second,.1)
  assert.ok(first.some(p=>p.type==='radiator')&&!first.some(p=>p.type==='axle'))
  assert.ok(last.some(p=>p.type==='axle')&&!last.some(p=>p.type==='radiator'))
  for(const group of [first,last])assert.equal(group.filter(p=>p.type==='fender').length,2)
  const cam={s:18,rot:0,cr:.5,sr:Math.sqrt(.75),radius:100}
  const draw=now=>{
    const flying=[]
    colors.length=0
    Wreckage.draw(g,cam,c,now,flying)
    for(const part of flying)Wreckage.drawPart(g,cam,part)
  }
  draw(2.17)
  assert.ok(colors.includes('#d6d1c9'))
  draw(3.15)
  assert.ok(!colors.includes('#d6d1c9'))
  draw(22)
  assert.ok(colors.includes('#859099')&&colors.includes('#6b717a'))
})

test('historic Stock panels use era geometry, hold their numbers and fold through damaged poses',()=>{
  for(const cache of [true,false]){
    const {CarArt,c,g,draw,colors,points,numbers,Roster,Wreckage}=fixture(cache)
    const silhouettes=new Map()
    for(const spec of Roster.legends){
      const {name,number,color,accent,livery}=spec
      Object.assign(c,{name,number,color,accent,livery})
      Object.assign(c.d,{broken:0,rear:0,front:0,crush:[0,0,0,0,0,0]})
      draw()
      assert.ok(numbers.includes(number))
      assert.ok(colors.includes(spec.ink))
      // The first outline in plan is the actual ground shadow.
      const plan=JSON.stringify(points.filter(p=>p.length===2).slice(1,17))
      if(silhouettes.has(spec.body))assert.equal(plan,silhouettes.get(spec.body))
      silhouettes.set(spec.body,plan)
      for(const rotation of [0,.5,1.5,3.0,-2.1])draw(rotation,12)
      CarArt.stockPreview(g,spec)
      c.d.crush=[.42,.11,.64,0,.03,.8];c.d.rear=.8;c.d.front=.45
      for(const mask of [0,1,8,12,31]){
        c.d.broken=mask
        draw(1.8)
        draw(.2,10)
      }
      const event={mask:31,parts:63,s:45,t:0,yaw:.4,along:72,across:9,side:-1,speed:82}
      const parts=Wreckage.sample(c,event,.44)
      for(const p of parts){
        assert.equal(p.livery,livery)
        CarArt.debris(g,p)
      }
    }
    assert.equal(silhouettes.size,11)
    assert.ok(new Set(silhouettes.values()).size>=9)
  }
})
