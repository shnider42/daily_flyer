'use strict'
const { createHash } = require('node:crypto')
const { maxBytes,validModel,createVerifier } = require('./verify.cjs')
const Ghosts = require('../public/ghosts.js')
const ghostId = id => typeof id==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)

// Same centerline lengths in metres as public/track.js.
const LENGTHS = { spa:7004, laguna:3602, indy:4023, nord:20832, talladega:4281,
  suzuka:5807, imola:4909, monaco:3337, sonoma:3203,
  isleman:60725, mugello:5245, lemans:13626, canyon:6850, foundry:5390,
  endurance:7610, mesa:3120, forest:4680 }
const MAX_BYTES = 1024
const validAlias = value => typeof value==='string' && /^[a-zA-Z0-9 _-]{2,12}$/.test(value)

function validBoard({track,series,mode}){
  return typeof track==='string' && Object.hasOwn(LENGTHS,track) &&
    ['formula','stock','bike','pod','chariot','prototype','atv','rally','tuner'].includes(series) && ['hotlap','trial','sprint'].includes(mode)
}

// Allow for a shorter line through bends, downhill runs and the extra
// top gear headroom of a well-timed manual. Values in metres per second.
const sectorLimits={pod:155,chariot:35,prototype:119,rally:80,atv:48,tuner:99}
function plausible({track,mode,ms,splits,series}){
  const speedLimit=sectorLimits[series]??109
  const laps=mode==='trial'?3:1
  const limit=(series==='chariot'||series==='atv')&&track==='isleman'&&mode==='trial'?18000000:7200000
  if(!Number.isSafeInteger(ms)||ms>limit||!Array.isArray(splits)||
      splits.length!==3*laps||splits.at(-1)!==ms)return false
  let previous=0
  for(const split of splits){
    if(!Number.isSafeInteger(split)||split-previous<LENGTHS[track]*1000/(3*speedLimit))return false
    previous=split
  }
  return true
}

// Cap the workload even when clients keep rotating their anonymous ID.
// Short-lived counters avoid keeping IP addresses or depending on proxy headers.
function budget(){
  let until=0,reads=0,writes=0
  const drivers=new Map()
  return (id,write)=>{
    const now=Date.now()
    if(now>=until){
      until=now+60000;reads=writes=0;drivers.clear()
    }
    const used=drivers.get(id)||{reads:0,writes:0}
    if(id&&(write?++used.writes>12:++used.reads>90))return false
    if(write?++writes>300:++reads>1200)return false
    if(id)drivers.set(id,used)
    return true
  }
}

// Never forward extra database columns, driver hashes or RPC error bodies.
function publicRow(row,verified){
  const {rank,alias,ms,mine}=row
  if(!Number.isSafeInteger(rank)||rank<1||!validAlias(alias)||
    !Number.isSafeInteger(ms)||ms<=0)throw new Error('Invalid result')
  if(verified&&!ghostId(row.ghost))throw Error('Missing ghost')
  return {rank,alias,ms,mine:mine===true,...(verified?{ghost:row.ghost}:{})}
}

function createBoards({env=process.env,fetchImpl=fetch}={}){
  const {PF_SUPABASE_URL:url,PF_SUPABASE_KEY:key,PF_RECORDS_SECRET:secret}=env
  const accept=budget(),verify=createVerifier()
  let uploads=0
  return async function records(req,res,allowed){
    const upload=req.method==='POST'&&req.url==='/records?verified=1'
    if(upload)uploads++
    try{await request(req,res,allowed,upload&&uploads>4)}
    finally{if(upload)uploads--}
  }
  async function request(req,res,allowed,busy){
    function fail(code,error){
      res.writeHead(code)
      res.end(JSON.stringify({error}))
    }
    res.setHeader('Vary','Origin')
    if(req.headers.origin&&!allowed(req.headers.origin))return fail(403,'Invalid origin')
    if(req.method==='OPTIONS'){
      res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers','Content-Type, X-Driver')
      res.setHeader('Access-Control-Max-Age','600')
      res.writeHead(204);res.end()
      return
    }
    const write=req.method==='POST'
    if(!write&&req.method!=='GET')return fail(405,'Expected GET or POST')
    const token=req.headers['x-driver']
    if((write||token!==undefined)&&!/^[0-9a-f]{32}$/.test(token))return fail(400,'Invalid driver')
    const driver=token?createHash('sha256').update(token).digest('hex'):null
    if(!accept(driver,write))return fail(429,'Try again in a minute')

    const query=new URL(req.url,'http://localhost').searchParams
    const verified=query.get('verified')==='1'
    const ghost=query.get('ghost')
    if(busy)return fail(429,'Try again in a minute')
    let data
    if(write){
      if(req.url!==(verified?'/records?verified=1':'/records'))return fail(400,'Unexpected query')
      const limit=verified?maxBytes:MAX_BYTES
      if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json')
        return fail(415,'Expected JSON')
      const tooLarge=()=>{
        res.setHeader('Connection','close')
        fail(413,'Entry too large')
      }
      if(Number(req.headers['content-length'])>limit)return tooLarge()
      const deadline=setTimeout(()=>req.destroy(),verified?18000:5000)
      try{
        const chunks=[]
        let total=0
        for await(const chunk of req.iterator({destroyOnReturn:false})){
          total+=chunk.length
          if(total>limit)return tooLarge()
          chunks.push(chunk)
        }
        data=JSON.parse(Buffer.concat(chunks).toString())
      }catch{return fail(400,'Invalid JSON')}
      finally{clearTimeout(deadline)}
    }else{
      const fields=verified?['track','series','mode','verified','ghost']:['track','series','mode']
      if([...query.keys()].some(k=>!fields.includes(k))||ghost!==null&&!ghostId(ghost))
        return fail(400,'Unexpected query')
      data=Object.fromEntries(query)
    }
    if(!data||!validBoard(data))return fail(400,'Unknown leaderboard')
    const alias=write&&typeof data.alias==='string'?data.alias.trim():null
    if(write&&(!validAlias(alias)||!plausible(data)))return fail(400,'Invalid entry')

    const unavailable=()=>fail(503,'Leaderboard unavailable')
    if(!url||!key||!secret)return unavailable()
    try{
      const replay=verified&&write?await verify(data):null
      if(verified&&write&&!replay)return fail(422,'Replay did not match the submitted time')
      const rpc=verified?'pf_verified':'pf_records'
      const response=await fetchImpl(url.replace(/\/$/,'')+'/rest/v1/rpc/'+rpc,{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
        headers:{apikey:key,'Content-Type':'application/json'},
        body:JSON.stringify({p_secret:secret,p_series:data.series,p_track:data.track,p_mode:data.mode,
          p_driver:driver,p_ms:write?data.ms:null,p_alias:alias,...(verified?{p_replay:replay,p_ghost:ghost}:{})})
      })
      if(!response.ok){await response.body?.cancel();return unavailable()}
      const result=await response.json()
      if(ghost){
        if(!result.replay)return fail(404,'Ghost unavailable')
        const {alias,ms,replay:{frames,period,pod,tuner,splits,air}}=result
        if(!validAlias(alias)||!validModel(data.series,pod,tuner)||!plausible({...data,ms,splits}))return unavailable()
        const row={alias,ms,replay:{frames,period,pod,tuner,splits,air}}
        Ghosts.playback(row)
        return res.end(JSON.stringify(row))
      }
      const {rows,personal}=result
      res.end(JSON.stringify({rows:rows.map(row=>publicRow(row,verified)),personal:personal?publicRow(personal,verified):null}))
    }catch{unavailable()}
  }
}

module.exports={createBoards,LENGTHS}
