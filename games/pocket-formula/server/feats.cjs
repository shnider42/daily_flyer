'use strict'
const {createHash}=require('node:crypto')
const {LENGTHS}=require('./boards.cjs')
const Feats=require('../public/feats.js')
const {validAlias}=require('../public/records.js')

// Feats are casual, client-reported results. They never call pf_records and
// have a separate traffic allowance so races keep their upload capacity.
function limiter(){
  let until=0,used=0
  const counts=new Map()
  return (id,cost)=>{
    if(Date.now()>=until){until=Date.now()+60000;used=0;counts.clear()}
    const current=(counts.get(id)||0)+cost
    if(used+cost>1200||id&&current>120)return false
    used+=cost
    if(id)counts.set(id,current)
    return true
  }
}

function clean(row,feat){
  if(!Number.isSafeInteger(row?.rank)||row.rank<1||!validAlias(row.alias)||!Feats.valid(feat,row.score))
    throw Error('Invalid Chaos result')
  return {rank:row.rank,alias:row.alias,score:row.score,mine:row.mine===true}
}

function createFeats({env=process.env,fetchImpl=fetch}={}){
  const {PF_SUPABASE_URL:url,PF_SUPABASE_KEY:key,PF_RECORDS_SECRET:secret}=env
  const allow=limiter()
  return async function feats(req,res,allowed){
    const fail=(code,error)=>{res.writeHead(code);res.end(JSON.stringify({error}))}
    res.setHeader('Vary','Origin')
    if(req.headers.origin&&!allowed(req.headers.origin))return fail(403,'Invalid origin')
    if(req.method==='OPTIONS'){
      res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers','Content-Type, X-Driver')
      res.setHeader('Access-Control-Max-Age','600')
      res.writeHead(204);res.end();return
    }
    const write=req.method==='POST'
    if(!write&&req.method!=='GET')return fail(405,'Expected GET or POST')
    const token=req.headers['x-driver']
    if((write||token!==undefined)&&!/^[0-9a-f]{32}$/.test(token))return fail(400,'Invalid driver')
    const driver=token?createHash('sha256').update(token).digest('hex'):null
    if(!allow(driver,write?4:1))return fail(429,'Try again in a minute')
    let data
    if(write){
      if(req.url!=='/feats')return fail(400,'Unexpected query')
      if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json')
        return fail(415,'Expected JSON')
      const tooLarge=()=>{res.setHeader('Connection','close');fail(413,'Entry too large')}
      if(Number(req.headers['content-length'])>512)return tooLarge()
      const deadline=setTimeout(()=>req.destroy(),5000)
      try{
        const chunks=[]
        let size=0
        for await(const chunk of req.iterator({destroyOnReturn:false})){
          if((size+=chunk.length)>512)return tooLarge()
          chunks.push(chunk)
        }
        data=JSON.parse(Buffer.concat(chunks).toString())
      }catch{return fail(400,'Invalid JSON')}
      finally{clearTimeout(deadline)}
    }else{
      const query=new URL(req.url,'http://localhost').searchParams
      if([...query].length!==2)return fail(400,'Expected track and feat')
      data=Object.fromEntries(query)
    }
    const {track,feat,score}=data||{}
    if(typeof track!=='string'||!Object.hasOwn(LENGTHS,track)||
      typeof feat!=='string'||!Object.hasOwn(Feats.limits,feat))return fail(400,'Unknown Chaos board')
    const alias=write&&typeof data.alias==='string'?data.alias.trim():null
    if(write&&(Object.keys(data).length!==4||!validAlias(alias)||!Feats.valid(feat,score)||
        feat==='escape'&&score<LENGTHS[track]*1000/200))return fail(400,'Invalid entry')

    const unavailable=()=>fail(503,'Chaos board unavailable')
    if(!url||!key||!secret)return unavailable()
    try{
      const response=await fetchImpl(url.replace(/\/$/,'')+'/rest/v1/rpc/pf_feats',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
        headers:{apikey:key,'Content-Type':'application/json'},
        body:JSON.stringify({p_secret:secret,p_track:track,p_feat:feat,p_driver:driver,
          p_score:write?score:null,p_alias:alias})
      })
      if(!response.ok){await response.body?.cancel();return unavailable()}
      const {rows,personal}=await response.json()
      if(!Array.isArray(rows)||rows.length>10)return unavailable()
      res.end(JSON.stringify({rows:rows.map(r=>clean(r,feat)),personal:personal?clean(personal,feat):null}))
    }catch{unavailable()}
  }
}
module.exports={createFeats}
