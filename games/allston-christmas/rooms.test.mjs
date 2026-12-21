import test from 'node:test'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import WebSocket from 'ws'
import { makeServer } from './server.mjs'

async function fixture(t) {
  const server = makeServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const host = '127.0.0.1:' + server.address().port
  const clients = new Set()
  t.after(() => {
    clients.forEach(socket => socket.terminate())
    server.close()
  })
  async function connect() {
    const ws = new WebSocket('ws://' + host + '/ws', {origin:'http://' + host})
    clients.add(ws)
    const messages = []
    ws.on('message', data => messages.push(JSON.parse(data)))
    await once(ws, 'open')
    return {
      ws, send: msg => ws.send(JSON.stringify(msg)),
      async receive(type) {
        if (!messages.length) await once(ws, 'message', {signal:AbortSignal.timeout(2000)})
        const msg = messages.shift()
        assert.equal(msg.type, type)
        return msg
      }
    }
  }
  return {connect,url:'http://' + host}
}

test('health, dependency assets and restricted paths', async t => {
  const {url} = await fixture(t)
  const health = await fetch(url + '/healthz')
  assert.deepEqual(await health.json(), {ok:true,version:'1.0.0'})
  for (const file of ['display.woff2','body.woff2','matter.js']) {
    const response = await fetch(url + '/vendor/' + file + '?v=1', {method:'HEAD'})
    assert.equal(response.status, 200)
    assert.ok(Number(response.headers.get('content-length')) > 1000)
  }
  for (const file of ['server.mjs','package.json','%2e%2e%2fserver.mjs','vendor/ws.js']) {
    assert.equal((await fetch(url + '/' + file)).status, 404)
  }
  assert.equal((await fetch(url + '/', {method:'POST'})).status,405)
})

test('private room, synchronized start, relay, rematch and disconnect', async t => {
  const {connect} = await fixture(t)
  const a = await connect(), b = await connect(), spare = await connect()
  a.send({type:'create'})
  const {code,count,seat} = await a.receive('room')
  assert.match(code, /^[A-Z2-9]{5}$/)
  assert.equal(count,1)
  assert.equal(seat,0)
  a.send({type:'ready'})
  assert.equal((await a.receive('ready')).count,1)
  b.send({type:'join',code:code.toLowerCase()})
  assert.equal((await a.receive('room')).count,2)
  assert.equal((await b.receive('room')).seat,1)
  assert.equal((await b.receive('ready')).count,1)
  spare.send({type:'join',code})
  assert.match((await spare.receive('error')).message,/taken/)
  for (let round=0; round<2; round++) {
    b.send({type:'ready'})
    assert.equal((await a.receive('ready')).count,2)
    assert.equal((await b.receive('ready')).count,2)
    const start = await a.receive('start')
    assert.ok(start.seed > 0)
    assert.deepEqual(start,await b.receive('start'))
    const state = {type:'state',leg:1,progress:.3,value:750,speed:22}
    a.send({...state,progress:2})
    a.send({...state,extra:'unused'})
    assert.deepEqual(await b.receive('state'),state)
    b.send({type:'drop',id:'unknown'})
    b.send({type:'drop',id:'tv'})
    assert.deepEqual(await a.receive('drop'),{type:'drop',id:'tv'})
    a.send({type:'finish',score:200})
    a.send({type:'finish',score:5000})
    assert.equal((await b.receive('finish')).score,200)
    a.send({type:'ready'})
    assert.equal((await b.receive('ready')).count,1)
    assert.equal((await a.receive('ready')).count,1)
    b.send({type:'finish',score:120})
    assert.equal((await a.receive('finish')).score,120)
  }
  a.ws.close()
  await b.receive('left')
  spare.send({type:'join',code})
  assert.match((await spare.receive('error')).message,/not found/)
})
