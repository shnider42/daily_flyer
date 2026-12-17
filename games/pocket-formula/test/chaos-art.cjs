'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const vm=require('node:vm')

function load(){
  const env=vm.createContext({W:1280,H:720,D:1})
  for(const name of ['chariot/race','chariot/teams','bike-art','chaos-art']){
    vm.runInContext(readFileSync(join(__dirname,'../public/'+name+'.js'),'utf8'),env)
  }
  env.art=vm.runInContext('ChaosArt',env)
  return env
}

const car=kind=>({kind,id:15,s:50,v:53,u:1,color:'#19bee8',accent:'#462f73',d:{},energy:.4})
function trace(env,c,{k=52,x=env.W/2,y=env.H/2,pitch=0,yaw=0,preview=false}={}){
  const colors=[],points=[],matrices=[]
  let saves=0
  function record(...v){
    assert.ok(v.every(Number.isFinite))
    points.push(...v)
  }
  const g={
    save(){saves++},restore(){assert.ok(saves>0);saves--},
    setTransform(...v){matrices.push(v)},beginPath(){},closePath(){},
    stroke(){assert.ok(this.lineWidth>0);colors.push(this.strokeStyle)},
    fill(){colors.push(this.fillStyle)},
    moveTo:record,lineTo:record,arc:record,ellipse:record,bezierCurveTo:record,
    translate:record,transform:record
  }
  const cam={x,y,f:env.H*2,cr:Math.cos(pitch),sr:Math.sin(pitch)}
  if(pitch){cam.bank=.08;cam.hill={projectRow:row=>row*1.037}}
  if(preview)env.art.preview(g,c,2,k)
  else env.art.draw(g,c,2,{cam,center:{x,y,k,row:14},rotation:yaw})
  assert.equal(saves,0)
  if(preview||!colors.length)assert.deepEqual(matrices,[])
  else assert.deepEqual(matrices,[[env.D,0,0,env.D,0,0]])
  return {points,colors}
}

test('the shared Circus team aligns with the mixed grid and its driver steps off',()=>{
  const env=load(),c=car('chariot'),draw=env.CircusTeams.draw
  env.me=c
  let driver,axle
  env.CircusTeams.draw=(g,r,p,...args)=>{
    driver=r;axle=p(0,0,0)
    draw(g,r,p,...args)
  }
  const occupied=trace(env,c)
  assert.equal(driver.id,7)
  assert.equal(driver.speed,20)
  assert.equal(driver.walk,false)
  assert.ok(Math.abs(axle.y-360-52*2.2*1.12)<.001)
  assert.notDeepEqual(trace(env,{...c,bash:1}).points,occupied.points)
  c.teamIndex=2;c.walk={}
  const parked=trace(env,c)
  assert.equal(driver.id,2)
  assert.equal(driver.speed,0)
  assert.equal(driver.walk,true)
  assert.ok(parked.colors.length<occupied.colors.length)
  c.d.out='Gearbox'
  assert.notDeepEqual(trace(env,c).points,parked.points)
  assert.equal(driver.damagedCart,true)
})

test('the pod shows a pilot, separate power states and an empty, dark cockpit on exit',()=>{
  const env=load(),c=car('pod')
  const active=trace(env,c).colors
  assert.ok(active.includes(c.accent))
  assert.ok(active.includes('#50eefb'))
  assert.ok(trace(env,{...c,boosting:true}).colors.includes('#ffbc57'))
  assert.ok(trace(env,{...c,energy:0}).colors.includes('#ff593b'))
  const stopped=trace(env,{...c,engineOff:true}).colors
  assert.ok(stopped.includes(c.accent)&&!stopped.includes('#50eefb'))
  for(const extra of [{walk:{}},{rescue:{body:{}}},{rescue:{absent:true}}]){
    const empty=trace(env,{...c,...extra}).colors
    assert.ok(!empty.includes(c.accent)&&!empty.includes('#50eefb'))
  }
  c.d.out='Impact'
  const retired=trace(env,c).colors
  assert.ok(!retired.includes('#50eefb')&&retired.includes('#5f5c62'))
})

test('parked, banking and wrecked rigs stay finite across display sizes and inspection views',()=>{
  const env=load()
  for(const [W,H,D] of [[2560,1440,.69],[1280,720,1],[428,926,2.1],[926,428,2.1]]){
    Object.assign(env,{W,H,D})
    for(const kind of ['chariot','pod']){
      const c=car(kind)
      assert.ok(trace(env,c,{preview:true,k:kind==='pod'?75:69}).points.length)
      for(const yaw of [0,1.57,2.87]){
        for(const state of [{drift:-1},{walk:{}},{d:{out:'Crash',broken:4}}]){
          assert.ok(trace(env,{...c,...state},{yaw,pitch:1.22,k:W/23}).colors.length)
        }
      }
    }
  }
})

test('midfield teams still animate, while far traffic costs less and offscreen traffic costs no paths',()=>{
  const env=load()
  for(const kind of ['chariot','pod']){
    const c=car(kind)
    const close=trace(env,c,{k:90}),mid=trace(env,c,{k:11}),far=trace(env,c,{k:4})
    assert.ok(mid.colors.length<close.colors.length/2)
    assert.ok(far.colors.length<mid.colors.length)
    if(kind==='chariot')assert.notDeepEqual(trace(env,{...c,s:52},{k:11}).points,mid.points)
    for(const view of [{k:1},{x:-81,k:10},{y:950,k:20}]){
      assert.equal(trace(env,c,view).colors.length,0)
    }
  }
})

test('rider banks, raises the fork and kicks on either side, then dismounts',()=>{
  const env=load(),c=car('bike')
  for(const cam of [{k:29,pitch:.98},{k:14,yaw:.33},{preview:true,k:115}]){
    const normal=trace(env,c,cam)
    const pose=change=>trace(env,{...c,...change},cam)
    assert.ok(normal.colors.includes('#63e5fc'))
    assert.ok(!pose({walk:{}}).colors.includes('#63e5fc'))
    assert.ok(!pose({d:{out:'Wreck'}}).colors.includes('#63e5fc'))
    assert.notDeepEqual(normal.points,pose({drift:.73}).points)
    assert.ok(pose({boosting:true}).colors.includes('#ff692b'))
    assert.ok(pose({bash:.25}).colors.includes('#ffec91'))
    assert.notDeepEqual(pose({bash:.25}).points,pose({bash:-.25}).points)
  }
})

test('chariot harnesses, shadows and wheels respond to individual losses at every detail level',()=>{
  const env=load(),c=car('chariot')
  for(const k of [4,12,32,99]){
    const cam={k,yaw:.47,pitch:.73}
    const draw=(horses,wheels)=>trace(env,{...c,rig:{horses,wheels}},cam)
    const whole=trace(env,c,cam)
    assert.deepEqual(whole,draw(15,3))
    const bereft=draw(0,3)
    for(let i=0;i<4;i++){
      const missing=draw(15^(1<<i),3)
      assert.ok(missing.points.length<whole.points.length)
      assert.ok(missing.points.length>bereft.points.length)
    }
    assert.notDeepEqual(draw(15,1).points,draw(15,2).points)
    assert.notDeepEqual(draw(15,0).points,whole.points)
  }
  const abandoned={...c,walk:{},rig:{horses:12,wheels:1,runaway:2}}
  assert.notDeepEqual(trace(env,abandoned).points,trace(env,{...abandoned,rig:{...abandoned.rig,runaway:0}}).points)
})
test('a missing turbine loses its shadow, exhaust and interconnect while a damaged survivor vents',()=>{
  const env=load(),c=car('pod')
  for(const k of [4,15,30,99]){
    const draw=(engines,integrity=[1,1],d={})=>trace(env,{...c,rig:{engines,integrity},d},{k,pitch:.92,yaw:.61})
    const whole=draw(3)
    assert.deepEqual(whole,trace(env,c,{k,pitch:.92,yaw:.61}))
    for(const mask of [1,2]){
      assert.ok(draw(mask).colors.length<whole.colors.length)
      assert.ok(draw(mask).colors.length>draw(0).colors.length)
      assert.ok(draw(mask,[.2,.2]).colors.includes('#ff8b26'))
    }
    assert.notDeepEqual(draw(1).points,draw(2).points)
    assert.ok(!draw(0,[0,0]).colors.includes('#ff8b26'))
    assert.ok(draw(0,[0,0],{out:'Pod ruptured',fire:true}).colors.includes('#ff8b26'))
  }
})
test('loose horses, spinning wheels and tumbling turbines are drawn from independent track positions',()=>{
  const env=load()
  env.point=(s,t)=>({x:t,y:s,a:-Math.PI/2})
  env.ground=(cam,p)=>({k:34,row:p.y*34,y:360-p.y*34,x:640+p.x*34})
  env.CircuitArt={otherDeck:(cam,s)=>s===41}
  const cam={cr:.73,sr:.68,x:640,y:360,rot:.74,f:1400}
  function draw(type,age,s=1){
    const points=[],record=(...v)=>{assert.ok(v.every(Number.isFinite));points.push(v)}
    let depth=0
    const g={save(){depth++},restore(){assert.ok(--depth>=0)},setTransform:record,beginPath(){},
      closePath(){},stroke(){},fill(){},moveTo:record,lineTo:record,arc:record,
      ellipse:record,bezierCurveTo:record,translate:record,transform:record}
    const piece={type,index:0,side:-1,s,t:2,yaw:.28,z:.47,age,v:17}
    const rig=type==='horse'?{loose:[piece]}:{debris:[piece]}
    const c={...car(type==='engine'?'pod':'chariot'),rig,s:-120}
    const before=JSON.stringify(c)
    env.art.loose(g,[c],c,age,cam)
    assert.equal(depth,0);assert.equal(JSON.stringify(c),before)
    return points
  }
  for(const type of ['horse','engine','wheel']){
    const a=draw(type,.23)
    assert.ok(a.length>18)
    assert.notDeepEqual(a,draw(type,.48))
    assert.deepEqual(draw(type,.5,41),[])
    assert.deepEqual(draw(type,.5,100),[])
  }
})
