'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const arena=require('../public/chariot/race.js')
const source=['track','bike','chaos-drive'].map(n=>
  readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const {init,step,contact,snapshot,point,cars,length}=new Function('CircusRace',source+`
  setTrack('indy')
  const cars=[]
  const contactHull=c=>c.kind==='bike'?Bike.hull:{length:2.88,width:1.43,offset:0}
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
  assert.ok(c.v>24&&c.v<27)
  assert.ok(rival.v>16&&rival.v<20)
  assert.ok(c.v>rival.v+6)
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

test('pods pass the car speed ceiling and sustain a bounded sprint from full cruise',()=>{
  const c=create('pod',{rig:{engines:3,integrity:[1,1]}})
  run(c,1400)
  assert.ok(c.v>100&&c.v<108)
  run(c,280,true)
  assert.ok(c.boosting&&c.v>=123&&c.v<=125)
  run(c,1500)
  assert.ok(c.v>100&&c.v<108&&!c.boosting)
})

test('a missing pod engine immediately cuts boost and pulls toward the damaged side until repaired',()=>{
  for(const side of [-1,1]){
    const rig={engines:3,integrity:[1,1]},c=create('pod',{rig})
    run(c,300,true)
    assert.ok(c.boosting)
    const failed=side<0?0:1
    rig.engines^=1<<failed
    const energy=c.energy
    const control=run(c,1,true)
    assert.ok(!c.boosting&&c.energy===energy&&control.turn*side>.25)
    assert.equal(failed?c.chaos.right:c.chaos.left,0)
    run(c,1700,true)
    assert.ok(c.v>44&&c.v<56&&!c.boosting&&c.energy===1)
    rig.engines=3
    run(c,120,true)
    assert.ok(c.boosting&&c.v>65&&Math.abs(c.drift)<.01)
  }
})

test('engine wear affects thrust even before separation, and neither an empty pod nor a stranded cart accelerates',()=>{
  const c=create('pod',{rig:{engines:3,integrity:[.5,1]}})
  const control=run(c,1250)
  assert.ok(control.turn<0&&c.v>82&&c.v<96)
  for(const broken of [create('pod',{rig:{engines:0}}),
    create('chariot',{rig:{horses:0}}),create('chariot',{rig:{wheels:0}})]){
    run(broken,135,true)
    assert.equal(broken.v,0)
    assert.ok(!broken.boosting&&broken.energy===1)
  }
})

test('a short team has less pull and losing a wheel adds drag and asymmetric steering',()=>{
  const speeds=[]
  for(const horses of [1,3,7,15]){
    const c=create('chariot',{rig:{horses,wheels:3}})
    run(c,1120)
    speeds.push(c.v)
  }
  assert.ok(speeds.every((v,i)=>v>0&&(!i||v>speeds[i-1]+1)))
  for(const side of [-1,1]){
    const horses=side<0?14:7,wheels=side<0?2:1
    const c=create('chariot',{rig:{horses,wheels:3}})
    const control=run(c,800)
    assert.ok(control.turn*side>.1)
    const speed=c.v
    c.rig.wheels=wheels
    const dragging=run(c,400)
    assert.ok(c.v<speed*.65&&dragging.turn*side>control.turn*side&&dragging.grip<control.grip)
  }
})

test('AI compensates for damaged equipment without restoring its performance',()=>{
  for(const [kind,rig] of [['pod',{engines:1}],['chariot',{horses:7,wheels:1}]]){
    const ai=create(kind,{rig,human:false,doubleGap:40})
    const player=create(kind,{rig})
    const assisted=run(ai,1120),manual=run(player,1120)
    assert.ok(assisted.turn>0&&assisted.turn<manual.turn*.5)
    assert.ok(Math.abs(ai.v-player.v)<.5)
  }
})

for(const kind of ['bike','chariot','pod']){
  test(kind+' AI holds a burst through small throttle corrections but lifts immediately for danger',()=>{
    const c=create(kind,{v:22,human:false})
    cars.splice(0,cars.length,c)
    run(c,1)
    for(let i=0;i<45;i++){
      run(c,1,false,0,i%2?.55:.65)
      assert.ok(c.boosting)
    }
    c.slick=1
    run(c,1)
    assert.ok(!c.boosting)
    c.slick=0
    run(c,20)
    assert.ok(!c.boosting)
    run(c,60)
    assert.ok(c.boosting)
    run(c,1,false,0,-1)
    assert.ok(!c.boosting)
  })
}

for(const kind of ['bike','chariot']){
  test(kind+' AI weighs provocation, closing speed and damage before striking',()=>{
    const rival=create(kind,{id:1,v:21,t:kind==='bike'?1.45:4})
    function strike(attack,provoked=false,options={}){
      const c=create(kind,{human:false,v:22,style:{attack,care:.75},...options})
      cars.splice(0,cars.length,c,rival)
      if(provoked)c.temper={target:rival.id,provoked}
      run(c,1)
      return c.bash
    }
    assert.equal(strike(.25),0)
    assert.ok(strike(.25,true)>0)
    assert.ok(strike(1)>0)
    const damage=kind==='bike'?{d:{tires:[.6,0,0,0]}}:{rig:{horses:15,wheels:1}}
    assert.equal(strike(1,true,damage),0)
    rival.v=48
    assert.equal(strike(1),0)
    rival.v=0
    assert.equal(strike(1),0)
  })
}

test('AI saves a weakened turbine or short team while human drivers retain boost control',()=>{
  for(const [kind,rig] of [['pod',{engines:3,integrity:[1,.24]}],['chariot',{wheels:3,horses:7}]]){
    const bot=create(kind,{human:false,v:18,rig})
    const player=create(kind,{v:18,rig})
    cars.splice(0,cars.length,bot)
    run(bot,30)
    run(player,30,true)
    assert.ok(!bot.boosting&&player.boosting)
  }
})
