'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { createRaceServer } = require('./server.cjs')
const { LENGTHS } = require('./boards.cjs')

const env={PF_SUPABASE_URL:'https://store.test/',PF_SUPABASE_KEY:'test-key',PF_RECORDS_SECRET:'test-secret'}
const origin='https://dfe-pocket-formula.onrender.com'
const token='0123456789abcdef'.repeat(2)
const board={track:'sonoma',series:'stock',mode:'hotlap'}
const lap={...board,ms:74231,splits:[25000,48000,74231],alias:'Car 42'}
const row={rank:1,ms:lap.ms,alias:lap.alias,mine:true}
const query='?'+new URLSearchParams(board)
const headers={Origin:origin,'X-Driver':token,'Content-Type':'application/json'}

async function setup(t,options={}){
  const calls=[]
  const boards={env,fetchImpl:async (url,init)=>{
    calls.push({url,init,body:JSON.parse(init.body)})
    const record={...row,internal:'private'}
    return Response.json({rows:[record],personal:record})
  },...options}
  const app=createRaceServer({manual:true,factory:()=>{},boards})
  app.http.listen(0,'127.0.0.1')
  await once(app.http,'listening')
  t.after(()=>app.close())
  const base='http://127.0.0.1:'+app.http.address().port+'/records'
  const get=(suffix=query,opts={})=>fetch(base+suffix,{headers,...opts})
  const post=(run=lap,opts={})=>fetch(base,{method:'POST',headers,body:JSON.stringify(run),...opts})
  return {get,post,calls}
}

test('record boards match all simulation lengths',()=>{
  const source=readFileSync(join(__dirname,'../public/track.js'),'utf8')
  const length=new Function(source+';return name=>{setTrack(name);return [circuit,L]}')()
  for(const [name,meters] of Object.entries(LENGTHS))assert.deepEqual(length(name),[name,meters])
  const index=readFileSync(join(__dirname,'../public/index.html'),'utf8')
  const picker=Array.from(index.matchAll(/button data-track="([^"]+)"/g),m=>m[1])
  assert.equal(picker.length,17)
  assert.deepEqual(picker.sort(),Object.keys(LENGTHS).sort())
})

test('preflight accepts game origin and X-Driver, rejects unrelated sites',async t=>{
  const {get,post,calls}=await setup(t)
  const response=await get('',{method:'OPTIONS'})
  assert.equal(response.status,204)
  assert.equal(response.headers.get('access-control-allow-origin'),origin)
  assert.match(response.headers.get('access-control-allow-headers'),/x-driver/i)
  assert.match(response.headers.get('access-control-allow-methods'),/POST/)
  const other={...headers,Origin:origin+'.example.org'}
  assert.equal((await get(query,{headers:other})).status,403)
  assert.equal((await post(lap,{headers:other})).status,403)
  assert.equal((await get('',{method:'PUT'})).status,405)
  assert.equal(calls.length,0)
})

test('anonymous read and identified write call the private RPC without leaking credentials',async t=>{
  const {get,post,calls}=await setup(t)
  const read=await get(query,{headers:{Origin:'http://localhost:8080'}})
  assert.equal(read.status,200)
  assert.equal(read.headers.get('cache-control'),'no-store')
  assert.deepEqual(await read.json(),{rows:[row],personal:row})
  const after=await post({...lap,alias:'  Car 42 '})
  assert.equal(after.status,200)
  assert.deepEqual(await after.json(),{rows:[row],personal:row})
  assert.equal((await get()).status,200)
  const common={p_secret:env.PF_RECORDS_SECRET,p_series:'stock',p_track:'sonoma',p_mode:'hotlap'}
  const digest=createHash('sha256').update(token).digest('hex')
  assert.deepEqual(calls[0].body,{...common,p_driver:null,p_ms:null,p_alias:null})
  assert.deepEqual(calls[1].body,{...common,p_driver:digest,p_ms:lap.ms,p_alias:lap.alias})
  assert.deepEqual(calls[2].body,{...common,p_driver:digest,p_ms:null,p_alias:null})
  for(const {url,init} of calls){
    assert.equal(url,'https://store.test/rest/v1/rpc/pf_records')
    assert.equal(init.method,'POST')
    assert.equal(init.headers.apikey,env.PF_SUPABASE_KEY)
    assert.equal(new Headers(init.headers).has('authorization'),false)
    assert.equal(init.body.includes(token),false)
  }
})

test('three timed laps require nine cumulative splits, sprint requires three',async t=>{
  const {post}=await setup(t)
  const trial={...lap,track:'nord',series:'formula',mode:'trial',ms:1080000,
    splits:Array.from({length:9},(_,i)=>(i+1)*120000)}
  assert.equal((await post(trial)).status,200)
  assert.equal((await post({...lap,mode:'sprint'})).status,200)
  assert.equal((await post({...trial,mode:'sprint'})).status,400)
  assert.equal((await post({...lap,mode:'trial'})).status,400)
  assert.equal((await post({...lap,track:'nord'})).status,400)
  assert.equal((await post({...lap,splits:[25000,25001,74231]})).status,400)
  assert.equal((await post({...lap,splits:[25000,49000,74123]})).status,400)
  assert.equal((await post({...lap,splits:[25000,24000,74231]})).status,400)
  assert.equal((await post({...lap,ms:123.5})).status,400)
})

test('rejects malformed or oversized requests before sending anything to storage',async t=>{
  const {get,post,calls}=await setup(t)
  assert.equal((await get(query+'&token='+token)).status,400)
  assert.equal((await get('?track=spa')).status,400)
  assert.equal((await post(lap,{headers:{'Content-Type':'application/json'}})).status,400)
  assert.equal((await post(lap,{headers:{...headers,'X-Driver':'x'.repeat(32)}})).status,400)
  assert.equal((await post(lap,{headers:{...headers,'Content-Type':'text/plain'}})).status,415)
  assert.equal((await post(lap,{body:'{'})).status,400)
  assert.equal((await post(lap,{body:'x'.repeat(1500)})).status,413)
  const stream=async function*(){yield 'y'.repeat(512);yield 'y'.repeat(513)}
  assert.equal((await post(lap,{body:stream(),duplex:'half'})).status,413)
  for(const change of [{alias:'A'},{alias:'<b>Hi</b>'},{alias:'a'.repeat(13)},{track:'__proto__'},
    {series:'indy'},{mode:'race'},{track:['spa']}]){
    assert.equal((await post({...lap,...change})).status,400)
  }
  assert.equal(calls.length,0)
})

test('unavailable configuration, DB errors and malformed results never leak details',async t=>{
  for(const config of [{env:{}},{fetchImpl:async()=>{throw Error('private')}},
    {fetchImpl:async()=>new Response('private',{status:500})},
    {fetchImpl:async()=>Response.json({rows:[{alias:'private'}]})}]){
    const {post}=await setup(t,config)
    const response=await post()
    assert.equal(response.status,503)
    assert.deepEqual(await response.json(),{error:'Leaderboard unavailable'})
  }
})

test('excess writes from one driver do not block reads or another driver',async t=>{
  const {post,get,calls}=await setup(t)
  for(let i=0;i<12;i++)assert.equal((await post()).status,200)
  assert.equal((await post()).status,429)
  assert.equal(calls.length,12)
  assert.equal((await get()).status,200)
  assert.equal((await post(lap,{headers:{...headers,'X-Driver':'a'.repeat(32)}})).status,200)
})

test('each vehicle has its own leaderboard and accepts only plausible sector speeds',async t=>{
  const {post,calls}=await setup(t)
  for(const series of ['bike','pod','prototype','atv','rally','tuner']){
    assert.equal((await post({...lap,series})).status,200)
    assert.equal(calls.at(-1).body.p_series,series)
  }
})

test('fast sector limits depend on vehicle class',async t=>{
  const {post}=await setup(t)
  const fast={...lap,ms:30000,splits:[9000,19200,30000]}
  assert.equal((await post({...fast,series:'pod'})).status,200)
  for(const series of ['stock','formula','bike','chaos','atv','rally','tuner'])
    assert.equal((await post({...fast,series})).status,400)
  assert.equal((await post({...fast,series:'pod',splits:[5000,14000,30000]})).status,400)
})

test('the Mountain Course allows longer ATV and chariot trials but other records retain their caps',async t=>{
  const {post}=await setup(t)
  const trial={...lap,track:'isleman',series:'chariot',mode:'trial',ms:9900000,
    splits:Array.from({length:9},(_,i)=>(i+1)*1100000)}
  assert.equal((await post(trial)).status,200)
  assert.equal((await post({...trial,series:'atv'})).status,200)
  assert.equal((await post({...trial,series:'stock'})).status,400)
  assert.equal((await post({...trial,track:'mugello'})).status,400)
  assert.equal((await post({...trial,series:'chaos'})).status,400)
})
