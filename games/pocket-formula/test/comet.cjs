'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','midway','kart','race']
  .map(n=>readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')
const sim=new Function('module',source+`
  return {reset,simulate,Foot,Midway,collide,vehicles,onlineRace,
    get cars(){return cars},get me(){return me},get L(){return L}}
`)()
const dt=1/90
function command(c,action){
  sim.Foot.step(c,dt,{action,actionSeq:c.actionSeq+1},sim.cars)
}
function start(series='formula'){
  sim.reset('medium',()=>.91,{track:'indy',series,gridSize:6,footStart:true})
  for(const b of sim.cars)if(!b.human)b.finished=true
  command(sim.me,'comet')
  return sim.me.kart
}
function drive(frames,boost=false,throttle=0,turn=0){
  for(let i=0;i<frames;i++)sim.simulate(dt,turn,throttle,null,{boost})
}

for(const series of ['formula','stock']){
  test(series+' gives all four drivers space for a Comet with or without AI',()=>{
    for(const track of ['spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma']){
      for(const noAI of [true,false]){
        sim.reset('medium',()=>.91,{track,series,online:true,players:4,noAI,drivers:Array(4).fill(null),gridSize:6,footStart:true})
        const drivers=sim.cars.filter(c=>c.human).reverse()
        for(const c of drivers)command(c,'comet')
        sim.collide()
        const field=sim.vehicles()
        assert.equal(field.length,sim.cars.length+4,track)
        for(const {kart:k,walk:w} of drivers){
          assert.ok(w.kart&&k.occupied&&k.comet&&!k.impact,track)
          assert.equal(field[k.id],k)
        }
      }
    }
  })
  test(series+' Comet outruns the kart but cannot score a lap or a kart record',()=>{
    const k=start(series),parked=sim.me.s
    Object.assign(k,{s:sim.L-3,t:0,start:sim.L-3,v:57.5})
    drive(350,false,1)
    assert.ok(k.v>36&&k.v<=58&&k.s>sim.L+200)
    assert.equal(sim.me.s,parked)
    assert.ok(!sim.me.completed&&!sim.me.finished&&!sim.me.crew.kartBest&&!k.result)
  })
}

test('jump, steer and sustain lift until boost runs out, then land and recharge without relaunching',()=>{
  const k=start()
  command(sim.me,'jump')
  drive(60)
  assert.ok(k.z>2&&k.z<3&&!k.boosting)
  drive(80)
  assert.equal(k.z,0)
  drive(30,true,1)
  drive(10,true,1,.45)
  assert.ok(k.boosting&&k.z>2.8&&k.pitch>0&&k.bank>0&&k.yaw>0)
  drive(115,true)
  assert.ok(!k.boosting&&k.boost===0&&k.vz<0&&k.z>5&&k.z<=5.5)
  drive(110,true)
  assert.ok(!k.z&&!k.vz&&k.boost>0&&k.boost<.15)
  drive(350,true)
  assert.ok(!k.z&&k.boost===1)
})

test('an exit waits for touchdown and a chassis swap preserves damage, wear, boost and serve cooldown',()=>{
  const k=start(),c=sim.me
  drive(35,true)
  command(c,'fun')
  command(c,'enter')
  assert.ok(k.occupied&&k.stopping&&k.z>0)
  drive(165,true)
  assert.ok(!k.z&&!k.occupied&&!c.walk.kart&&k.boost<1&&k.serveWait>0)
  k.d.body=.12;k.wear[0]=.04
  for(const action of ['kart','enter','comet'])command(c,action)
  assert.ok(c.kart.comet&&c.kart.occupied)
  assert.equal(sim.vehicles().length,sim.cars.length+1)
  assert.equal(c.kart.d.body,.12)
  assert.equal(c.kart.wear[0],.04)
  assert.equal(c.kart.boost,k.boost)
  assert.equal(c.kart.serveWait,k.serveWait)
})

test('a Comet clears another car in the air and collides on landing',()=>{
  const k=start(),car=sim.cars[0]
  Object.assign(k,{s:153,t:0,v:20,z:3})
  Object.assign(car,{s:156,t:0,v:0,finished:false})
  sim.collide()
  assert.ok(k.v===20&&!k.impact&&!car.impact)
  k.z=0
  sim.collide()
  assert.ok(k.v<20&&k.impact&&car.impact)
})

test('a serve from rest can be caught by accelerating on the ground or holding boost alone',()=>{
  for(const boost of [false,true]){
    const k=start()
    command(sim.me,'fun')
    drive(boost?85:145,boost,boost?0:1)
    assert.ok(k.hits===1&&k.aerials===Number(boost))
  }
})

test('a multiplayer serve leads the pilot into an aerial, blocks repeat serves and snapshots the hit',()=>{
  const room=sim.onlineRace({track:'indy',level:'medium',series:'formula',players:2,noAI:true,footStart:true})
  const idle={turn:0,throttle:0}
  function send(action,actionSeq,boost=false){
    room.step(dt,[{turn:0,throttle:boost?1:0,boost,action,actionSeq,z:100,hits:99},idle])
  }
  send('comet',1)
  send('fun',2)
  const before=room.snapshot().cars.at(-1),ball=sim.me.midway.ball
  for(let i=0;i<80;i++)send('fun',2,true)
  send('fun',3,true)
  const pilot=room.snapshot().cars.at(-1),k=pilot.kart
  assert.equal(sim.me.midway.ball,ball)
  assert.ok(k.comet&&k.z>3&&k.z<5.5&&k.boosting&&k.boost>0&&k.boost<1&&k.serveWait>0)
  assert.ok(k.hits===1&&k.aerials===1&&pilot.crew.points===3)
  assert.ok(pilot.midway.ball.hits===1&&ball.v>k.v&&ball.rise>0)
  assert.ok(!before.kart.hits&&!before.kart.z&&!before.midway.ball.hits)
})

test('only a height-matched strike scores, and points go to the hitter of another driver’s ball',()=>{
  sim.reset('medium',()=>.91,{track:'indy',online:true,players:2,noAI:true,footStart:true})
  const [owner,pilot]=sim.cars
  command(owner,'comet')
  command(owner,'fun')
  command(pilot,'comet')
  const b=owner.midway.ball,k=pilot.kart
  Object.assign(k,{s:150,t:0,v:23,z:3,vz:2})
  function place(z){
    Object.assign(b,{s:k.s,t:k.t,v:0,u:0,rise:0,lock:0,z})
    sim.Midway.step(sim.cars,dt)
  }
  place(1)
  place(5)
  assert.equal(k.hits,0)
  place(3.8)
  assert.ok(b.last===pilot.id&&k.hits===1&&k.aerials===1)
  k.z=k.vz=0
  place(1)
  assert.ok(k.hits===2&&k.aerials===1&&pilot.crew.points===4&&!owner.crew.points)
})

test('a touch pilot has time to reach Boost after serving from a stop',()=>{
  for(const wait of [0,9,18,27,36]){
    const k=start()
    command(sim.me,'fun')
    drive(wait)
    drive(82,true,1)
    assert.equal(k.aerials,1,'delay '+wait+' ticks')
  }
})
