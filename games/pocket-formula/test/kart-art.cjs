'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const code=['damage','cars','wreckage'].map(n=>readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const {CarArt,Wreckage,Damage}=runInNewContext(code+';({CarArt,Wreckage,Damage})',{
  sin:Math.sin,cos:Math.cos,PI:Math.PI,min:Math.min,max:Math.max,abs:Math.abs,
  barrier:()=>12,clamp:(x,a,b)=>Math.max(a,Math.min(x,b)),
  point:(s,t)=>({x:s,y:t,a:0}),roadGap:(a,b)=>a.s-b.s,project:()=>true
})
function kart(stock=false){
  const c={id:22,ownerId:21,isKart:true,occupied:true,number:'16',color:'#f2064b',
    accent:'#aafaff',v:25,stock,steer:0,pedal:0,retired:0,yaw:0}
  Damage.init(c,'hardcore',()=>.93)
  return c
}
function paint(c,rotation=0,cr=.54,draw=CarArt.draw){
  const data=[],colors=[],labels=[],stack=[]
  let opacity=1
  const trace=(...pts)=>{assert.ok(pts.every(Number.isFinite));data.push(pts)}
  const noop=()=>{}
  const g={
    save(){stack.push(opacity)},restore(){assert.ok(stack.length);opacity=stack.pop()},
    set fillStyle(v){colors.push(v)},set strokeStyle(v){colors.push(v)},
    set globalAlpha(a){assert.ok(a>=0&&a<=1);opacity=a},get globalAlpha(){return opacity},
    fillText(v){labels.push(v)},transform:trace,translate:trace,rotate:trace,scale:trace,
    moveTo:trace,lineTo:trace,fillRect:trace,arc:trace,ellipse:trace,
    stroke:noop,fill:noop,beginPath:noop,closePath:noop
  }
  const cam={cr,sr:Math.sqrt(1-cr*cr),f:960,x:0,y:0,rot:.2,radius:90,s:0}
  draw(g,c,.302,{cam,rotation,center:{x:0,y:0,k:36,z:1}})
  assert.equal(stack.length,0)
  assert.equal(opacity,1)
  return {data,colors,labels}
}
test('both kart garages retain the owner’s helmet, exposed tires, horns and brake lamps',()=>{
  for(const stock of [false,true]){
    const c=kart(stock),first=paint(c)
    assert.deepEqual(first.labels,['16','16'])
    assert.ok(first.colors.includes('#a0f65e'))
    assert.ok(!first.colors.includes('#ffe19a'))
    c.horn=.51;c.pedal=-1;c.steer=.9
    const turned=paint(c)
    assert.ok(turned.colors.includes('#ffe19a')&&turned.colors.includes('#ffdd52'))
    assert.ok(turned.data.some(p=>p.length===1&&p[0]===.9*.46))
    c.helmetThrown=true
    assert.ok(paint(c).colors.includes('#edf1ee'))
    c.occupied=false
    assert.ok(paint(c).colors.includes('#435568'))
    assert.ok(!paint(c).colors.includes('#edf1ee'))
    const bands=colors=>colors.filter(col=>col==='#fdd354').length
    c.steer=0
    assert.equal(bands(paint(c,0,1).colors),4)
    c.d.tires[0]=1
    assert.equal(bands(paint(c,0,1).colors),3)
    c.d.broken=1
    assert.equal(bands(paint(c,0,1).colors),2)
    assert.equal(paint(c,0,1).labels.length,0)
  }
})
test('Formula and kart rolls stay finite edge-on and retain matching inverted poses on both clients',()=>{
  for(const isKart of [false,true])for(const dir of [-1,1]){
    const c=kart()
    c.isKart=isKart
    c.breaks=[{roll:dir*1.5,speed:38}]
    const land=Damage.roll(c).land
    for(const t of [0,1/6,.5,5/6,1]){
      c.retired=t*land
      for(const heading of [0,.7,Math.PI/2])paint(c,heading)
    }
    c.retired=4
    const inverted=paint(c)
    assert.ok(inverted.colors.includes(isKart?'#974323':'#997657'))
    assert.deepEqual(inverted,paint(JSON.parse(JSON.stringify(c))))
    c.breaks[0].roll=dir
    assert.deepEqual(paint(c),paint({...c,breaks:null}))
  }
})
test('the blast fades before the flames, and a flying wreck does not scrape on the road',()=>{
  for(const [isKart,stock] of [[true,true],[false,false],[false,true]]){
    const c=kart(stock)
    c.isKart=isKart
    Object.assign(c.d,{fire:true,blast:true,floor:1})
    c.breaks=[{roll:1,speed:36}]
    const effects=t=>{c.retired=t;return paint(c,.38,.51,CarArt.effects)}
    const hot=effects(.21)
    assert.ok(hot.colors.includes('#ffe6b3')&&hot.colors.includes('#fff6d6'))
    assert.ok(hot.colors.includes('#ff4713')&&!hot.colors.includes('#ffb233'))
    assert.deepEqual(hot,effects(.21))
    const flames=effects(3).colors
    assert.ok(!flames.includes('#fff6d6')&&flames.includes('#ff4713'))
    assert.ok(!effects(17).colors.includes('#ff4713'))
  }
})
test('kart fragments leave their actual attachments and never produce full-size doors or wings',()=>{
  const event={s:10,t:0,yaw:0,along:21,across:4,zone:'side',side:1,wall:0,speed:26,mask:31,parts:63,time:0}
  for(const stock of [false,true]){
    const c=kart(stock)
    c.breaks=[event]
    const parts=Wreckage.sample(c,event,0)
    assert.ok(!parts.some(p=>['wing','door','hood','deck','tail'].includes(p.type)))
    const wheels=parts.filter(p=>p.type==='wheel')
    assert.equal(wheels.length,4)
    for(const w of wheels){
      assert.equal(Math.abs(w.t),.59)
      assert.ok(Math.abs(w.s-event.s)<=.66)
      assert.ok(w.radius<=.21&&w.scale<.5)
    }
    const fragments=(g,b,time,view)=>{
      const flying=[]
      Wreckage.draw(g,view.cam,b,time,flying)
      for(const p of flying)Wreckage.drawPart(g,view.cam,p)
    }
    const hot=paint(c,.3,.6,fragments)
    assert.deepEqual(hot,paint(JSON.parse(JSON.stringify(c)),.3,.6,fragments))
  }
})
