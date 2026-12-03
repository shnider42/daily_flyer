import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {WebSocket} from 'ws';
import {GameSession} from '../public/network.mjs';
import {RODS,COMPETITIONS} from '../public/data.mjs';
import {RoomManager} from '../server/rooms.mjs';
import {createFishingServer} from '../server/index.mjs';

test('two facade clients fish, compete, and recover their seats over real WebSockets',async t=>{
  const failures=[],app=createFishingServer({manager:new RoomManager({rng:()=>.27}),snapshotMs:20,logger:{error:(...args)=>failures.push(args)}});
  const address=await app.listen({host:'127.0.0.1',port:0});
  const options={serverUrl:`http://127.0.0.1:${address.port}`,WebSocketImpl:WebSocket,storage:null,connectTimeout:3000};
  const host=new GameSession({...options,save:{credits:800}}),guest=new GameSession(options),clients=[host,guest];
  t.after(async()=>{for(const client of clients)client.destroy();await app.close();});
  const until=async(predicate,label)=>{
    const deadline=Date.now()+2500;
    while(!predicate()){
      if(Date.now()>deadline)assert.fail(`Timed out waiting for ${label}`);
      for(const client of clients)client.step(.01);
      await delay(10);
    }
  };
  const room=await host.createRoom({name:'Harbor',locationId:'lake'}),hostId=host.playerId;
  await guest.joinRoom({name:'River',code:room.code});
  await until(()=>host.peers.length===1&&guest.peers.length===1,'both live peers');
  assert.equal(host.room.players.length,2);assert.equal(host.peers[0].name,'River');assert.equal(guest.peers[0].name,'Harbor');
  assert.equal(host.isHost,true);assert.equal(guest.isHost,false);assert.equal(guest.travel('river'),false);
  assert.equal(host.save.ownedRods.length,RODS.length);assert.ok(host.serialize().ownedRods.length<RODS.length);

  const upgrade=RODS.find(rod=>!rod.starter&&rod.methodId===host.state.methodId);
  assert.equal(host.equipRod(upgrade.id),true);await until(()=>host.state.rodId===upgrade.id,'authoritative tackle acknowledgement');
  assert.equal(host.beginPrimary(),true);await until(()=>host.state.phase==='casting','charging the cast');
  assert.equal(host.endPrimary(),true);await until(()=>host.state.phase==='waiting','server cast landing in water');
  assert.ok(host.state.bobber);assert.equal(host.cancelCast(),true);await until(()=>host.state.phase==='ready','line retrieval');

  assert.equal(host.startCompetition(COMPETITIONS[0].id),true);
  await until(()=>host.state.competition?.status==='countdown'&&guest.state.competition?.status==='countdown','shared event countdown');
  assert.equal(host.state.competition.simulated,false);assert.equal(guest.beginPrimary(),false);
  const authoritativeRoom=app.manager.rooms.get(room.code);
  for(let i=0;i<21;i++)app.manager.tick(.25);
  app.manager.broadcast(authoritativeRoom);
  await until(()=>host.state.competition?.status==='active'&&guest.state.competition?.status==='active','shared live event');
  assert.equal(host.getCompetitionStandings().length,2);assert.equal(guest.getCompetitionStandings().filter(row=>row.player).length,1);
  assert.equal(host.endCompetition(),true);await until(()=>!host.state.competition&&!guest.state.competition,'ending the shared event');

  host._socket.terminate();
  await until(()=>!host.connected,'transport interruption');
  await until(()=>host.connected&&host.playerId===hostId,'authenticated reconnection');
  assert.equal(authoritativeRoom.players.size,2);assert.equal(host.playerId,hostId);assert.equal(host.state.reelHeld,false);
  await until(()=>guest.isHost,'host transfer after disconnection');
  assert.equal(host.isHost,false);assert.equal(host.save.credits,800);assert.deepEqual(failures,[]);
});
