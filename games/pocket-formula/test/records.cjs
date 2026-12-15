'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const Records=require('../public/records.js')
const a={series:'stock',track:'indy',mode:'hotlap'}
const run=(ms=66000)=>({ms,splits:[21000,44000,ms],valid:true})
const wait=()=>new Promise(resolve=>setImmediate(resolve))
function memory(){
  const data=new Map()
  return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
}
function setup(storage,send){
  return Records.create(storage,()=> 'a'.repeat(32),send,()=>{})
}
test('times and differences retain millisecond precision',()=>{
  assert.equal(Records.format(60203),'1:00.203')
  assert.equal(Records.format(3599999),'59:59.999')
  assert.equal(Records.delta(-37),'−0.037')
  assert.equal(Records.format(null),'—')
})
test('ten quickest clean runs persist, without mixing formats, circuits or series',()=>{
  const store=memory(),r=setup(store)
  r.share(false)
  assert.equal(r.finish(a,{...run(1000),valid:false}),false)
  for(let i=0;i<15;i++)assert.equal(r.finish(a,run(66000+i)),!i)
  const reload=setup(store)
  assert.equal(reload.history(a).length,10)
  assert.deepEqual(reload.history(a).at(-1).splits,[21000,44000,66009])
  for(const b of [{mode:'trial'},{series:'formula'},{track:'spa'}])assert.deepEqual(reload.history({...a,...b}),[])
})
test('private runs stay private; offline submissions retry on reload with original name and token',async()=>{
  const store=memory(),sent=[]
  const r=setup(store,async()=>{throw Error('offline')})
  r.share(false)
  r.finish(a,run(60000))
  r.share(true)
  assert.equal(r.rename('Racing Team'),true)
  assert.equal(r.rename('<script>'),false)
  r.finish(a,run())
  await wait()
  assert.equal(r.status(a).error,true)
  const next=setup(store,async(b,token,entry)=>{sent.push({b,token,entry});return {rows:[]}})
  next.rename('Next')
  await next.refresh(a)
  await next.refresh(a)
  assert.equal(sent[0].entry.ms,66000)
  assert.equal(sent[0].entry.alias,'Racing Team')
  assert.equal(sent[0].token,'a'.repeat(32))
  assert.equal(sent[1].entry,null)
})
test('late responses cannot erase an improvement',async()=>{
  const pending=[]
  const r=setup(memory(),()=>new Promise(resolve=>pending.push(resolve)))
  r.refresh(a)
  r.finish(a,run())
  r.finish(a,run(65000))
  pending[2]({rows:[{ms:65000}]})
  pending[1]({rows:[{ms:66000}]})
  pending[0]({rows:[]})
  await wait()
  assert.equal(r.status(a).rows[0].ms,65000)
  assert.equal(r.history(a)[0].ms,65000)
})
test('unavailable storage still supports session results',()=>{
  const r=setup({})
  r.share(false)
  r.finish(a,run())
  assert.equal(r.durable,false)
  assert.equal(r.history(a)[0].ms,66000)
})
