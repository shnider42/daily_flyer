'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=n=>readFileSync(require.resolve('../public/'+n),'utf8')
const index=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(index.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const dt=1/90,idle={turn:0,throttle:0}
function scene(options={}){
  const sim=new Function('module',source+`
    return {reset,simulate,onlineRace,Foot,Recovery,Temper,TrackCrew,Football,point,
      get cars(){return cars},get time(){return clock+retireTime}}
  `)()
  const {Foot,Recovery}=sim
  const setup={series:'chaos',level:'medium',track:'indy',noAI:true,footStart:true,players:2,drivers:[0,1],...options}
  const room=options.solo?sim.reset('medium',()=>.25,setup):sim.onlineRace(setup)
  const {cars}=sim,player=cars.at(-1),other=cars.at(-2)
  const inputs=[idle,idle]
  const tick=(n=1)=>{
    for(let i=0;i<n;i++){
      if(room)room.step(dt,inputs)
      else sim.simulate(dt,0,0,null,inputs[0])
    }
  }
  const until=fn=>{for(let i=0;i<2700;i++){if(fn())return;tick()}assert.fail('Recovery stalled')}
  const hit=(c,speed)=>Foot.fall(c,{c:{id:-1,v:speed,u:0},p:sim.point(c.walk.s,c.walk.t)},cars)
  const call=c=>{inputs[c.slot]={...idle,action:'medic',actionSeq:c.actionSeq+1};tick();inputs[c.slot]=idle}
  Object.assign(player.walk,{s:1400,t:0})
  return {sim,cars,player,other,room,tick,until,hit,call,Foot,Recovery}
}

test('a serious hit waits for a call, then two medics carry one patient clear of the racing line',()=>{
  const {sim,cars,player:a,other:b,room,tick,until,hit,call,Recovery}=scene()
  const grid=a.s
  hit(a,48)
  tick(180)
  assert.ok(a.walk.hit&&!a.recovery)
  call(b)
  assert.ok(!b.recovery)
  call(a)
  const v=a.recovery.truck,from={...a.walk}
  assert.equal(v.stretcher,true)
  until(()=>v.stage==='walk')
  assert.ok(v.partner&&v.medic)
  until(()=>v.stage==='aid')
  assert.ok(sim.TrackCrew.distance(v.partner,a.walk)<1.5)
  until(()=>v.stage==='carry')
  tick(64)
  const next=room.snapshot().cars[a.id]
  const {truck}=next.recovery
  assert.equal(truck.stage,'carry')
  assert.ok(next.walk.hit&&next.walk.z>.6&&!next.walk.bones)
  assert.ok(Math.abs(next.walk.s-(truck.medic.s+truck.partner.s)/2)<.01)
  assert.ok(Math.abs(next.walk.t-(truck.medic.t+truck.partner.t)/2)<.01)
  assert.ok(Math.abs(sim.TrackCrew.distance(truck.medic,truck.partner)-2.58)<.02)
  assert.ok(!Recovery.nearest(b,cars))
  assert.ok(!Recovery.assist(b,a))
  call(a)
  assert.equal(Recovery.vehicles(cars).length,1)
  until(()=>!a.walk.hit)
  assert.ok(a.walk.shield&&Math.abs(a.walk.t)>7&&sim.TrackCrew.distance(a.walk,from)>7)
  assert.equal(a.s,grid)
  assert.equal(a.completed,0)
  assert.equal(cars.length,2)
  until(()=>!a.recovery)
  assert.equal(Recovery.vehicles(cars).length,0)
})

test('a second impact escalates an existing response while low speed falls and other series retain single aid',()=>{
  for(const series of ['stock','formula','chaos']){
    const {player:a,hit,call,until}=scene({series})
    hit(a,series==='chaos'?6:60)
    call(a)
    const v=a.recovery.truck
    until(()=>v.stage==='walk')
    assert.ok(!v.partner&&!v.stretcher)
    if(series==='chaos'){
      hit(a,12)
      until(()=>v.stage==='carry')
      assert.ok(v.partner&&v.stretcher&&a.recovery.truck===v)
    }
    until(()=>!a.walk.hit)
  }
})

test('hitting either bearer interrupts transport and a replacement finishes the job',()=>{
  const {player:a,other:b,hit,call,until,tick,Recovery}=scene()
  hit(a,44)
  call(a)
  const v=a.recovery.truck
  until(()=>v.stage==='carry'&&v.time>.6)
  const before=a.walk.t
  Recovery.hurtMedic(v,1,b,v.partner)
  tick()
  assert.ok(v.partner.hit&&!v.medic.hit)
  assert.ok(a.walk.hit&&a.recovery.queued&&a.walk.z===0&&a.walk.t===before)
  assert.equal(v.stage,'wreck')
  assert.equal(a.recovery.progress,0)
  until(()=>a.recovery?.truck!==v)
  assert.ok(a.recovery.truck.stretcher&&a.walk.hit)
  until(()=>!a.walk.hit)
  assert.ok(a.walk.shield)
})

test('AI riders wait for a real crew instead of remounting mid-carry, and stagger calls in a crowded solo grid',()=>{
  const {sim,cars,Foot,Recovery,tick,until}=scene({solo:true,noAI:false,drivers:[0],gridSize:22})
  const group=cars.filter(c=>!c.human&&c.kind==='bike').slice(0,3)
  assert.equal(group.length,3)
  for(const [i,c] of group.entries()){
    Object.assign(c,{s:1500+i*150,t:0,engineOff:true})
    assert.ok(Foot.startOnFoot(c,cars))
    Foot.knock(c,cars,{s:c.walk.s-1,t:c.walk.t})
    sim.Temper.down(c)
  }
  const calls=new Set(),carried=new Set()
  for(let i=0;i<830;i++){
    tick()
    for(const c of group)if(c.recovery?.truck){
      calls.add(c.id)
      if(c.recovery.truck.stage==='carry')carried.add(c.id)
    }
    assert.ok(Recovery.vehicles(cars).length<=2)
  }
  assert.equal(calls.size,2)
  assert.ok(carried.size&&group.every(c=>c.walk?.hit))
  until(()=>group.every(c=>!c.walk?.hit))
  assert.ok(group.every(c=>!c.d.out))
  assert.equal(cars.length,22)
})

test('an injured football NPC retains the same identity after the game ends until the crew leaves',()=>{
  const {sim,cars,player,room,hit,tick,until}=scene()
  const {Football}=sim
  Football.act(player,'five',cars)
  const b=Football.patients(cars)[1]
  hit(b,32)
  Football.act(player,'five',cars)
  assert.ok(!Football.state(cars).match)
  until(()=>b.recovery?.truck?.stage==='carry')
  assert.ok(b.walk.hit&&Football.patients(cars).includes(b))
  const snapshot=room.snapshot()
  const copy=Football.unpack(snapshot.cars[0].football).bots.find(c=>c.id===b.id)
  assert.equal(copy.recovery.truck.stage,'carry')
  assert.ok(copy.recovery.truck.partner&&copy.walk.hit)
  assert.equal(snapshot.cars.length,2)
  until(()=>!b.walk.hit)
  assert.ok(b.walk.shield)
  until(()=>!b.recovery)
  tick()
  assert.ok(!Football.patients(cars).length)
})

test('the stretcher renders both bearers and exactly one patient in overhead and angled cameras',()=>{
  const {room,player,hit,call,until}=scene()
  hit(player,49)
  call(player)
  const camera={x:320,y:200,k:26,rot:0,f:980}
  const art=new Function('point','ground','roadGap','D','W','H',
    read('driver.js')+'\n;'+read('recovery-art.js')+';return {DriverArt,RecoveryArt}')(
    (s,t)=>({s,t,a:-Math.PI/2}),(cam,p)=>({x:cam.x+(p.t-player.walk.t)*cam.k,
      y:cam.y-(p.s-player.walk.s)*cam.k*cam.cr,k:cam.k}),
    (a,b)=>a.s-b.s,1,640,400)
  const {DriverArt,RecoveryArt}=art
  let depth=0,poses=[],colors=[]
  const draw=DriverArt.draw
  DriverArt.draw=(g,c,time,cam,w)=>{poses.push(w);draw(g,c,time,cam,w)}
  const finite=(...points)=>assert.ok(points.every(Number.isFinite))
  const g={beginPath(){},closePath(){},fill(){},stroke(){},fillText(){},fillRect:finite,
    moveTo:finite,lineTo:finite,ellipse:finite,arc:finite,setTransform:finite,scale:finite,
    rotate:finite,translate:finite,save(){depth++},restore(){assert.ok(--depth>=0)},
    set strokeStyle(x){colors.push(x)}}
  for(const stage of ['aid','carry']){
    until(()=>player.recovery?.truck?.stage===stage&&player.recovery.truck.time>.44)
    const c=JSON.parse(JSON.stringify(room.snapshot().cars[player.id]))
    Object.assign(c,{human:true,number:'9',accent:'#fff',color:'#123'})
    assert.equal(RecoveryArt.pose(c,[c]),null)
    for(const cr of [1,.54]){
      poses=[];colors=[]
      const before=JSON.stringify(c)
      RecoveryArt.actions(g,[c],c,2,{...camera,cr,sr:Math.sqrt(1-cr*cr)})
      assert.equal(poses.length,3)
      assert.equal(poses.filter(w=>w.hit).length,1)
      assert.equal(poses.filter(w=>stage==='carry'?w.handles:w.reviving).length,2)
      assert.equal(colors.includes('#ff9d23'),stage==='carry')
      assert.equal(depth,0)
      assert.equal(JSON.stringify(c),before)
    }
  }
})
