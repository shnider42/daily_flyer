'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','midway','kart','race']
  .map(file=>readFileSync(join(__dirname,'../public',file+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,hit,drive,wallContact,collide,onlineRace,Damage,Foot,barrier,
    start(){count=-1},get me(){return me},get cars(){return cars}}
`)()
const {Damage,Foot}=sim,dt=1/90
function fresh(series,level='medium',kart=false,mode='race'){
  sim.reset(level,()=>.9,{track:'indy',series,gridSize:6,mode})
  sim.start()
  return Object.assign(sim.me,{isKart:kart,occupied:true,s:300,t:0,v:kart?34:83,yaw:0,u:0})
}
function wall(c,side,angle){
  c.yaw=side*angle*Math.PI/180
  c.u=c.v*Math.sin(c.yaw)
  const limit=sim.barrier(c.s,side)-2
  c.t=side*limit
  sim.wallContact(c,side,limit)
}
function step(c,n){
  for(let i=0;i<n;i++)sim.drive(c,dt,0,0)
}

for(const series of ['formula','stock']){
  test(series+' can land upside down after an oblique wall strike in either serious damage mode',()=>{
    for(const level of ['medium','hardcore'])for(const side of [-1,1]){
      const c=fresh(series,level)
      c.d.random=()=>.025
      wall(c,side,34)
      assert.equal(c.breaks?.[0].roll,-side*.5)
      assert.ok(c.d.out&&c.slide)
      step(c,54)
      const airborne=Damage.roll(c)
      assert.ok(airborne.lift>1.8&&airborne.inverted)
      assert.ok(!Foot.canExit({...c,v:0,u:0}))
      step(c,59)
      assert.ok(c.impact>=.43&&c.d.floor>=.65)
      step(c,7)
      assert.ok(Damage.roll(c).lift>0)
      step(c,350)
      assert.equal(c.v,0)
      assert.ok(Foot.canExit(c))
      const pose=Damage.roll(c)
      assert.equal(pose.angle,-side*Math.PI)
      assert.equal(pose.lift,0)
      assert.ok(Damage.report(c).includes('Upside down'))
      c.d.random=()=>assert.fail('secondary contact cannot choose another landing')
      sim.hit(c,'rear',-side,1,75)
      assert.deepEqual(Damage.roll(c),pose)
    }
  })

  test(series+' heavy broadside shares a full tumble and final inverted pose over the wire',()=>{
    const room=sim.onlineRace({track:'indy',series,level:'medium',gridSize:series==='stock'?33:6})
    sim.start()
    for(const car of sim.cars)if(!car.human)car.finished=true
    const [a,b]=sim.cars.slice(-2)
    Object.assign(a,{s:300,t:0,v:90,yaw:0})
    Object.assign(b,{s:303.5,t:0,v:0,yaw:Math.PI/2})
    a.d.random=b.d.random=()=>.03
    sim.collide()
    assert.ok(!Damage.roll(a))
    assert.equal(Math.abs(b.breaks[0].roll),1.5)
    for(let step=0;step<200;step++){
      room.step(dt,[{turn:0,throttle:0},{turn:0,throttle:0}])
      if(step%17)continue
      const remote=JSON.parse(JSON.stringify(room.snapshot())).cars[b.id]
      const pose=Damage.roll(b),peer=Damage.roll(remote)
      assert.ok(Math.abs(pose.angle-peer.angle)<.005)
      assert.ok(Math.abs(pose.lift-peer.lift)<.004)
      assert.equal(pose.inverted,peer.inverted)
    }
    assert.equal(Math.abs(Damage.roll(b).angle),3*Math.PI)
  })

  test(series+' kart uses rear engine damage, detaches axles, brakes worse and has a shorter flight',()=>{
    const c=fresh(series,'medium',true)
    const before=Damage.step(c,dt,0)
    sim.hit(c,'front',1,.6,11)
    assert.ok(!c.d.out&&c.d.front>0&&c.d.tires[1]>0)
    const after=Damage.step(c,dt,0)
    assert.ok(after.braking<before.braking&&after.grip<before.grip&&after.pull>0)
    sim.hit(c,'rear',-1,1,27)
    assert.ok(c.d.broken&8)
    assert.ok(c.d.tires[2]===1&&c.d.tires[3]===1&&c.d.engine===1&&c.d.drive===1)
    assert.ok(Damage.report(c).includes('Rear axle lost'))
    const k=fresh(series,'medium',true)
    k.d.random=()=>.15
    wall(k,1,39)
    const launch=Damage.roll(k)
    assert.ok(launch.land>0&&launch.land<1.25&&!launch.inverted)
    step(k,Math.floor(launch.land*.5/dt))
    assert.ok(Damage.roll(k).lift>1)
    step(k,Math.ceil(launch.settle/dt))
    assert.equal(Damage.roll(k),null)
    assert.ok(!k.d.fire&&k.d.out)
  })
}

test('fire and explosion odds depend on impact energy and do not repeat after a fire is put out',()=>{
  for(const series of ['formula','stock'])for(const kart of [false,true]){
    for(const level of ['medium','hardcore']){
      for(const draw of [.08,.9]){
        const c=fresh(series,level,kart)
        const values=[.005,draw]
        c.d.random=()=>values.shift()??assert.fail('unexpected extra draw')
        sim.hit(c,'rear',-1,1,kart?35:78)
        assert.ok(c.d.fire&&c.d.engine===1)
        assert.equal(c.d.blast,draw<.1)
        assert.equal(c.d.out,c.d.blast?'Engine explosion':'Engine fire')
        c.d.fire=false
        sim.hit(c,'rear',1,1,90)
        assert.ok(!c.d.fire&&c.d.out)
        assert.equal(c.d.blast,draw<.1)
      }
    }
  }
})

test('flat contacts, parked vehicles, basic and time trials stay clear of the new roll outcomes',()=>{
  for(const series of ['formula','stock'])for(const kart of [true,false]){
    const basic=fresh(series,'basic',kart)
    basic.d.random=()=>0
    wall(basic,1,39)
    assert.ok(!Damage.roll(basic)&&!basic.d.out&&!basic.d.fire)
    const square=fresh(series,'hardcore',kart)
    square.d.random=()=>0
    wall(square,-1,90)
    assert.ok(!Damage.roll(square))
    const park=fresh(series,'medium',kart)
    park.d.random=()=>0
    if(kart)park.occupied=false
    else park.walk={s:290,t:1}
    sim.hit(park,'side',1,1,69,0,0,-1)
    assert.ok(!Damage.roll(park))
  }
  for(const mode of ['hotlap','trial','sprint']){
    const c=fresh('formula','medium',false,mode)
    c.d.random=()=>0
    wall(c,1,32)
    assert.ok(!c.d.out&&!Damage.roll(c))
    sim.hit(c,'side',1,1,70)
    assert.ok(!c.d.out&&!c.d.fire&&!Damage.roll(c))
  }
})

test('an occupied kart can be flipped by a car in a room and abandoned after it lands without a driver DNF',()=>{
  for(const series of ['formula','stock']){
    const room=sim.onlineRace({track:'indy',series,level:'medium',gridSize:series==='stock'?33:6,footStart:true})
    for(const car of sim.cars)if(!car.human)car.finished=true
    const [other,owner]=sim.cars.slice(-2),parked=owner.s
    let actionSeq=0
    function tick(action){
      const input={turn:0,throttle:0}
      room.step(dt,[action?{...input,action,actionSeq:++actionSeq}:input,input])
    }
    tick('kart')
    const k=owner.kart
    assert.ok(owner.walk.kart&&k.occupied)
    // A 38 m/s car crosses the kart's wheels at a right angle.
    Object.assign(other,{walk:null,engineOff:false,s:300,t:0,v:38,yaw:0})
    Object.assign(k,{s:303.2,t:0,yaw:Math.PI/2})
    k.d.random=()=>.075
    sim.collide()
    assert.ok((k.d.broken&16)&&(k.d.broken&6))
    assert.equal(Math.abs(k.breaks[0].roll),1.5)
    assert.ok(!other.d.out)
    other.finished=true
    for(let i=0;i<54;i++)tick()
    const peer=JSON.parse(JSON.stringify(room.snapshot())).cars[owner.id]
    assert.ok(peer.kart.occupied&&peer.walk.kart&&peer.kart.d.out)
    assert.ok(Math.abs(Damage.roll(peer.kart).lift-Damage.roll(k).lift)<.004)
    assert.ok(Damage.roll(k).lift>1)
    tick('kart')
    assert.ok(k.occupied&&k.stopping)
    for(let i=0;i<405;i++)tick()
    assert.ok(!owner.walk.kart&&!owner.walk.hit&&!owner.d.out&&!k.occupied)
    assert.equal(owner.s,parked)
    assert.ok(Damage.roll(k).inverted)
    tick('kart')
    assert.equal(owner.kart,k)
    for(let i=0;i<460;i++)tick()
    tick('kart')
    assert.notEqual(owner.kart,k)
    assert.ok(owner.walk.kart&&!owner.kart.d.out&&!Damage.roll(owner.kart))
    assert.equal(owner.completed,0)
  }
})
