'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {createHash}=require('node:crypto')
const {createRaceServer}=require('./server.cjs')
const {LENGTHS}=require('./boards.cjs')
const Feats=require('../public/feats.js')
const origin='https://dfe-pocket-formula.onrender.com'
const token='1234567890abcdef'.repeat(2)
const headers={Origin:origin,'X-Driver':token,'Content-Type':'application/json'}
const env={PF_SUPABASE_URL:'https://test-store.invalid',PF_SUPABASE_KEY:'test-key',PF_RECORDS_SECRET:'test-secret'}
const entry={track:'indy',feat:'escape',alias:'Racer 3',score:78000}

async function setup(t,settings={}){
  const calls=[]
  const boards={env,fetchImpl:async(url,init)=>{
    const body=JSON.parse(init.body)
    calls.push({url,body})
    const r={alias:'Racer 3',score:body.p_score||1,rank:1,mine:!!body.p_driver,driver:'protected',internal:env.PF_RECORDS_SECRET}
    return Response.json({rows:[r],personal:body.p_driver?r:null})
  },...settings}
  const app=createRaceServer({manual:true,factory:()=>{},boards})
  app.http.listen(0,'127.0.0.1')
  await once(app.http,'listening')
  t.after(()=>app.close())
  const endpoint='http://127.0.0.1:'+app.http.address().port+'/feats'
  const get=(query='?track=indy&feat=rescues',opts={})=>fetch(endpoint+query,{headers,...opts})
  const post=(data=entry,opts={})=>get('',{method:'POST',body:JSON.stringify(data),...opts})
  return {calls,get,post}
}

test('Chaos RPC isolates rankings, hashes driver IDs and strips internal columns',async t=>{
  const {calls,get,post}=await setup(t)
  const options=await get('',{method:'OPTIONS'})
  assert.equal(options.status,204)
  assert.equal(options.headers.get('access-control-allow-origin'),origin)
  assert.match(options.headers.get('access-control-allow-headers'),/X-Driver/)
  const anonymous=await get(undefined,{headers:{Origin:origin}})
  assert.deepEqual(await anonymous.json(),{rows:[{alias:'Racer 3',score:1,rank:1,mine:false}],personal:null})
  assert.equal(calls[0].body.p_driver,null)
  const result=await post()
  assert.equal(result.status,200)
  const row={alias:'Racer 3',score:entry.score,rank:1,mine:true}
  assert.deepEqual(await result.json(),{rows:[row],personal:row})
  assert.equal(calls[1].url,env.PF_SUPABASE_URL+'/rest/v1/rpc/pf_feats')
  assert.deepEqual(calls[1].body,{p_driver:createHash('sha256').update(token).digest('hex'),
    p_alias:entry.alias,p_feat:entry.feat,p_score:entry.score,p_track:entry.track,p_secret:env.PF_RECORDS_SECRET})
  for(const feat of Object.keys(Feats.limits))
    assert.equal((await post({...entry,feat,score:feat==='escape'?60000:8})).status,200)
  for(const track of Object.keys(LENGTHS))
    assert.equal((await get('?track='+track+'&feat=flight')).status,200)
})

test('invalid feats and out-of-range values cannot reach the store',async t=>{
  const {calls,get,post}=await setup(t)
  for(const change of [{feat:'hotlap'},{feat:'constructor'},{track:'__proto__'},{score:1},
    {feat:'escape',track:'isleman',score:35000},{score:1.25},{score:'64000'},{score:-1},
    {feat:'rescues',score:65},{feat:'flight',score:0},{alias:'<bad>'},{series:'formula'},{driver:'admin'}])
    assert.equal((await post({...entry,...change})).status,400)
  assert.equal((await get('?track=indy&feat=escape&mode=sprint')).status,400)
  assert.equal((await post(entry,{headers:{...headers,'X-Driver':'xyz'}})).status,400)
  assert.equal((await post(entry,{headers:{...headers,Origin:origin+'.invalid'}})).status,403)
  assert.equal((await post(entry,{headers:{...headers,'Content-Type':'text/plain'}})).status,415)
  assert.equal((await post(entry,{body:'a'.repeat(600)})).status,413)
  assert.equal((await post(entry,{body:'[invalid]'})).status,400)
  assert.equal(calls.length,0)
})

test('offline and malformed RPC responses fail closed without exposing secrets',async t=>{
  for(const settings of [{env:{}},{fetchImpl:async()=>new Response('private diagnostic',{status:500})},
    {fetchImpl:async()=>Response.json({rows:[{alias:'<unsafe>',score:1,rank:1}]})}]){
    const {post}=await setup(t,settings)
    const result=await post()
    assert.equal(result.status,503)
    assert.deepEqual(await result.json(),{error:'Chaos board unavailable'})
  }
})

test('Chaos writes are rate limited without using the timed board budget',async t=>{
  const {calls,post}=await setup(t)
  for(let i=0;i<30;i++)assert.equal((await post()).status,200)
  assert.equal((await post()).status,429)
  assert.equal(calls.length,30)
})
