'use strict'
const { Worker, isMainThread, parentPort } = require('node:worker_threads')
const Ghosts = require('../public/ghosts.js')
const Roster = require('../public/roster.js')
const maxBytes=4*Ghosts.maxWords*4/3+1024
// Older proofs only include the nullable pod field. New tuner runs
// must identify their exact powertrain before replaying any controls.
function validModel(series,pod,tuner){
  if(series==='pod')return tuner==null&&Roster.pods.some(spec=>spec.id===pod)
  if(series==='tuner')return pod===null&&Roster.tuners.some(spec=>spec.id===tuner)
  return pod===null&&tuner==null
}

// Decode once and count ticks before invoking physics. Refuse logs whose
// run lengths would amplify a small upload into an unbounded CPU task.
function unpack({series,mode,ms,proof}){
  const text=proof?.inputs
  if(typeof text!=='string'||!text.length||text.length>maxBytes-1024||
    text.length%4!==0||!validModel(series,proof.pod,proof.tuner))return null
  const bytes=Buffer.from(text,'base64')
  if(bytes.length%4||bytes.toString('base64')!==text)return null
  let ticks=0,transmission,marker=false
  for(let i=0;i<bytes.length;i+=4){
    const word=bytes.readUInt32LE(i)
    if((word&4095)===4095){
      // The first word fixes the mode. Every later marker precedes a
      // control sample and can request at most one shift, never a gear.
      const mode=word&65536?'clutch':'sequential'
      const dir=(word>>>13)&3
      if(series==='pod'||series==='chariot'||word>>>17||marker||i===bytes.length-4||
         i&&mode!==transmission||dir===3||!dir&&(word&32768))return null
      transmission=mode;marker=true
      continue
    }
    marker=false
    if(((word>>>12)&4095)===4095)return null
    ticks+=(word>>>26)+1
  }
  // A flying lap must also prove its run-up and every preceding attempt.
  const standingTicks=(ms/1000+3)*90
  if(ticks>Ghosts.maxTicks||ticks<standingTicks-1||mode!=='hotlap'&&ticks>standingTicks+2)return null
  return {bytes,ticks}
}

let simulation
function verify({track,series,mode,ms,splits,pod,tuner,bytes}){
  if(!simulation){
    const source=require('./server.cjs').simulationSource()
    const factory=new Function('module','CircusRace','"use strict";\n'+source+'\n;return {'+
      'reset,simulate,guestRig,Drift,get car(){return me},get timing(){return timed},get now(){return clock},get meters(){return L}}')
    simulation=factory(undefined,require('../public/chariot/race.js'))
  }
  const sim=simulation,trace=Ghosts.trace()
  sim.reset('medium',()=>.5,{track,series,mode,pods:[pod],tuners:[tuner]})
  const car=sim.car,timing=sim.timing,meters=sim.meters,local={boost:false}
  const boostable=sim.guestRig(car),brakeable=sim.Drift.supports(car)
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  let replay
  for(let i=0;i<bytes.length;i+=4){
    const word=view.getUint32(i,true)
    if((word&4095)===4095){
      local.transmission=word&65536?'clutch':'sequential'
      local.clutch=!!(word&4096)
      local.shift=word&8192?1:word&16384?-1:0
      local.shiftClutch=!!(word&32768)
      if(local.shift)local.shiftSeq=(local.shiftSeq||0)+1
      continue
    }
    const turn=((word&4095)-2047)/2047,throttle=(((word>>>12)&4095)-2047)/2047
    local.turn=turn;local.throttle=throttle
    // Bit 24 belongs to one class action. Derive it from the simulated
    // chassis rather than allowing the submitted log to choose a mode.
    const action=!!(word&(1<<24))
    local.boost=action&&boostable
    local.handbrake=action&&brakeable
    for(let n=0;n<=(word>>>26);n++){
      if(car.finished||car.d.out)return null
      car.engineOff=!!(word&(1<<25))
      sim.simulate(1/90,turn,throttle,null,local)
      replay=trace.step(timing,car,sim.now,meters)
    }
  }
  // An earlier hot lap or a forged/truncated finish is never sufficient.
  const run=timing.result
  if(!replay||!run?.valid||run.ms!==ms||run.splits.length!==splits.length||
    !run.splits.every((s,i)=>s===splits[i]))return null
  return replay
}

if(!isMainThread&&require.main===module){
  parentPort.on('message',job=>parentPort.postMessage(verify(job)))
}

// One reusable worker, independent of WebSocket physics. The HTTP handler
// limits concurrent bodies. Bound both queued work and aggregate replay ticks.
function createVerifier(){
  const queue=[]
  let worker,busy=false,until=0,ticks=0
  function next(){
    if(busy||!queue.length)return
    busy=true
    const {job,resolve,reject}=queue.shift()
    try{
      worker??=new Worker(__filename,{resourceLimits:{maxOldGenerationSizeMb:128}})
    }catch(error){busy=false;reject(error);next();return}
    worker.ref()
    const timer=setTimeout(failed,30000)
    function done(){
      clearTimeout(timer)
      worker.off('message',received).off('error',failed).off('exit',failed)
      busy=false
    }
    function received(replay){
      done();worker.unref();resolve(replay);next()
    }
    function failed(){
      done()
      worker.on('error',()=>{})
      worker.terminate()
      worker=null
      reject(Error('Replay worker unavailable'))
      next()
    }
    worker.once('message',received).once('error',failed).once('exit',failed)
    worker.postMessage(job,[job.bytes.buffer])
  }
  return async data=>{
    const log=unpack(data)
    if(!log)return null
    const now=Date.now()
    if(now>=until){until=now+60000;ticks=0}
    if(queue.length>=3||ticks+log.ticks>3600000)throw Error('Too many replays')
    ticks+=log.ticks
    const {track,series,mode,ms,splits,proof}=data
    return new Promise((resolve,reject)=>{
      // Buffers pooled by Node cannot be transferred to a worker.
      const job={track,series,mode,ms,splits,pod:proof.pod,tuner:proof.tuner,bytes:Uint8Array.from(log.bytes)}
      queue.push({job,resolve,reject})
      next()
    })
  }
}
module.exports={maxBytes,validModel,unpack,verify,createVerifier}
