import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {WebSocket} from 'ws';
import {createFishingServer} from '../server/index.mjs';
import {RoomManager} from '../server/rooms.mjs';

async function fixture(t,options={}) {
  const app=createFishingServer(options),address=await app.listen({host:'127.0.0.1',port:0}),clients=[];
  const base=`http://127.0.0.1:${address.port}`,url=`ws://127.0.0.1:${address.port}/ws`;
  t.after(async()=>{for(const client of clients)client.ws.terminate();await app.close();});
  async function client(socketOptions={}) {
    const ws=new WebSocket(url,socketOptions),messages=[],waiters=new Set();
    ws.on('error',()=>{});
    ws.on('message',raw=>{
      const packet=JSON.parse(raw.toString());messages.push(packet);
      for(const waiter of [...waiters])if(waiter.match(packet)) { clearTimeout(waiter.timer);waiters.delete(waiter);waiter.resolve(packet); }
    });
    const result={ws,messages,send:packet=>ws.send(JSON.stringify(packet)),wait:(match,timeout=3000)=>{
      const existing=messages.findLast(match);if(existing)return Promise.resolve(existing);
      return new Promise((resolve,reject)=>{
        const waiter={match,resolve,timer:setTimeout(()=>{waiters.delete(waiter);reject(new Error(`Timed out waiting for packet; recent types: ${messages.slice(-6).map(p=>p.type)}`));},timeout)};waiters.add(waiter);
      });
    }};
    clients.push(result);await once(ws,'open');return result;
  }
  return {app,base,url,client};
}

test('HTTP serves the game and module MIME types, provides a bounded public health check and hides server files',async t=>{
  const f=await fixture(t);
  const health=await fetch(`${f.base}/healthz`);assert.equal(health.status,200);
  const status=await health.json();assert.equal(status.ok,true);assert.equal(status.multiplayer,true);assert.equal(status.maxPlayers,6);
  assert.deepEqual(Object.keys(status).sort(),['connections','game','maxPlayers','multiplayer','ok','players','rooms','version']);
  const index=await fetch(f.base);assert.equal(index.status,200);assert.match(index.headers.get('content-type'),/text\/html/);assert.match(await index.text(),/Tight Lines/);
  const module=await fetch(`${f.base}/sim.mjs`);assert.equal(module.status,200);assert.match(module.headers.get('content-type'),/javascript/);
  const head=await fetch(`${f.base}/sim.mjs`,{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');assert.ok(Number(head.headers.get('content-length'))>0);
  for(const route of ['/server/rooms.mjs','/package.json','/.git/config','/%2e%2e%2fpackage.json','/does-not-exist'])assert.equal((await fetch(f.base+route)).status,404,route);
  assert.equal((await fetch(`${f.base}/ws`)).status,426);
  assert.equal((await fetch(f.base,{method:'POST'})).status,405);
});

test('real sockets share server movement, isolate rooms, protect private tokens, migrate the host and resume one identity',async t=>{
  const f=await fixture(t),a=await f.client(),b=await f.client(),other=await f.client();
  a.send({type:'create',name:'Host',locationId:'lake'});const aw=await a.wait(p=>p.type==='welcome');
  b.send({type:'join',name:'Guest',code:aw.room.code});const bw=await b.wait(p=>p.type==='welcome');
  other.send({type:'create',name:'Other water',locationId:'coast'});const ow=await other.wait(p=>p.type==='welcome');
  assert.notEqual(aw.room.code,ow.room.code);assert.equal(bw.room.players.length,2);
  assert.equal(JSON.stringify(bw).includes(aw.token),false);
  assert.equal(bw.players[0].id,aw.playerId);assert.notEqual(aw.state.player.x,bw.state.player.x);
  const initialX=aw.state.player.x;
  a.send({type:'input',seq:1,moveX:-1,moveY:0,aimX:1,aimY:0,playerId:bw.playerId,x:100000,y:100000});
  const moved=await b.wait(p=>p.type==='snapshot'&&p.players.some(q=>q.id===aw.playerId&&q.player.x<initialX-2));
  assert.equal(moved.state.player.x,bw.state.player.x);assert.equal(moved.players.find(q=>q.id===aw.playerId).player.y,aw.state.player.y);
  a.send({type:'input',seq:2,moveX:0,moveY:0,aimX:1,aimY:0});
  const isolated=await other.wait(p=>p.type==='snapshot');assert.equal(isolated.players.length,0);assert.equal(isolated.state.locationId,'coast');
  b.send({type:'travel',locationId:'river'});assert.equal((await b.wait(p=>p.type==='error'&&p.code==='HOST_ONLY')).code,'HOST_ONLY');
  b.send({type:'action',action:'_landFish',value:{value:999999,score:999999}});
  assert.equal((await b.wait(p=>p.type==='error'&&p.code==='BAD_ACTION')).code,'BAD_ACTION');
  b.send({type:'catch',catch:{weight:99999,value:99999}});await b.wait(p=>p.type==='error'&&p.code==='BAD_MESSAGE');
  b.send({type:'input',seq:5,moveX:0,moveY:0,aimX:0,aimY:1});
  const clean=await b.wait(p=>p.type==='snapshot'&&p.ack===5);assert.equal(clean.state.lastCatch,null);assert.equal(clean.state.competition,null);
  assert.equal(JSON.stringify(clean).includes('"token"'),false);
  a.ws.terminate();
  await b.wait(p=>p.type==='snapshot'&&p.room.hostId===bw.playerId&&p.room.players.some(q=>q.id===aw.playerId&&!q.connected));
  const resumed=await f.client();resumed.send({type:'resume',code:aw.room.code,playerId:aw.playerId,token:aw.token});
  const rw=await resumed.wait(p=>p.type==='welcome');assert.equal(rw.playerId,aw.playerId);assert.equal(rw.room.hostId,bw.playerId);assert.equal(rw.ack,-1);
  resumed.send({type:'input',seq:0,moveX:0,moveY:0,aimX:1,aimY:0});await resumed.wait(p=>p.type==='snapshot'&&p.ack===0);
  const replacedClosed=once(resumed.ws,'close'),replacement=await f.client();
  replacement.send({type:'resume',code:aw.room.code,playerId:aw.playerId,token:aw.token});
  const replacementWelcome=await replacement.wait(p=>p.type==='welcome');assert.equal(replacementWelcome.room.players.length,2);
  assert.equal((await replacedClosed)[0],4001);
  b.send({type:'travel',locationId:'offshore'});
  await replacement.wait(p=>p.type==='snapshot'&&p.state.locationId==='offshore');
  assert.equal((await fetch(`${f.base}/healthz`).then(r=>r.json())).rooms,2);
  const leftClosed=once(replacement.ws,'close');replacement.send({type:'leave'});await replacement.wait(p=>p.type==='left');assert.equal((await leftClosed)[0],1000);
  await b.wait(p=>p.type==='snapshot'&&p.room.players.length===1);
  const expired=await f.client();expired.send({type:'resume',code:aw.room.code,playerId:aw.playerId,token:aw.token});
  assert.equal((await expired.wait(p=>p.type==='error')).code,'SESSION_EXPIRED');
});

test('WebSocket Origin checks permit the current host and explicitly configured mirrors only',async t=>{
  const f=await fixture(t,{allowedOrigins:'https://allowed.example, *, https://other.example/unsafe-path'});
  const same=await f.client({origin:f.base}),mirror=await f.client({origin:'https://allowed.example'});
  same.send({type:'ping',t:1});assert.equal((await same.wait(p=>p.type==='pong')).t,1);
  mirror.send({type:'ping',t:2});assert.equal((await mirror.wait(p=>p.type==='pong')).t,2);
  for(const options of [
    {origin:'https://untrusted.example'},
    {origin:'https://other.example'},
    {origin:'https://allowed.example.attacker.test'},
    {origin:'https://untrusted.example',headers:{'x-forwarded-host':'untrusted.example'}},
  ])await assert.rejects(f.client(options),/Unexpected server response: 403/);
});

test('malformed JSON, binary payloads, oversized frames and request floods close actual sockets cleanly',async t=>{
  const f=await fixture(t,{manager:new RoomManager({rateLimit:5})});
  const malformed=await f.client(),malformedClose=once(malformed.ws,'close');malformed.ws.send('{');
  assert.equal((await malformed.wait(p=>p.type==='error')).code,'BAD_JSON');assert.equal((await malformedClose)[0],1007);
  const binary=await f.client(),binaryClose=once(binary.ws,'close');binary.ws.send(Buffer.from('hello'));
  assert.equal((await binaryClose)[0],1003);
  const oversized=await f.client(),oversizedClose=once(oversized.ws,'close');oversized.ws.send('x'.repeat(9000));
  assert.equal((await oversizedClose)[0],1009);
  const flood=await f.client(),floodClose=once(flood.ws,'close');for(let i=0;i<6;i++)flood.send({type:'ping',t:i});
  assert.equal((await flood.wait(p=>p.type==='error')).code,'RATE_LIMIT');assert.equal((await floodClose)[0],4008);
  assert.equal((await fetch(`${f.base}/healthz`).then(r=>r.json())).ok,true);
});

test('graceful shutdown tells connected clients to reconnect and closes the listening server',async t=>{
  const f=await fixture(t),c=await f.client();c.send({type:'create',name:'Host'});await c.wait(p=>p.type==='welcome');
  const closed=once(c.ws,'close'),notice=c.wait(p=>p.type==='server-closing');
  await f.app.close();assert.match((await notice).message,/restart/);assert.equal((await closed)[0],1012);
  assert.equal(f.app.server.listening,false);assert.deepEqual(f.app.manager.stats(),{rooms:0,players:0,connections:0});
});

test('CLI accepts preview host and port flags, uses the selected port and handles SIGTERM',async t=>{
  const child=spawn(process.execPath,['server/index.mjs','--host','127.0.0.1','--port','0','--strictPort'],{cwd:new URL('..',import.meta.url),stdio:['ignore','pipe','pipe']});
  t.after(()=>{if(child.exitCode===null)child.kill('SIGKILL');});
  const address=await new Promise((resolve,reject)=>{
    let output='';const timeout=setTimeout(()=>reject(new Error('CLI never started')),3000);
    child.stdout.on('data',chunk=>{output+=chunk;const match=output.match(/listening on 127\.0\.0\.1:(\d+)/);if(match){clearTimeout(timeout);resolve(`http://127.0.0.1:${match[1]}`);}});
    child.once('error',error=>{clearTimeout(timeout);reject(error);});
    child.once('exit',code=>{if(code){clearTimeout(timeout);reject(new Error(`CLI exited ${code}`));}});
  });
  assert.equal((await fetch(`${address}/healthz`)).status,200);
  const exited=once(child,'exit');child.kill('SIGTERM');assert.equal((await exited)[0],0);
  const invalid=spawn(process.execPath,['server/index.mjs','--port','70000'],{cwd:new URL('..',import.meta.url),stdio:'ignore'});
  assert.equal((await once(invalid,'exit'))[0],1);
});
