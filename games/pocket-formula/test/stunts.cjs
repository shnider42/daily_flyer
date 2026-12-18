'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=n=>readFileSync(require.resolve('../public/'+n),'utf8')
const block=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(block.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module',source+`
  return {Foot,Stunts,TrackCrew,Kart,simulate,reset,onlineRace,
    get cars(){return cars},green(){clock=15;count=-1;startDuration=6}}
`)()
const dt=1/90,idle={turn:0,throttle:0}
const {Foot,Stunts,TrackCrew,Kart}=sim
function setup(series='chaos',online=true,noAI=true,settings={}){
  const options={level:'basic',series,players:2,gridSize:22,drivers:online?[0,1]:[0],laps:3,noAI,track:'indy',...settings}
  const room=online?sim.onlineRace(options):sim.reset('basic',()=>.5,options)
  sim.green()
  const cars=sim.cars,c=cars.at(-1)
  for(const b of cars)Object.assign(b,{s:710+32*b.id,t:-4,v:0,u:0,yaw:0,finished:b!==c})
  Object.assign(c,{s:290,t:3.3,engineOff:true})
  function tick(input={}){
    const data={...idle,...input}
    if(online)room.step(dt,[data,idle])
    else sim.simulate(dt,0,0,null,data)
  }
  return {room,cars,c,tick}
}
function toward(w,t){
  const axis=x=>Math.max(-1,Math.min(1,x*.45))
  return {walkX:axis(t.t-w.t),walkY:axis(t.s-w.s)}
}
test('Chaos invasion starts after retirement, requires a real crossing and leaves the lap untouched',()=>{
  const {c,tick,room}=setup()
  c.d.out='Chassis failure'
  c.retired=4
  tick({action:'invade',actionSeq:1})
  const w=c.walk,a=w.invasion
  assert.ok(a&&a.t*w.t<0&&a.guard)
  const before=room.snapshot().cars.at(-1).walk.invasion
  assert.equal(before.time,Math.round(a.time*1000)/1000)
  for(let i=0;i<350&&w.invasion;i++)tick({...(i<52?{walkY:1}:toward(w,a)),action:'invade',actionSeq:1})
  assert.ok(!w.invasion&&w.invadeWait>0&&TrackCrew.distance(w,a)<2)
  assert.equal(c.crew.points,6)
  assert.equal(c.completed,0)
  assert.equal(c.s,290)
  assert.equal(c.d.out,'Chassis failure')
  assert.notEqual(a.guard.s,before.guard.s)
  tick({action:'invade',actionSeq:2})
  assert.ok(!w.invasion)
})
test('an idle invader is caught, and a runner can quit without points',()=>{
  for(const quit of [true,false]){
    const {c,cars,tick}=setup('chaos',false)
    assert.equal(Foot.startOnFoot(c,cars),'exit')
    tick({action:'invade',actionSeq:1})
    assert.ok(c.walk.invasion)
    if(quit)tick({action:'invade',actionSeq:2})
    for(let i=0;i<360&&c.walk.invasion;i++)tick()
    assert.ok(!c.walk.invasion)
    assert.match(c.walk.notice,quit?/called off/:/Caught/)
    assert.equal(c.crew.points,0)
    assert.equal(c.completed,0)
  }
})
test('casual classes can launch and steer, flare once, then land on the pad',()=>{
  for(const series of ['formula','stock','bike','pod','chariot','chaos']){
    const {c,cars,tick,room}=setup(series)
    assert.equal(Foot.startOnFoot(c,cars),'exit')
    const w=c.walk
    if(series!=='chaos'){
      tick({action:'invade',actionSeq:1})
      assert.ok(!w.invasion)
    }
    tick({action:'chute',actionSeq:2})
    assert.ok(w.chute&&w.jump)
    const a=w.chute
    let high=0
    for(let i=0;i<560&&w.chute;i++){
      const input=toward(w,a.goal)
      if(a.open&&w.z<.94)Object.assign(input,{action:'chute',actionSeq:3})
      tick(input)
      if(w.z>high)high=w.z
      if(i===160)assert.equal(room.snapshot().cars.at(-1).walk.chute.open,1)
    }
    assert.ok(high>8&&a.flared&&a.flare>0&&!w.chute&&!w.jump&&!w.hit,series)
    assert.equal(c.crew.points,8,series)
    assert.equal(c.completed,0)
    assert.equal(w.z,0)
    assert.ok(!Stunts.canChute(c))
  }
})
test('empty Comets never reseat a pilot who deployed before or after ejecting',()=>{
  for(const eject of [false,true]){
    const {c,cars,tick}=setup('formula')
    Foot.startOnFoot(c,cars)
    Kart.board(c,cars,true)
    assert.ok(c.walk.kart&&!Stunts.canChute(c))
    Object.assign(c.kart,{z:5,vz:1,v:5})
    if(eject)tick({action:'eject',actionSeq:1})
    assert.ok(Stunts.canChute(c))
    tick({action:'chute',actionSeq:2})
    assert.ok(c.walk.chute&&!c.walk.kart&&!c.kart.occupied&&!c.kart.pilot)
    for(let i=0;i<510;i++)tick({walkX:-1})
    assert.ok(!c.walk.chute&&!c.walk.kart&&!c.walk.hit&&!c.kart?.occupied)
    assert.equal(c.completed,0)
  }
})
test('traffic can pass under a canopy but can knock down the pilot on final approach',()=>{
  const {c,cars}=setup()
  const other=cars[0]
  Foot.startOnFoot(c,cars)
  const w=c.walk
  Foot.step(c,dt,{action:'chute',actionSeq:1},cars)
  for(let i=0;i<140;i++)Foot.step(c,dt,{},cars)
  assert.ok(w.z>6)
  Object.assign(other,{finished:false,v:20,s:w.s,t:w.t})
  Foot.step(c,dt,{},cars)
  assert.ok(!w.hit&&w.chute)
  for(let i=0;i<360&&w.chute;i++)Foot.step(c,dt,{},cars)
  assert.ok(w.hit&&!w.jump)
  assert.equal(c.crew.points,0)
})
test('no stunts in competitive rules, disabled casual activities, timed runs or while carrying a kit',()=>{
  const {c,cars}=setup()
  Foot.startOnFoot(c,cars)
  c.walk.kit=true
  assert.ok(!Stunts.canChute(c)&&!Stunts.canInvade(c))
  for(const settings of [{rules:'competitive'},{activities:false},{mode:'hotlap'}]){
    const {c,tick}=setup('formula',!settings.mode,true,settings)
    tick({action:'exit',actionSeq:1})
    tick({action:'chute',actionSeq:2})
    tick({action:'invade',actionSeq:3})
    assert.ok(!c.walk&&!Stunts.canChute(c)&&!Stunts.canInvade(c))
  }
})
test('retired volunteers use the same stunt inputs, one at a time in a full field',()=>{
  for(const [s,name] of [[409,'invade'],[416,'chute']]){
    const {cars,tick}=setup('chaos',true,false)
    const [bot,other]=cars
    for(const b of cars)b.finished=false
    // Both incident hashes would trigger an attempt. The second bot
    // gets out later and yields to the stunt already in progress.
    for(const b of [bot,other]){
      Object.assign(b,{s:b===bot?s:450,t:0,v:0,u:0,retired:b===bot?3:1.6})
      b.d.out='Chassis failure'
    }
    const seen=[]
    for(let i=0;i<540;i++){
      tick()
      const action=bot.outing?.drive.action
      if(action)seen.push(action)
      assert.ok(cars.filter(c=>c.walk?.chute||c.walk?.invasion).length<=1)
    }
    assert.equal(seen.filter(a=>a===name).length,name==='chute'?2:1,seen.join(','))
    assert.ok(other.outing.stunt&&!other.walk.invasion&&!other.walk.chute)
    assert.ok(bot.crew.points>=4)
    assert.equal(bot.completed,0)
  }
})
