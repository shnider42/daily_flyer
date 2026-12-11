import test from 'node:test';
import assert from 'node:assert/strict';
import { CoopLobby } from '../public/coop-lobby.mjs';

function fixture({ status = 'playing', epoch = 2, roundId = 1, time = 1, actorId = 'leader', finished = false } = {}) {
  return { init: { battleId: 'rearguard-1918', epoch, roundId, difficulty: 'standard', spec: { id: 'rearguard-1918', mission: { id: 'rearguard-1918' } } },
    actorId, room: { code: 'ABCDEF', status, epoch, roundId, hostId: 'host', battleId: 'rearguard-1918', difficulty: 'standard', players: [
      { id: 'host', name: 'Karl', actorId, connected: true, ready: true },
    ] }, state: { time, active: status === 'playing', finished, result: finished ? { success: status === 'won', reason: 'Action complete.' } : null } };
}
function harness(t) {
  const globals = new Map(), calls = { battles: [], snapshots: [], finishes: [], lobby: 0, leave: 0, openedRooms: 0, toasts: [], invites: [] };
  const install = (key, value) => { globals.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value }); };
  let dialog = '';
  const location = { href: 'https://dfe-reckoning.onrender.com/?test=old-test#briefing' };
  install('location', location); install('history', { replaceState(_state, _unused, url) { location.href = String(url); } });
  install('document', { getElementById() { return null; } });
  install('navigator', { clipboard: { async writeText(text) { calls.invites.push(text); } } });
  const lobby = new CoopLobby({ getDialog: () => dialog, getSettings: () => ({ difficulty: 'standard' }),
    onBattle: (...args) => calls.battles.push(args), onSnapshot: (...args) => calls.snapshots.push(args), onFinished: result => calls.finishes.push(result),
    onLobby: () => calls.lobby++, onLeave: () => { calls.leave++; dialog = ''; }, toast: message => calls.toasts.push(message) });
  lobby.openRoom = () => { calls.openedRooms++; dialog = 'coop-room'; };
  t.after(() => {
    lobby.client.leave();
    for (const [key, descriptor] of globals) if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
  });
  const receive = packet => { lobby.client._updateRoom(packet.room); lobby.receiveSnapshot(packet); };
  return { lobby, calls, location, receive, setDialog: value => { dialog = value; } };
}

test('lobby snapshots never initialize combat before deployment', t => {
  const { lobby, calls, receive, setDialog } = harness(t); setDialog('coop-entry');
  receive(fixture({ status: 'lobby', time: 0 }));
  assert.equal(lobby.active, true); assert.equal(calls.battles.length, 0); assert.equal(calls.snapshots.length, 0); assert.equal(calls.openedRooms, 1);
  receive(fixture({ status: 'playing', epoch: 3, roundId: 2, time: 0 }));
  assert.equal(calls.battles.length, 1); assert.equal(calls.snapshots.length, 1);
});

test('joining during a battle initializes the view once while joins and soldier changes preserve it', t => {
  const { lobby, calls, receive, setDialog } = harness(t); setDialog('coop-entry');
  receive(fixture({ epoch: 5, roundId: 3, time: 42, actorId: 'squad-0' }));
  receive(fixture({ epoch: 6, roundId: 3, time: 42.1, actorId: 'squad-0' }));
  receive(fixture({ epoch: 7, roundId: 3, time: 42.2, actorId: 'squad-1' }));
  assert.equal(calls.battles.length, 1); assert.equal(calls.snapshots.length, 3); assert.equal(lobby.roundId, 3);
  assert.equal(calls.battles[0][1], 'squad-0'); assert.equal(calls.snapshots.at(-1)[1], 'squad-1');
});

test('round IDs reset a very short restarted battle without confusing an ownership epoch with a restart', t => {
  const { lobby, calls, receive } = harness(t);
  receive(fixture({ epoch: 2, roundId: 1, time: .02 }));
  receive(fixture({ epoch: 3, roundId: 1, time: .02 })); assert.equal(calls.battles.length, 1);
  receive(fixture({ epoch: 4, roundId: 2, time: 0 }));
  assert.equal(calls.battles.length, 2); assert.equal(lobby.roundId, 2); assert.equal(lobby.lastBattleTime, 0);
  receive(fixture({ status: 'lost', epoch: 4, roundId: 2, time: .01, finished: true }));
  receive(fixture({ status: 'playing', epoch: 5, roundId: 3, time: 0 }));
  assert.equal(calls.battles.length, 3); assert.equal(lobby.resultKey, '');
});

test('the authoritative completion snapshot produces one result even without an event and across ownership changes', t => {
  const { calls, receive } = harness(t);
  receive(fixture({ status: 'won', roundId: 4, epoch: 10, time: 55, finished: true }));
  receive(fixture({ status: 'won', roundId: 4, epoch: 10, time: 55, finished: true }));
  receive(fixture({ status: 'won', roundId: 4, epoch: 11, time: 55, finished: true }));
  assert.equal(calls.battles.length, 1); assert.equal(calls.finishes.length, 1); assert.equal(calls.finishes[0].success, true);
});

test('returning to the assembly room clears the battle view before the next deployment', t => {
  const { lobby, calls, receive } = harness(t);
  receive(fixture({ status: 'won', roundId: 2, time: 20, finished: true }));
  receive(fixture({ status: 'lobby', roundId: 3, epoch: 4, time: 0 }));
  assert.equal(calls.lobby, 1); assert.equal(lobby.battleKey, ''); assert.equal(lobby.resultKey, '');
  receive(fixture({ status: 'playing', roundId: 4, epoch: 5, time: 0 }));
  assert.equal(calls.battles.length, 2); assert.equal(calls.snapshots.length, 2);
});

test('server room loss clears battle state and save guards exactly once; explicit leave is not reentrant', t => {
  const { lobby, calls, location, receive } = harness(t);
  receive(fixture()); assert.equal(new URL(location.href).searchParams.get('room'), 'ABCDEF');
  lobby.client._updateRoom(null); lobby.client._connection('closed', 'The battle service restarted.');
  assert.equal(lobby.active, false); assert.equal(lobby.battleKey, ''); assert.equal(lobby.lastStatus, null); assert.equal(calls.leave, 1);
  assert.equal(new URL(location.href).searchParams.has('room'), false); assert.match(calls.toasts.at(-1), /restarted/);
  receive(fixture({ epoch: 8 })); lobby.leave(); assert.equal(calls.leave, 2, 'intentional leave must call the app cleanup once');
});

test('a rejected initial connection releases the pending-session save guard and permits another attempt', async t => {
  const { lobby, calls } = harness(t);
  lobby.client.joinRoom = async () => { throw new Error('The room code was not found.'); };
  lobby.connect('join', { code: 'ABCDEF', name: 'Karl' }); assert.equal(lobby.active, true);
  await Promise.resolve(); await Promise.resolve();
  assert.equal(lobby.busy, false); assert.equal(lobby.intent, null); assert.equal(lobby.active, false); assert.match(calls.toasts.at(-1), /not found/);
});

test('invitations contain the room code without old field-test options, fragments, or reconnect credentials', async t => {
  const { lobby, calls, receive } = harness(t); receive(fixture({ status: 'lobby' }));
  await lobby.copyInvite(); const invitation = new URL(calls.invites[0]);
  assert.equal(invitation.origin, 'https://dfe-reckoning.onrender.com'); assert.equal(invitation.hash, '');
  assert.deepEqual([...invitation.searchParams], [['room', 'ABCDEF']]);
});
