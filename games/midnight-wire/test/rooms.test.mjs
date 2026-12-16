import test from 'node:test';
import assert from 'node:assert/strict';
import {Rooms} from '../rooms.mjs';
import {MAX_TURNS} from '../public/engine.mjs';

function pair(mode) {
  const rooms = new Rooms();
  const host = rooms.create(mode);
  const guest = rooms.join(host.code);
  const view = seat => rooms.view(host.code, [host, guest][seat].token);
  const act = (seat, type, value, version = view(seat).version) =>
    rooms.act(host.code, [host, guest][seat].token, {type, value, version});
  return {view, act};
}

test('a code admits one guest and only private tokens can recover or close seats', () => {
  const rooms = new Rooms();
  assert.throws(() => rooms.create('other'), {status:400});
  const {code, token, state} = rooms.create('coop');
  assert.match(code, /^[A-Z2-9]{6}$/);
  assert.equal(state.phase, 'waiting');
  assert.equal(state.game, null);
  assert.throws(() => rooms.act(code, token, {version:state.version, type:'respond', value:0}), {status:409});
  assert.throws(() => rooms.view(code), {status:403});
  const guest = rooms.join(' ' + code.toLowerCase() + ' ');
  assert.notEqual(guest.token, token);
  assert.equal(guest.code, code);
  assert.equal(guest.state.seat, 1);
  assert.equal(guest.state.phase, 'play');
  assert.deepEqual(rooms.view(code, guest.token), guest.state);
  assert.equal(rooms.view(code, token).revision, guest.state.revision);
  assert.doesNotMatch(JSON.stringify(guest.state), /"token"|"tokens"|"seed"|"deck"|"truth"/);
  assert.throws(() => rooms.join(code), {status:409});
  assert.throws(() => rooms.act(code, code, {version:1, type:'consult', value:0}), {status:403});
  assert.throws(() => rooms.leave(code, code), {status:403});
  rooms.leave(code, guest.token);
  assert.throws(() => rooms.view(code, token), {status:404});
  assert.throws(() => rooms.join(code), {status:404});
});

test('idle rooms expire, authenticated activity renews them, and capacity is reclaimed', () => {
  let time = 0;
  const rooms = new Rooms({now:() => time, ttlMs:100, capacity:1});
  const {code, token} = rooms.create('coop');
  time = 99;
  rooms.view(code, token);
  time = 150;
  assert.throws(() => rooms.create('duel'), {status:503});
  assert.throws(() => rooms.view(code, 'wrong'), {status:403});
  time = 199;
  assert.throws(() => rooms.join(code), {status:404});
  rooms.create('duel');
  time = 299;
  const host = rooms.create('coop');
  rooms.leave(host.code, host.token);
  const next = rooms.create('duel');
  time += 100;
  rooms.sweep();
  assert.throws(() => rooms.view(next.code, next.token), {status:404});
});

test('co-op shares readings and advice but separates authority and rejects stale requests', () => {
  const {view, act} = pair('coop');
  const host = view(0);
  assert.equal(host.role, 'diplomat');
  assert.equal(view(1).role, 'analyst');
  assert.throws(() => act(0, 'consult', 0), {status:409});
  assert.throws(() => act(0, 'recommend', 0), {status:409});
  assert.throws(() => act(1, 'respond', 0), {status:409});
  assert.throws(() => act(1, 'ready'), {status:409});
  assert.throws(() => act(1, 'recommend', 3), {status:400});
  assert.deepEqual(view(0), host);
  const before = view(1).version;
  const analyst = act(1, 'consult', 1, before);
  assert.deepEqual(analyst.game.calls, [3, 0, 2]);
  assert.deepEqual(view(0).game, analyst.game);
  assert.ok([0, 1, 2].includes(analyst.game.turn.readings[1]));
  assert.equal(analyst.game.turn.readings[0], null);
  assert.equal(analyst.game.turn.readings[2], null);
  assert.throws(() => act(1, 'consult', 0, before), {status:409});
  act(1, 'consult', 0);
  assert.throws(() => act(1, 'consult', 2), {status:409});
  act(1, 'recommend', 0);
  assert.equal(view(0).recommendation, 0);
  act(1, 'recommend', 1);
  assert.equal(view(0).recommendation, 1);
  act(1, 'recommend', null);
  assert.equal(view(0).recommendation, null);
  assert.equal(view(0).version, host.version);
  assert.ok(view(0).revision > host.revision);
  const late = view(1).version;
  const result = act(0, 'respond', 2, host.version);
  assert.equal(result.phase, 'result');
  assert.deepEqual(view(1).game, result.game);
  assert.ok([0, 1, 2].includes(result.game.history[0].truth));
  assert.equal(result.game.history[0].readings[2], null);
  assert.throws(() => act(1, 'recommend', 0, late), {status:409});
  assert.throws(() => act(0, 'respond', 0), {status:409});
  assert.equal(act(0, 'ready').phase, 'result');
  assert.throws(() => act(0, 'ready'), {status:409});
  assert.equal(view(1).peerReady, true);
  const next = act(1, 'ready');
  assert.equal(next.phase, 'play');
  assert.equal(next.role, 'diplomat');
  assert.equal(view(0).role, 'analyst');
  assert.throws(() => act(0, 'consult', 1), {status:409});
  assert.throws(() => act(0, 'respond', 2, host.version), {status:409});
});

test('co-op roles alternate, and the former guest opens a new match after mutual consent', () => {
  const {view, act} = pair('coop');
  for (let t = 0; t < MAX_TURNS; t++) {
    const seat = t % 2;
    assert.equal(view(seat).role, 'diplomat');
    assert.equal(view(1 - seat).role, 'analyst');
    assert.equal(view(seat).recommendation, null);
    act(1 - seat, 'recommend', 2);
    const result = act(seat, 'respond', 2);
    assert.equal(result.phase, t === MAX_TURNS - 1 ? 'end' : 'result');
    assert.equal(result.game.history.length, t + 1);
    const otherVersion = view(0).version;
    assert.equal(act(1, 'ready').phase, result.phase);
    assert.equal(act(0, 'ready', undefined, otherVersion).phase, 'play');
  }
  assert.equal(view(1).role, 'diplomat');
  assert.equal(view(0).match, 2);
  assert.deepEqual(view(0).game.history, []);
  assert.equal(view(0).ready, false);
  assert.equal(view(0).peerReady, false);
  assert.equal(view(0).recommendation, null);
});

test('duel keeps desk usage, replies and scores private until both are locked', () => {
  const {view, act} = pair('duel');
  const guest = view(1);
  const first = act(0, 'consult', 0);
  assert.throws(() => act(0, 'consult', 0), {status:409});
  assert.ok(first.revision > guest.revision);
  assert.deepEqual(view(1), guest);
  const locked = act(0, 'respond', 0);
  assert.equal(locked.choice, 0);
  assert.equal(locked.locked, true);
  assert.deepEqual(locked.game, first.game);
  assert.equal(view(1).peerLocked, true);
  assert.equal(view(1).revision, guest.revision + 1);
  assert.equal(view(1).choice, null);
  assert.deepEqual(view(1).peer, guest.peer);
  assert.throws(() => act(0, 'consult', 1), {status:409});
  assert.throws(() => act(0, 'respond', 2), {status:409});
  assert.throws(() => act(0, 'ready'), {status:409});
  const second = act(1, 'consult', 0, guest.version);
  assert.deepEqual(first.game.turn, second.game.turn);
  act(1, 'consult', 1);
  assert.deepEqual(view(0), locked);
  const result = act(1, 'respond', 1);
  assert.equal(result.phase, 'result');
  assert.deepEqual(result.game.history, view(0).peer.history);
  assert.deepEqual(result.peer.history, view(0).game.history);
  assert.equal(result.peer.history[0].action, 0);
  assert.equal(result.game.history[0].action, 1);
  assert.equal(result.peer.history[0].truth, result.game.history[0].truth);
  assert.equal(result.peer.history[0].readings[1], null);
  act(1, 'ready');
  const next = act(0, 'ready');
  assert.equal(next.locked, false);
  assert.equal(next.peerLocked, false);
  assert.equal(next.choice, null);
  assert.deepEqual(next.game.calls, [2, 1, 2]);
  assert.deepEqual(view(1).game.calls, [2, 0, 2]);
  assert.deepEqual(next.game.turn, view(1).game.turn);
});

test('matching concessions end in a midnight draw with an optional rematch', () => {
  const {view, act} = pair('duel');
  for (let t = 0; t < MAX_TURNS; t++) {
    assert.deepEqual(view(0).game.turn, view(1).game.turn);
    assert.equal(act(t % 2, 'respond', 2).phase, 'play');
    const result = act(1 - t % 2, 'respond', 2);
    if (t === MAX_TURNS - 1) {
      assert.equal(result.phase, 'end');
      assert.equal(result.game.status, 'midnight');
      assert.equal(result.winner, 'draw');
    } else {
      assert.equal(result.phase, 'result');
      assert.equal(result.winner, null);
    }
    act(0, 'ready');
    act(1, 'ready');
  }
  assert.equal(view(0).match, 2);
  assert.equal(view(0).winner, null);
  assert.equal(view(0).game.tension, 52);
  assert.equal(view(1).game.history.length, 0);
});

test('both seats see the same winner on early termination, with war taking priority', () => {
  const {view, act} = pair('duel');
  // Sign vs challenge raises combined tension at least 19 per turn.
  for (let i = 0; i < MAX_TURNS; i++) {
    act(0, 'respond', 0);
    const {phase, game, peer, winner} = act(1, 'respond', 1);
    if (phase === 'end') {
      assert.equal(view(0).winner, winner);
      assert.notEqual(game.status, 'midnight');
      assert.notEqual(peer.status, 'midnight');
      if (game.status === 'war') assert.equal(winner, peer.status === 'war' ? 'draw' : 0);
      else if (peer.status === 'war') assert.equal(winner, 1);
      else assert.equal(winner, game.status === 'accord' ? 1 : 0);
      return;
    }
    act(1, 'ready');
    act(0, 'ready');
  }
  assert.fail('Expected an early end.');
});

test('invalid commands and mutations of detached snapshots cannot corrupt a match', () => {
  const {view, act} = pair('duel');
  const before = view(0);
  for (const value of [-1, 3, 0.25, '0', null, [], {}, undefined]) {
    assert.throws(() => act(0, 'consult', value), {status:400});
    assert.throws(() => act(0, 'respond', value), {status:400});
  }
  assert.throws(() => act(0, 'recommend', 1), {status:409});
  assert.throws(() => act(0, 'other'), {status:400});
  const copy = view(0);
  copy.game.turn.heard.push(1);
  copy.game.turn.readings[0] = 1;
  copy.game.calls[0] = 100;
  copy.peer.history.push({});
  assert.deepEqual(view(0), before);
});

test('a silent line is visible to a partner, and reconnect restores the original seat',()=>{
  let time = 0;
  const rooms = new Rooms({now:()=>time});
  const host = rooms.create('coop');
  const guest = rooms.join(host.code);
  time += 46_000;
  const away = rooms.view(host.code, host.token);
  assert.equal(away.peerAway, true);
  assert.equal(rooms.view(host.code, guest.token).peerAway, false);
  const back = rooms.view(host.code, host.token);
  assert.equal(back.peerAway, false);
  assert.ok(back.revision > away.revision);
  assert.equal(back.version, away.version);
  assert.deepEqual(back.game, away.game);
});
