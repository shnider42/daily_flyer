'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=name=>readFileSync(require.resolve('../public/'+name+'.js'),'utf8')
const point=(s,t)=>({x:s,y:t,a:0})
const {BikeArt,Skid}=new Function('point',read('bike-art')+'\n'+read('skid')+`
  const W=1024,H=768,ground=(cam,p)=>({...p,k:1})
  return {BikeArt,Skid}`)(point)
const motor=()=>({kind:'bike',s:20,t:4,v:27,u:0,yaw:0,steer:0,drift:0,d:{tires:[0,0,0,0]},
  moto:{lean:0,shake:0,slip:0,front:0,down:0,side:1,age:0}})
function paint(c,k=33){
  const paths=[],projected=[]
  const g={
    beginPath(){this.p=[]},
    moveTo(...a){this.p.push(a)},lineTo(...a){this.p.push(a)},
    arc(x,y,r){this.p.push([x,y,r])},
    stroke(){paths.push([this.strokeStyle,this.p])},fill(){paths.push([this.fillStyle,this.p])}
  }
  BikeArt.paint(g,c,2,(x,y,z)=>{
    assert.ok([x,y,z].every(Number.isFinite)&&z>=0)
    projected.push([x,y,z])
    return {x:k*x,y:-k*(y+.7*z),k}
  },k,!!c.walk,!!c.d.broken,k>32,k)
  return {paths,projected}
}

test('physical lean, knee angle and front shake reach both close and distant riders',()=>{
  const c=motor()
  for(const k of [7,54]){
    c.moto.shake=0;c.moto.lean=0
    const upright=paint(c,k)
    c.moto.lean=.92
    const banking=paint(c,k)
    assert.ok(banking.projected.some(([x])=>x>1))
    c.moto.lean=-.92
    assert.ok(paint(c,k).projected.some(([x])=>x< -1))
    c.moto.lean=0;c.moto.shake=.75
    const shake=paint(c,k)
    assert.notDeepEqual(shake.projected,upright.projected)
    assert.ok(shake.paths.length<=upright.paths.length+1)
    c.moto.shake=-.75
    assert.notDeepEqual(shake.projected,paint(c,k).projected)
  }
})
test('rider follows independent position through tumble and remount, with one helmet until dismount',()=>{
  const c=motor()
  const visors=()=>paint(c).paths.filter(([ink])=>ink==='#63e5fc')
  const m=Object.assign(c.moto,{crash:'high',down:.73,age:.25,rider:{s:20,t:7,yaw:.12,z:1.2}})
  const ejected=visors()
  assert.equal(ejected.length,1)
  assert.ok(ejected[0][1][0][0]>33*2)
  assert.ok(paint(c).projected.some(([x,,z])=>x>2&&z>1.4))
  m.crash='low';m.down=1;m.age=1.8;m.rider.z=0
  const settled=visors()
  assert.notDeepEqual(ejected,settled)
  c.yaw=Math.PI
  // Bike rotates while rider stays in world space to its right.
  assert.ok(visors()[0][1][0][0]<-33*2)
  m.age=2.6;m.down=.12;m.rider.t=4.1
  assert.ok(Math.abs(visors()[0][1][0][0])<33)
  c.walk={hit:true}
  assert.equal(visors().length,0)
  c.walk=null;c.d.broken=1
  assert.equal(visors().length,0)
})
test('a sliding fairing sparks only on hard ground and kicks stones on loose surfaces',()=>{
  const c=motor()
  Object.assign(c.moto,{crash:'low',age:.5,down:1})
  const colors=()=>paint(c).paths.map(([ink])=>ink)
  assert.ok(colors().includes('#fff2ad'))
  for(const surface of ['sand','dirt','gravel']){
    c.surface=surface
    assert.ok(!colors().includes('#fff2ad')&&colors().includes('#604538'))
  }
  c.surface='asphalt';c.gravel=true
  assert.ok(colors().includes('#604538'))
  c.v=0
  assert.ok(!colors().includes('#604538'))
})
test('front wash, rear slide and a grounded fairing each leave a single independent track',()=>{
  function mark(state){
    Skid.reset()
    const c=motor(),marks=[]
    Object.assign(c.moto,state)
    Skid.step(c,1/90,0,0)
    c.s+=1.4
    Skid.step(c,.05,0,.05)
    Skid.draw({save(){},restore(){},beginPath(){},moveTo(x,y){this.start=[x,y]},
      lineTo(){},stroke(){marks.push([this.start,this.lineWidth])}
    },{p:{x:20,y:4},radius:20})
    assert.equal(marks.length,1)
    assert.ok(c.tireSlip>.5)
    return marks[0][0]
  }
  assert.deepEqual(mark({front:.8}),[20+.815,4])
  assert.deepEqual(mark({slip:-.7}),[20-.815,4])
  assert.deepEqual(mark({down:1,side:-1}),[20,4-.51])
})
