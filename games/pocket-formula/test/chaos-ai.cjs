'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=n=>readFileSync(require.resolve('../public/'+n),'utf8')
const shared=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(shared.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,onlineRace,simulate,Foot,Kart,Temper,Recovery,TheftAI,Football,
    get cars(){return cars},get L(){return L},green(){count=-1;clock=10;startDuration=6}}
`)()
const dt=1/90,idle={turn:0,throttle:0}
const {Foot,Kart,Temper,Recovery,TheftAI}=sim

function scene(s=400){
  const room=sim.onlineRace({track:'indy',series:'chaos',level:'medium',gridSize:12,players:2,drivers:[0,1]})
  sim.green()
  const cars=sim.cars,a=cars[0],b=cars.at(-1)
  for(const c of cars)if(c!==a&&c!==b)c.finished=true
  Object.assign(a,{s,t:0,v:0,u:0,retired:3})
  a.d.out='Chassis failure'
  Object.assign(b,{s:730,t:2})
  const tick=(n=1,check=()=>{})=>{
    for(let i=0;i<n;i++){
      room.step(dt,[idle,idle])
      check()
    }
  }
  return {room,cars,a,b,tick}
}

test('a driver from a nearby wreck extinguishes a fire, then extracts and pulls a player to the rail',()=>{
  const {a,b,tick,room}=scene(401)
  Object.assign(b,{s:407,t:3})
  Object.assign(b.d,{out:'Engine fire',fire:true})
  const actions=new Set()
  let dragging=false
  tick(900,()=>{
    if(a.outing?.drive.action)actions.add(a.outing.drive.action)
    if(a.rescue?.drag===b.id){
      assert.ok(!b.d.fire)
      dragging=true
    }
  })
  assert.ok(actions.has('spray')&&actions.has('rescue')&&dragging)
  assert.ok(b.walk.safe&&b.rescue.safe)
  assert.equal(b.d.out,'Engine fire')
  assert.equal(a.crew.points,9)
  const packet=room.snapshot().cars[a.id]
  assert.equal(packet.crew.points,9)
  assert.ok(!('outing' in packet))
})

test('a bystander can walk around a parked car and revive a downed human across the lap seam',()=>{
  const {a,b,cars,tick}=scene()
  Object.assign(b,{s:406,t:3})
  Foot.startOnFoot(b,cars)
  Foot.knock(b,cars,{s:409,t:3})
  b.walk.s+=sim.L
  let seconds=0
  tick(500,()=>{if(b.recovery?.by===a.id)seconds+=dt})
  assert.ok(seconds>1.45&&!b.walk.hit&&!b.d.out)
  assert.equal(a.crew.points,6)
  assert.equal(a.completed,0)
})

test('AI pilots use independent kart and Comet controls, collision IDs, snapshots and lap records',()=>{
  for(const [s,comet] of [[403,true],[404,false]]){
    const {room,a,b,tick,cars}=scene(s)
    assert.equal(Foot.startOnFoot(b,cars),'exit')
    Kart.board(b,cars)
    tick(150)
    const k=a.kart
    assert.ok(k?.occupied&&!!k.comet===comet)
    assert.ok(Kart.field(cars).includes(k)&&k.id!==b.kart.id)
    assert.equal(room.snapshot().cars[a.id].kart.id,k.id)
    assert.ok(k.v>7&&b.kart.v===0)
    tick(2000)
    assert.ok(k.s-k.start>=200)
    assert.ok(a.walk.safe&&!k.occupied)
    assert.equal(a.s,s)
    assert.equal(a.completed,0)
    assert.ok(a.d.out)
  }
})

test('a volunteer hit while on foot calls one medic and gets up without repairing their wreck',()=>{
  const {a,cars,tick}=scene()
  tick()
  Foot.knock(a,cars,{s:392,t:0})
  const responders=new Set()
  tick(1800,()=>{if(a.recovery?.truck)responders.add(a.recovery.truck)})
  assert.equal(responders.size,1)
  assert.ok(!a.walk.hit)
  assert.equal(a.d.out,'Chassis failure')
  assert.equal(Recovery.vehicles(cars).length,0)
})

test('a stopped driver retrieves a kit off the shoulder, repairs the car and re-enters',()=>{
  const {a,cars}=scene()
  Object.assign(a,{t:6.4,engineOff:true})
  Object.assign(a.d,{out:'',body:.7})
  let working=false
  for(let i=0;i<1200;i++){
    Temper.step(cars,dt)
    if(a.walk?.work)working=true
  }
  assert.ok(working&&a.d.body<.23&&!a.walk&&!a.engineOff)
  assert.equal(a.crew.runs,1)
})

test('a stranded AI completes a genuine hotwire on an unattended car and leaves a nearby helper alone',()=>{
  const {a,b,cars,tick}=scene()
  b.s=409
  b.engineOff=true
  Foot.startOnFoot(b,cars)
  Object.assign(b.walk,{s:414,t:9.2,safe:true})
  a.d.out=''
  Temper.provoke(a,b)
  a.d.out='Chassis failure'
  b.rescue={drag:1}
  assert.ok(!TheftAI.unattended(b))
  b.rescue=null
  assert.ok(TheftAI.unattended(b))
  let wired=0
  tick(1060,()=>{if(a.walk?.theft?.phase==='wire')wired+=dt})
  assert.ok(wired>7.9)
  assert.ok(!a.walk&&!a.d.out&&a.steals===1)
  assert.equal(a.completed,0)
  assert.equal(a.vehicleId,b.id)
})

test('large incidents cap responders and nobody bails out of a moving vehicle',()=>{
  const {cars,a}=scene()
  for(const c of cars.filter(c=>!c.human)){
    c.finished=false
    Object.assign(c,{s:400+c.id*31,t:2,retired:4,v:c.id===3?8:0})
    c.d.out='Chassis failure'
  }
  Temper.step(cars,dt)
  assert.equal(cars.filter(c=>c.outing).length,3)
  assert.ok(a.walk&&!cars[3].walk)
})

test('a guest musician at an on-foot start parks behind the humans, joins on the complementary instrument, then races',()=>{
  for(const drivers of [[2],[2,2],[5,6,7],[0,0,0,0]]){
    const players=drivers.length
    const online=players>1
    sim.reset('medium',()=>.65,{series:'chaos',track:'indy',footStart:true,gridSize:12,players,online,drivers})
    const a=sim.cars.find(c=>c.outing),host=sim.cars.at(-1)
    assert.ok(a&&a.s<host.s-12)
    const team=sim.cars.filter(c=>c.human)
    const inputs=team.map((_,i)=>i?idle:{...idle,action:'drums',actionSeq:1})
    let jam=false
    for(let i=0;i<1170;i++){
      sim.simulate(dt,0,0,online?inputs:null,inputs[0])
      if(a.walk?.instrument==='guitar')jam=true
      assert.ok(team.every(c=>!c.walk.hit&&!c.impact))
    }
    assert.ok(jam&&!a.walk&&a.s>host.s+20)
  }
})

test('a guest stays on the grid when wide parked pods or teams leave no way back through',()=>{
  for(const ride of [2,3]){
    sim.reset('medium',()=>.65,{series:'chaos',track:'indy',footStart:true,gridSize:12,
      players:4,online:true,drivers:Array(4).fill(ride)})
    assert.ok(sim.cars.filter(c=>c.human).every(c=>c.walk))
    assert.ok(!sim.cars.some(c=>c.outing))
  }
})

test('the extra AI stays out of standard races and AI-free rooms and varies across starts',()=>{
  for(const [series,noAI,roll] of [['formula',false,.8],['stock',false,.8],['chaos',true,.8],['chaos',false,.12]]){
    sim.reset('medium',()=>roll,{series,track:'indy',footStart:true,gridSize:12,online:true,players:2,noAI,drivers:[0,1]})
    assert.ok(!sim.cars.some(c=>c.outing))
    if(series!=='chaos'){
      sim.cars[0].d.out='Chassis failure'
      sim.cars[0].retired=3
      Temper.step(sim.cars,dt)
      assert.ok(!sim.cars[0].walk)
    }
  }
})

test('a provoked runner can fire just once, never at a bystander or through a helper',()=>{
  for(const mode of ['clear','passer','helper']){
    const {a,b,cars,tick}=scene()
    Object.assign(b,{s:413,t:2.55,v:9})
    a.d.out=''
    if(mode!=='passer')Temper.provoke(a,b)
    a.d.out='Chassis failure'
    if(mode==='helper'){
      const h=cars[1]
      Object.assign(h,{finished:false,s:422,t:3})
      Foot.startOnFoot(h,cars)
      Object.assign(h.walk,{s:407,t:2.55})
    }
    tick(90)
    assert.equal(a.combat.serial,mode==='clear'?1:0,mode)
  }
})

test('a retired hitchhiker waits four seconds for explicit player acceptance and later gets off',()=>{
  for(const accept of [false,true]){
    const {a,b,tick,room}=scene(408)
    Object.assign(b,{s:415,t:2.8})
    for(let i=0;i<300&&!a.walk?.hail;i++)tick()
    assert.ok(a.walk?.safe&&a.walk.hail)
    tick(345)
    assert.ok(a.walk.hail&&a.walk.ride==null)
    if(accept){
      room.step(dt,[{...idle,action:'ride',actionSeq:1},idle])
      assert.equal(a.walk.ride,b.id)
      assert.equal(room.snapshot().cars[a.id].walk.ride,b.id)
      tick(750)
    }else tick(22)
    assert.ok(!a.walk.hail&&a.walk.safe&&a.walk.ride==null)
  }
})

test('a kart warns once on approach to a stopped car and keeps using the regular steering controls',()=>{
  const {a,b,tick}=scene(404)
  Object.assign(b,{s:427,t:4.6})
  let honks=0
  tick(340,()=>{
    if(a.outing?.drive.action==='use'&&a.walk.kart){
      assert.ok(a.kart.horn>0&&Number.isFinite(a.outing.drive.turn))
      honks++
    }
  })
  assert.equal(honks,1)
})

test('Comet pilots attempt one flip on a clear straight and skip it with traffic ahead',()=>{
  for(const traffic of [false,true]){
    const {a,b,tick}=scene(900)
    if(traffic)Object.assign(b,{s:976,t:3.8})
    let flips=0
    tick(320,()=>{
      if(a.outing?.drive.action==='flip'){
        flips++
        assert.ok(a.kart.flip&&a.kart.vz>0&&!a.kart.park)
      }
    })
    assert.equal(flips,traffic?0:1)
  }
})

test('a stranded AI can reach a football casualty and leaves an existing helper in charge',()=>{
  for(const claimed of [false,true]){
    const {a,b,cars,tick}=scene(401)
    Foot.startOnFoot(b,cars)
    Object.assign(b.walk,{s:407,t:1})
    sim.Football.act(b,'five',cars)
    const runner=sim.Football.patients(cars)[0]
    Foot.knock(runner,cars,{s:runner.walk.s-1,t:runner.walk.t})
    Object.assign(runner.walk,{s:406,t:1,motion:null,fall:1.4})
    if(claimed){
      b.rescue={charge:1,by:null,drag:null}
      assert.ok(Recovery.assist(b,runner))
    }
    tick()
    if(claimed)assert.notEqual(a.outing?.patient,runner.id)
    else assert.equal(a.outing?.patient,runner.id)
    tick(330)
    assert.ok(!runner.walk.hit)
    assert.equal((claimed?b:a).crew.points,6)
  }
})
