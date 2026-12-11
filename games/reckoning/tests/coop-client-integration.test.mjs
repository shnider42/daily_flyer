import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { CoopClient } from '../public/coop-client.mjs';
import { createCoopServer } from '../server/index.mjs';

function participant(url, now) {
  const snapshots = [], events = [], errors = [], waiters = [];
  const client = new CoopClient({ url, WebSocketImpl: WebSocket, storage: null, autoTimers: false, autoReconnect: false,
    now, wallNow: now, onError: error => errors.push(error), onEvents: fresh => events.push(...fresh),
    onSnapshot: packet => {
      snapshots.push(packet);
      for (let index = waiters.length - 1; index >= 0; index--) {
        const waiter = waiters[index];
        if (waiter.predicate(packet)) { waiters.splice(index, 1); clearTimeout(waiter.timer); waiter.resolve(packet); }
      }
    } });
  return { client, snapshots, events, errors,
    wait(predicate) {
      if (client.snapshot && predicate(client.snapshot)) return Promise.resolve(client.snapshot);
      return new Promise((resolve, reject) => {
        const waiter = { predicate, resolve, timer: setTimeout(() => {
          const index = waiters.indexOf(waiter); if (index >= 0) waiters.splice(index, 1);
          reject(new Error('The expected authoritative client snapshot did not arrive.'));
        }, 4000) }; waiters.push(waiter);
      });
    },
  };
}
let pingId = 0;
function flushInputs(client) {
  const sentAt = ++pingId;
  return new Promise((resolve, reject) => {
    const socket = client.socket, timeout = setTimeout(() => { socket.removeEventListener('message', received); reject(new Error('Input barrier timed out.')); }, 4000);
    function received(event) {
      const packet = JSON.parse(event.data);
      if (packet.type !== 'pong' || packet.sentAt !== sentAt) return;
      clearTimeout(timeout); socket.removeEventListener('message', received); resolve();
    }
    socket.addEventListener('message', received);
    socket.send(JSON.stringify({ type: 'ping', sentAt }));
  });
}

test('actual browser transport clients share authority, move independently, resume, and see the same result', { timeout: 15000 }, async t => {
  let time = 100000;
  const app = await createCoopServer({ port: 0, host: '127.0.0.1', autoTick: false, now: () => time, logger: null });
  const url = `ws://127.0.0.1:${app.address.port}/ws`, host = participant(url, () => time), guest = participant(url, () => time), third = participant(url, () => time);
  t.after(async () => { for (const peer of [host, guest, third]) peer.client.leave(); await app.close(); });
  await host.client.createRoom({ name: 'Karl', battleId: 'field:squad-spacing', difficulty: 'standard' });
  const code = host.client.room.code, room = app.rooms.rooms.get(code);
  await host.wait(packet => packet.room.status === 'lobby');
  await guest.client.joinRoom({ code, name: 'Jakob' });
  await third.client.joinRoom({ code, name: 'Ernst' });
  await Promise.all([host, guest, third].map(peer => peer.wait(packet => packet.room.epoch === room.epoch && packet.room.players.length === 3)));
  assert.equal(host.client.isHost, true); assert.equal(guest.client.isHost, false);
  assert.deepEqual([host.client.actorId, guest.client.actorId, third.client.actorId], ['leader', 'squad-0', 'squad-1']);
  await assert.rejects(guest.client.startBattle(), /host/i);
  for (const peer of [host, guest, third]) await peer.client.setReady(true);
  await host.client.startBattle();
  await Promise.all([host, guest, third].map(peer => peer.wait(packet => packet.room.status === 'playing')));
  const before = room.game.roster.map(actor => ({ x: actor.x, y: actor.y, ammo: actor.ammo }));
  time += 40;
  host.client.update(1 / 30, { moveX: 1, aimActive: true, aimAngle: 0, fire: true });
  guest.client.update(1 / 30, { moveY: -1 }); third.client.update(1 / 30, { moveX: -1 });
  await Promise.all([host, guest, third].map(peer => flushInputs(peer.client)));
  for (let tick = 0; tick < 6; tick++) { time += 1000 / 30; app.rooms.step(); }
  await Promise.all([host, guest, third].map(peer => peer.wait(packet => packet.tick === 6)));
  assert.ok(room.game.roster[0].x > before[0].x); assert.ok(room.game.roster[1].y < before[1].y); assert.ok(room.game.roster[2].x < before[2].x);
  assert.equal(room.game.roster[0].ammo, before[0].ammo - 1); assert.equal(room.game.roster[1].ammo, before[1].ammo);
  assert.deepEqual(host.client.snapshot.state.roster, guest.client.snapshot.state.roster);
  assert.deepEqual(guest.client.snapshot.state.roster, third.client.snapshot.state.roster);
  const oldSession = guest.client.session, soldier = room.game.roster[1]; soldier.health = 61; soldier.ammo = 2;
  const position = { x: soldier.x, y: soldier.y }, closed = once(guest.client.socket, 'close'); guest.client.socket.close(4000, 'Test interrupted connection'); await closed;
  await guest.client.resume();
  await guest.wait(packet => packet.room.epoch === room.epoch && packet.tick === 6);
  assert.deepEqual(guest.client.session, oldSession); assert.equal(guest.client.actorId, 'squad-0');
  assert.deepEqual({ x: soldier.x, y: soldier.y }, position); assert.equal(soldier.health, 61); assert.equal(soldier.ammo, 2);
  time += 40; guest.client.update(); await flushInputs(guest.client);
  const guestPlayer = room.players.find(player => player.id === oldSession.playerId); assert.equal(guestPlayer.input.moveY, 0); assert.equal(guestPlayer.input.fire, false);
  room.game.finish(true, 'Shared extraction'); app.rooms.snapshot(room);
  await Promise.all([host, guest, third].map(peer => peer.wait(packet => packet.room.status === 'won')));
  for (const peer of [host, guest, third]) assert.equal(peer.client.snapshot.state.result.success, true);
  const eventCount = host.events.length; app.rooms.snapshot(room); await flushInputs(host.client);
  assert.equal(host.events.length, eventCount, 'the same result/audio events cannot replay from repeated snapshots');
  assert.equal(host.errors.length, 0); assert.equal(third.errors.length, 0); assert.equal(guest.errors.length, 1, 'only the deliberate non-host start is rejected');
});
