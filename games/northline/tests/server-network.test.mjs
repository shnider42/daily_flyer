import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {WebSocket} from '../server/node_modules/ws/wrapper.mjs';
import {makeServer, listenOptions} from '../server/index.mjs';

async function client(url,options={}) {
  const socket=new WebSocket(url,options),messages=[],waiters=new Set();
  socket.on('error',()=>{});
  socket.on('message',raw=>{const message=JSON.parse(raw);messages.push(message);for(const resolve of waiters)resolve();});
  await once(socket,'open');
  return {socket,messages,send:data=>socket.send(typeof data==='string'?data:JSON.stringify(data)),async next(type,accept=()=>true){
    const deadline=Date.now()+2500;
    while(Date.now()<deadline){const index=messages.findIndex(m=>m.type===type&&accept(m));if(index>=0)return messages.splice(index,1)[0];await new Promise(resolve=>{const timer=setTimeout(()=>{waiters.delete(wake);resolve();},Math.max(1,deadline-Date.now()));const wake=()=>{clearTimeout(timer);waiters.delete(wake);resolve();};waiters.add(wake);});}
    throw new Error(`Timed out waiting for ${type}`);
  }};
}

async function run(t,options={}) {
  const server=await makeServer({port:0,host:'127.0.0.1',...options});
  const ws=`ws://127.0.0.1:${server.address().port}/ws`,http=`http://127.0.0.1:${server.address().port}`;
  t.after(()=>server.close());return {server,ws,http};
}

test('HTTP health and bundled game serve correctly without exposing server source or filesystem paths',async t=>{
  const {http}=await run(t);
  const health=await fetch(`${http}/healthz`);assert.equal(health.status,200);assert.equal((await health.json()).protocol,1);
  const home=await fetch(http);assert.equal(home.status,200);assert.match(await home.text(),/NORTHLINE/);
  const source=await fetch(`${http}/app.mjs`);assert.equal(source.headers.get('content-type'),'text/javascript; charset=utf-8');
  assert.equal((await fetch(`${http}/../server/package.json`)).status,404);
  assert.equal((await fetch(`${http}/%2e%2e%2fserver/package.json`)).status,403);
  assert.equal((await fetch(`${http}/ws`)).status,426);
});

test('two real WebSockets create, join, synchronize input, migrate host, resume and return to lobby',async t=>{
  const {server,ws}=await run(t),host=await client(ws),guest=await client(ws);
  host.send({type:'create',name:'One',car:'metro',options:{mode:'cruise',track:'harbor',laps:3}});
  const welcome=await host.next('welcome'),code=welcome.code;
  guest.send({type:'join',code,name:'Two',car:'vector'});const guestWelcome=await guest.next('welcome');
  guest.send({type:'ready',ready:true});await host.next('room',m=>m.room.players.some(p=>p.id===guestWelcome.id&&p.ready));
  host.send({type:'start'});const first=await host.next('snapshot',m=>m.phase==='racing');
  const guestFirst=await guest.next('snapshot',m=>m.phase==='racing');assert.deepEqual(first.cars.map(c=>c.id),guestFirst.cars.map(c=>c.id));
  assert.equal(first.traffic.length,8);
  host.send({type:'input',seq:1,input:{throttle:1,steer:.2}});
  const moved=await guest.next('snapshot',m=>m.cars.some(c=>c.id===welcome.id&&c.ack===1&&c.state.speed>2));
  assert.ok(moved.cars.find(c=>c.id===welcome.id).state.x!==first.cars.find(c=>c.id===welcome.id).state.x);
  host.socket.terminate();
  await guest.next('room',m=>m.room.hostId===guestWelcome.id);
  const rejoined=await client(ws);rejoined.send({type:'resume',code,token:welcome.token});
  assert.equal((await rejoined.next('welcome')).id,welcome.id);assert.equal((await rejoined.next('snapshot')).cars.length,2);
  guest.send({type:'lobby'});assert.equal((await rejoined.next('room',m=>m.room.phase==='lobby')).room.phase,'lobby');
  assert.equal(server.game.rooms.size,1);
});

test('socket transport rejects malformed/binary/oversized messages and limits input flood',async t=>{
  const {ws}=await run(t);
  const c=await client(ws);c.send('{broken');assert.equal((await c.next('error')).code,'BAD_MESSAGE');
  c.socket.send(Buffer.from([1,2,3]));assert.equal((await c.next('error')).code,'BAD_MESSAGE');
  c.send({type:'create'});await c.next('welcome');
  const closed=once(c.socket,'close');for(let i=0;i<130;i++)c.send({type:'input',seq:i,input:{throttle:1}});
  const rate=await c.next('error',m=>m.code==='RATE_LIMIT');assert.equal(rate.recoverable,false);assert.equal((await closed)[0],1008);
  const large=await client(ws),largeClosed=once(large.socket,'close');large.send('x'.repeat(3000));assert.equal((await largeClosed)[0],1009);
});

test('configured browser origin allowlist is enforced at the WebSocket upgrade',async t=>{
  const {ws}=await run(t,{allowedOrigins:['https://game.example']});
  const denied=new WebSocket(ws,{origin:'https://unrelated.example'});denied.on('error',()=>{});
  const [response]=await new Promise(resolve=>denied.on('unexpected-response',(_request,response)=>{resolve([response]);response.resume();denied.terminate();}));
  assert.equal(response.statusCode,403);
  const allowed=await client(ws,{origin:'https://game.example'});allowed.send({type:'create'});assert.ok((await allowed.next('welcome')).code);
});


test('managed preview CLI flags select requested host and port while Render PORT remains the default',()=>{
  assert.deepEqual(listenOptions(['--host','127.0.0.1','--port','4173','--strictPort'],{PORT:'10000'}),{host:'127.0.0.1',port:4173});
  assert.deepEqual(listenOptions([],{PORT:'10000'}),{host:'0.0.0.0',port:10000});
  assert.deepEqual(listenOptions(['--host=127.0.0.1','--port=4174'],{}),{host:'127.0.0.1',port:4174});
  assert.throws(()=>listenOptions(['--port','70000'],{}));assert.throws(()=>listenOptions(['--port'],{}));
});
