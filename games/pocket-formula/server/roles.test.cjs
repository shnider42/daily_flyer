'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {setup,gameClient}=require('./room-fixture.cjs')
const {simulationSource}=require('./server.cjs')

// The fixture starts just after a crash. All subsequent actions pass through
// the normal WebSocket, acknowledgement, shared simulation and compact rows.
async function room(t,series,flags={}){
  const factory=new Function('module','CircusRace',simulationSource()+`
    return options=>{
      const race=onlineRace(options)
      count=-1;clock=14
      const c=cars.at(-1)
      c.d.out='Chassis failure'
      Object.assign(c,{s:600,t:2,u:0,v:0,retired:3})
      if(!raceActivities){
        Foot.startOnFoot(c,cars)
        Foot.knock(c,cars,{s:c.walk.s-1,t:c.walk.t})
      }
      return race
    }
  `)(undefined,require('../public/chariot/race.js'))
  const {connect,advance}=await setup(t,factory)
  const peers=[]
  const read=type=>Promise.all(peers.map(p=>p.receive(type)))
  for(let i=0;i<3;i++){
    const p=gameClient(await connect(),{series,track:'spa',noAI:true,gridSize:6,laps:3,level:'medium',
      drivers:[series==='chaos'?0:null],compounds:['medium'],event:'standard',...flags})
    p.open(peers[0]?.$('invite').textContent)
    peers.push(p)
    await read('room')
  }
  const [host]=peers
  host.$('launch').onclick()
  await read('state')
  const send=async(action,payload)=>{
    host.app.Online.action(action)
    await Promise.all(peers.map(p=>p.input(p===host?payload:undefined)))
    advance(120)
    await read('state')
    for(const p of peers){
      assert.deepEqual(p.app.cars.at(-1).role,host.app.me.role)
      assert.equal(p.app.cars.at(-1).d.out,'Chassis failure')
      assert.ok(p.app.cars.slice(0,-1).every(b=>!b.role))
    }
  }
  return {peers,send}
}

for(const series of ['formula','chaos'])test(series+' players-only room follows jobs, rejects invented radio text and keeps drivers separate',{timeout:12000},async t=>{
  const {peers:[host,guest],send}=await room(t,series)
  const c=host.app.me
  await send('commentator')
  const before=c.role.target
  await send('roleNext')
  assert.notEqual(c.role.target,before)
  await send('roleUse',{target:c.id,call:{text:'forged'},role:{kind:'marshal'}})
  assert.ok(c.role.call.text&&!c.role.call.text.includes('forged'))
  assert.equal(c.role.call.to,null)
  assert.equal(c.role.kind,'commentator')
  await send('marshal')
  await send('roleUse')
  assert.ok(guest.app.cars.at(-1).walk.flag>0)
  await send('pitCrew')
  assert.equal(c.walk,null)
  assert.notEqual(c.role.target,c.id)
  await send('offDuty')
  assert.equal(c.role,null)
})

for(const flags of [{rules:'competitive'},{activities:false}])test('spectator-only room '+JSON.stringify(flags)+' allows cameras and blocks radio',{timeout:12000},async t=>{
  const {peers:[host],send}=await room(t,'formula',flags)
  await send('commentator')
  const c=host.app.me,first=c.role.target
  await send('roleNext')
  assert.notEqual(c.role.target,first)
  await send('roleUse')
  assert.ok(!c.role.call&&c.walk.hit&&!c.role.prepared)
  await send('offDuty')
  assert.equal(c.role,null)
})
