'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=n=>readFileSync(require.resolve('../public/'+n),'utf8')
const block=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(block.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module','Math',source+`
  return {Combat,Police,ChaosTactics,Foot,Recovery,Fleet,Stunts,Roles,Football,onlineRace,simulate,drive,
    get cars(){return cars},get L(){return L},green(t){clock=t;count=-1},
    tick(local){clock+=1/90;Combat.step(cars,1/90,null,local);Police.step(cars,1/90,null,local)}}
`)(undefined,Object.assign(Object.create(Math),{random:()=>.57}))
const {Combat,Police,ChaosTactics}=sim
function stage(series='chaos'){
  const room=sim.onlineRace({level:'basic',track:'indy',series,players:2,gridSize:12,laps:3,drivers:[0,1]})
  sim.green(40)
  const cars=sim.cars
  const c=cars[0],b=cars.at(-1),other=cars[1]
  for(const v of cars)Object.assign(v,{s:720+v.id*40,t:-4,v:0,u:0,yaw:0})
  Object.assign(c,{s:250,v:30,t:0})
  Object.assign(b,{s:275,v:30,t:0})
  if(c.tactics)Object.assign(c.tactics,{ready:0,next:0,reserved:false,gun:'machine',seed:1})
  const tick=(n,local={})=>{for(let i=0;i<n;i++)sim.tick(local)}
  return {room,c,b,cars,other,tick}
}

test('each Chaos tool has AI behavior, and every profile belongs to a driver',()=>{
  const {cars}=stage()
  ChaosTactics.reset(cars,6.15)
  assert.deepEqual([...ChaosTactics.guns,...ChaosTactics.drops].sort(),Combat.tools.slice().sort(),
    'New tools need an AI decision and a mode-isolation test')
  const bots=cars.filter(b=>!b.human)
  assert.ok(bots.every(b=>b.tactics&&b.combat&&b.law))
  assert.equal(bots.filter(b=>b.tactics.reserved).length,2)
  assert.ok(new Set(bots.map(b=>b.tactics.ready)).size>5)
  assert.ok(cars.filter(b=>b.human).every(b=>!b.tactics))
})
test('solo fire and police controls cannot commandeer the AI or skip the start grace period',()=>{
  const {cars,b}=stage()
  sim.green(0)
  for(const c of cars)if(!c.human)c.tactics.ready=6
  for(let i=0;i<175;i++)sim.simulate(1/90,0,1,null,{fire:true,weapon:'machine',police:true})
  assert.ok(b.combat.serial>5&&b.law.units.length)
  for(const c of cars)if(!c.human)assert.ok(!c.combat.serial&&!c.combat.traps.length&&!c.law.wait)
})
test('a firing opportunity must survive a reaction delay, a lane change can make the shot miss',()=>{
  const {c,b,tick}=stage()
  tick(1)
  assert.equal(c.tactics.aim.id,b.id)
  assert.equal(c.combat.serial,0)
  b.t=4.1
  tick(38)
  assert.ok(c.combat.shot&&!c.combat.shot.hit&&!b.d.body)
})
test('an exposed runner vetoes a shot and a stopped driver is never targeted',()=>{
  const {c,b,cars,other,tick}=stage()
  tick(1)
  other.s=255
  assert.ok(sim.Foot.startOnFoot(other,cars))
  Object.assign(other.walk,{s:262,t:0,shield:0})
  tick(90)
  assert.equal(c.combat.serial,0)
  other.walk=null;other.s=620
  b.v=0
  tick(250)
  assert.equal(c.combat.serial,0)
})
test('a short burst uses the normal damage and snapshot path, and other bots give its target a break',()=>{
  const {c,b,other,room,tick}=stage()
  tick(44)
  assert.ok(b.d.body>0)
  assert.equal(room.snapshot().cars[c.id].combat.shot.type,'machine')
  tick(60)
  assert.ok(c.combat.serial>=2&&c.combat.serial<=4)
  Object.assign(other,{s:c.s,t:0,v:28})
  Object.assign(other.tactics,{reserved:false,seed:1})
  c.s=900
  tick(240)
  assert.equal(other.combat.serial,0)
  assert.equal(c.combat.traps.length,0)
})
test('a race-focused driver ignores clear shots but can call for help after an attack',()=>{
  const {c,b,tick}=stage()
  c.tactics.reserved=true
  tick(360)
  assert.equal(c.combat.serial,0)
  c.temper={provoked:true,target:b.id,age:0}
  Object.assign(c.tactics,{next:0,seed:1})
  tick(1)
  assert.ok(c.law.wait>0&&c.law.units.length===1)
  assert.equal(b.law.stars,0)
})
test('AI dispatches share a cap, leaving player pursuit capacity intact',()=>{
  const {cars,b,tick}=stage()
  for(const c of cars)if(!c.human)Police.provoke(c,2)
  tick(95)
  assert.equal(Police.vehicles(cars).length,3)
  assert.ok(Police.call(b,cars))
  assert.equal(Police.vehicles(cars).length,4)
})
test('a pursuer across the lap seam can draw each kind of trap, with no stacking at the same site',()=>{
  const kinds=new Set()
  for(let i=1;i<=30;i++){
    const {c,b,other,tick}=stage()
    b.s=sim.L+191
    const favorite=ChaosTactics.drops[i%3]
    Object.assign(c.tactics,{favorite,defensive:true,seed:i})
    tick(140)
    const h=c.combat.traps[0]
    if(!h)continue
    kinds.add(h.type)
    assert.ok(h.s<c.s&&h.age>0)
    Object.assign(other,{s:262,t:0,v:32})
    Object.assign(other.tactics,{reserved:false,seed:3,defensive:true})
    tick(240)
    assert.equal(other.combat.traps.length,0)
    if(kinds.size===3)break
  }
  assert.deepEqual(kinds,new Set(ChaosTactics.drops))
})
test('formula and stock AI have no access to the Chaos loadout or police',()=>{
  for(const series of ['formula','stock']){
    const {cars,room}=stage(series)
    for(let i=0;i<12;i++)sim.simulate(1/90,0,0,null,{police:true,weapon:'mine',fire:true})
    for(const c of [...cars,...room.snapshot().cars])assert.ok(!c.combat&&!c.law&&!c.tactics&&!c.outing)
  }
})
test('side activities never take a moving driver off the grid, and pursuit stays in Chaos',()=>{
  const {Stunts,Roles,Fleet,Foot}=sim
  const decisions=['football','snap','receiver','invade','chute','marshal','pitCrew','roleUse','towTruck','safetyCar',
    'ambulance','fireEngine','cruiser','helicopter','bicycle','fleetUse']
  const spectator=['five','commentator','rolePrev','roleNext','offDuty']
  assert.deepEqual([...sim.Football.actions,...Stunts.actions,...Fleet.actions,...Roles.actions].sort(),
    [...decisions,...spectator].sort(),'Classify new actions and exercise the AI decision or spectator exception')
  for(const series of ['formula','stock','chaos']){
    const {room,b,cars}=stage(series)
    const send=action=>room.step(1/90,[{turn:0,throttle:0,action,actionSeq:(b.actionSeq||0)+1}])
    for(const action of [...decisions,...spectator]){
      send(action)
      assert.ok(!b.walk&&!b.kart&&!b.role&&b.v>0,series+' '+action)
    }
    Object.assign(b,{v:0,u:0,engineOff:true})
    assert.equal(Foot.startOnFoot(b,cars),'exit')
    assert.equal(Stunts.canInvade(b),series==='chaos')
    assert.ok(Stunts.canChute(b))
    send('cruiser')
    assert.equal(b.kart?.fleet,series==='chaos'?'cruiser':undefined)
    if(series!=='chaos'){
      send('invade')
      send('football');send('five');send('snap');send('receiver')
      assert.ok(!b.walk.invasion&&!sim.Football.state(cars))
    }
  }
})

test('a bold AI tugs the handbrake on a clear loose turn, then releases for traffic and cools down',()=>{
  function setup(attack){
    sim.onlineRace({level:'basic',track:'forest',series:'chaos',players:2,gridSize:22,laps:3,drivers:[0,1]})
    sim.green(20)
    for(const v of sim.cars)Object.assign(v,{s:2000+20*v.id,t:3,v:20})
    const c=sim.cars.find(c=>c.kind==='rally')
    Object.assign(c,{s:1379,v:23,t:-3,style:{...c.style,attack,brake:.7}})
    return c
  }
  const tick=c=>sim.drive(c,1/90,0,0)
  const careful=setup(.25)
  tick(careful)
  assert.ok(!careful.handbrake)
  const c=setup(1)
  tick(c)
  assert.ok(c.handbrake&&c.slipAngle<0&&c.brakeUntil<20.3)
  const other=sim.cars.at(-1)
  assert.ok(!other.handbrake&&sim.cars.filter(v=>v.handbrake).length===1)
  Object.assign(other,{s:c.s+11,v:20,t:-3})
  tick(c)
  assert.ok(!c.handbrake)
  other.s=3000
  sim.green(21)
  tick(c)
  assert.ok(!c.handbrake)
  const blocked=setup(1)
  Object.assign(sim.cars.at(-1),{s:blocked.s-8,t:1})
  tick(blocked)
  assert.ok(!blocked.handbrake)
})
