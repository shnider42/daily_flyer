import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {makeServer} from '../server/index.mjs';
import {createGame} from '../server/game.mjs';
import {OnlineClient} from '../public/online-client.mjs';
const require=createRequire(new URL('../server/package.json',import.meta.url));
const WebSocket=require('ws');
const waitFor=async(predicate,message,timeout=2500)=>{
  const deadline=Date.now()+timeout;
  while(!predicate()){if(Date.now()>deadline)throw Error(message);await new Promise(resolve=>setTimeout(resolve,5));}
};
function client(url){
  const snapshots=[],errors=[],statuses=[],values=new Map();
  const instance=new OnlineClient({url,WebSocketImpl:WebSocket,storage:{getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)},onSnapshot:value=>snapshots.push(value),onError:value=>errors.push(value),onStatus:value=>statuses.push(value)});
  return{instance,snapshots,errors,statuses};
}

test('real transport creates a two-player race, synchronizes authority, recovers, reconnects, and transfers the host', {timeout:8000}, async t=>{
  let simulationNow=Date.now();const server=await makeServer({port:0,host:'127.0.0.1',autoTick:false,game:createGame({clock:()=>simulationNow})});
  const url=`ws://127.0.0.1:${server.address().port}/ws`,a=client(url),b=client(url),host=a.instance,guest=b.instance;
  t.after(async()=>{host.leave();guest.leave();await server.close();});
  host.create({name:'Host',car:'metro',options:{mode:'race',track:'harbor',laps:1}});
  await waitFor(()=>host.room?.players.length===1,'host room did not open');const code=host.room.code,originalId=host.id;
  guest.join({code,name:'Guest',car:'sprite'});await waitFor(()=>host.room?.players.length===2&&guest.room?.players.length===2,'guest did not join both views');
  guest.ready(true);await waitFor(()=>host.room.players.find(p=>p.id===guest.id)?.ready,'ready flag not synchronized');
  host.start();await waitFor(()=>a.snapshots.at(-1)?.phase==='countdown'&&b.snapshots.at(-1)?.phase==='countdown','shared countdown not received');
  for(let i=0;i<91;i++){simulationNow+=1000/30;server.game.tick(1/30,simulationNow);}
  server.game.broadcastSnapshots(simulationNow);await waitFor(()=>a.snapshots.at(-1)?.phase==='racing'&&b.snapshots.at(-1)?.phase==='racing','shared race did not start');
  const initial=a.snapshots.at(-1).cars.find(c=>c.id===host.id).state;
  const seq=host.sendInput({throttle:1,steer:.2});const serverRoom=server.game.rooms.get(code);
  await waitFor(()=>serverRoom.players.get(host.id).receivedSeq===seq,'server did not receive game input');
  for(let i=0;i<8;i++){simulationNow+=1000/30;server.game.tick(1/30,simulationNow);}
  server.game.broadcastSnapshots(simulationNow);
  await waitFor(()=>a.snapshots.at(-1)?.cars.find(c=>c.id===host.id)?.ack===seq&&b.snapshots.at(-1)?.cars.find(c=>c.id===host.id)?.ack===seq,'ack did not reach both players');
  const selfA=a.snapshots.at(-1).cars.find(c=>c.id===host.id),selfB=b.snapshots.at(-1).cars.find(c=>c.id===host.id);
  assert.deepEqual(selfA.state,selfB.state);assert.ok(Math.hypot(selfA.state.x-initial.x,selfA.state.y-initial.y)>1,'actual authority should move from host controls');
  assert.equal(a.snapshots.at(-1).cars.find(c=>c.id===guest.id).car,'sprite');
  host.recover();await waitFor(()=>a.snapshots.at(-1)?.cars.find(c=>c.id===host.id)?.penalty===4,'recovery penalty not broadcast');
  assert.equal(a.snapshots.at(-1).cars.find(c=>c.id===host.id).ack,seq,'recovery must acknowledge cancelled controls');
  const peer=[...server.peers].find(p=>p.playerId===host.id);peer.socket.terminate();
  await waitFor(()=>!host.connected&&guest.room?.hostId===guest.id,'disconnect did not transfer host');
  await waitFor(()=>host.connected&&host.room?.players.find(p=>p.id===originalId)?.connected,'automatic token reconnect failed');
  assert.equal(host.id,originalId);assert.equal(host.room.code,code);assert.equal(host.room.hostId,guest.id,'reconnection should not seize host from the new host');
  assert.ok(a.statuses.some(s=>s.state==='reconnecting'));
  guest.returnLobby();await waitFor(()=>host.room?.phase==='lobby'&&guest.room?.phase==='lobby','new host could not return the room to lobby');
  assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});

test('a cruise accepts late joins and shares traffic while an explicit departure removes its car', {timeout:5000}, async t=>{
  let simulationNow=Date.now();const server=await makeServer({port:0,host:'127.0.0.1',autoTick:false,game:createGame({clock:()=>simulationNow})});
  const url=`ws://127.0.0.1:${server.address().port}/ws`,a=client(url),b=client(url),host=a.instance,guest=b.instance;
  t.after(async()=>{host.leave();guest.leave();await server.close();});
  host.create({name:'Cruiser',car:'kestrel',options:{mode:'cruise',track:'harbor',laps:3}});
  await waitFor(()=>host.room,'cruise room not created');host.start();await waitFor(()=>a.snapshots.at(-1)?.phase==='racing','solo cruise did not start');
  assert.equal(a.snapshots.at(-1).traffic.length,8);assert.equal(a.snapshots.at(-1).track,'city');
  guest.join({code:host.room.code,name:'Late friend',car:'vector'});await waitFor(()=>guest.room&&b.snapshots.at(-1)?.cars.length===2,'late join did not receive cruise authority');
  const guestId=guest.id;server.game.broadcastSnapshots(simulationNow);await waitFor(()=>a.snapshots.at(-1)?.cars.length===2,'host did not see late join');
  guest.leave();await waitFor(()=>host.room?.players.length===1,'departure not removed from roster');server.game.broadcastSnapshots(simulationNow);
  await waitFor(()=>a.snapshots.at(-1)?.cars.length===1,'departed cruiser remained on the road');assert.equal(a.snapshots.at(-1).cars.some(c=>c.id===guestId),false);
  assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});
