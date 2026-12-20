'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=n=>readFileSync(require.resolve('../public/'+n),'utf8')
const index=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(index.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const create=new Function('module',source+`
  return {reset,simulate,Football,Foot,Recovery,TrackCrew,onlineRace,
    get cars(){return cars},get L(){return L},get clock(){return clock}}`)
const dt=1/90,idle={turn:0,throttle:0}
function setup(options={}){
  const sim=create()
  const {Football:F,Foot,Recovery}=sim
  const opts={series:'chaos',level:'medium',track:'indy',noAI:true,footStart:true,players:2,drivers:options.solo?[0]:[0,1],gridSize:6,...options}
  const room=options.solo?sim.reset(opts.level,()=>.5,opts):sim.onlineRace(opts)
  const cars=sim.cars,c=cars.at(-1),other=cars.at(-2)
  const game=()=>F.state(cars)
  const tick=(n=1,command=idle)=>{
    for(let i=0;i<n;i++){
      if(room)room.step(dt,[command,idle])
      else sim.simulate(dt,0,0,null,command)
    }
  }
  const act=action=>tick(1,{...idle,action,actionSeq:(c.actionSeq||0)+1})
  const until=fn=>{for(let i=0;i<1100;i++){if(fn())return;tick()}assert.fail('play stalled')}
  if(!options.solo&&c.walk)Object.assign(c.walk,{s:1300,t:0,yaw:0})
  return {sim,cars,c,other,tick,until,act,F,Foot,Recovery,room,game}
}

test('solo catch uses a real receiver and a separate return flight without changing the race',()=>{
  const {cars,c,game,tick,until,act,sim}=setup({solo:true,gridSize:22})
  const start=c.s,front=cars[0].s
  act('football')
  const ball=game().ball
  assert.equal(game().bots.length,1)
  assert.equal(ball.flight.to,game().bots[0].id)
  tick(24)
  assert.ok(ball.z>2&&ball.owner==null)
  until(()=>game().ball.owner===game().bots[0].id)
  until(()=>game().ball.flight?.to===c.id)
  until(()=>game().ball.owner===c.id)
  assert.ok(sim.clock>1&&cars[0].s>front)
  assert.equal(c.s,start)
  assert.equal(cars.length,22)
  assert.equal(c.completed,0)
  act('five')
  assert.equal(game().bots.length,9)
  const ids=game().match.players
  assert.ok(new Set(ids).size===10&&ids.includes(c.id))
  assert.ok(cars.every(v=>v===c||!ids.includes(v.id)))
  tick(25,{...idle,action:'five',actionSeq:c.actionSeq})
  assert.deepEqual(game().match.players,ids)
  act('five')
  assert.ok(!game())
})
test('a passer can lead a friend across the lap seam without moving either parked vehicle',()=>{
  const {sim,c,other,game,act,until,room}=setup()
  Object.assign(c.walk,{s:sim.L-4,t:1})
  Object.assign(other.walk,{s:5,t:2})
  const positions=[c.s,other.s]
  act('football')
  assert.equal(game().ball.flight.to,other.id)
  assert.ok(game().ball.flight.s>sim.L)
  until(()=>game().ball.owner===other.id)
  assert.deepEqual([c.s,other.s],positions)
  assert.equal(room.snapshot().cars[0].football.ball.owner,other.id)
})
test('a free receiver can decline when helping someone and waits before returning the ball',()=>{
  const {c,cars,game,F,until,tick}=setup({solo:true,gridSize:6})
  const ai=cars[0]
  Object.assign(ai,{engineOff:true,s:c.s+17,v:0,t:1})
  ai.walk={...c.walk,s:c.walk.s+10,t:c.walk.t}
  ai.outing={patient:1}
  F.act(c,'football',cars)
  assert.notEqual(game().ball.flight.to,ai.id)
  assert.equal(F.returnPass(ai,cars),undefined)
  ai.walk=null;delete ai.outing
  until(()=>game().ball.owner!=null)
  const p=F.actor(cars,game().ball.owner)
  assert.equal(F.returnPass(p,cars)?.action,undefined)
  tick(40)
  assert.equal(game().ball.owner,p.id)
  until(()=>game().ball.flight?.from===p.id)
})
test('a touch spots the next down and a fourth stop changes sides without hurting the carrier',()=>{
  const {c,cars,act,tick,until,game,F}=setup()
  act('five')
  const m=game().match
  for(let n=1;n<=4;n++){
    assert.equal(m.phase,'set')
    assert.equal(m.qb,c.id)
    act('snap')
    assert.equal(m.phase,'live')
    const b=F.actor(cars,game().ball.owner)
    const defender=F.actor(cars,m.players[5])
    Object.assign(defender.walk,{s:b.walk.s,t:b.walk.t+.5})
    m.grace=0
    tick()
    assert.equal(m.phase,'break')
    assert.ok(!b.walk.hit&&!b.recovery)
    assert.equal(m.possession,n===4?1:0)
    assert.equal(m.down,n===4?1:n+1)
    until(()=>m.phase==='set')
  }
  assert.equal(m.possession,1)
  assert.ok(game().ball.owner!==c.id)
  assert.ok(m.cadence>=2)
  tick(150)
  assert.equal(m.phase,'set')
  until(()=>m.phase==='live')
  assert.ok(!m.passed)
  until(()=>m.passed)
  assert.ok(game().ball.flight||game().ball.owner!=null)
})
test('passes can be picked off or fall incomplete and only one pass is allowed on a play',()=>{
  for(const intercept of [false,true]){
    const {c,act,game,F,cars,tick,until}=setup()
    act('five')
    const m=game().match
    act('snap')
    for(const p of game().bots){
      p.brain.delay=10
      Object.assign(p.walk,{s:m.s-4,t:4})
    }
    const receiver=F.actor(cars,m.players[1]),defender=F.actor(cars,m.players[5])
    Object.assign(receiver.walk,{s:c.walk.s+14,t:0})
    act('football')
    assert.equal(game().ball.flight.to,receiver.id)
    receiver.walk.t=6
    if(intercept)Object.assign(defender.walk,{s:c.walk.s+13,t:0})
    until(()=>!game().ball?.flight)
    if(intercept){
      assert.equal(game().ball.owner,defender.id)
      assert.equal(m.possession,1)
      assert.equal(m.note,'Interception!')
      F.act(defender,'football',cars)
      tick()
      assert.equal(game().ball.owner,defender.id)
    }else{
      assert.equal(m.note,'Incomplete')
      assert.equal(m.down,2)
      assert.equal(m.possession,0)
    }
  }
})
test('the winning touchdown shows the final score and releases the field while racing continues',()=>{
  const {sim,c,act,game,tick}=setup()
  act('five')
  const m=game().match
  act('snap')
  m.score[0]=1
  c.walk.s=m.s+m.half+.1
  tick()
  assert.equal(m.phase,'final')
  assert.deepEqual(m.score,[2,0])
  const clock=sim.clock
  tick(550)
  assert.ok(!game()&&sim.clock>clock+4&&!c.finished&&!c.completed)
})
test('a moving car can cause a real fumble, and the carrier can request one stretcher',()=>{
  const {c,other,game,tick,act,cars,Recovery}=setup()
  act('five')
  act('snap')
  // A moving car on the same stretch reaches the quarterback.
  other.walk=null
  Object.assign(other,{s:c.walk.s-2,t:c.walk.t,v:44,u:0,yaw:0,engineOff:false})
  tick()
  assert.ok(c.walk.hit&&c.walk.trauma)
  assert.equal(game().ball.owner,null)
  assert.ok(game().match.note==='Fumble!')
  assert.ok(!c.recovery?.truck)
  const witness=game().bots[0]
  assert.ok(!Recovery.witness(witness,cars),'pickup players stay off the radio until down')
  act('medic')
  assert.ok(c.recovery.truck.stretcher)
  act('medic')
  assert.equal(Recovery.vehicles(cars).length,1)
})
test('an injured football player can be reported, with distance and duplicate-call checks',()=>{
  const {c,cars,game,act,Foot,Recovery}=setup()
  act('five')
  const bot=game().bots[1]
  Foot.knock(bot,cars,{s:bot.walk.s-2,t:bot.walk.t})
  c.walk.s+=35
  assert.equal(Recovery.witness(c,cars),undefined)
  c.walk.s-=35
  assert.equal(Recovery.witness(c,cars),bot)
  act('medic')
  assert.ok(bot.recovery.truck.stretcher)
  assert.ok(!Recovery.witness(c,cars))
})
test('a game stays local to its race, fills a vacancy on return to the car, and declines in other series',()=>{
  for(const series of ['stock','formula','bike','pod','chariot']){
    const {game,act}=setup({series})
    act('football');act('five')
    assert.ok(!game(),series)
  }
  const {game,c,cars,other,F,act,tick}=setup()
  act('five')
  Object.assign(other.walk,{s:c.walk.s,t:5})
  F.act(other,'five',cars)
  assert.equal(game().bots.length,8)
  other.walk=null
  tick()
  assert.equal(game().bots.length,9)
  assert.ok(!game().match.players.includes(other.id))
  c.walk=null
  tick()
  assert.ok(!game())
})

test('a departing quarterback leaves the ball in play for the remaining team',()=>{
  const {c,cars,other,F,game,act,tick}=setup()
  act('five')
  Object.assign(other.walk,{s:c.walk.s+7,t:2})
  F.act(other,'five',cars)
  act('snap')
  F.act(c,'five',cars)
  assert.ok(!game().match.players.includes(c.id))
  assert.equal(game().ball.owner,null)
  tick()
  assert.notEqual(game().ball.owner,c.id)
})

test('a human can wait indefinitely, then snap and throw as separate inputs to a locked receiver',()=>{
  const {c,cars,tick,act,game,F}=setup()
  act('five')
  const m=game().match
  tick(180)
  const spots=m.players.map(id=>F.actor(cars,id).walk.s)
  tick(1350,{...idle,walkY:1})
  assert.equal(m.phase,'set')
  assert.ok(m.players.every((id,i)=>Math.abs(spots[i]-F.actor(cars,id).walk.s)<.4))
  assert.equal(F.command(c,cars),'snap')
  const first=m.receiver
  act('receiver')
  const chosen=m.receiver
  assert.notEqual(chosen,first)
  act('football')
  F.act(F.actor(cars,first),'snap',cars)
  assert.equal(m.phase,'set')
  act('snap')
  tick(45)
  assert.equal(game().ball.owner,c.id)
  assert.equal(F.command(c,cars),'football')
  c.walk.yaw=-Math.PI/2
  assert.equal(F.target(cars,c).id,chosen)
  act('football')
  assert.equal(game().ball.flight.to,chosen)
  assert.equal(F.command(c,cars),undefined)
})
test('a fallen target cannot redirect a pass to a different receiver',()=>{
  const {c,cars,act,game,F,Foot}=setup()
  act('five')
  act('snap')
  const lost=F.target(cars,c)
  Foot.knock(lost,cars,{s:lost.walk.s-2,t:lost.walk.t})
  assert.equal(F.target(cars,c),null)
  act('football')
  assert.equal(game().ball.owner,c.id)
  assert.equal(game().match.passed,false)
  act('receiver')
  const to=F.target(cars,c)
  assert.notEqual(to.id,lost.id)
  act('football')
  assert.equal(game().ball.flight.to,to.id)
})
test('a pre-snap injury starts a fresh cadence for the substitute, without fumbling',()=>{
  const {c,cars,act,game,F,Foot,tick,until}=setup()
  act('five')
  tick(320)
  Foot.knock(c,cars,{s:c.walk.s-2,t:c.walk.t})
  tick()
  const m=game().match
  assert.equal(m.phase,'set')
  const qb=F.actor(cars,m.qb)
  assert.ok(qb.footballPlayer)
  F.act(qb,'snap',cars)
  tick(160)
  assert.equal(m.phase,'set')
  assert.equal(game().ball.owner,qb.id)
  until(()=>m.phase==='live')
  tick(75)
  assert.equal(game().ball.owner,qb.id)
})

test('a crossing teammate cannot take the selected receiver’s pass',()=>{
  const {c,cars,game,F,act,until}=setup()
  act('five')
  act('snap')
  const m=game().match
  for(const p of game().bots){
    p.brain.delay=10
    Object.assign(p.walk,{s:m.s-4,t:4})
  }
  const to=F.target(cars,c),crossing=F.actor(cars,m.players[2])
  Object.assign(to.walk,{s:c.walk.s+14,t:0})
  Object.assign(crossing.walk,{s:c.walk.s+12.5,t:0})
  act('football')
  until(()=>!game().ball?.flight)
  assert.equal(game().ball?.owner,to.id)
})

test('the AI waits on a covered route and signals an open receiver before throwing',()=>{
  const {c,cars,game,F,Foot,act,tick,until}=setup()
  act('five')
  Foot.knock(c,cars,{s:c.walk.s-2,t:c.walk.t})
  until(()=>game().match.phase==='live')
  const m=game().match,qb=F.actor(cars,m.qb)
  const offense=game().bots.filter(p=>F.team(m,p.id)===0&&p!==qb)
  const defense=game().bots.filter(p=>F.team(m,p.id)===1)
  for(const p of [...offense,...defense])p.brain.delay=10
  for(const [i,p] of offense.entries()){
    const spot={s:m.line+13,t:4*(i-1)}
    for(const runner of [p,defense[i]])Object.assign(runner.walk,spot)
  }
  for(const p of defense.slice(offense.length))p.walk.s=m.line+21
  tick(165)
  assert.equal(m.receiver,null)
  assert.equal(game().ball.owner,qb.id)
  defense[0].walk.s=m.line+21
  until(()=>m.receiver!=null)
  assert.equal(m.receiver,offense[0].id)
  tick(22)
  assert.equal(game().ball.owner,qb.id)
  until(()=>m.passed)
  assert.equal(game().ball.flight.to,offense[0].id)
})
