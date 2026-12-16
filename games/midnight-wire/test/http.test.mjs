import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {makeServer} from '../server.mjs';

async function fixture(t) {
  const server = makeServer().listen(0, '127.0.0.1');
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;

  async function post(endpoint, data, expected = 200, headers = {}) {
    const response = await fetch(base + '/api/' + endpoint, {
      method:'POST', headers:{'Content-Type':'application/json', ...headers},
      body:typeof data === 'string' ? data : JSON.stringify(data),
      signal:AbortSignal.timeout(4000)
    });
    assert.equal(response.status, expected, endpoint);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const body = await response.json();
    if (expected >= 400) assert.equal(typeof body.error, 'string');
    return body;
  }

  // Wait until the poll has actually reached the server before making the move.
  // A missing notification then fails within 4 seconds, before the poll timeout.
  async function duringPoll(seat, state, move, expected = 200) {
    const received = new Promise(resolve => server.once('request', req => req.once('end', resolve)));
    const poll = post('view', {...seat, revision:state.revision}, expected);
    return Promise.all([poll, received.then(move)]);
  }
  function act(seat, state, type, value, expected) {
    return post('act', {...seat, action:{version:state.version, type, value}}, expected);
  }
  return {base, post, duringPoll, act};
}

for (const mode of ['coop', 'duel']) {
  test(mode + ' over HTTP: invite, private views, reload, first turn and leave', async t => {
    const {post, duringPoll, act} = await fixture(t);
    const {code, token, state} = await post('create', {mode});
    const host = {code, token};
    assert.equal(state.phase, 'waiting');
    const [start, joined] = await duringPoll(host, state, () => post('join', {code}));
    const guest = {code, token:joined.token};
    assert.notEqual(guest.token, host.token);
    assert.equal(start.phase, 'play');
    assert.deepEqual(start.game.turn, joined.state.game.turn);
    assert.equal('truth' in start.game.turn, false);
    assert.equal('token' in start, false);
    await post('join', {code}, 409);
    await post('view', {code}, 403);
    await post('leave', {code, token:'invalid'}, 403);

    const report = await act(guest, joined.state, 'consult', 0);
    assert.deepEqual(report.game.turn.heard, [0]);
    assert.deepEqual(await post('view', guest), report);
    await act(guest, joined.state, 'consult', 1, 409);

    let result;
    if (mode === 'coop') {
      const shared = await post('view', host);
      assert.deepEqual(shared.game.turn, report.game.turn);
      const [advice] = await duringPoll(host, shared, () => act(guest, report, 'recommend', 1));
      assert.equal(advice.recommendation, 1);
      result = await act(host, advice, 'respond', 1);
      assert.deepEqual((await post('view', guest)).game, result.game);
    } else {
      assert.deepEqual(await post('view', host), start);
      // A private call must leave the other seat's poll asleep until the public lock.
      const [hidden, locked] = await duringPoll(host, start, async () => {
        const second = await act(guest, report, 'consult', 1);
        return act(guest, second, 'respond', 2);
      });
      assert.equal(hidden.peerLocked, true);
      assert.equal(hidden.choice, null);
      assert.deepEqual(hidden.peer, start.peer);
      assert.deepEqual(await post('view', guest), locked);
      result = await act(host, hidden, 'respond', 1);
      assert.equal(result.peer.history[0].action, 2);
      assert.equal(result.peer.history[0].truth, result.game.history[0].truth);
    }
    assert.equal(result.phase, 'result');
    assert.equal(result.game.history[0].action, 1);
    await duringPoll(host, result, () => post('leave', guest), 404);
    await post('view', guest, 404);
  });
}

test('HTTP rejects malformed, oversized and cross-site messages and serves only public files', async t => {
  const {base, post} = await fixture(t);
  await post('create', '{', 400);
  await post('create', [], 400);
  await post('create', {mode:'coop', junk:'x'.repeat(1024)}, 413);
  await post('create', {mode:'coop'}, 415, {'Content-Type':'text/plain'});
  await post('create', {mode:'coop'}, 403, {'Sec-Fetch-Site':'cross-site'});
  const source = await fetch(base + '/rooms.mjs');
  assert.equal(source.status, 404);
  const health = await fetch(base + '/healthz');
  assert.deepEqual(await health.json(), {ok:true});
});
