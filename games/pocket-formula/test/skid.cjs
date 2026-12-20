'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const code=['chariot/teams','skid'].map(name=>readFileSync(join(__dirname,'../public',name+'.js'),'utf8')).join('\n;\n')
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
    save(){},restore(){},beginPath(){this.arc=null},
    ellipse(...args){this.arc=args},
    moveTo(x,y){this.a=[x,y]},lineTo(x,y){this.b=[x,y]},
    stroke(){list.push({a:this.a,b:this.b,width:this.lineWidth,alpha:this.globalAlpha,ink:this.strokeStyle,arc:this.arc})}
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

test('handbrake locks just the rear axle of a moving car, including the mixed grid',()=>{
  for(const ride of [{},{stock:true},{kind:'formula'},{kind:'stock',stock:true},{kind:'prototype'},{kind:'rally'}]){
    const c=Object.assign(car(),ride,{handbrake:true})
    roll(c,1,0,3)
    const marks=draw()
    assert.equal(marks.length,2)
    assert.ok(marks.every(m=>m.a[0]<100&&m.ink==='#090c10'&&m.alpha>.5))
    assert.ok(c.tireSlip>.65)
    c.handbrake=false
    roll(c,1,.1)
    assert.equal(c.tireSlip,0)
    assert.equal(draw().length,2)
    c.handbrake=true
    for(const state of [{jumpZ:.4},{jumpZ:0,pit:{phase:'entry'}},{pit:null,v:0}]){
      Object.assign(c,state)
      roll(c,1,.2)
      assert.equal(c.tireSlip,0)
      assert.equal(draw().length,2)
    }
  }
})

test('a controlled slide digs deeper rear ruts on loose roads long before a spin',()=>{
  function rut(surface,slipAngle){
    const c=Object.assign(car(),{kind:'rally',v:23,surface,slipAngle})
    roll(c,1,0,6)
    const marks=draw()
    assert.equal(marks.length,2)
    assert.ok(marks.every(m=>m.a[0]<100&&m.ink!=='#090c10'))
    return marks[0]
  }
  const inks=new Set()
  for(const surface of ['dirt','sand','gravel']){
    const a=rut(surface,0),b=rut(surface,.13),c=rut(surface,-.31)
    assert.ok(a.alpha<b.alpha&&b.alpha<c.alpha)
    assert.ok(a.width<b.width&&b.width<c.width)
    inks.add(c.ink)
  }
  assert.equal(inks.size,3)
})

test('dirt spray leaves the rotating rear axle, follows the outward slide and respects the particle cap',()=>{
  const read=name=>readFileSync(join(__dirname,'../public',name),'utf8')
  const block=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
  const files=Array.from(block.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1]))
  const sim=new Function('module',files.join('\n;\n')+`
    return {reset,point,particlesStep,get cars(){return cars},get me(){return me},get dust(){return particles}}
  `)(undefined)
  sim.reset('medium',()=>.5,{track:'forest',series:'rally',gridSize:22})
  const c=Object.assign(sim.me,{s:1410,t:0,v:36,surface:'dirt',yaw:.39,slipAngle:.39,tireSlip:1})
  const p=sim.point(c.s),a=p.a+c.yaw
  sim.particlesStep(0)
  assert.equal(sim.dust.length,2)
  for(const fleck of sim.dust){
    const x=fleck.x-p.x,y=fleck.y-p.y
    assert.ok(Math.abs(Math.cos(a)*x+Math.sin(a)*y+1.5*.87)<.001)
    assert.ok(Math.cos(a)*fleck.vy-Math.sin(a)*fleck.vx<0)
    assert.equal(fleck.surface,'dirt')
    assert.equal(fleck.spray,1)
  }
  c.jumpZ=1
  for(let i=0;i<90;i++)sim.particlesStep(1/90)
  assert.equal(sim.dust.length,0)
  c.jumpZ=0
  for(const b of sim.cars)Object.assign(b,{surface:'gravel',v:35,tireSlip:1})
  for(let i=0;i<180;i++){
    sim.particlesStep(1/90)
    assert.ok(sim.dust.length<=126)
  }
  assert.ok(sim.dust.length>50)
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

test('both bike axles produce one centered tread even with a puncture, lockup or spin',()=>{
  for(const mode of ['brake','front puncture','rear puncture','spin']){
    const c=car()
    c.kind='bike'
    if(mode==='spin'){c.u=17;c.skating={along:52,rate:4}}
    if(mode.includes('puncture'))c.d.tires[mode.startsWith('rear')?3:1]=.8
    roll(c,mode==='brake'?-1:0,0,3)
    const marks=draw()
    assert.equal(marks.length,1)
    assert.equal(marks[0].a[1],100)
    assert.equal(marks[0].b[1],100)
    assert.equal(marks[0].width,2.25)
    assert.ok(c.tireSlip>0)
  }
})

test('wheelies ignore a damaged front tire and a missing rear tire cannot mark the road',()=>{
  const c=Object.assign(car(),{kind:'bike',boosting:true})
  c.d.tires[0]=.8
  roll(c)
  assert.equal(draw().length,0)
  c.d.tires[2]=1
  roll(c,-1,.1)
  assert.equal(draw().length,0)
  c.boosting=false
  roll(c,-1,.2,3)
  assert.equal(draw().length,1)
})

test('a boosted pod at snapshot cadence leaves a hot core that cools to two wide scorches',()=>{
  const c=Object.assign(car(),{kind:'pod',v:125,rig:{engines:3}})
  roll(c)
  assert.equal(draw().length,0)
  c.boosting=true
  for(let i=1;i<=2;i++){
    c.s+=c.v/22.5
    skid.step(c,1/22.5,1,.1+i/22.5)
  }
  assert.equal(c.tireSlip,0)
  const hot=draw()
  assert.equal(hot.length,6)
  assert.equal(hot.filter(m=>m.ink==='#ffb347').length,2)
  const halo=hot.find(m=>m.ink==='#462117'),soot=hot.find(m=>m.ink==='#321811')
  assert.ok(halo.width>soot.width&&halo.alpha<soot.alpha)
  c.engineOff=true
  roll(c,0,1)
  const cold=draw()
  assert.equal(cold.length,4)
  assert.ok(cold.every(m=>['#321811','#462117'].includes(m.ink)&&m.width>6.5&&Math.abs(m.a[1]-100)===11.5))
  roll(c,0,34)
  assert.equal(draw().length,0)
})

test('hard braking chars the road only below an attached, powered turbine',()=>{
  const c=Object.assign(car(),{kind:'pod',rig:{engines:1}})
  roll(c,-1,0,3)
  c.rig.engines=0
  roll(c,-1,.1)
  c.rig.engines=3;c.d.out='Pod ruptured'
  roll(c,-1,1)
  const marks=draw().filter(m=>m.ink==='#321811')
  assert.equal(marks.length,1)
  assert.equal(marks[0].a[1],88.5)
  assert.equal(c.tireSlip,0)
})

test('the last harnessed horse leaves two discrete prints per stride and none after release',()=>{
  const c=Object.assign(car(),{kind:'chariot',rig:{horses:1},v:20})
  roll(c,1,0,29)
  const prints=draw()
  assert.equal(prints.length,2)
  assert.ok(prints.every(m=>m.arc&&m.arc[1]<90&&m.arc[2]<1.2))
  assert.equal(c.tireSlip,0)
  c.rig.horses=0
  roll(c,1,1,50)
  assert.equal(draw().length,2)
  roll(c,1,6)
  assert.equal(draw().length,0)
})

test('the heat and soot layers share the existing stroke budget even with every pod boosting',()=>{
  const c=Object.assign(car(),{kind:'pod',v:115,boosting:true})
  for(let i=0;i<20;i++){
    c.s=0
    roll(c,1,0,40)
  }
  const marks=draw()
  assert.equal(marks.length,384)
  assert.equal(marks.filter(m=>m.ink==='#321811').length,128)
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
  const powered=draw().filter(m=>m.ink==='#321811').length
  assert.equal(draw().filter(m=>m.ink==='#090c10').length,before.length)
  c.d.out='Disabled';c.slide={along:48,spin:2};c.skating=null
  for(let i=0;i<6;i++){
    Object.assign(c,{s:i*1.4,tireSlip:1})
    skid.step(c,.05,-1,.2+i*.05)
    assert.equal(c.tireSlip,0)
  }
  assert.equal(draw().filter(m=>m.ink==='#321811').length,powered)
  Object.assign(c,{kind:'formula',vehicleId:2,s:3.4,yaw:0,u:0,slide:null,d:{tires:[0,0,0,0]}})
  skid.step(c,.05,-1,.8)
  assert.equal(draw().filter(m=>m.ink==='#090c10').length,before.length)
  roll(c,-1,.85,3)
  assert.ok(draw().filter(m=>m.ink==='#090c10').length>before.length)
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
