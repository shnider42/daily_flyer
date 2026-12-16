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
