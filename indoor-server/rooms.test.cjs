'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const WebSocket=require('ws')
const {serverForRooms}=require('./server.cjs')

// Real sockets, synthetic simulation clock. A pong fences earlier inputs on that socket.
async function fixture(t,options={}){
  let clock=1000
  const app=serverForRooms({automatic:false,countdown:500,now:()=>clock,...options})
  const clients=[]
  t.after(()=>{for(const ws of clients)ws.terminate();app.stop()})
  app.web.listen(0,'127.0.0.1')
  await once(app.web,'listening')
  const url='ws://127.0.0.1:'+app.web.address().port+'/match'
  function advance(ms){
    while(ms>0){const d=Math.min(ms,100);ms-=d;clock+=d;app.tick()}
  }
  async function connect(hello){
    const ws=new WebSocket(url,{origin:'https://dfe-pocket-indoor-football.onrender.com'})
    clients.push(ws)
    const queue=[]
    let reader
    ws.on('message',raw=>{queue.push(JSON.parse(raw));reader?.()})
    await once(ws,'open')
    function send(m){ws.send(JSON.stringify(m))}
    async function take(type,match=()=>true){
      const deadline=Date.now()+2500
      for(;;){
        const index=queue.findIndex(m=>m.t===type&&match(m))
        if(index!==-1)return queue.splice(index,1)[0]
        await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(new Error('Missing '+type+' after '+hello.t+'; queued '+queue.map(m=>m.t+':'+m.g?.phase))),Math.max(1,deadline-Date.now()))
          reader=()=>{reader=null;clearTimeout(timer);resolve()}
        })
      }
    }
    const state=match=>take('state',match)
    async function flush(){send({t:'ping',stamp:clock});await take('pong',m=>m.stamp===clock)}
    send(hello)
    return {ws,send,take,state,flush}
  }
  const a=await connect({t:'create'})
  const host=await a.take('welcome')
  const lobby=await a.state()
  assert.equal(host.seat,0)
  assert.match(host.code,/^[A-HJ-NP-Z2-9]{6}$/)
  assert.equal(lobby.joined,false)
  assert.deepEqual(lobby.connected,[true,false])
  a.send({t:'vote',playId:lobby.playId,choice:1,on:true})
  await a.flush()
  const b=await connect({t:'join',code:host.code})
  const guest=await b.take('welcome')
  assert.equal(guest.seat,1)
  assert.notEqual(host.token,guest.token)
  async function both(match){
    const s=await a.state(match)
    assert.deepEqual(await b.state(m=>m.seq===s.seq),s)
    return s
  }
  const first=await both(s=>s.joined)
  assert.deepEqual(first.votes,[false,false])
  assert.deepEqual(first.connected,[true,true])
  assert(!JSON.stringify(first).includes(host.token))
  assert(!JSON.stringify(first).includes(guest.token))
  async function snap(state=first,attack=0,cover=0){
    const [off,def]=state.g.side?[b,a]:[a,b]
    const vote={t:'vote',on:true,playId:state.playId}
    off.send({...vote,choice:attack})
    await off.flush()
    def.send({...vote,choice:cover})
    await both(s=>s.playId===state.playId&&s.count===500)
    advance(500)
    return both(s=>s.playId===state.playId&&s.g.phase==='live')
  }
  return {a,b,connect,advance,both,snap,first,host,guest}
}

test('Two different seats only, shared room lifecycle, no joining a closed game',async t=>{
  const {a,b,connect,host}=await fixture(t)
  const third=await connect({t:'join',code:host.code})
  assert.equal((await third.take('error')).reason,'full')
  b.send({t:'leave'})
  for(const c of [a,b])assert.equal((await c.take('closed')).reason,'left')
  const retry=await connect({t:'join',code:host.code})
  assert.equal((await retry.take('error')).reason,'missing')
})

test('Both votes are required and play selection stays hidden until the snap',async t=>{
  const {a,b,both,first,advance}=await fixture(t)
  const vote={t:'vote',on:true,playId:first.playId}
  a.send({...vote,choice:2,aim:{x:271,y:154}})
  let s=await both(m=>m.votes[0])
  assert.deepEqual(s.votes,[true,false])
  assert.deepEqual(s.g,first.g)
  advance(1000)
  a.send({...vote,on:false})
  s=await both(m=>!m.votes[0])
  assert.equal(s.g.calls,0)
  b.send({...vote,choice:2,seat:0})
  s=await both(m=>m.votes[1])
  assert.deepEqual(s.g,first.g)
  assert.deepEqual(s.votes,[false,true])
  a.send({...vote,choice:1,aim:{x:220,y:182}})
  s=await both(m=>m.count===500)
  assert.equal(s.g.air,null)
  assert(!('aimPoint' in s.g||'play' in s.g))
  assert.equal(s.g.phase,'ready')
  advance(499)
  s=await both(m=>m.count>0&&m.count<500)
  assert.equal(s.g.calls,0)
  advance(1)
  s=await both(m=>m.g.phase==='live')
  assert.equal(s.g.calls,1)
  assert.equal(s.g.air.type,1)
  assert.deepEqual(s.g.air.to,{x:220,y:182})
})

test('Each socket moves its own brother, and only the offense may pass',async t=>{
  const {a,b,both,snap,advance}=await fixture(t)
  const s=await snap(),playId=s.playId
  b.send({t:'pass',playId,seat:0,x:0,y:1,score:[0,90]})
  a.send({t:'move',playId,seat:1,x:1,y:0})
  await Promise.all([a.flush(),b.flush()])
  advance(100)
  const m=await both(v=>v.g.elapsed>=.09)
  assert.equal(m.g.air,null)
  assert.deepEqual(m.g.score,[0,0])
  assert(m.g.kids[0].x>s.g.kids[0].x)
  assert(m.g.kids[1].y>s.g.kids[1].y)
  assert.equal(m.g.kids[1].x,s.g.kids[1].x)
  a.send({t:'pass',playId,x:1,y:0})
  assert.equal((await both(v=>v.g.passed)).g.air.type,1)
})

test('A burst into a support pole makes shared noise',async t=>{
  const {a,both,snap,advance}=await fixture(t)
  const s=await snap()
  a.send({t:'burst',playId:s.playId,x:-.52,y:-.86})
  const jump=await both(m=>m.g.kids[0].burst>0)
  assert(jump.g.noise>s.g.noise)
  advance(250)
  const impact=await both(m=>m.g.events.some(e=>e.what==='support pole'))
  assert(impact.g.noise>jump.g.noise+10)
})

test('Pause stops movement, rejects stale inputs and requires two votes to resume',async t=>{
  const {a,b,both,snap,advance}=await fixture(t)
  const s=await snap()
  advance(100)
  a.send({t:'pause',playId:s.playId})
  const paused=await both(m=>m.paused)
  advance(2100)
  b.send({t:'vote',playId:s.playId,on:true})
  await b.flush()
  const vote={t:'vote',on:true,playId:paused.playId}
  a.send(vote)
  const one=await both(m=>m.votes[0]&&m.paused)
  assert.deepEqual(one.votes,[true,false])
  assert.deepEqual(one.g.kids,paused.g.kids)
  b.send(vote)
  await both(m=>m.playId===paused.playId&&m.count>0)
  advance(500)
  const again=await both(m=>m.playId===paused.playId&&!m.count&&!m.paused)
  assert.equal(again.g.elapsed,paused.g.elapsed)
  assert.equal(again.g.calls,1)
  advance(100)
  assert((await both(m=>m.g.elapsed>paused.g.elapsed)).g.elapsed>paused.g.elapsed)
})

test('A disconnected player can reclaim only their own seat during the grace period',async t=>{
  const {a,b,guest,snap,connect,advance}=await fixture(t)
  await snap()
  advance(200)
  b.ws.terminate()
  const frozen=await a.state(m=>m.paused)
  assert.deepEqual(frozen.connected,[true,false])
  advance(1500)
  const third=await connect({t:'join',code:guest.code})
  assert.equal((await third.take('error')).reason,'full')
  const unknown=await connect({t:'resume',code:guest.code,token:'invalid'})
  assert.equal((await unknown.take('error')).reason,'expired')
  const c=await connect({t:'resume',code:guest.code,token:guest.token})
  assert.equal((await c.take('welcome')).seat,1)
  const resumed=await c.state()
  assert.deepEqual(resumed.connected,[true,true])
  assert.deepEqual(resumed.g.kids,frozen.g.kids)
  assert.deepEqual(resumed.g.score,frozen.g.score)
  assert.equal(resumed.paused,true)
  const fresh=await connect({t:'resume',code:guest.code,token:guest.token})
  assert.equal((await c.take('closed')).reason,'replaced')
  assert.equal((await fresh.take('welcome')).seat,1)
  assert.deepEqual((await fresh.state()).connected,[true,true])
})

test('A missing player cannot leave a room waiting forever',async t=>{
  const {a,b,advance}=await fixture(t,{grace:500})
  a.ws.terminate()
  await b.state(m=>!m.connected[0])
  advance(500)
  assert.equal((await b.take('closed')).reason,'expired')
})

test('Both clients see scores and possession changes. Rematch swaps the first offense',async t=>{
  const {a,b,both,first,snap,advance}=await fixture(t)
  let ready=first
  for(let j=0;j<3;j++){
    const start=await snap(ready)
    assert.equal(start.g.side,j%2)
    const defense=start.g.side?a:b
    defense.send({t:'move',playId:start.playId,x:0,y:1})
    await defense.flush()
    advance(4300)
    const point=await both(m=>m.g.calls===j+1&&['dead','over'].includes(m.g.phase))
    assert.deepEqual(point.g.score,[[7,0],[7,7],[14,7]][j])
    if(j===2){
      assert.equal(point.g.phase,'over')
      const rematch={t:'vote',playId:point.playId,on:true}
      a.send(rematch)
      assert.equal((await both(m=>m.votes[0]&&m.g.phase==='over')).round,1)
      b.send(rematch)
      const next=await both(m=>m.round===2)
      assert.equal(next.g.side,1)
      assert.deepEqual(next.g.score,[0,0])
      assert.equal(next.g.calls,0)
      assert.deepEqual(next.votes,[false,false])
    }else{
      assert.equal(point.g.phase,'dead')
      assert.equal(point.g.side,1-j%2)
      advance(1600)
      ready=await both(m=>m.g.phase==='ready'&&m.playId>point.playId)
    }
  }
})

test('Four stops turn the ball over, and votes from the previous play are ignored',async t=>{
  const {a,b,both,first,snap,advance}=await fixture(t)
  let huddle=first
  for(let down=1;down<=4;down++){
    const start=await snap(huddle)
    assert.equal(start.g.down,down)
    assert.equal(start.g.side,0)
    advance(3200)
    const stop=await both(m=>m.playId>start.playId&&m.g.phase==='dead')
    assert.equal(stop.g.lastTag,'tag')
    huddle=await both(m=>m.playId>stop.playId&&m.g.phase==='ready')
  }
  assert.deepEqual(huddle.g.score,[0,0])
  assert.equal(huddle.g.side,1)
  assert.equal(huddle.g.down,1)
  const stale={t:'vote',playId:first.playId,on:true,choice:2}
  a.send(stale);b.send(stale)
  await Promise.all([a.flush(),b.flush()])
  b.send({...stale,playId:huddle.playId})
  const pending=await both(m=>m.playId===huddle.playId&&m.votes[1])
  assert.deepEqual(pending.votes,[false,true])
  assert.equal(pending.count,0)
})

test('Pausing the countdown cancels the snap and returns both players to the huddle',async t=>{
  const {a,b,both,first,advance}=await fixture(t)
  const vote={t:'vote',playId:first.playId,on:true,choice:1}
  a.send(vote);b.send(vote)
  await both(m=>m.count>0)
  b.send({t:'pause',playId:first.playId})
  const paused=await both(m=>m.paused)
  assert.equal(paused.count,0)
  advance(1000)
  const resume={t:'vote',playId:paused.playId,on:true}
  a.send(resume);b.send(resume)
  const next=await both(m=>m.playId>paused.playId)
  assert.equal(next.g.phase,'ready')
  assert.equal(next.g.calls,0)
  assert.equal(next.count,0)
  assert.equal(next.paused,false)
  assert.deepEqual(next.votes,[false,false])
})
