'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const source=['roster','cars','wreckage'].map(name=>
  readFileSync(join(__dirname,'../public',name+'.js'),'utf8')).join('\n;\n')
function fixture(cache=false){
  const points=[],colors=[],numbers=[],layers=[]
  let depth=0
  const record=(...args)=>{assert.ok(args.every(Number.isFinite));points.push(args)}
  const empty=()=>{}
  const g={
    save(){depth++},restore(){assert.ok(--depth>=0)},
    scale:record,transform:record,setTransform:record,rotate:record,
    translate:record,lineTo:record,moveTo:record,fillRect:record,arc:record,
    clearRect:empty,beginPath:empty,closePath:empty,stroke:empty,fill:empty,
    drawImage(image,...args){layers.push(image);record(...args)},
    strokeText:empty,fillText(value){numbers.push(value)},
    set fillStyle(value){colors.push(value)},set strokeStyle(value){colors.push(value)},
    globalAlpha:1
  }
  const document=cache?{createElement:()=>({getContext:()=>g})}:undefined
  const {CarArt,Roster,Wreckage}=runInNewContext(source+';({CarArt,Roster,Wreckage})',{
    document,barrier:()=>12,clamp:(n,a,b)=>Math.min(b,Math.max(a,n)),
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
  return {draw,g,c,CarArt,Roster,Wreckage,numbers,colors,points,layers}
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
  for(const type of ['hood','deck','bumper','lip'])assert.ok(types.includes(type))
  for(const type of ['wing','nose','pod','tail'])assert.ok(!types.includes(type))
  assert.equal(types.filter(n=>n==='door').length,2)
  for(const p of parts)CarArt.debris(g,p)
  assert.deepEqual(numbers,['42','42'])
  assert.deepEqual(parts,Wreckage.sample(structuredClone(c),event,.44))
})
