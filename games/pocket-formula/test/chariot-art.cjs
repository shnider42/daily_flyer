'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const vm=require('node:vm')
const Race=require('../public/chariot/race.js')

function renderer(){
  const checks={draws:0}
  const noop=()=>{}
  const context=new Proxy({
    createLinearGradient:()=>({addColorStop:noop}),
    createRadialGradient:()=>({addColorStop:noop}),
    ellipse(x,y,rx,ry,angle){assert.ok([x,y,rx,ry,angle].every(Number.isFinite))},
    translate(x,y){assert.ok(Number.isFinite(x)&&Number.isFinite(y))},
    drawImage(image,...coords){
      assert.ok([2,4,8].includes(coords.length))
      assert.ok(coords.every(Number.isFinite))
      assert.ok(image.width>0&&image.height>0)
      checks.draws++
    },
    setTransform(...m){assert.ok(m.every(Number.isFinite))}
  },{get:(o,key)=>o[key]??noop})
  const canvas=()=>({clientWidth:2560,clientHeight:1440,getContext:()=>context})
  const env=vm.createContext({Path2D:class {constructor(){return context}},CircusRace:Race,devicePixelRatio:1,document:{createElement:canvas}})
  for(const file of ['stands','teams','arena']){
    vm.runInContext(readFileSync(join(__dirname,'../public/chariot/'+file+'.js'),'utf8'),env)
  }
  const scene=new env.CircusArena(canvas(),{detail:'Auto',camera:'Chase',blood:true,shake:true})
  return {scene,env,checks}
}

test('the grandstand and central barrier join smoothly across the start line',()=>{
  const {scene}=renderer()
  for(const {points} of [scene.inner,scene.outer]){
    assert.deepEqual(points[0],points.at(-1))
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i]
      const step=Math.hypot(b.x-a.x,b.z-a.z)
      assert.ok(step>.9&&step<1.4)
    }
  }
})

test('sand collects the same hoofprints for moving teams and clears them on a restart',()=>{
  const {scene,env}=renderer(),state=Race.create({seed:7})
  const team=state.player
  Object.assign(team,{horses:8,s:0,x:0,speed:18})
  scene.update(state,.05)
  for(let i=1;i<=7;i++){
    team.s=i*.89
    scene.update(state,.05)
  }
  assert.equal(scene.prints.length,2)
  assert.ok(scene.prints.every(mark=>mark.x>1&&mark.x<2))
  const draws=[]
  env.CircusTeams.horseshoe=(g,a,b)=>draws.push({a,b})
  scene.draw(state,.016)
  assert.ok(draws.length>0)
  team.horses=0
  for(let i=0;i<10;i++){team.s+=.9;scene.update(state,.05)}
  assert.equal(scene.prints.length,2)
  scene.reset()
  assert.equal(scene.prints.length,0)
})

test('all three views project an impact, a bend and a worn track on desktop and phone',()=>{
  const {scene,env,checks}=renderer(),state=Race.create({seed:7})
  state.player.out=true
  scene.event({type:'wreck',power:1,id:0,s:0,x:state.player.x},state)
  for(const [clientWidth,clientHeight,dpr] of [[2560,1440,1],[1280,720,1],[428,926,3],[926,428,3],[320,568,2]]){
    Object.assign(scene.canvas,{clientWidth,clientHeight})
    env.devicePixelRatio=dpr;scene.resize()
    for(const camera of ['Chase','Close','High']){
      scene.options.camera=camera
      for(const s of [0,182,236,353,Race.LENGTH-.02]){
        state.player.s=s
        const prior=checks.draws
        scene.draw(state,.06)
        assert.ok(checks.draws>prior)
        const p=scene.projector(env.CircusArena.track(s,state.player.x))(0,0,0)
        assert.ok(p.y>scene.horizon&&p.y<scene.h*.83)
      }
    }
  }
  assert.equal(scene.shards.length,1)
  assert.ok(scene.shards[0].wheel)
  for(let i=0;i<10;i++)scene.update(state,.06)
  assert.equal(scene.shards.length,0)
})

test('Auto trades scene resolution for frame time without resizing the layout or changing race time',()=>{
  const {scene}=renderer()
  const initial=scene.w
  for(let i=0;i<80;i++)scene.cadence(.04)
  assert.ok(scene.w<initial)
  const low=scene.w
  for(let i=0;i<200;i++)scene.cadence(.016)
  assert.ok(scene.w>low)
  assert.equal(scene.canvas.clientWidth,2560)
  assert.equal(scene.t,0)
  scene.options.detail='High'
  scene.resize()
  for(let i=0;i<60;i++)scene.cadence(.08)
  assert.equal(scene.w,2560)
})

test('zoom scales the lens in all views while the subject stays centred on the fixed buffer',()=>{
  const {scene,env}=renderer()
  for(const [clientWidth,clientHeight] of [[320,568],[568,320],[428,926],[926,428],[1280,720],[2560,1440]]){
    Object.assign(scene.canvas,{clientWidth,clientHeight})
    scene.resize()
    const size=[scene.w,scene.h]
    for(const footStart of [false,true]){
      const {player}=Race.create({seed:42,foot:true,footStart}),subject=player.walk||player
      Object.assign(subject,{s:Race.STRAIGHT+39,x:footStart?13.4:10})
      const base=env.CircusArena.track(subject.s,subject.x)
      for(const camera of ['Chase','Close','High']){
        scene.options.camera=camera
        let normal
        for(const zoom of [1,.75,1.4,1]){
          scene.zoom=zoom
          scene.camera(player,.016)
          const p=scene.projector(base)(0,0,0)
          if(!normal)normal=p.k
          assert.ok(Math.abs(p.k-normal*zoom)<1e-6)
          assert.ok(Math.abs(p.x-scene.w/2)<1)
          assert.ok(p.y>scene.horizon&&p.y<scene.h*.83)
          assert.deepEqual([scene.w,scene.h],size)
        }
      }
    }
  }
})

test('a foot start draws the pack, then follows the runner independently of the parked team',()=>{
  const {scene,env}=renderer()
  const state=Race.create({seed:7,humans:[0,1],foot:true,footStart:true})
  const {player}=state, w=player.walk
  const runners=[], carts=[]
  const {runner,draw}=env.CircusTeams
  env.CircusTeams.runner=(g,r,p,...args)=>{
    runners.push({id:r.id,point:p(0,0,0)})
    runner(g,r,p,...args)
  }
  env.CircusTeams.draw=(g,r,...args)=>{
    if(r.walk)carts.push(r.id)
    draw(g,r,...args)
  }
  scene.draw(state,.016)
  assert.ok(carts.includes(player.id)&&carts.includes(1))
  assert.ok(runners.some(r=>r.id===1))
  for(const [clientWidth,clientHeight] of [[1280,720],[428,926],[926,428]]){
    Object.assign(scene.canvas,{clientWidth,clientHeight})
    scene.resize()
    for(const camera of ['Chase','Close','High']){
      scene.options.camera=camera
      Object.assign(w,{s:Race.STRAIGHT+39,x:13.4,roll:Race.ROLL_TIME*.5,vx:9,yaw:Math.PI/2})
      runners.length=carts.length=0
      scene.draw(state,.016)
      assert.equal(carts.length,0)
      assert.equal(runners.length,1)
      const p=runners[0].point
      assert.ok(Math.abs(p.x-scene.w/2)<1)
      assert.ok(p.y>scene.h*.5&&p.y<scene.h*.68)
    }
  }
})

test('a first wreck ejects a live runner and a second leaves only one fallen driver',()=>{
  const {scene,env}=renderer()
  const state=Race.create({seed:7,foot:true,footStart:true})
  const r=state.player, seen=[]
  for(const key of ['draw','runner','wreck','body']){
    const paint=env.CircusTeams[key]
    env.CircusTeams[key]=(g,r,...args)=>{
      if(r.id===state.player.id)seen.push(key)
      paint(g,r,...args)
    }
  }
  state.wrecks.push({id:r.id,x:r.x,s:r.s,time:0,key:1})
  state.time=.21
  r.broken=true
  Object.assign(r.walk,{s:2,x:r.x,stun:1.19,vy:12})
  scene.draw(state,.016)
  assert.deepEqual(seen.sort(),['runner','wreck'])
  seen.length=0
  state.time=20
  r.walk=null
  r.s=Race.LENGTH-5
  r.broken=false
  scene.draw(state,.016)
  assert.deepEqual(seen.sort(),['draw','wreck'])
  seen.length=0
  r.out=true
  state.wrecks.push({id:r.id,x:r.x,s:r.s,time:19.9,key:2})
  scene.draw(state,.016)
  assert.deepEqual(seen.sort(),['body','wreck','wreck'])
})

test('a runner can find an offscreen wreath and others can see the carrier',()=>{
  const {scene}=renderer(),state=Race.create({seed:7,foot:true,humans:[0,1]})
  const [hero,other]=state.racers
  let icons=0
  const draw=scene.g.drawImage
  scene.g.drawImage=(texture,...args)=>{
    if(texture===scene.wreath)icons++
    draw(texture,...args)
  }
  Object.assign(scene.canvas,{clientWidth:390,clientHeight:844})
  scene.resize()
  state.laurels=[{s:hero.s-15,x:12.9,index:1}]
  Race.step(state,[{action:'toggle'}],1/90)
  scene.draw(state,.016)
  assert.equal(icons,1,'offscreen laurel gets one compass arrow')
  icons=0
  const w=hero.walk
  state.laurels=[{s:w.s+1,x:w.x,index:1}]
  Race.step(state,[{action:'use'}],1/90)
  assert.ok(w.laurel)
  scene.event(state.events.at(-1),state)
  scene.draw(state,.016)
  assert.equal(icons,1,'one icon above the carrier')
  icons=0
  Object.assign(other,{s:w.s-9,x:w.x})
  scene.draw({...state,player:other},.016)
  assert.equal(icons,1,'mounted opponent sees the carried wreath')
})

test('detached wheels and individual horses project at their own positions on both layouts',()=>{
  const {scene,env}=renderer(),state=Race.create({seed:7,foot:true})
  const r=state.player
  r.wheels=1
  r.horses=14
  const drawn=[]
  for(const name of ['stray','detached']){
    const render=env.CircusTeams[name]
    env.CircusTeams[name]=(...args)=>{drawn.push(name);render(...args)}
  }
  state.loose=[
    {id:r.id,s:r.s+7,x:r.x-2,vx:-1,speed:18,horse:0,age:.3},
    {id:r.id,s:r.s+4,x:r.x+2,vx:3,speed:12,side:1,z:.6,age:.3}
  ]
  for(const [clientWidth,clientHeight] of [[2560,1440],[428,926]]){
    Object.assign(scene.canvas,{clientWidth,clientHeight})
    scene.resize()
    drawn.length=0
    scene.draw(state,.016)
    assert.deepEqual(drawn.sort(),['detached','stray'])
  }
})
