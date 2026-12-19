'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=n=>readFileSync(require.resolve('../public/'+n),'utf8')
const shared=read('index.html').split('<!-- Shared race simulation -->')[1].split('<!-- End shared race simulation -->')[0]
const source=Array.from(shared.matchAll(/src="([^"?]+)\?v=/g),m=>read(m[1])).join('\n;\n')
const sim=new Function('module','Math',source+`
  return {reset,onlineRace,simulate,Foot,Fleet,traffic,at,get cars(){return cars},
    green(){count=-1;clock=10;startDuration=6}}
`)(undefined,Object.assign(Object.create(Math),{random:()=>.5}))
const dt=1/90,idle={turn:0,throttle:0}
function scene(online=true){
  const opts={track:'indy',series:'chaos',level:'medium',gridSize:12,players:online?2:1,drivers:online?[0,1]:[0]}
  const room=online?sim.onlineRace(opts):sim.reset(opts.level,()=>.5,opts)
  sim.green()
  const cars=sim.cars,a=cars[0],b=cars.at(-1)
  for(const c of cars)if(c!==a&&c!==b)c.finished=true
  Object.assign(b,{s:870,t:1})
  return {a,b,cars,room,tick:()=>online?room.step(dt,[idle,idle]):sim.simulate(dt,0,0)}
}
// The incident hash for car zero at 518 m puts it in the helicopter
// volunteer range. Let the real outing logic choose the role.
function retire(a){
  Object.assign(a,{s:518,t:0,v:0,u:0,retired:4})
  a.d.out='Chassis failure'
}
for(const online of [false,true])test((online?'room':'solo')+' volunteer lifts once, flies, lands away from traffic and leaves the cockpit',()=>{
  const {a,b,tick,room}=scene(online)
  retire(a)
  const actions=[]
  let cruising=false
  for(let i=0;i<1800&&!a.walk?.safe;i++){
    tick()
    const input=a.outing?.drive
    if(input?.action)actions.push(input.action)
    if(!cruising&&a.kart?.z>6&&a.kart.v>10){
      cruising=true
      if(online)assert.ok(room.snapshot().cars[a.id].kart.z>5.9)
    }
  }
  assert.ok(cruising)
  assert.deepEqual(actions.filter(n=>['helicopter','fleetUse','kart'].includes(n)),['helicopter','fleetUse','kart'])
  assert.equal(a.kart.fleet,'helicopter')
  assert.ok(!a.kart.occupied&&!a.kart.z&&a.kart.s>640&&Math.abs(a.kart.t)>5)
  assert.ok(a.walk.safe&&!b.kart&&!b.walk)
  assert.equal(a.completed,0)
  assert.equal(a.s,518)
})
test('a late arrival on the shoulder sends the pilot to a new landing site',()=>{
  const {a,b,tick}=scene()
  retire(a)
  let occupied=false,blocked=false
  for(let i=0;i<1800&&!a.walk?.safe;i++){
    tick()
    const k=a.kart
    if(k?.landing&&!occupied){
      Object.assign(b,{s:k.s,t:k.t})
      occupied=true
    }
    if(k?.blocked)blocked=true
  }
  assert.ok(occupied&&blocked&&a.walk.safe)
  assert.ok(!a.kart.occupied&&a.kart.s>b.s+15&&!b.d.body)
})
test('a player already flying or an unsafe launch lane prevents an extra flight',()=>{
  for(const flying of [false,true]){
    const {a,b,cars,tick}=scene()
    retire(a)
    if(flying){
      sim.Foot.startOnFoot(b,cars)
      sim.Fleet.act(b,'helicopter',cars)
      sim.Fleet.act(b,'fleetUse',cars)
    }else Object.assign(b,{s:485,t:3,v:35})
    for(let i=0;i<48;i++)tick()
    assert.ok(a.outing?.dispatch&&!a.kart)
    if(flying)assert.ok(b.kart.z>0)
  }
})
test('traffic reacts to low skids and the final approach, leaving a high overflight alone',()=>{
  function response(z,landing=false){
    const {a,b,cars}=scene()
    Object.assign(a,{s:100,t:3.25,lane:1,v:32})
    if(z!=null){
      sim.Foot.startOnFoot(b,cars)
      sim.Fleet.act(b,'helicopter',cars)
      Object.assign(b.kart,{s:125,t:a.t,z,landing})
    }
    return sim.traffic(a,sim.at(a.s),1,{gravity:0,load:1})
  }
  const open=response()
  assert.ok(open.throttle>0)
  assert.deepEqual(response(8),open)
  assert.deepEqual(response(8,true),open)
  for(const controls of [response(1),response(3,true)])
    assert.ok(controls.throttle<0&&Math.abs(controls.turn)>.5)
})
