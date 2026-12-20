'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=n=>readFileSync(require.resolve('../public/'+n),'utf8')
const shared=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(shared.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module',source+`
  return {onlineRace,ChaosAI,Foot,Kart,Football,get cars(){return cars},
    green(){count=-1;clock=10;startDuration=6}}
`)()
const dt=1/90,idle={turn:0,throttle:0}

function scene(series='chaos',noAI=false){
  const room=sim.onlineRace({track:'indy',series,level:'medium',gridSize:22,players:2,drivers:[0,1],noAI})
  sim.green()
  const cars=sim.cars,c=cars[0],player=cars.at(-1)
  for(const b of cars)Object.assign(b,{s:1050+44*b.id,t:0,v:0,u:0})
  if(!noAI){
    Object.assign(c,{s:403,retired:3})
    c.d.out='Chassis failure'
  }
  const step=(input=idle)=>room.step(dt,[input,idle])
  return {room,cars,c,player,step}
}

test('a retired Comet pilot uses one ground boost without operating the other seats',()=>{
  const {cars,c,player,step,room}=scene()
  assert.equal(cars.length,22)
  sim.Foot.startOnFoot(player,cars)
  sim.Kart.board(player,cars,true)
  let runs=0,held=false,flame=false
  for(let i=0;i<300;i++){
    step()
    const jet=!!c.outing?.drive.jet
    if(jet&&!held)runs++
    if(held&&!flame){
      const k=room.snapshot().cars[c.id].kart
      assert.ok(k.boosting&&k.boost<1&&k.grounded&&!k.z)
      flame=true
    }
    held=jet
  }
  assert.equal(runs,1)
  assert.ok(flame&&!held&&c.kart.v>20)
  assert.ok(!player.kart.boosting&&!player.kart.v&&player.kart.boost===1)
})

test('caution, charge, corners and nearby traffic all veto a Comet boost',()=>{
  const {c,cars,player}=scene()
  sim.Foot.startOnFoot(c,cars)
  sim.Kart.board(c,cars,true)
  const k=c.kart
  // Enough pavement for a straight boost, too little for a full flip.
  Object.assign(k,{s:429,t:4.6,v:17})
  c.outing={age:2,drive:{},served:true}
  const choose=()=>{
    sim.ChaosAI.step(cars,dt)
    return c.outing.drive
  }
  c.style={...c.style,care:1}
  assert.ok(!choose().jet)
  c.style.care=.25
  k.boost=.42
  assert.ok(!choose().jet)
  k.boost=1
  k.s=500
  assert.ok(!choose().jet)
  k.s=429
  player.s=k.s+39
  assert.ok(!choose().jet)
  player.s=720
  assert.ok(choose().jet)
  sim.Foot.startOnFoot(player,cars)
  sim.Football.act(player,'five',cars)
  const runner=sim.Football.patients(cars)[0]
  Object.assign(runner.walk,{s:k.s+13,t:k.t})
  const brake=choose()
  assert.ok(!brake.jet&&!brake.boost&&brake.throttle<0&&brake.action!=='flip')
  runner.walk.s=710
  assert.ok(!choose().jet,'an interrupted boost is not repeated')
})

for(const series of ['chaos','formula','stock'])test(series+' keeps player-only Comet thrust independent',()=>{
  const {cars,c,player,step}=scene(series,true)
  assert.equal(cars.length,2)
  for(const b of cars){
    sim.Foot.startOnFoot(b,cars)
    sim.Kart.board(b,cars,true)
  }
  for(let i=0;i<15;i++)step({...idle,jet:true})
  assert.ok(player.kart.boosting&&player.kart.v>0&&!player.kart.z)
  assert.ok(!c.kart.boosting&&!c.kart.v&&c.kart.boost===1)
  assert.ok(cars.every(b=>b.human&&!b.outing))
})
