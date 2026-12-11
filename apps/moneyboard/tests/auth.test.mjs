import test from 'node:test';
import assert from 'node:assert/strict';
import {authStorage, workspaceStore} from '../public/cloud.mjs';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const memory = () => {
  const values = new Map();
  return {getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k)};
};
test('sessions stay in their own tab while email proof is shared only within Moneyboard', () => {
  const shared = memory(), tab1 = memory(), tab2 = memory();
  const first = authStorage(tab1, shared, 'first'), second = authStorage(tab2, shared, 'second');
  first.setItem('first', 'session'); first.setItem('first-flow-id-code-verifier', 'proof');
  assert.equal(shared.getItem('first'), null);
  assert.equal(second.getItem('second'), null);
  assert.equal(second.getItem('second-flow-id-code-verifier'), 'proof');
  assert.equal(shared.getItem('mm.email-flow-id-code-verifier'), null);
  second.removeItem('second-flow-id-code-verifier');
  assert.equal(first.getItem('first-flow-id-code-verifier'), null);
  first.removeItem('first'); assert.equal(tab1.getItem('first'), null);
});

function mockClient(result) {
  const calls = [];
  const chain = {};
  for (const method of ['from','select','eq','insert','update','delete']) chain[method] = (...args) => {calls.push([method,...args]); return chain;};
  for (const method of ['single','maybeSingle']) chain[method] = async () => result;
  return {client: chain, calls};
}
test('budget writes send only document content and constrain saves/deletes by owner and revision', async () => {
  const owner = '00000000-0000-4000-8000-000000000001';
  const doc = {version: 1};
  const mock = mockClient({data: {document: doc, revision: 3}, error: null});
  const store = workspaceStore(mock.client);
  await store.create(doc);
  assert.deepEqual(mock.calls.find(c => c[0] === 'insert'), ['insert', {document: doc}]);
  mock.calls.length = 0;
  await store.save(owner, 2, doc);
  assert.deepEqual(mock.calls.find(c => c[0] === 'update'), ['update', {document: doc}]);
  assert.deepEqual(mock.calls.filter(c => c[0] === 'eq'), [['eq','owner_id',owner], ['eq','revision',2]]);
  assert.deepEqual(mock.calls[0], ['from','mb_budgets']);
  mock.calls.length = 0;
  await store.remove(owner, 3);
  assert.deepEqual(mock.calls.filter(c => c[0] === 'eq'), [['eq','owner_id',owner], ['eq','revision',3]]);
  await assert.rejects(store.save(owner, 0, doc), /Reload/);
});
test('an empty update result is a conflict, never a successful save', async () => {
  const store = workspaceStore(mockClient({data: null, error: null}).client);
  const owner = '00000000-0000-4000-8000-000000000001';
  await assert.rejects(store.save(owner, 2, {}), /changed in another/);
  await assert.rejects(store.remove(owner, 2), /changed in another/);
});

test('account screens keep personal setup separate from the fictional example and escape notices', async () => {
  const {accessView} = await import('../dist/access.mjs');
  const signup = accessView('signup', {notice: '<script>alert(1)</script>'});
  assert.match(signup, /id="authSignup"/);
  assert.match(signup, /minlength="12"/);
  assert.match(signup, /&lt;script&gt;/);
  assert.doesNotMatch(signup, /<script>/);
  assert.match(signup, /data-action="example"/);
  const setup = accessView('setup', {email: 'x<y@example.com'});
  assert.match(setup, /id="cloudCreate"/);
  assert.match(setup, /x&lt;y@example.com/);
  assert.doesNotMatch(setup, /value="Alex"/);
  assert.match(accessView('forgot'), /id="authForgot"/);
  assert.match(accessView('recovery'), /id="authUpdate"/);
});

test('email forms visibly reflect callback readiness without disabling ordinary sign-in', async () => {
  const source=(await readFile(new URL('../public/access.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'').replace(/^export /gm,'');
  for(const ready of [false,true]){
    const context={config:{emailCallbacksReady:ready},authStorage};
    runInNewContext(source+'\nglobalThis.api={accessView,canSendAccountEmail};',context);
    assert.equal(context.api.canSendAccountEmail(),ready);
    for(const view of ['signup','forgot']){
      const html=context.api.accessView(view);
      if(ready){assert.doesNotMatch(html,/type="submit"[^>]* disabled/);assert.doesNotMatch(html,/pending operator setup/);}
      else{assert.match(html,/type="submit"[^>]* disabled/);assert.match(html,/Email links are pending operator setup/);assert.match(html,/Existing accounts can still sign in/);}
    }
    assert.doesNotMatch(context.api.accessView('signin'),/type="submit"[^>]* disabled/);
  }
});
