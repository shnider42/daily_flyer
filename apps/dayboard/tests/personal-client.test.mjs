import test from 'node:test';
import assert from 'node:assert/strict';
import {TeamService, readBoardBackup} from '../public/shared.mjs';
import {makeTask, normalizeWorkspace} from '../public/model.mjs';

const OWNER = '80000000-0000-4000-8000-000000000001';
const OTHER = '80000000-0000-4000-8000-000000000002';
const NOW = '2026-12-12T14:00:00.000Z';
const clone = value => structuredClone(value);
const config = {enabled: true, personalEnabled: true, sharedEnabled: false, url: 'https://personal-test.supabase.co', publishableKey: 'sb_publishable_test', hostingMode: 'shared-project', authMode: 'password'};
const user = id => ({id, email: `${id === OWNER ? 'owner' : 'other'}@personal.example.test`, email_confirmed_at: NOW});
const board = () => normalizeWorkspace({
  schemaVersion: 2, revision: 5, updatedAt: NOW,
  areas: [{id: 'life', name: 'Life', color: 'green'}],
  projects: [{id: 'home', name: 'Home project', area: 'life', url: '', description: 'Keep the context', starter: false, archived: false}],
  tasks: [makeTask({id: 'task-a', number: 42, title: 'Existing task', area: 'life', projectId: 'home', today: true, notes: 'Private notes', due: '2027-01-01'}, NOW)],
  settings: {theme: 'light', density: 'compact', welcomeDismissed: true, lastReviewAt: '2026-12-11T15:00:00.000Z'},
});

class MemoryStorage {
  constructor() { this.values = new Map([['dfe.dayboard.v1', 'original-local-board-bytes']]); this.writes = []; this.fail = false; }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { if (this.fail) throw new Error('Device storage full'); this.writes.push(key); this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

function snapshot(owner, data = board()) {
  const copy = clone(data);
  copy.revision = 1;
  return {
    workspace: {id: crypto.randomUUID(), name: 'My Dayboard', kind: 'personal', ownerId: owner, role: 'owner', revision: 1},
    data: copy,
    versions: Object.fromEntries(['areas', 'projects', 'tasks'].map(key => [key, Object.fromEntries(copy[key].map(row => [row.id, 1]))]).concat([['pins', Object.fromEntries(copy.tasks.filter(task => task.today).map(task => [task.id, 1]))]])),
    members: [{userId: owner, email: user(owner).email, displayName: 'Owner', role: 'owner'}],
    assignees: {}, audit: {},
  };
}

// This protocol fixture checks client handling of an authorized response and a
// transport failure. SQL ownership, data validation, and transaction guarantees
// are exercised independently by personal-database.test.mjs.
class Server {
  constructor() { this.boards = new Map(); this.calls = []; this.createReceipts = new Map(); this.commitReceipts = new Map(); this.handler = null; }
  response(actor, name, args) {
    const existing = this.boards.get(actor);
    if (name === 'dayboard_personal_workspace') return {data: existing ? clone(existing) : null, error: null};
    if (name === 'dayboard_create_personal_workspace') {
      const receipt = this.createReceipts.get(args.p_request_id);
      if (receipt?.actor === actor) return {data: {...clone(existing), created: receipt.created, receipt: {requestId: args.p_request_id, replayed: true}}, error: null};
      if (existing) {
        this.createReceipts.set(args.p_request_id, {actor, created: false});
        return {data: {...clone(existing), created: false, receipt: {requestId: args.p_request_id, replayed: false}}, error: null};
      }
      const saved = snapshot(actor, args.p_board);
      this.boards.set(actor, saved);
      this.createReceipts.set(args.p_request_id, {actor, created: true});
      return {data: {...clone(saved), created: true, receipt: {requestId: args.p_request_id, replayed: false}}, error: null};
    }
    if (!existing || existing.workspace.id !== args.p_workspace_id) return {data: null, error: {code: '42501', message: 'You do not have access to that board.'}};
    if (name === 'dayboard_snapshot') return {data: clone(existing), error: null};
    if (name !== 'dayboard_commit') throw new Error(`Unexpected RPC ${name}`);
    if (this.commitReceipts.has(args.p_request_id)) return {data: {...clone(existing), receipt: clone(this.commitReceipts.get(args.p_request_id))}, error: null};
    const collections = {area: 'areas', project: 'projects', task: 'tasks', pin: 'pins'};
    for (const change of args.p_changes) if ((existing.versions[collections[change.entity]][change.id] || 0) !== change.expectedVersion) {
      return {data: null, error: {code: '40001', message: 'This task changed in another browser. Review its latest version.'}};
    }
    const receipt = {requestId: args.p_request_id, replayed: false, versions: {areas: {}, projects: {}, tasks: {}, pins: {}}};
    for (const change of args.p_changes) {
      const collection = collections[change.entity];
      const version = (existing.versions[collection][change.id] || 0) + 1;
      existing.versions[collection][change.id] = version;
      receipt.versions[collection][change.id] = version;
      if (change.entity === 'pin') {
        const task = existing.data.tasks.find(row => row.id === change.id);
        if (task) task.today = change.operation === 'put' && change.value.pinned;
      } else {
        const rows = existing.data[collection], index = rows.findIndex(row => row.id === change.id);
        if (change.operation === 'delete') { if (index >= 0) rows.splice(index, 1); }
        else {
          const row = clone(change.value);
          if (change.entity === 'task') row.today = index >= 0 ? rows[index].today : false;
          if (index >= 0) rows[index] = row; else rows.push(row);
        }
      }
    }
    existing.workspace.revision++;
    existing.data.revision = existing.workspace.revision;
    this.commitReceipts.set(args.p_request_id, receipt);
    return {data: {...clone(existing), receipt}, error: null};
  }
  async call(actor, name, args) {
    this.calls.push({actor, name, args: clone(args)});
    return this.handler ? await this.handler(actor, name, args, () => this.response(actor, name, args)) : this.response(actor, name, args);
  }
}

async function setup({server = new Server(), storage = new MemoryStorage(), configuration = config, initialize = true} = {}) {
  let current = {access_token: `synthetic:${OWNER}`, user: user(OWNER)}, listener;
  const client = {
    auth: {
      getSession: async () => ({data: {session: current}, error: null}),
      onAuthStateChange(callback) { listener = callback; return {data: {subscription: {unsubscribe() {}}}}; },
    },
    rpc(name, args) {
      let authorization;
      return {
        setHeader(_name, value) { authorization = value; return this; },
        abortSignal() { return this; },
        then(resolve, reject) { return server.call(authorization?.replace('Bearer synthetic:', ''), name, args).then(resolve, reject); },
      };
    },
  };
  const service = new TeamService(configuration, {client, storage, personalSettings: {theme: 'dark'}, storeOptions: {autoSubscribe: false}});
  if (initialize) await service.init();
  return {service, server, storage, switchUser(id) { current = {access_token: `synthetic:${id}`, user: user(id)}; listener?.('SIGNED_IN', current); }};
}

const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return {promise, resolve}; };

test('personal access is explicitly configured and a new-browser lookup never creates or uploads a board', async () => {
  const disabled = await setup({configuration: {...config, personalEnabled: false}, initialize: false});
  await assert.rejects(disabled.service.getPersonalWorkspace(), error => error.code === 'PERSONAL_NOT_CONFIGURED');
  await assert.rejects(disabled.service.createPersonalWorkspace(board()), error => error.code === 'PERSONAL_NOT_CONFIGURED');
  assert.equal(disabled.server.calls.length, 0);
  const {service, server, storage} = await setup();
  assert.equal(await service.getPersonalWorkspace(), null);
  assert.deepEqual(server.calls.map(call => call.name), ['dayboard_personal_workspace']);
  assert.equal(server.boards.size, 0);
  assert.equal(storage.getItem('dfe.dayboard.v1'), 'original-local-board-bytes');
  assert.deepEqual(storage.writes, []);
});

test('a second browser opens existing private content and never overwrites it with the browser board', async () => {
  const {service, server, storage} = await setup();
  server.boards.set(OWNER, snapshot(OWNER));
  const opened = await service.getPersonalWorkspace();
  assert.equal(opened.state.tasks[0].title, 'Existing task');
  assert.equal(opened.state.tasks[0].today, true);
  const local = board(); local.tasks[0].title = 'A different browser copy';
  const result = await service.createPersonalWorkspace(local);
  assert.equal(result.created, false);
  assert.equal(result.store.state.tasks[0].title, 'Existing task');
  assert.equal(server.boards.get(OWNER).data.tasks[0].title, 'Existing task');
  assert.equal(storage.getItem('dfe.dayboard.v1'), 'original-local-board-bytes');
  assert.equal(service.hasPendingPersonalCreate, false);
});

test('unknown upload results keep the exact original payload and request identity for an explicit retry', async () => {
  const {service, server} = await setup();
  const local = board(), original = clone(local);
  let lost = false;
  server.handler = async (_actor, name, _args, respond) => {
    const response = respond();
    if (name === 'dayboard_create_personal_workspace' && !lost) { lost = true; throw new TypeError('Reply lost after commit'); }
    return response;
  };
  await assert.rejects(service.createPersonalWorkspace(local), error => error.uncertain);
  assert.equal(service.hasPendingPersonalCreate, true);
  local.tasks[0].title = 'New typing after the upload';
  await assert.rejects(service.createPersonalWorkspace(local), error => error.code === 'PENDING_PERSONAL_CREATE');
  const retried = await service.retryPersonalWorkspace();
  const calls = server.calls.filter(call => call.name === 'dayboard_create_personal_workspace');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].args.p_request_id, calls[1].args.p_request_id);
  assert.deepEqual(calls[0].args.p_board, original);
  assert.deepEqual(calls[1].args.p_board, original);
  assert.equal(server.boards.size, 1);
  assert.equal(retried.created, true);
  assert.equal(retried.store.state.tasks[0].today, true);
  assert.equal(retried.store.state.tasks[0].number, 42);
  assert.equal(service.hasPendingPersonalCreate, false);
});

test('missing or mismatched upload acknowledgements retain the original request until an exact receipt arrives', async () => {
  for (const corrupt of [
    data => { delete data.receipt; },
    data => { data.receipt.requestId = crypto.randomUUID(); },
    data => { data.receipt.replayed = 'true'; },
  ]) {
    const {service, server} = await setup();
    server.handler = async (_actor, _name, _args, respond) => { const result = respond(); corrupt(result.data); return result; };
    await assert.rejects(service.createPersonalWorkspace(board()), error => error.code === 'RECEIPT' && error.uncertain);
    assert.equal(service.hasPendingPersonalCreate, true);
    assert.equal(service._stores.size, 0, 'an unacknowledged response must not open a board');
    server.handler = null;
    const confirmed = await service.retryPersonalWorkspace();
    assert.equal(confirmed.created, true);
    assert.equal(confirmed.store.state.tasks[0].title, 'Existing task');
    assert.equal(server.calls[0].args.p_request_id, server.calls[1].args.p_request_id);
    assert.equal(server.boards.size, 1);
    assert.equal(service.hasPendingPersonalCreate, false);
  }
});

test('overlapping upload clicks share one request and a switched account cannot retry another account upload', async () => {
  const {service, server, switchUser} = await setup();
  const entered = deferred(), release = deferred();
  server.handler = async (_actor, name, _args, respond) => {
    if (name === 'dayboard_create_personal_workspace') { entered.resolve(); await release.promise; }
    return respond();
  };
  const first = service.createPersonalWorkspace(board());
  await entered.promise;
  const second = service.createPersonalWorkspace(board());
  await new Promise(resolve => setImmediate(resolve));
  switchUser(OTHER);
  assert.equal(service.hasPendingPersonalCreate, false);
  await assert.rejects(service.retryPersonalWorkspace(), error => error.code === 'NO_PENDING_PERSONAL_CREATE');
  release.resolve();
  const outcomes = await Promise.allSettled([first, second]);
  assert(outcomes.every(outcome => outcome.status === 'rejected' && outcome.reason.code === 'AUTH_CHANGED'));
  assert.equal(server.calls.filter(call => call.name === 'dayboard_create_personal_workspace').length, 1);
  assert.equal(server.calls[0].actor, OWNER);
  assert.equal(server.boards.has(OTHER), false);
  switchUser(OWNER);
  assert.equal(service.hasPendingPersonalCreate, true);
  server.handler = null;
  const retried = await service.retryPersonalWorkspace();
  assert.equal(retried.store.userId, OWNER);
});

test('private responses reject a different owner or unexpected memberships and account changes during reads', async () => {
  const {service, server, switchUser} = await setup();
  server.boards.set(OWNER, snapshot(OTHER));
  await assert.rejects(service.getPersonalWorkspace(), error => error.code === 'INVALID_RESPONSE');
  const invalidMembers = snapshot(OWNER);
  invalidMembers.members.push({userId: OTHER, email: user(OTHER).email, role: 'member'});
  server.boards.set(OWNER, invalidMembers);
  await assert.rejects(service.getPersonalWorkspace(), error => error.code === 'INVALID_RESPONSE');
  server.boards.set(OWNER, snapshot(OWNER));
  server.handler = async (_actor, _name, _args, respond) => { const response = respond(); switchUser(OTHER); return response; };
  await assert.rejects(service.getPersonalWorkspace(), error => error.code === 'AUTH_CHANGED');
  assert.equal(service._stores.size, 0);
});

test('private backups retain Today and history, seed device preferences once, and use account-scoped overrides', async () => {
  const {service, server, storage} = await setup();
  server.boards.set(OWNER, snapshot(OWNER));
  const store = await service.getPersonalWorkspace();
  assert.equal(store.state.settings.theme, 'light');
  assert.equal(store.state.settings.lastReviewAt, '2026-12-11T15:00:00.000Z');
  const exported = JSON.parse(store.exportJSON());
  assert.equal(exported.format, undefined);
  assert.equal(exported.tasks[0].today, true);
  assert.equal(exported.tasks[0].createdAt, NOW);
  assert.deepEqual(readBoardBackup(store.exportJSON()), store.state);
  await store.commit(draft => { draft.settings.theme = 'dark'; });
  const reopened = await service.getPersonalWorkspace();
  assert.equal(reopened.state.settings.theme, 'dark');
  assert(storage.writes.every(key => key.includes(`.${OWNER}.${store.workspace.id}`)));
  assert.equal(storage.getItem('dfe.dayboard.v1'), 'original-local-board-bytes');
});

test('private merge preserves identities and Today, rejects Replace, and does not overwrite stale edits', async () => {
  const {service, server} = await setup();
  server.boards.set(OWNER, snapshot(OWNER));
  const store = await service.getPersonalWorkspace();
  const incoming = board();
  incoming.tasks.push(makeTask({id: 'task-b', number: 43, title: 'Imported task', area: 'life', today: true}, NOW));
  const text = JSON.stringify(incoming);
  await assert.rejects(store.importJSON(text, {mode: 'replace'}), /merge with saved work/);
  await store.importJSON(text);
  assert.deepEqual(store.state.tasks.map(task => task.id), ['task-a', 'task-b']);
  assert(store.state.tasks.every(task => task.today));
  assert.equal(store.state.tasks[1].number, 43);
  assert.equal(JSON.stringify(incoming), text);
  const before = clone(store.state);
  const newerBackup = clone(incoming);
  newerBackup.tasks[0].title = 'New title in backup';
  newerBackup.tasks[0].updatedAt = '2026-12-13T00:00:00.000Z';
  server.boards.get(OWNER).versions.tasks['task-a']++;
  server.boards.get(OWNER).data.tasks[0].title = 'Changed in another browser';
  await assert.rejects(store.importJSON(JSON.stringify(newerBackup)), error => error.conflict);
  assert.deepEqual(store.state, before);
  assert.equal(server.boards.get(OWNER).data.tasks[0].title, 'Changed in another browser');
  assert.equal(store.hasPending, false);
});

test('a confirmed private import stays saved even when device preference storage fails', async () => {
  const {service, server, storage} = await setup();
  server.boards.set(OWNER, snapshot(OWNER));
  const store = await service.getPersonalWorkspace();
  storage.fail = true;
  await store.commit(draft => { draft.tasks[0].title = 'Confirmed account edit'; draft.settings.welcomeDismissed = false; });
  assert.equal(server.boards.get(OWNER).data.tasks[0].title, 'Confirmed account edit');
  assert.equal(store.state.tasks[0].title, 'Confirmed account edit');
  assert.equal(store.state.settings.welcomeDismissed, false);
  assert.equal(store.hasPending, false);
  assert.match(store.preferenceIssue, /board was saved to your account/);
  assert.equal(server.calls.filter(call => call.name === 'dayboard_commit').length, 1);
});
