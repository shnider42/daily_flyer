import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomManager,cleanName,cleanCode} from '../server/rooms.mjs';
import {COMPETITIONS,LOCATIONS,RODS} from '../public/data.mjs';
import {scoreCatches} from '../public/sim.mjs';
import {getTerrain} from '../public/world.mjs';

function harness(options={}) {
  let now=0;
  const manager=new RoomManager({now:()=>now,rng:()=>.27,rateLimit:10000,...options});
  const clients=[];
  function client() {
    const messages=[],closed=[];
    const connection=manager.connect({send:message=>messages.push(JSON.parse(JSON.stringify(message))),close:(code,reason)=>closed.push({code,reason})});
    const result={connection,messages,closed,send:message=>manager.handle(connection,message),action:(action,value)=>manager.handle(connection,{type:'action',action,value}),last:type=>messages.findLast(m=>m.type===type)};
    clients.push(result);return result;
  }
  function create(name='Host',locationId='lake') { const c=client();assert.equal(c.send({type:'create',name,locationId}),true);return c; }
  function join(host,name='Guest') { const c=client();assert.equal(c.send({type:'join',code:host.connection.room.code,name}),true);return c; }
  function advance(seconds,{inputs=true,act=()=>{}}={}) {
    const steps=Math.ceil(seconds/.05);
    for(let i=0;i<steps;i++) {
      now+=50;act();
      if(inputs)for(const c of clients) {
        const p=c.connection.player;
        if(p)c.send({type:'input',seq:p.seq+1,moveX:p.move.x,moveY:p.move.y,aimX:Math.cos(p.game.state.player.angle),aimY:Math.sin(p.game.state.player.angle)});
      }
      manager.tick(.05);
    }
  }
  return {manager,client,create,join,advance,now:()=>now,setTime:value=>{now=value;}};
}
function assist(c) {
  const s=c.connection.player.game.state;
  if(s.phase==='waiting') {
    if(s.methodId==='spin'&&!s.reelHeld)c.action('beginPrimary');
    if(s.methodId!=='troll')c.action('technique');
  } else if(s.phase==='bite') { c.action('endPrimary');c.action('beginPrimary'); }
  else if(s.phase==='fighting') {
    if(s.tension>.65)c.action('endPrimary');
    else if(s.tension<.32&&!s.reelHeld)c.action('beginPrimary');
    if(s.tension<.55)c.action('technique');
  }
}
function landOne(h,c,limit=55) {
  c.action('beginPrimary');h.advance(.2);c.action('endPrimary');
  const player=c.connection.player;
  for(let elapsed=0;elapsed<limit;elapsed+=.05) {
    h.advance(.05,{act:()=>assist(c)});
    if(player.game.state.phase==='landed')return player.game.state.lastCatch;
  }
  assert.fail(`No catch at ${player.game.state.locationId}: ${player.game.state.phase}, ${player.game.state.message}`);
}

test('rooms use unambiguous invite codes, sanitized names, distinct spawn positions and equal tackle access',()=>{
  const h=harness(),host=h.create('<b>Henri 🐟</b>'),room=host.connection.room;
  assert.match(room.code,/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  assert.equal(cleanCode(` ${room.code.slice(0,3)}-${room.code.slice(3).toLowerCase()} `),room.code);
  assert.equal(cleanName('  A\n B  '),'A B');
  const guest=h.join(host,'Guest');
  assert.equal(host.connection.player.name.includes('<'),false);
  assert.notDeepEqual(host.connection.player.game.state.player,guest.connection.player.game.state.player);
  assert.equal(new Set([...room.players.values()].map(p=>p.color)).size,2);
  assert.deepEqual(new Set(host.last('welcome').save.ownedRods),new Set(RODS.map(r=>r.id)));
  host.action('equipRod','lake-spin-pro');
  assert.equal(host.connection.player.game.state.rodId,'lake-spin-pro');
  assert.equal(host.connection.player.game.save.credits,150);
  assert.equal(h.manager.stats().players,2);
});

test('input is socket bound, normalized and sequence checked; stale controls cancel a charging cast',()=>{
  const h=harness(),host=h.create(),guest=h.join(host),p=host.connection.player,q=guest.connection.player;
  const origin={...p.game.state.player},other={...q.game.state.player};
  host.send({type:'input',seq:10,moveX:-300,moveY:0,aimX:1,aimY:0,playerId:q.id,x:99999,y:-99999,score:99999});
  assert.deepEqual(p.move,{x:-1,y:0});
  h.advance(.1,{inputs:false});
  assert.ok(p.game.state.player.x<origin.x);
  assert.ok(Math.abs(p.game.state.player.x-origin.x)<30);
  assert.deepEqual(q.game.state.player,other);
  assert.equal(host.send({type:'input',seq:9,moveX:1,moveY:0}),false);
  assert.deepEqual(p.move,{x:-1,y:0});
  host.send({type:'input',seq:11,moveX:Infinity,moveY:'1',aimX:NaN,aimY:0});
  assert.deepEqual(p.move,{x:0,y:0});
  host.action('beginPrimary');assert.equal(p.game.state.phase,'casting');
  h.advance(1.3,{inputs:false});
  assert.equal(p.game.state.phase,'ready');assert.equal(p.game.state.bobber,null);assert.equal(p.game.state.reelHeld,false);
  assert.equal(getTerrain('lake',p.game.state.player.x,p.game.state.player.y).walkable,true);
});

test('validation rejects forged results, arbitrary methods, inherited object keys, nonnumeric values and foreign host commands',()=>{
  const h=harness(),host=h.create(),guest=h.join(host),p=host.connection.player;
  for(const value of ['__proto__','constructor','toString',{},null]) {
    const c=h.client();assert.equal(c.send({type:'create',locationId:value||'constructor'}),false);assert.equal(c.last('error').code,'BAD_LOCATION');
    assert.equal(host.action('equipRod',value),false);assert.equal(host.last('error').code,'BAD_TACKLE');
    assert.equal(host.action('equipBait',value),false);assert.equal(host.last('error').code,'BAD_TACKLE');
    assert.equal(host.send({type:'startCompetition',id:value}),false);assert.equal(host.last('error').code,'BAD_EVENT');
  }
  for(const action of ['_landFish','buyRod','serialize','startCompetition','setMove'])assert.equal(host.action(action,999999),false);
  assert.equal(host.send({type:'catch',catch:{weight:99999,value:99999}}),false);
  assert.equal(host.send({type:'score',score:99999}),false);
  assert.equal(host.action('setDrag','0.8'),false);
  assert.equal(host.action('setDrag',NaN),false);
  host.action('setDrag',9999);assert.equal(p.game.state.drag,.9);
  host.action('setDrag',-9999);assert.equal(p.game.state.drag,.2);
  assert.equal(guest.send({type:'travel',locationId:'coast'}),false);assert.equal(guest.last('error').code,'HOST_ONLY');
  assert.equal(guest.send({type:'startCompetition',id:'lake-three'}),false);
  assert.equal(guest.send({type:'endCompetition'}),false);
  assert.equal(p.game.save.totalCaught,0);assert.equal(p.game.save.credits,150);
  assert.equal(p.game.state.locationId,'lake');
});

test('neutral cancels a pending cast while a normal release casts; travel waits for everyone to retrieve',()=>{
  const h=harness(),host=h.create(),guest=h.join(host),p=host.connection.player;
  host.action('beginPrimary');h.advance(.2);host.action('neutral');
  assert.equal(p.game.state.phase,'ready');assert.equal(p.game.state.bobber,null);
  guest.action('beginPrimary');h.advance(.2);guest.action('endPrimary');
  assert.equal(guest.connection.player.game.state.phase,'waiting');
  assert.equal(host.send({type:'travel',locationId:'fjord'}),false);assert.equal(host.last('error').code,'LINES_OUT');
  guest.action('cancelCast');assert.equal(host.send({type:'travel',locationId:'fjord'}),true);
  for(const c of [host,guest]) { assert.equal(c.connection.player.game.state.locationId,'fjord');assert.equal(c.connection.player.game.state.player.boat,true); }
  host.action('setTargetDepth',100000);assert.equal(p.game.state.targetDepth,90);
});

for(const location of LOCATIONS)test(`server commands land a verified catch at ${location.name}`,()=>{
  const h=harness(),host=h.create('Host',location.id),p=host.connection.player,room=host.connection.room;
  const caught=landOne(h,host),receipt=p.receipts.find(e=>e.type==='catch');
  assert.equal(p.game.save.totalCaught,1);assert.equal(receipt.catch.id,caught.id);
  assert.match(caught.id,new RegExp(`^${room.id}/${p.id}/catch/1$`));
  assert.equal(p.game.save.journal[0].id,caught.id);
  assert.equal(caught.locationId,location.id);assert.equal(p.game.save.credits,150+caught.value);
  host.action('releaseCatch');host.action('releaseCatch');
  assert.equal(p.game.save.totalReleased,1);
  h.manager.broadcast(room);
  const snapshot=host.last('snapshot');
  assert.equal(snapshot.save.totalCaught,1);
  assert.equal(snapshot.events.filter(e=>e.type==='catch').length,1);
  h.manager.broadcast(room);assert.equal(host.last('snapshot').events.length,0);
});

test('events require two players, lock only the declared method, use a countdown, and exclude late entrants',()=>{
  const h=harness(),host=h.create(),p=host.connection.player;
  assert.equal(host.send({type:'startCompetition',id:'river-length'}),false);assert.equal(host.last('error').code,'NEED_PLAYERS');
  const guest=h.join(host);
  assert.equal(host.send({type:'startCompetition',id:'river-length'}),true);
  assert.equal(host.connection.room.competition.status,'countdown');
  assert.equal(host.action('beginPrimary'),false);assert.equal(host.last('error').code,'COUNTDOWN');
  assert.equal(p.game.state.phase,'ready');
  assert.equal(host.action('equipRod','creek-spin'),false);assert.equal(host.last('error').code,'EVENT_TACKLE');
  host.action('equipRod','river-fly-pro');assert.equal(p.game.state.rodId,'river-fly-pro');
  assert.equal(host.send({type:'travel',locationId:'lake'}),false);
  h.advance(4.9);assert.equal(host.connection.room.competition.status,'countdown');
  h.advance(.2);assert.equal(host.connection.room.competition.status,'active');
  const late=h.join(host,'Late angler'),room=host.connection.room;
  const caught=landOne(h,late);assert.ok(caught.weight>0);
  const view=h.manager.snapshotFor(room,late.connection.player);
  assert.equal(view.state.competition.eligible,false);assert.equal(view.state.competition.score,0);
  assert.equal(view.room.competition.standings.length,2);
  assert.deepEqual(new Set(view.room.competition.standings.map(row=>row.id)),new Set([p.id,guest.connection.player.id]));
  assert.equal(p.game.state.competition,null,'CPU competition simulation stays disabled');
  host.send({type:'endCompetition'});assert.equal(room.competition,null);
  assert.equal(p.game.save.credits,150);
});

for(const definition of COMPETITIONS)test(`${definition.name} scores server catches and awards its actual players exactly once`,()=>{
  const h=harness(),host=h.create(),guest=h.join(host),p=host.connection.player,q=guest.connection.player,room=host.connection.room;
  assert.equal(host.send({type:'startCompetition',id:definition.id}),true);h.advance(5.1);
  const caught=landOne(h,host);
  assert.equal(room.competition.entrants.get(p.id).score,scoreCatches(definition.format,[caught]));
  assert.equal(room.competition.entrants.get(q.id).score,0);
  const credits=p.game.save.credits;
  h.advance(room.competition.timeRemaining+.2);
  assert.equal(room.competition.status,'finished');
  const own=h.manager.competitionView(room,p),other=h.manager.competitionView(room,q);
  assert.equal(own.simulated,false);assert.equal(own.standings.length,2);assert.equal(own.rank,1);assert.equal(own.prize,definition.prizes[0]);
  assert.equal(other.rank,2);assert.equal(other.prize,0);
  assert.equal(p.game.save.credits,credits+definition.prizes[0]);assert.equal(q.game.save.credits,150);
  const receipt=p.receipts.find(e=>e.type==='competition-end');
  assert.equal(receipt.reward,own.prize);assert.equal(receipt.competition.score,own.score);assert.equal(receipt.competition.status,'finished');
  assert.equal(p.game.save.competitionBests[definition.id].completed,1);
  h.advance(20);assert.equal(p.game.save.credits,credits+definition.prizes[0]);
  assert.equal(p.receipts.filter(e=>e.type==='competition-end').length,1);
});

test('empty events award no credits; equal scores share rank without CPU anglers',()=>{
  const h=harness(),host=h.create(),guest=h.join(host),room=host.connection.room;
  host.send({type:'startCompetition',id:'lake-three'});h.advance(186);
  for(const p of room.players.values()) { assert.equal(p.game.save.credits,150);assert.equal(h.manager.competitionView(room,p).prize,0); }
  host.send({type:'endCompetition'});host.send({type:'startCompetition',id:'lake-three'});h.advance(5.1);
  const one=landOne(h,host),two=landOne(h,guest);assert.equal(one.weight,two.weight);
  h.advance(room.competition.timeRemaining+.2);
  assert.deepEqual(h.manager.standings(room).map(row=>row.rank),[1,1]);
  for(const p of room.players.values())assert.equal(h.manager.competitionView(room,p).prize,180);
});

test('resume preserves catches and result receipts, resets input ordering, rejects forged tokens and replaces the old socket',()=>{
  const h=harness(),host=h.create(),guest=h.join(host),p=host.connection.player,room=host.connection.room;
  host.send({type:'startCompetition',id:'lake-three'});h.advance(5.1);landOne(h,host);
  h.advance(room.competition.timeRemaining+.2);h.manager.broadcast(room);
  const original=host.last('welcome'),credits=p.game.save.credits,receiptIds=p.receipts.map(e=>e.id);
  assert.ok(p.seq>100);
  h.manager.disconnect(host.connection);
  assert.equal(room.hostId,guest.connection.player.id);assert.equal(p.game.state.reelHeld,false);
  const forged=h.client();assert.equal(forged.send({type:'resume',code:room.code,playerId:p.id,token:'é'.repeat(64)}),false);
  assert.equal(forged.last('error').code,'SESSION_EXPIRED');
  const resumed=h.client();assert.equal(resumed.send({type:'resume',code:room.code,playerId:p.id,token:original.token}),true);
  const welcome=resumed.last('welcome');assert.equal(welcome.playerId,p.id);assert.equal(welcome.ack,-1);assert.equal(welcome.save.credits,credits);
  assert.deepEqual(welcome.events.filter(e=>['catch','competition-end'].includes(e.type)).map(e=>e.id),receiptIds);
  assert.equal(resumed.send({type:'input',seq:0,moveX:0,moveY:0,aimX:1,aimY:0}),true);
  assert.equal(room.hostId,guest.connection.player.id,'Returning host does not take leadership away');
  const replacement=h.client();assert.equal(replacement.send({type:'resume',code:room.code,playerId:p.id,token:original.token}),true);
  assert.equal(resumed.closed.at(-1).code,4001);assert.equal(resumed.connection.player,null);
  assert.equal(room.players.size,2);assert.equal(p.game.save.credits,credits);assert.equal(p.game.save.totalCaught,1);
  const guestWire=JSON.stringify(h.manager.snapshotFor(room,guest.connection.player,true));
  assert.equal(guestWire.includes(original.token),false);assert.equal(guestWire.includes('"token"'),false);
});

test('six seats include disconnected reservations; host migrates and abandoned rooms expire after grace',()=>{
  const h=harness(),host=h.create(),guests=Array.from({length:5},(_,i)=>h.join(host,`Guest ${i}`)),room=host.connection.room,credentials=host.last('welcome');
  const overflow=h.client();assert.equal(overflow.send({type:'join',code:room.code}),false);assert.equal(overflow.last('error').code,'ROOM_FULL');
  h.manager.disconnect(host.connection);assert.equal(room.hostId,guests[0].connection.player.id);
  const waiting=h.client();assert.equal(waiting.send({type:'join',code:room.code}),false);
  h.advance(90.1);assert.equal(room.players.size,5);
  const expired=h.client();assert.equal(expired.send({type:'resume',code:room.code,playerId:credentials.playerId,token:credentials.token}),false);
  assert.equal(expired.last('error').code,'SESSION_EXPIRED');
  const newGuest=h.client();assert.equal(newGuest.send({type:'join',code:room.code,name:'New angler'}),true);assert.equal(room.players.size,6);
  for(const p of [...room.players.values()])h.manager.disconnect(p.connection);
  h.advance(89.9,{inputs:false});assert.equal(h.manager.rooms.has(room.code),true);
  h.advance(.2,{inputs:false});assert.equal(h.manager.rooms.has(room.code),false);
});

test('explicit leave removes a seat and credentials immediately, and room isolation survives travel and closure',()=>{
  const h=harness(),host=h.create(),guest=h.join(host),other=h.create('Other','coast'),room=host.connection.room,credentials=guest.last('welcome');
  assert.equal(guest.send({type:'leave'}),true);assert.equal(guest.closed.at(-1).code,1000);assert.equal(room.players.size,1);
  const resume=h.client();assert.equal(resume.send({type:'resume',code:room.code,playerId:credentials.playerId,token:credentials.token}),false);
  host.send({type:'travel',locationId:'offshore'});
  assert.equal(other.connection.player.game.state.locationId,'coast');assert.equal(other.connection.room.players.size,1);
  assert.equal(h.manager.snapshotFor(other.connection.room,other.connection.player).players.length,0);
  host.send({type:'leave'});assert.equal(h.manager.rooms.has(room.code),false);assert.equal(h.manager.stats().rooms,1);
});

test('resource limits cover invalid messages, unjoined sockets, idle anglers and graceful shutdown',()=>{
  const limited=harness({rateLimit:3}),c=limited.client();
  c.send([]);c.send(null);c.send({});c.send([]);
  assert.equal(c.last('error').code,'RATE_LIMIT');assert.equal(c.closed.at(-1).code,4008);assert.equal(limited.manager.stats().connections,0);
  const h=harness({maxRooms:1,roomIdleMs:1000}),idle=h.client(),host=h.create();
  const refused=h.client();assert.equal(refused.send({type:'create'}),false);assert.equal(refused.last('error').code,'SERVER_FULL');
  h.advance(1.1);assert.equal(host.closed.at(-1).code,4009);assert.equal(h.manager.stats().players,0);
  h.advance(15,{inputs:false});assert.equal(idle.closed.at(-1).code,4000);
  const fresh=h.create();h.manager.shutdown();
  assert.equal(fresh.last('server-closing').type,'server-closing');assert.equal(fresh.closed.at(-1).code,1012);
  assert.deepEqual(h.manager.stats(),{rooms:0,players:0,connections:0});
});
