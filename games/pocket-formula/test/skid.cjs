'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const code=readFileSync(join(__dirname,'../public/skid.js'),'utf8')
const skid=runInNewContext(code+'\nSkid',{
  point:(s,t)=>({x:s,y:t,a:0}),
  ground:(cam,p)=>({x:100+p.x*cam.k,y:100+p.y*cam.k,k:cam.k,z:1}),
  W:1600,H:900
})
function car(){
  skid.reset()
  return {s:0,t:0,v:55,u:0,steer:0,yaw:0,d:{tires:[0,0,0,0]}}
}
function draw(k=10){
  const list=[]
  const g={
    save(){},restore(){},beginPath(){},
    moveTo(x,y){this.a=[x,y]},lineTo(x,y){this.b=[x,y]},
    stroke(){list.push({a:this.a,b:this.b,width:this.lineWidth,alpha:this.globalAlpha})}
  }
  skid.draw(g,{radius:180,k,p:{x:0,y:0}})
  return list
}
function roll(c,throttle=0,start=0,steps=9){
  for(let i=0;i<steps;i++){
    c.s+=c.v/90
    skid.step(c,1/90,throttle,start+i/90)
  }
}

test('ordinary steering, stationary braking and gravel do not draw rubber or squeal',()=>{
  const c=car()
  c.steer=.56;c.yaw=.3;c.u=c.v*Math.sin(c.yaw)
  roll(c)
  assert.equal(c.tireSlip,0)
  c.gravel=true
  roll(c,-1)
  assert.equal(c.tireSlip,0)
  c.v=0;c.gravel=false
  roll(c,-1)
  assert.equal(c.tireSlip,0)
  assert.equal(draw().length,0)
})

test('lockup darkens front marks more and positions track world scale',()=>{
  const c=car()
  roll(c,-1,0,3)
  const marks=draw()
  assert.equal(marks.length,4)
  assert.ok(c.tireSlip>.5)
  assert.equal(marks.filter(p=>p.a[1]===90).length,2)
  const front=marks.find(m=>m.a[0]>100)
  const rear=marks.find(m=>m.a[0]<100)
  assert.ok(front.alpha>rear.alpha)
  assert.ok(front.width<rear.width)
  const zoomed=draw(5)
  assert.equal(zoomed[0].width,marks[0].width/2)
  assert.equal(zoomed[0].a[1]-100,(marks[0].a[1]-100)/2)
})

test('a spinning wreck marks the three surviving wheel paths only',()=>{
  const c=car()
  c.d.out='Wheel lost';c.d.tires[0]=1;c.yaw=Math.PI/2
  roll(c,0,0,3)
  const marks=draw()
  assert.equal(marks.length,3)
  assert.equal(c.tireSlip,1)
  assert.ok(marks.some(m=>Math.abs(m.a[1]-115.6)<.01))
})

test('puncture leaves a single stripe, breaks in gravel, and fades or clears on restart',()=>{
  const c=car()
  c.d.tires[2]=.8
  roll(c,0,0,3)
  assert.equal(draw().length,1)
  assert.ok(c.tireSlip>.5)
  c.gravel=true
  roll(c,0,.1,30)
  assert.equal(c.tireSlip,0)
  c.gravel=false
  roll(c,0,.5,3)
  const marks=draw()
  assert.equal(marks.length,2)
  assert.ok(marks.every(m=>Math.abs(m.a[0]-m.b[0])<20))
  c.v=0
  roll(c,0,35)
  assert.equal(draw().length,0)
  c.v=55
  roll(c,0,36)
  assert.ok(draw().length>0)
  skid.reset()
  assert.equal(draw().length,0)
})

test('heavy overlapping skid activity remains bounded',()=>{
  const c=car()
  for(let i=0;i<50;i++){
    c.s=0
    roll(c,-1,i/2,45)
  }
  assert.equal(draw().length,384)
})

test('a rear kick can scrub the rear tires before the front tires slide',()=>{
  const c=car()
  c.skating={along:55,rate:-1.9}
  c.u=2.6
  roll(c,0,0,4)
  const marks=draw()
  assert.equal(marks.length,2)
  assert.ok(marks.every(m=>m.width>4))
  assert.ok(c.tireSlip>0)
})

for(const kind of ['chariot','pod'])test(kind+' never draws rubber, including slides, wrecks and reused network seats',()=>{
  const c=car()
  c.vehicleId=2
  roll(c,-1,0,3)
  const before=draw()
  assert.equal(before.length,4)
  Object.assign(c,{kind,vehicleId:0,skating:{along:48,rate:5},yaw:1,u:25})
  c.d.tires.fill(.8)
  roll(c,-1,.1)
  assert.equal(c.tireSlip,0)
  c.d.out='Disabled';c.slide={along:48,spin:2};c.skating=null
  for(let i=0;i<6;i++){
    Object.assign(c,{s:i*1.4,tireSlip:1})
    skid.step(c,.05,-1,.2+i*.05)
    assert.equal(c.tireSlip,0)
  }
  assert.equal(draw().length,before.length)
  Object.assign(c,{kind:'formula',vehicleId:2,s:3.4,yaw:0,u:0,slide:null,d:{tires:[0,0,0,0]}})
  skid.step(c,.05,-1,.8)
  assert.equal(draw().length,before.length)
  roll(c,-1,.85,3)
  assert.ok(draw().length>before.length)
})

test('swapping nearby race cars restarts the contact patches',()=>{
  const c=car()
  c.vehicleId=2
  roll(c,-1,0,3)
  c.vehicleId=0
  c.s+=1.5
  skid.step(c,.05,-1,.06)
  assert.equal(draw().length,4)
})
