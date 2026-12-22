// Exercise the actual browser client against a listening server. Only the
// server clock is accelerated. Steering and throttle cause the crash.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once,EventEmitter} from 'node:events';
import WebSocket from 'ws';
import {RoomClient,RaceFeed,localSlots} from '../public/network.js';
import {Race} from '../public/sim.js';
import {tracks} from '../public/tracks.js';
import {createRaceServer} from './server.mjs';

globalThis.WebSocket??=WebSocket; // Node 20 fallback.

function driver(url){
  const events=new EventEmitter(),links=[],errors=[],hits=[];
  let feed;
  const client=new RoomClient(url,{
    error:msg=>errors.push(msg),
    link:status=>links.push(status),
    room:room=>{
      if(room.grid.length&&!feed){
        const race=new Race(tracks[room.settings.track],{...room.settings,count:room.grid.length});
        race.onImpact=hit=>hits.push(hit);
        feed=new RaceFeed(race,localSlots(room.grid,client.id));
      }
      events.emit('room',room);
    },
    state:msg=>{
      feed.push(msg);
      feed.sample();
      events.emit('state',msg);
    }
  });
  // A pong confirms that all prior driver messages reached the server.
  async function flush(){
    const socket=client.socket;
    const onMessage=event=>{
      const packet=JSON.parse(event.data);
      if(packet.type==='pong' && packet.t===-1)events.emit('flushed');
    };
    socket.addEventListener('message',onMessage);
    try{
      const response=next('flushed');
      client.send({type:'ping',t:-1});
      await response;
    }finally{socket.removeEventListener('message',onMessage)}
  }
  const next=async type=>(await once(events,type,{signal:AbortSignal.timeout(3000)}))[0];
  return {client,links,errors,hits,flush,next,get cars(){return feed.race.cars}};
}

test('Two RoomClients drive, see the same crash, reconnect and call for repairs',async t=>{
  let now=0;
  const app=createRaceServer({automatic:false,clock:()=>now,countdown:.1});
  app.server.listen(0,'127.0.0.1');
  await once(app.server,'listening');
  const url='ws://127.0.0.1:'+app.server.address().port+'/ws';
  const host=driver(url),guest=driver(url);
  t.after(async()=>{host.client.leave();guest.client.leave();await app.close()});
  const nextBoth=type=>Promise.all([host.next(type),guest.next(type)]);
  const step=async()=>{
    const frames=nextBoth('state');
    now+=100;
    app.tick();
    const [a,b]=await frames;
    assert.deepEqual(a,b);
    return a;
  };

  host.client.connect({type:'create',name:'Alex',car:1,settings:{track:0,laps:1,damage:true}});
  await host.next('room');
  guest.client.connect({type:'join',name:'Blake',car:5,code:host.client.code});
  await nextBoth('room');
  assert.ok(host.client.host && !guest.client.host);
  host.client.send({type:'start'});
  await nextBoth('state');
  assert.equal((await step()).phase,'race');
  const drive=async steer=>{
    guest.client.controls({gas:1,steer},false,true);
    await guest.flush();
  };
  for(let i=0;i<20;++i){
    if(i%10===0)await drive(0);
    await step();
  }
  assert.ok(guest.cars[0].speed>5);
  assert.equal(host.cars[0].speed,0);
  assert.equal(host.cars[1].speed,guest.cars[0].speed);
  for(let i=0;i<30&&!guest.cars[0].damage;++i){
    if(i%10===0)await drive(1);
    await step();
  }
  const {wear,damage}=guest.cars[0];
  assert.ok(damage>0 && wear.right>0 && wear.wheels[1]>0);
  assert.deepEqual(host.cars[1].wear,wear);
  assert.ok(guest.hits.length>0);
  assert.deepEqual(host.hits,[]);

  const {id,code}=guest.client;
  guest.client.socket.close();
  const lost=await host.next('room');
  assert.equal(lost.players.find(p=>p.id===id).connected,false);
  const resumed=await guest.next('state');
  assert.equal(resumed.phase,'race');
  assert.equal(guest.client.id,id);
  assert.equal(guest.client.code,code);
  assert.ok(guest.links.includes('reconnecting'));
  assert.equal(guest.links.at(-1),'online');
  assert.deepEqual(guest.cars[0].wear,wear);
  guest.client.action('service');
  await guest.flush();
  await step();
  assert.ok(guest.cars[0].serviceTime>0);
  assert.equal(guest.cars[0].serviceTime,host.cars[1].serviceTime);
  assert.equal(host.cars[0].serviceTime,0);
  assert.deepEqual([...host.errors,...guest.errors],[]);
});
