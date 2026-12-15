'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const files=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race','wreckage']
const source=files.map(name=>readFileSync(join(__dirname,'../public',name+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
 return {reset,simulate,barrier,Damage,Foot,Wreckage,contactHull,hit,collide,
   start(){count=-1},get me(){return me},get cars(){return cars},get clock(){return clock}}
`)()
const step=(n=1,command)=>{for(let i=0;i<n;i++)sim.simulate(1/90,0,0,null,command)}
function strike(mph=180,degrees=90,level='hardcore',draw=.72,track='indy'){
  sim.reset(level,()=>.76,{gridSize:6,track})
  sim.start()
  for(const b of sim.cars)if(b!==sim.me)b.finished=true
  const side=Math.sign(degrees),yaw=degrees*Math.PI/180,v=mph*.44704
  const t=side*(sim.barrier(300,side)-Math.max(1.35,2.78*Math.abs(Math.sin(yaw))+1.11*Math.abs(Math.cos(yaw)))-.02)
  Object.assign(sim.me,{s:300,t,v,yaw,u:v*Math.sin(yaw)})
  sim.me.d.random=()=>draw
  step()
  assert.ok(sim.me.wallLock>0)
  return sim.me
}
test('a square 180 mph impact leaves a sliding safety cell, then allows an exit',()=>{
  for(const track of ['indy','spa','laguna'])for(const angle of [-90,90]){
    const c=strike(180,angle,'hardcore',.72,track)
    assert.equal(c.d.broken,31)
    assert.equal(c.d.out,'Car destroyed')
    assert.ok(c.d.tires.every(t=>t===1)&&c.d.rear===1&&c.d.front===1)
    assert.equal(c.breaks.length,1)
    assert.equal(c.breaks[0].parts,63)
    assert.ok(c.v>0&&c.u*angle<0)
    const stamp=sim.clock,yaw=c.yaw
    step(280)
    assert.equal(c.v,0)
    assert.notEqual(c.yaw,yaw)
    assert.equal(sim.clock,stamp)
    assert.ok(sim.Foot.canExit(c))
    step(1,{action:'exit',actionSeq:1})
    assert.ok(c.walk)
    assert.ok(sim.Damage.report(c).includes('4 wheels lost'))
  }
})
test('the impact direction, speed and damage setting control disintegration',()=>{
  for(const angle of [-5,5]){
    const c=strike(180,angle)
    assert.ok(!c.d.broken&&!c.d.out&&c.v>0&&!c.breaks)
  }
  assert.equal(strike(80).d.broken,1)
  assert.equal(strike(120).d.broken,1|4|16)
  assert.equal(strike(120,-90).d.broken,1|2|16)
  assert.equal(strike(140).d.broken,1|6|16)
  for(const level of ['basic','medium']){
    const c=strike(180,90,level)
    assert.ok(!c.d.broken&&!c.d.out&&!c.breaks&&c.d.body>0)
  }
  const fire=strike(180,90,'hardcore',0)
  assert.ok(fire.d.fire&&fire.d.blast&&fire.d.broken===31)
  assert.equal(fire.d.out,'Engine explosion')
})
test('repeated contacts cannot clone detached parts or change an existing retirement',()=>{
  const c=strike(80)
  const cause=c.d.out
  c.d.random=()=>{throw Error('extra retirement roll')}
  sim.hit(c,'front',1,1,31)
  assert.equal(c.breaks.length,1)
  sim.hit(c,'rear',-1,1,82)
  assert.equal(c.d.broken,31)
  assert.equal(c.d.out,cause)
  assert.equal(c.breaks.length,2)
  assert.equal(c.breaks[0].mask&c.breaks[1].mask,0)
  assert.equal(c.breaks[0].parts&c.breaks[1].parts,0)
  assert.equal(c.breaks[0].parts|c.breaks[1].parts,63)
  sim.reset('hardcore',()=>.7)
  assert.ok(!sim.me.breaks&&!sim.me.d.broken&&!sim.me.slide)
})
test('a cleared nose has no phantom hitbox, but the surviving tail and cockpit remain solid',()=>{
  const wreck=strike(80)
  step(200)
  const b=sim.cars[0]
  Object.assign(wreck,{s:300,t:0,yaw:0})
  const h=sim.contactHull(wreck)
  assert.ok(h.length+h.offset<1.2&&h.length-h.offset>2.8)
  Object.assign(b,{s:304.35,t:0,v:0,finished:false})
  sim.collide()
  assert.equal(b.s,304.35)
  b.s=303.5
  sim.collide()
  assert.ok(b.s>304)
  b.s=295
  sim.collide()
  assert.ok(b.s<294.3)
})
test('a head-on collision shares energy while a normal racing bump does not destroy the field',()=>{
  for(const v of [15,80]){
    sim.reset('hardcore',()=>.7,{track:'indy',gridSize:6,online:true})
    const [a,b]=sim.cars.slice(-2)
    Object.assign(a,{s:300,t:0,v,yaw:0})
    Object.assign(b,{s:305.4,t:0,v,yaw:Math.PI})
    sim.collide()
    assert.equal(a.d.broken,v>20?31:0)
    assert.equal(b.d.broken,a.d.broken)
  }
})
test('each part follows the same trajectory at different frame rates and settles in bounds',()=>{
  const c=strike(),e=c.breaks[0],remote=JSON.parse(JSON.stringify(c))
  const items=age=>sim.Wreckage.sample(c,e,age)
  const group=items(0)
  assert.equal(group.filter(p=>p.type==='wheel').length,4)
  assert.equal(group.filter(p=>p.type==='wing').length,2)
  assert.equal(group.filter(p=>p.type==='arm').length,4)
  for(const type of ['nose','tail','pod','floor','carbon'])assert.ok(group.some(p=>p.type===type))
  for(let i=0;i<45;i++)items(i/60)
  assert.deepEqual(items(.78),sim.Wreckage.sample(remote,remote.breaks[0],.78))
  const wheel=group.find(p=>p.type==='wheel')
  assert.ok(wheel.z>0||wheel.vz>0)
  const last=items(12)
  assert.ok(last.every(p=>p.z===0&&Number.isFinite(p.angle)&&Math.abs(p.t)<=sim.barrier(p.s,Math.sign(p.t))))
  assert.deepEqual(items(91),[])
})

function pair(level,v1,v2,offset,penetration,opposing=true){
  sim.reset(level,()=>.74,{gridSize:6,track:'indy',online:true})
  const [a,b]=sim.cars.slice(-2)
  Object.assign(a,{s:300,t:-offset/2,v:v1,yaw:0})
  Object.assign(b,{s:305.76-penetration,t:offset/2,v:v2,yaw:opposing?Math.PI:0})
  sim.collide()
  return [a,b]
}
test('offset wrong-way impacts break both cars even when they cross the front plane early in the tick',()=>{
  const v=160*.44704
  for(const level of ['hardcore','medium','basic']){
    for(const offset of [-1.5,-1,0,1,1.5])for(let i=0;i<10;i++){
      const cars=pair(level,v,v,offset,2*v/90*(i+.5)/10)
      for(const c of cars){
        if(level==='basic'){
          assert.ok(!c.d.out&&!c.d.broken&&!c.breaks)
          assert.ok(c.d.crush.every(n=>n<=.13))
          continue
        }
        assert.equal(c.breaks.length,1)
        const event=c.breaks[0]
        assert.equal(event.zone,'front')
        assert.ok(c.d.out&&!c.d.fire&&c.d.floor===1)
        assert.ok(c.d.crush[0]===1&&c.d.crush[1]===1)
        assert.ok(c.d.tires[0]===1&&c.d.tires[1]===1)
        if(level==='hardcore'){
          assert.equal(c.d.broken,31)
          assert.equal(event.parts,63)
          assert.ok(sim.contactHull(c).width<.8)
        }else{
          assert.equal(c.d.broken,1|16|(event.side>0?4:2))
          assert.equal(event.parts,19)
          assert.ok(!c.d.rear&&!c.d.tires[2]&&!c.d.tires[3])
        }
      }
    }
  }
})
test('a wheel clip, lower closing speed and a same-direction racing tap spare more structure',()=>{
  for(const depth of [.01,.5,1.35]){
    for(const c of pair('hardcore',72,72,2.75,depth)){
      assert.equal(c.d.broken,1)
      assert.ok(c.d.crush[4]===0&&c.d.crush[5]===0)
    }
    for(const c of pair('medium',72,72,2.75,depth))assert.ok(!c.d.out&&!c.d.broken)
  }
  for(const c of pair('hardcore',25,30,0,.23)){
    assert.ok(c.d.out&&c.d.broken!==31)
    assert.ok(c.d.crush[2]>.6&&c.d.crush[3]>.6)
  }
  for(const c of pair('hardcore',82,76,.8,.05,false)){
    assert.ok(!c.d.out&&!c.d.broken&&c.d.crush.every(n=>!n))
  }
})
test('a crushed attached nose loses reach while the tail stays solid',()=>{
  const [c]=pair('medium',29,32,0,.18)
  assert.ok(!c.d.out&&!c.d.broken&&c.d.front===1)
  const hull=sim.contactHull(c)
  assert.ok(hull.length+hull.offset<2.3&&hull.length+hull.offset>=2)
  assert.ok(Math.abs(hull.length-hull.offset-2.88)<.001)
  assert.ok(c.d.crush.slice(0,4).every(n=>n>.5))
  assert.ok(c.d.suspension[0]>.3&&c.d.suspension[1]>.3)
})
