'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {simulationSource,createRaceServer}=require('./server.cjs')
const Ghosts=require('../public/ghosts.js')
const {verify,unpack}=require('./verify.cjs')
const sim=new Function('module','CircusRace',simulationSource()+
  '\n;return {reset,simulate,point,angle,steeringRate,get car(){return me},get timing(){return timed},get now(){return clock},get meters(){return L}}'
)(undefined,require('../public/chariot/race.js'))

// Real 90 Hz laps, including lights, approach, consecutive laps and splits.
// Follow the centerline through ordinary steering and pedal inputs.
function run(series='formula',mode='sprint',laps=1,transmission='auto',track='indy',handbrake=false){
  const log=Ghosts.recorder(),trace=Ghosts.trace()
  sim.reset('medium',()=>.5,{track,series,mode,pods:['dart'],tuners:['sti'],drivers:[2]})
  const c=sim.car,t=sim.timing
  let command,replay,shiftSeq=0,sideSlip=0
  for(let n=0;n<120000&&(!t.result||c.completed<laps);n++){
    if(n%4===0){
      const here=sim.point(c.s,c.t),ahead=sim.point(c.s+Math.max(6,c.v*.38))
      const dx=ahead.x-here.x,dy=ahead.y-here.y
      const a=sim.angle(Math.atan2(dy,dx)-here.a-c.yaw)
      const rate=2*Math.sin(a)*c.v/Math.hypot(dx,dy)
      const desired=Math.min(1,Math.abs(rate)/Math.max(.15,sim.steeringRate(c.v)))
      const turn=Math.sign(rate)*(Math.sqrt(.55**2+4*.45*desired)-.55)/.9
      const target=series==='chariot'?17:track==='mesa'?17:48
      command={turn,throttle:c.v>target?-1:1,boost:series==='pod'&&n<390,transmission}
      if(handbrake&&n>=512&&n<556){
        command.handbrake=true
        if(n<528)command.turn=.36
      }
      if(transmission==='clutch'&&n<268)Object.assign(command,{throttle:.65,clutch:true})
      if(n>=272&&c.trans?.rev>.9&&c.trans.gear<c.trans.gears&&c.v<target){
        command.shift=1;command.shiftSeq=++shiftSeq
        if(transmission==='clutch')Object.assign(command,{throttle:0,clutch:true,shiftClutch:true})
      }
    }
    log.push(command,c.engineOff)
    sim.simulate(1/90,command.turn,command.throttle,null,command)
    if(c.handbrake)sideSlip=Math.max(sideSlip,Math.abs(c.slipAngle))
    replay=trace.step(t,c,sim.now,sim.meters)
  }
  assert.equal(t.result?.valid,true,t.result?.reason)
  if(transmission!=='auto')assert.ok(shiftSeq>0)
  if(handbrake)assert.ok(sideSlip>.01)
  const {ms,splits}=t.result
  const data={series,track,mode,ms,splits,alias:'Test 42',proof:log.proof(c.podModel,c.tunerModel)}
  return {replay,data}
}

for(const [series,mode] of [['formula','sprint'],['stock','hotlap'],['bike','trial'],['pod','sprint'],['chariot','sprint']]){
  test(series+' '+mode+' is reproducible from controls alone',()=>{
    const {data,replay}=run(series,mode,mode==='hotlap'?2:1)
    const log=unpack(data)
    const job={...data,bytes:log.bytes,pod:data.proof.pod}
    assert.deepEqual(verify(job),replay)
    const pose=Ghosts.playback({ms:data.ms,replay})
    assert.equal(pose(0).s,0)
    assert.equal(pose(data.ms).s,sim.meters*(mode==='trial'?3:1))
    assert.equal(pose(data.ms+1),null)
    if(series==='formula'){
      assert.equal(verify({...job,ms:data.ms-1}),null)
      assert.equal(verify({...job,splits:[1,2,data.ms]}),null)
      assert.equal(verify({...job,bytes:log.bytes.subarray(0,-4)}),null)
    }
  })
}

for(const [series,transmission,track] of [
  ['prototype','sequential','indy'],['rally','clutch','indy'],['atv','clutch','mesa']
]){
  test(series+' '+transmission+' replay verifies launch and shifts at the original ticks',()=>{
    const {data,replay}=run(series,'sprint',1,transmission,track)
    const {bytes}=unpack(data)
    assert.deepEqual(verify({...data,bytes,pod:null}),replay)
    if(track==='mesa'){
      assert.ok(replay.air)
      const pose=Ghosts.playback({ms:data.ms,replay})
      assert.ok(Array.from({length:180},(_,i)=>pose(i*100).jumpZ).some(z=>z>0))
      assert.throws(()=>Ghosts.playback({ms:data.ms,replay:{...replay,air:'AAAA'}}))
    }
    const invalid=Buffer.from(bytes)
    invalid.writeUInt32LE(4095|(3<<13),0)
    assert.equal(unpack({...data,proof:{pod:null,inputs:invalid.toString('base64')}}),null)
    const stripped=[]
    for(let pos=0;pos<bytes.length;pos+=4)if((bytes.readUInt32LE(pos)&4095)!==4095)
      stripped.push(bytes.subarray(pos,pos+4))
    assert.equal(verify({...data,bytes:Buffer.concat(stripped),pod:null}),null)
  })
}

for(const [series,gearbox,track] of [['formula','auto','indy'],['rally','clutch','mesa']]){
  test(series+' ghost carries a handbrake hold through compressed controls and releases on the right tick',()=>{
    const {data,replay}=run(series,'sprint',1,gearbox,track,true)
    const {bytes}=unpack(data)
    assert.deepEqual(verify({...data,bytes,pod:null}),replay)
    // Removing only the brake must change the authoritative finish.
    let ticks=0
    for(let i=0;i<bytes.length;i+=4){
      const word=bytes.readUInt32LE(i)
      if(word&(1<<24)){
        ticks+=1+(word>>>26)
        bytes[i+3]&=254
      }
    }
    assert.equal(ticks,44)
    assert.equal(verify({...data,bytes,pod:null}),null)
  })
}

test('verified tuner laps preserve the selected car and reject a swapped or missing powertrain',()=>{
  const {data,replay}=run('tuner','sprint',1,'auto')
  assert.equal(replay.tuner,'sti')
  assert.equal(data.proof.tuner,'sti')
  assert.equal(Ghosts.playback({ms:data.ms,replay})(500).tunerModel,'sti')
  const {bytes}=unpack(data)
  const job={...data,bytes,pod:null,tuner:data.proof.tuner}
  assert.deepEqual(verify(job),replay)
  assert.equal(verify({...job,tuner:'viper'}),null)
  for(const tuner of ['__proto__',null,undefined,123,['sti']]){
    assert.equal(unpack({...data,proof:{...data.proof,tuner}}),null)
  }
  assert.equal(unpack({...data,series:'formula'}),null)
  assert.equal(unpack({...data,proof:{...data.proof,pod:'dart'}}),null)
})

test('verification rejects invalid or oversized logs before replay',()=>{
  const {data}=run('pod')
  for(const proof of [null,{}, {inputs:'????',pod:'dart'}, {...data.proof,pod:'invalid'},
    {inputs:Buffer.alloc(4,255).toString('base64'),pod:'dart'},
    {inputs:'A'.repeat(4800004),pod:'dart'}])assert.equal(unpack({...data,proof}),null)
  assert.equal(unpack({...data,ms:data.ms+1000}),null)
  const bytes=Buffer.alloc(4*Math.ceil(Ghosts.maxTicks/64)+4)
  for(let i=3;i<bytes.length;i+=4)bytes[i]=252
  assert.equal(unpack({...data,mode:'hotlap',proof:{inputs:bytes.toString('base64'),pod:'dart'}}),null)
})

for(const series of ['formula','tuner'])test(series+' HTTP replay worker publishes only verified trajectories, board rows expose no proof or driver hash',async t=>{
  const {data,replay}=run(series)
  const ghost='2825b658-ab29-4359-a625-ece1e2b53f4d'
  const row={rank:1,ms:data.ms,ghost,alias:data.alias,mine:true}
  const env={PF_SUPABASE_URL:'https://store.test/',PF_SUPABASE_KEY:'key',PF_RECORDS_SECRET:'private'}
  const calls=[]
  const fetchImpl=async(url,init)=>{
    const body=JSON.parse(init.body)
    calls.push({url,body})
    const extra={...row,driver:'private',proof:data.proof,replay:{...replay,secret:'private'}}
    return Response.json(body.p_ghost?extra:{rows:[extra],personal:extra})
  }
  const app=createRaceServer({manual:true,factory:()=>{},boards:{env,fetchImpl}})
  app.http.listen(0,'127.0.0.1')
  await once(app.http,'listening')
  t.after(()=>app.close())
  const endpoint='http://127.0.0.1:'+app.http.address().port+'/records?verified=1'
  const token='1234567890abcdef'.repeat(2)
  const headers={'Content-Type':'application/json','X-Driver':token}
  const post=run=>fetch(endpoint,{method:'POST',headers,body:JSON.stringify(run)})
  for(const entry of [{...data,proof:null},{...data,splits:data.splits.map(ms=>ms-1),ms:data.ms-1}]){
    const response=await post(entry)
    assert.equal(response.status,422)
    await response.json()
  }
  assert.equal(calls.length,0)
  const response=await post({...data,replay:{frames:'fake'}})
  assert.equal(response.status,200)
  assert.deepEqual(await response.json(),{rows:[row],personal:row})
  assert.equal(calls[0].url,'https://store.test/rest/v1/rpc/pf_verified')
  assert.deepEqual(calls[0].body.p_replay,replay)
  assert.equal(JSON.stringify(calls[0].body).includes(data.proof.inputs),false)
  assert.equal(JSON.stringify(calls[0].body).includes(token),false)
  const path=endpoint+'&track=indy&series='+series+'&mode=sprint'
  assert.equal((await fetch(path+'&ghost=broken')).status,400)
  const challenge=await fetch(path+'&ghost='+ghost)
  assert.deepEqual(await challenge.json(),{alias:data.alias,ms:data.ms,replay})
  assert.equal(calls[1].body.p_ghost,ghost)
  assert.equal(calls[1].body.p_replay,null)
  assert.deepEqual(await (await fetch(path)).json(),{rows:[row],personal:row})
})
