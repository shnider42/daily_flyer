'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const arena=require('../public/chariot/race.js')
const source=['track','chaos-drive'].map(n=>
  readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const {init,step,contact,snapshot,point,cars,length}=new Function('CircusRace',source+`
  setTrack('indy')
  const cars=[]
  const roadGap=(a,b)=>wrap(a.s-b.s+L/2)-L/2
  return {...ChaosDrive,point,cars,length:L}
`)(arena)
const dt=1/90
function create(kind,options={}){
  const c={kind,id:0,s:150,t:0,v:0,u:0,yaw:0,d:{},human:true,...options}
  init(c)
  return c
}
function run(c,n,ability=false,turn=0,throttle=1,power=1){
  let result
  for(let i=0;i<n;i++)result=step(c,dt,turn,throttle,power,1,ability)
  return result
}

test('the arena and circuit chariots share stamina, exhaustion, recovery and bash timing',()=>{
  const g=arena.create({seed:9})
  for(const b of g.racers)if(b!==g.player)b.out=true
  const c=create('chariot',{v:25})
  Object.assign(g.player,{speed:10,s:0,x:0})
  function compare(n,ability,turn=0,brake=0){
    for(let i=0;i<n;i++){
      arena.step(g,{push:ability&&!turn?1:0,bash:ability?turn:0,brake},dt)
      run(c,1,ability,turn,brake?-brake:1)
      assert.equal(c.energy,g.player.stamina*.01)
      assert.equal(c.winded,g.player.winded)
      assert.equal(c.bash,g.player.bash)
      assert.equal(c.cooldown,g.player.cooldown)
    }
  }
  compare(1,true,1)
  assert.equal(c.cooldown,arena.COOLDOWN)
  assert.ok(c.u>8)
  compare(90,false)
  compare(60,false,0,1)
  compare(630,true)
  assert.ok(c.winded&&!c.boosting)
  compare(480,false)
  assert.ok(!c.winded&&c.energy>.25)
})

test('a circuit surge covers ground faster than free gallop and can recover under braking',()=>{
  const c=create('chariot'),rival=create('chariot')
  run(c,450,true)
  run(rival,450)
  assert.ok(c.v>45&&c.v>rival.v+10)
  assert.ok(c.boosting&&c.energy<.3)
  const before=c.energy
  run(c,135,true,0,-1)
  assert.ok(c.v<20&&c.energy>before&&!c.boosting)
})

test('a bash transfers once to a side contact in either pairing order and at any heading',()=>{
  for(const side of [-1,1])for(const s of [0,680,1540]){
    const c=create('chariot',{s,v:22}),b=create('stock',{s,v:22})
    const {a}=point(s)
    const nx=-Math.sin(a)*side,ny=Math.cos(a)*side
    run(c,1,true,side)
    assert.equal(c.bash,side)
    contact(c,b,Math.cos(a),Math.sin(a))
    contact(b,c,nx,ny)
    assert.equal(b.u,0)
    if(side<0)contact(c,b,nx,ny)
    else contact(b,c,-nx,-ny)
    assert.ok(Math.abs(side*b.u-arena.harness.BASH_KICK)<1e-7)
    assert.equal(c.bash,0)
    const impulse=b.u
    contact(c,b,nx,ny)
    run(c,90,true,side)
    assert.equal(b.u,impulse)
    assert.equal(c.bash,0)
    assert.ok(c.cooldown>0)
  }
})

test('the pod spools its turbines independently, carries side drift, and locks out a depleted boost',()=>{
  const c=create('pod'),plain=create('pod')
  run(c,180,true,.8);run(plain,180)
  assert.ok(c.v>plain.v+6)
  assert.ok(c.chaos.left>c.chaos.right&&c.drift>.7)
  assert.ok(run(c,1,true,0).turn>0)
  run(c,159,true)
  assert.ok(c.winded&&!c.boosting&&!c.energy)
  run(c,65,false)
  assert.ok(c.winded)
  run(c,180,false,0,-1)
  assert.ok(!c.winded&&c.energy>.3)
  run(c,1,true)
  assert.ok(c.boosting)
  const state=snapshot(c)
  assert.ok(!('chaos' in state)&&!('left' in state)&&!('right' in state))
  assert.ok(state.energy>=0&&state.energy<=1)
})

for(const kind of ['pod','chariot']){
  test(kind+' cannot power up with ignition off, a cutout, or a retired or empty seat',()=>{
    for(const blocked of [{engineOff:true},{walk:{}},{d:{out:'DNF'}},{pit:{}},{finished:true},{power:0}]){
      const c=create(kind,blocked)
      run(c,180,true,0,1,blocked.power??1)
      assert.equal(c.v,0)
      assert.ok(!c.boosting&&!c.bash&&c.energy===1)
    }
    const c=create(kind)
    run(c,140,true)
    const prior=c.v
    c.engineOff=true
    run(c,3,true,1)
    assert.ok(c.v<prior&&!c.boosting&&!c.bash)
    run(c,270,true,0,-1)
    assert.equal(c.v,0)
  })
  test(kind+' AI spends energy on a straight and reserves it under a double yellow',()=>{
    const c=create(kind,{v:28,human:false})
    cars.splice(0,cars.length,c)
    run(c,45)
    assert.ok(c.boosting&&c.energy<1)
    c.doubleGap=40
    run(c,45)
    assert.ok(!c.boosting)
  })
}

test('chariot AI finds a moving rival alongside on another lap and leaves a parked car alone',()=>{
  const c=create('chariot',{v:23,human:false})
  const rival=create('formula',{id:1,s:c.s+length,t:-4})
  cars.splice(0,cars.length,c,rival)
  run(c,40)
  assert.equal(c.cooldown,0)
  rival.v=21
  run(c,20)
  assert.ok(c.bash<0&&c.cooldown>0)
})
