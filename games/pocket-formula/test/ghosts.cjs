'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const Ghosts=require('../public/ghosts.js')
const Records=require('../public/records.js')
const board={track:'indy',series:'bike',mode:'sprint'}
const key=Records.key(board),wait=()=>new Promise(resolve=>setImmediate(resolve))
const run=ms=>({valid:true,ms,splits:[19000,39500,ms]})
function memory(){
  const entries=new Map()
  return {setItem:(k,v)=>entries.set(k,v),getItem:k=>entries.get(k),removeItem:k=>entries.delete(k)}
}

test('ghost playback starts at the stripe, interpolates the racing line and uses a fractional finish',()=>{
  const trace=Ghosts.trace(),t={mode:'hotlap',started:true,start:1.5}
  const c={s:100,t:1,yaw:0,completed:1}
  for(let i=0;i<=90;i++){
    c.s=100+i/90*90;c.t=1+i/90
    trace.step(t,c,1.5+i/90,95)
  }
  t.result=run(1056);t.start+=1.056
  Object.assign(c,{s:190.4,completed:2})
  const replay=trace.step(t,c,2.56,95)
  const pose=Ghosts.playback({ms:1056,replay})
  assert.equal(pose(-1),null)
  assert.equal(pose(0).s,0)
  assert.equal(pose(550).s,54.5)
  assert.equal(pose(550).t,1.55)
  assert.equal(pose(1056).s,95)
  assert.equal(pose(1057),null)
  assert.throws(()=>Ghosts.playback({ms:1056,replay:{...replay,frames:'AAAA'}}))
})

test('a five-hour trial stays bounded and retains full unwrapped race distance',()=>{
  const trace=Ghosts.trace(),t={mode:'trial',started:true,start:0}
  const meters=60725,c={s:0,t:0,yaw:0}
  for(let i=0;i<18000;i++){
    c.s=i*3*meters/18000
    trace.step(t,c,i,meters)
  }
  t.result=run(18000000);c.s=meters*3
  const replay=trace.step(t,c,18000,meters)
  assert.ok(replay.frames.length<270000)
  const pose=Ghosts.playback({ms:t.result.ms,replay})
  assert.ok(Math.abs(pose(9000000).s-meters*1.5)<.02)
  assert.equal(pose(t.result.ms).s,meters*3)
})

test('PB ghosts persist independently per board, never replacing a quicker run with a slower one',()=>{
  const load=new Function('localStorage','module',readFileSync(join(__dirname,'../public/ghosts.js'),'utf8')+'\n;return Ghosts')
  const store=memory(),ghosts=load(store)
  ghosts.save(key,{ms:62000})
  ghosts.save(key,{ms:61000})
  ghosts.save(key,{ms:63000})
  const reloaded=load(store)
  assert.equal(reloaded.read(key).ms,61000)
  assert.equal(reloaded.read(Records.key({...board,mode:'trial'})),undefined)
})

test('private attempts never serialize controls and legacy times do not block a verified result',async()=>{
  const store=memory(),queue=[]
  store.setItem('pf.records.'+key,JSON.stringify([{...run(53000),shared:true}]))
  const records=Records.create(store,()=> '1'.repeat(32),async(b,token,r)=>{
    queue.push(r);return {rows:[],personal:{ms:r.ms}}
  },()=>{})
  const proof=()=>({inputs:'replay',pod:null})
  records.share(false)
  records.finish(board,run(52000),()=>assert.fail('private result uploaded'))
  records.share(true)
  assert.equal(records.finish(board,run(60000),proof),false)
  await wait()
  assert.equal(queue.length,1);assert.deepEqual(queue[0].proof,proof())
  assert.equal(store.getItem('pf.records.'+key).includes('replay'),false)
  assert.equal(store.getItem('pf.records.pending.'+key),'null')
  records.finish(board,run(61000),()=>assert.fail('slower run uploaded'))
  assert.equal(queue.length,1)
})

test('offline proofs retry, a refused proof is retired and future attempts can still verify',async()=>{
  const store=memory(),token=()=> 'a'.repeat(32),proof=()=>({inputs:'input',pod:null})
  const first=Records.create(store,token,async()=>{throw Error('Offline')},()=>{})
  first.finish(board,run(59000),proof)
  await wait()
  assert.ok(first.status(board).error)
  let next
  const resumed=Records.create(store,token,async(b,id,r)=>{
    next=r
    if(r?.ms===59000)throw Object.assign(Error('Invalid'),{rejected:true})
    return {rows:[],personal:r}
  },()=>{})
  await resumed.refresh(board)
  assert.deepEqual(next.proof,proof())
  assert.match(resumed.status(board).warning,/did not verify/)
  await resumed.refresh(board)
  assert.equal(next,null)
  resumed.finish(board,run(61000),proof)
  await wait()
  assert.equal(resumed.status(board).personal.ms,61000)
  assert.equal(resumed.status(board).warning,'')
})
