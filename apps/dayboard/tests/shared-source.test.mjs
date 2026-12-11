import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {BoardStore, makeTask, normalizeWorkspace} from '../public/model.mjs';
import {TeamService, readBoardBackup} from '../public/shared.mjs';

// Exercise the actual client and all production migrations with isolated Auth
// identities. This is SQL/client integration, not hosted email or browser QA.
const OWNER = 'a0000000-0000-4000-8000-000000000001';
const OUTSIDER = 'a0000000-0000-4000-8000-000000000002';
const NOW = '2026-12-11T12:00:00.000Z';
const ids = {owner: OWNER, outsider: OUTSIDER};
let db;

before(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role supabase_auth_admin nologin;
    create schema auth;
    create table auth.users (
      id uuid primary key, email text, email_confirmed_at timestamptz,
      is_anonymous boolean default false, banned_until timestamptz,
      deleted_at timestamptz, raw_user_meta_data jsonb default '{}'
    );
    create function auth.uid() returns uuid language sql stable as $$
      select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
    $$;
  `);
  for (const [name, id] of Object.entries(ids)) {
    await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,$3)', [id, `${name}@source.dayboard.invalid`, NOW]);
  }
  const directory = fileURLToPath(new URL('../supabase/migrations/', import.meta.url));
  for (const name of readdirSync(directory).filter(name => name.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(`${directory}/${name}`, 'utf8'));
  }
  await db.query('insert into dayboard_private.organizer_approvals(email,workspace_limit) values($1,30)', ['owner@source.dayboard.invalid']);
});
after(async () => { await db?.close(); });

async function as(name, operation) {
  return db.transaction(async tx => {
    await tx.exec('set local role authenticated');
    await tx.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({sub: ids[name], email: `${name}@source.dayboard.invalid`, role: 'authenticated'})]);
    return operation(tx);
  });
}
async function rpc(name, operation, args) {
  return as(name, async tx => (await tx.query(`select public.${operation}(${args.map((_, i) => `$${i + 1}`).join(',')}) as result`, args.map(value => value && typeof value === 'object' ? JSON.stringify(value) : value))).rows[0].result);
}
const create = () => rpc('owner', 'dayboard_create_workspace', ['Source compatibility', crypto.randomUUID()]);
const snapshot = id => rpc('owner', 'dayboard_snapshot', [id]);
const put = (value, expectedVersion = 0) => ({entity: 'task', id: value.id, operation: 'put', expectedVersion, value});
const commit = (id, changes, request = crypto.randomUUID(), user = 'owner') => rpc(user, 'dayboard_commit', [id, request, changes]);
const errorCode = expected => error => { assert.equal(error.code, expected, error.message); return true; };
const source = (overrides = {}) => ({
  provider: 'clickup', scope: 'Launch plan', itemId: 'source-123',
  url: 'https://app.clickup.com/t/source-123', fingerprint: 'source-v1',
  original: {Title: 'Keep import evidence', Owner: 'Chris', Estimate: 45, Approved: false, 'No value': null, Notes: 'Quoted "source" and emoji 🧭'},
  importedAt: NOW, baseline: {title: 'title-fingerprint', notes: 'notes-fingerprint'},
  ...overrides,
});
const importedTask = (id = 'imported', overrides = {}) => makeTask({id, title: 'Keep import evidence', area: 'general', source: source(), ...overrides}, NOW);

class MemoryStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

async function sharedClient(workspaceId, storage) {
  const session = {access_token: 'isolated-sql-owner', user: {id: OWNER, email: 'owner@source.dayboard.invalid', email_confirmed_at: NOW}};
  const client = {
    auth: {
      getSession: async () => ({data: {session}, error: null}),
      onAuthStateChange: () => ({data: {subscription: {unsubscribe() {}}}}),
    },
    rpc: async (operation, args) => {
      try { return {data: await rpc('owner', operation, Object.values(args)), error: null}; }
      catch (error) { return {data: null, error: {code: error.code, message: error.message}}; }
    },
  };
  const service = new TeamService({enabled: true, url: 'https://isolated-source.supabase.co', publishableKey: 'sb_publishable_test'}, {client, storage, storeOptions: {autoSubscribe: false}});
  await service.init();
  return {service, store: await service.openWorkspace(workspaceId)};
}

test('explicit schema-v3 personal copy survives shared persistence and backup without changing the personal board', async () => {
  const storage = new MemoryStorage();
  const personal = new BoardStore({storage, initialState: normalizeWorkspace({
    schemaVersion: 3, revision: 3, updatedAt: NOW, settings: {theme: 'light'},
    areas: [{id: 'general', name: 'General', color: 'blue'}],
    projects: [{id: 'project-a', name: 'Imported work', area: 'general', url: 'https://example.test/project', description: 'Project context', starter: false, archived: false}],
    tasks: [importedTask('source-task', {projectId: 'project-a', today: true})],
  })});
  const originalBytes = storage.getItem('dfe.dayboard.v1');
  const initial = await create();
  assert.equal(initial.data.schemaVersion, 2, 'empty and existing v2 workspaces remain v2');
  const {store} = await sharedClient(initial.workspace.id, storage);
  await store.importJSON(personal.exportJSON());
  assert.equal(store.state.schemaVersion, 3);
  assert.equal(store.state.tasks.length, 1);
  const copied = store.state.tasks[0];
  assert.notEqual(copied.id, 'source-task');
  assert.notEqual(copied.projectId, 'project-a');
  assert.deepEqual(copied.source, personal.state.tasks[0].source);
  assert.equal(copied.today, false, 'personal Today selection is not uploaded');
  assert.equal(storage.getItem('dfe.dayboard.v1'), originalBytes);
  const reopened = await sharedClient(initial.workspace.id, storage);
  assert.deepEqual(reopened.store.state.tasks[0].source, copied.source);
  const backup = readBoardBackup(reopened.store.exportJSON());
  assert.equal(backup.schemaVersion, 3);
  assert.deepEqual(backup.tasks[0].source, copied.source);
  store.dispose(); reopened.store.dispose();
});

test('source-bearing edits retain version checks, receipt retries, and conditional undo', async () => {
  const initial = await create(), id = initial.workspace.id;
  const request = crypto.randomUUID(), value = importedTask();
  const changes = [put(value)];
  const first = await commit(id, changes, request);
  const replay = await commit(id, changes, request);
  assert.equal(replay.receipt.replayed, true);
  assert.equal(replay.data.tasks.length, 1);
  assert.deepEqual(replay.data.tasks[0].source, value.source);
  await commit(id, [put({...first.data.tasks[0], title: 'Later title'}, 1)]);
  await assert.rejects(commit(id, [put({...first.data.tasks[0], notes: 'Stale overwrite'}, 1)]), errorCode('40001'));
  const {store} = await sharedClient(id, new MemoryStorage());
  await store.commit(draft => { draft.tasks[0].source.original.Owner = 'New owner in retained source'; });
  assert.equal(store.state.tasks[0].source.original.Owner, 'New owner in retained source');
  await store.undo();
  assert.equal(store.state.tasks[0].title, 'Later title');
  assert.deepEqual(store.state.tasks[0].source, value.source);
  store.dispose();
});

test('malformed imported evidence cannot commit partial work or make a shared snapshot unreadable', async () => {
  const {workspace: {id}} = await create();
  const invalidSources = [
    null, [], {...source(), additional: 'unsupported'}, source({provider: ''}), source({provider: 'a'.repeat(81)}),
    source({scope: 'a'.repeat(501)}), source({url: 'javascript:alert(1)'}), source({url: 'https://user:password@example.test/'}),
    source({importedAt: '2026-02-30T12:00:00.000Z'}), source({original: {nested: {task: 'no'}}}),
    source({original: {huge: 'a'.repeat(50001)}}), source({original: {' ': 'invalid name'}}),
    source({original: JSON.parse('{"__proto__":"invalid"}')}), source({original: {constructor: 'invalid'}}),
    source({original: Object.fromEntries(Array.from({length: 129}, (_, i) => [`key${i}`, i]))}),
    source({original: {one: 'a'.repeat(50000), two: 'b'.repeat(50000)}}),
    source({baseline: {unsupported: 'fingerprint'}}), source({baseline: {title: ''}}), source({baseline: {title: false}}),
  ];
  for (const invalidSource of invalidSources) {
    // Send raw modified payloads: browser validation must not be the only gate.
    await assert.rejects(commit(id, [put(makeTask({id: 'ordinary', title: 'Must roll back', area: 'general'}, NOW)), put({...importedTask(), source: invalidSource})]), errorCode('22023'));
    const current = await snapshot(id);
    assert.equal(current.data.tasks.length, 0);
    assert.equal(current.workspace.revision, 0);
    assert.equal(current.data.schemaVersion, 2);
  }
  const raw = JSON.stringify([put(importedTask())]).replace('"Estimate":45', '"Estimate":1e400');
  await assert.rejects(rpc('owner', 'dayboard_commit', [id, crypto.randomUUID(), raw]), errorCode('22023'));
  assert.equal((await snapshot(id)).data.tasks.length, 0);
});

test('bounded escaped source evidence round-trips and remains private to workspace members', async () => {
  const {workspace: {id}} = await create();
  const evidence = source({original: {'quotes"and\\slashes': '🧭'.repeat(24000), Count: 1.25, Flag: true, Empty: null}});
  const saved = await commit(id, [put(importedTask('long-source', {title: 'T'.repeat(500), notes: 'N'.repeat(200000), source: evidence}))]);
  assert.deepEqual(normalizeWorkspace(saved.data).tasks[0].source, evidence);
  await assert.rejects(rpc('outsider', 'dayboard_snapshot', [id]), errorCode('42501'));
  await assert.rejects(commit(id, [put(importedTask('unauthorized'))], crypto.randomUUID(), 'outsider'), errorCode('42501'));
  const privileges = (await db.query(`select
    has_function_privilege('anon','dayboard_private.validate_import_source(jsonb)','execute') as anon_helper,
    has_function_privilege('authenticated','dayboard_private.validate_import_source(jsonb)','execute') as member_helper,
    has_table_privilege('authenticated','dayboard_private.tasks','select') as direct_tasks`)).rows[0];
  assert.deepEqual(privileges, {anon_helper: false, member_helper: false, direct_tasks: false});
  await commit(id, [{entity: 'task', id: 'long-source', operation: 'delete', expectedVersion: 1}]);
  assert.equal((await snapshot(id)).data.schemaVersion, 2, 'retained tombstones do not upgrade an empty live board');
});
