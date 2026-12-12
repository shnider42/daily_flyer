import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {makeTask, normalizeWorkspace} from '../public/model.mjs';

// Actual migrations and database roles; identities and board content are
// synthetic. PGlite serializes requests on one connection, so the overlapping
// call case checks duplicate-create semantics, not multi-connection lock timing.
const CREATED = '2026-10-03T10:15:00.000Z';
const UPDATED = '2026-12-10T20:45:00.000Z';
let db;

before(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role supabase_auth_admin nologin;
    create schema auth;
    create table auth.users (
      id uuid primary key,email text,email_confirmed_at timestamptz,
      is_anonymous boolean default false,banned_until timestamptz,deleted_at timestamptz,
      raw_user_meta_data jsonb default '{}'
    );
    create function auth.uid() returns uuid language sql stable as $$
      select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
    $$;
  `);
  const directory = fileURLToPath(new URL('../supabase/migrations/', import.meta.url));
  for (const file of readdirSync(directory).filter(name => name.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(`${directory}/${file}`, 'utf8'));
  }
});
after(async () => { await db?.close(); });

async function identity(overrides = {}) {
  const user = {id: crypto.randomUUID(), email: `person-${crypto.randomUUID()}@personal.dayboard.invalid`};
  await db.query('insert into auth.users(id,email,email_confirmed_at,is_anonymous,banned_until,deleted_at,raw_user_meta_data) values($1,$2,$3,$4,$5,$6,$7)', [
    user.id, user.email, overrides.unverified ? null : CREATED,
    overrides.anonymous || false, overrides.banned ? '2099-01-01T00:00:00.000Z' : null,
    overrides.deleted ? UPDATED : null, JSON.stringify({organizer: true, role: 'owner'}),
  ]);
  return user;
}
async function as(user, operation, role = 'authenticated') {
  assert(['authenticated', 'anon'].includes(role));
  return db.transaction(async tx => {
    await tx.exec(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({sub: user?.id, email: user?.email, role})]);
    return operation(tx);
  });
}
async function rpc(user, operation, args = []) {
  return as(user, async tx => (await tx.query(`select public.${operation}(${args.map((_, index) => `$${index + 1}`).join(',')}) as result`,
    args.map(value => value !== null && typeof value === 'object' ? JSON.stringify(value) : value))).rows[0].result);
}
const create = (user, initial = board(), request = crypto.randomUUID()) => rpc(user, 'dayboard_create_personal_workspace', [initial, request]);
const current = user => rpc(user, 'dayboard_personal_workspace');
const snapshot = (user, id) => rpc(user, 'dayboard_snapshot', [id]);
const put = (entity, value, expectedVersion = 0) => ({entity, id: value.id, operation: 'put', expectedVersion, value});
const commit = (user, id, changes, request = crypto.randomUUID()) => rpc(user, 'dayboard_commit', [id, request, changes]);
const errorCode = expected => error => { assert.equal(error.code, expected, error.message); return true; };

function board(overrides = {}) {
  return normalizeWorkspace({schemaVersion: 2, revision: 7, updatedAt: UPDATED,
    areas: [{id: 'career', name: 'Career', color: 'blue'}, {id: 'life', name: 'Life', color: 'green'}],
    tasks: [], projects: [], settings: {theme: 'light', density: 'compact', welcomeDismissed: true, lastBackupAt: CREATED, lastReviewAt: UPDATED},
    ...overrides});
}
function richBoard() {
  const imported = makeTask({id: 'keep-id', number: 41, title: 'Work with source', area: 'career', projectId: 'cross-area-project',
    notes: 'Notes stay intact: "quoted", accents é, and 🧭.\nSecond line.', today: true, updatedAt: UPDATED,
    checklist: [{id: 'check-original', text: 'Keep my checklist', done: true}],
    source: {provider: 'clickup', scope: 'Original workspace', itemId: 'import-42', url: 'https://app.clickup.com/t/import-42',
      fingerprint: 'import-fingerprint', original: {Owner: 'Sample owner', Estimate: 45, Complete: false}, importedAt: UPDATED,
      baseline: {title: 'title-fingerprint'}},
  }, CREATED);
  const previous = makeTask({id: 'repeat-parent', number: 8, title: 'Completed occurrence', area: 'life', status: 'done',
    repeat: 'weekly', repeatNextId: 'repeat-child', completedAt: UPDATED, archived: true, updatedAt: UPDATED}, CREATED);
  const next = makeTask({id: 'repeat-child', number: 99, title: 'Next occurrence', area: 'life', status: 'next',
    repeat: 'weekly', due: '2026-12-18', today: true, updatedAt: UPDATED}, CREATED);
  return board({schemaVersion: 3, tasks: [imported, previous, next], projects: [
    {id: 'cross-area-project', name: 'Original project', area: 'life', url: 'https://example.test/project',
      description: 'Historical context', starter: false, archived: true},
  ]});
}

test('private lookup is read-only, needs a verified identity, and creation does not require organizer approval', async () => {
  const user = await identity();
  assert.equal(await current(user), null);
  assert.equal(await current(user), null);
  assert.equal(Number((await db.query('select count(*) from public.dayboard_workspaces where owner_id=$1', [user.id])).rows[0].count), 0);
  assert.deepEqual(await rpc(user, 'dayboard_capabilities'), {mayCreateWorkspace: false, workspaceLimit: 0, ownedWorkspaceCount: 0});
  const saved = await create(user);
  assert.equal(saved.created, true);
  assert.equal(saved.workspace.kind, 'personal');
  assert.equal(saved.workspace.ownerId, user.id);
  assert.equal(saved.workspace.role, 'owner');
  assert.equal((await current(user)).workspace.id, saved.workspace.id);
  assert.deepEqual(await rpc(user, 'dayboard_capabilities'), {mayCreateWorkspace: false, workspaceLimit: 0, ownedWorkspaceCount: 0});
  for (const overrides of [{unverified: true}, {anonymous: true}, {banned: true}, {deleted: true}]) {
    const invalid = await identity(overrides);
    await assert.rejects(current(invalid), errorCode('42501'));
    await assert.rejects(create(invalid), errorCode('42501'));
  }
  await assert.rejects(current(null), errorCode('42501'));
  await assert.rejects(as(null, tx => tx.query('select public.dayboard_personal_workspace()'), 'anon'), errorCode('42501'));
});

test('atomic initial migration preserves task history, IDs, numbers, Today, source, archive, projects and settings', async () => {
  const user = await identity(), initial = richBoard();
  const before = JSON.stringify(initial);
  const saved = await create(user, initial);
  assert.equal(JSON.stringify(initial), before);
  assert.equal(saved.data.schemaVersion, 3);
  assert.deepEqual(saved.data.settings, initial.settings);
  assert.deepEqual(saved.data.areas, initial.areas);
  assert.deepEqual(saved.data.projects, initial.projects);
  assert.deepEqual(new Map(saved.data.tasks.map(task => [task.id, task])), new Map(initial.tasks.map(task => [task.id, task])));
  assert.deepEqual(normalizeWorkspace(saved.data), saved.data);
  assert.deepEqual(saved.members.map(member => member.userId), [user.id]);
  assert.deepEqual(saved.versions.pins, {'keep-id': 1, 'repeat-child': 1});
  assert.equal(Number((await db.query('select next_task_number from public.dayboard_workspaces where id=$1', [saved.workspace.id])).rows[0].next_task_number), 100);
  const updated = await commit(user, saved.workspace.id, [put('task', {...saved.data.tasks.find(task => task.id === 'keep-id'), notes: 'Edited safely'}, 1)]);
  assert.equal(updated.data.tasks.find(task => task.id === 'keep-id').projectId, 'cross-area-project', 'legacy private cross-Area link stays usable');
  assert.equal(updated.data.tasks.find(task => task.id === 'keep-id').createdAt, CREATED);
  assert.equal((await current(user)).data.tasks.find(task => task.id === 'keep-id').today, true);
});

test('a second browser opens the existing board unchanged; retries cannot duplicate or substitute initial content', async () => {
  const user = await identity(), initial = richBoard(), request = crypto.randomUUID();
  const first = await create(user, initial, request);
  const second = await create(user, board());
  assert.equal(second.created, false);
  assert.equal(second.workspace.id, first.workspace.id);
  assert.deepEqual(second.data, first.data);
  const replay = await create(user, initial, request);
  assert.equal(replay.created, true, 'the original migration remains acknowledged after a lost response');
  assert.equal(replay.receipt.replayed, true);
  assert.deepEqual(replay.data, first.data);
  await assert.rejects(create(user, board(), request), errorCode('22023'));
  assert.equal(Number((await db.query("select count(*) from public.dayboard_workspaces where owner_id=$1 and kind='personal'", [user.id])).rows[0].count), 1);
});

test('overlapping create requests settle to one private board without applying the losing payload', async () => {
  const user = await identity(), initial = richBoard();
  const results = await Promise.all([create(user, initial), create(user, board())]);
  assert.equal(results.filter(result => result.created).length, 1);
  assert.equal(results[0].workspace.id, results[1].workspace.id);
  const winner = results.find(result => result.created);
  assert.deepEqual((await current(user)).data, winner.data);
  await assert.rejects(db.query("insert into public.dayboard_workspaces(name,owner_id,kind) values('Duplicate',$1,'personal')", [user.id]), errorCode('23505'));
});

test('private ownership is enforced for snapshots, edits, RLS reads, invitations, and direct membership changes', async () => {
  const owner = await identity(), outsider = await identity();
  const saved = await create(owner, richBoard()), id = saved.workspace.id;
  assert.equal(await current(outsider), null);
  await assert.rejects(snapshot(outsider, id), errorCode('42501'));
  await assert.rejects(commit(outsider, id, []), errorCode('42501'));
  assert.equal((await rpc(outsider, 'dayboard_workspaces')).some(item => item.id === id), false);
  assert.equal((await as(outsider, tx => tx.query('select id from public.dayboard_workspaces where id=$1', [id]))).rows.length, 0);
  for (const actor of [owner, outsider]) {
    await assert.rejects(rpc(actor, 'dayboard_invite', [id, outsider.email]), errorCode('42501'));
    await assert.rejects(rpc(actor, 'dayboard_invitations', [id]), errorCode('42501'));
    await assert.rejects(rpc(actor, 'dayboard_remove_member', [id, owner.id]), errorCode('42501'));
  }
  await assert.rejects(db.query("insert into dayboard_private.members(workspace_id,user_id,role) values($1,$2,'member')", [id, outsider.id]), errorCode('42501'));
  await assert.rejects(db.query("update public.dayboard_workspaces set kind='shared' where id=$1", [id]), errorCode('42501'));
  await assert.rejects(db.query('update public.dayboard_workspaces set owner_id=$2 where id=$1', [id, outsider.id]), errorCode('42501'));
  await assert.rejects(as(owner, tx => tx.query("insert into dayboard_private.members(workspace_id,user_id,role) values($1,$2,'member')", [id, outsider.id])), errorCode('42501'));
  const privileges = (await db.query(`select
    has_table_privilege('authenticated','dayboard_private.personal_workspace_metadata','select') as metadata_read,
    has_function_privilege('anon','public.dayboard_create_personal_workspace(jsonb,uuid)','execute') as anonymous_create,
    has_function_privilege('authenticated','dayboard_private.validate_personal_settings(jsonb)','execute') as helper_execute,
    (select bool_and(not prosecdef) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'dayboard_%') as invoker_wrappers,
    (select relrowsecurity from pg_class where oid='dayboard_private.personal_workspace_metadata'::regclass) as metadata_rls`)).rows[0];
  assert.deepEqual(privileges, {metadata_read: false, anonymous_create: false, helper_execute: false, invoker_wrappers: true, metadata_rls: true});
});

test('owner-only authorization survives a stale or corrupt nonowner membership and forged private invitation', async () => {
  const owner = await identity(), outsider = await identity(), saved = await create(owner), id = saved.workspace.id;
  // Model invalid legacy/operator data, without granting browser write access.
  await db.exec('alter table dayboard_private.members disable trigger dayboard_personal_membership');
  await db.query("insert into dayboard_private.members(workspace_id,user_id,role) values($1,$2,'member')", [id, outsider.id]);
  await db.exec('alter table dayboard_private.members enable trigger dayboard_personal_membership');
  await assert.rejects(snapshot(outsider, id), errorCode('42501'));
  await assert.rejects(commit(outsider, id, []), errorCode('42501'));
  assert.equal((await rpc(outsider, 'dayboard_workspaces')).some(item => item.id === id), false);
  assert.equal((await as(outsider, tx => tx.query('select id from public.dayboard_workspaces where id=$1', [id]))).rows.length, 0);
  const token = crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
  await assert.rejects(db.query("insert into dayboard_private.invitations(workspace_id,email,token_hash,invited_by) values($1,$2,encode(sha256(convert_to($3,'UTF8')),'hex'),$4)", [id, outsider.email, token, owner.id]), errorCode('42501'));
  await db.exec('alter table dayboard_private.invitations disable trigger dayboard_no_personal_invitations');
  await db.query("insert into dayboard_private.invitations(workspace_id,email,token_hash,invited_by) values($1,$2,encode(sha256(convert_to($3,'UTF8')),'hex'),$4)", [id, outsider.email, token, owner.id]);
  await db.exec('alter table dayboard_private.invitations enable trigger dayboard_no_personal_invitations');
  await assert.rejects(rpc(outsider, 'dayboard_invitation_preview', [token]), errorCode('42501'));
  await assert.rejects(rpc(outsider, 'dayboard_accept_invite', [token]), errorCode('42501'));
});

test('invalid initial content is rejected atomically without an empty board, metadata, memberships or receipt', async () => {
  const mutations = [
    value => { value.tasks[0].source.original = {nested: {bad: true}}; },
    value => { value.tasks[0].projectId = 'missing-project'; },
    value => { value.tasks[0].area = 'missing-area'; },
    value => { value.tasks[0].number = value.tasks[1].number; },
    value => { value.tasks[0].id = value.tasks[1].id; },
    value => { value.tasks[0].createdAt = '2026-02-30T12:00:00.000Z'; },
    value => { value.settings.lastReviewAt = 'bad date'; },
    value => { value.settings.unsupported = 'not retained'; },
    value => { value.tasks[1].repeatNextId = 'missing-repeat'; },
    value => { value.areas[1].name = 'Career'; },
    value => { value.schemaVersion = 2; },
    value => { value.schemaVersion = null; },
    value => { value.areas = []; },
  ];
  for (const change of mutations) {
    const user = await identity(), invalid = structuredClone(richBoard()), request = crypto.randomUUID();
    change(invalid);
    await assert.rejects(create(user, invalid, request), errorCode('22023'));
    assert.equal(await current(user), null);
    assert.equal(Number((await db.query('select count(*) from dayboard_private.receipts where user_id=$1', [user.id])).rows[0].count), 0);
    assert.equal(Number((await db.query('select count(*) from dayboard_private.members where user_id=$1', [user.id])).rows[0].count), 0);
    assert.equal(Number((await db.query('select count(*) from public.dayboard_workspaces where owner_id=$1', [user.id])).rows[0].count), 0);
    assert.equal((await create(user, richBoard(), request)).created, true, 'failed creation does not consume the retry ID');
  }
});

test('personal edits keep per-record conflicts and idempotent retries while separate task edits succeed', async () => {
  const owner = await identity(), first = await create(owner, richBoard()), id = first.workspace.id;
  const request = crypto.randomUUID(), original = first.data.tasks.find(task => task.id === 'keep-id');
  const changes = [put('task', {...original, title: 'Saved from browser one'}, 1)];
  const changed = await commit(owner, id, changes, request);
  const otherTask = first.data.tasks.find(task => task.id === 'repeat-child');
  await commit(owner, id, [put('task', {...otherTask, title: 'Saved from browser two'}, 1)]);
  await assert.rejects(commit(owner, id, [put('task', {...original, title: 'Stale task edit'}, 1)]), errorCode('40001'));
  const replay = await commit(owner, id, changes, request);
  assert.equal(replay.receipt.replayed, true);
  assert.equal(replay.data.tasks.find(task => task.id === 'keep-id').title, 'Saved from browser one');
  assert.equal(replay.data.tasks.find(task => task.id === 'repeat-child').title, 'Saved from browser two');
  assert.equal(replay.data.tasks.find(task => task.id === 'keep-id').createdAt, CREATED);
  assert.equal(changed.versions.tasks['keep-id'], 2);
});

test('private backup additions keep history and available numbers, allocating safely when another browser used one', async () => {
  const owner = await identity(), saved = await create(owner, richBoard()), id = saved.workspace.id;
  const first = makeTask({id: 'backup-addition', number: 130, title: 'Historical import', area: 'career', updatedAt: UPDATED}, CREATED);
  const added = await commit(owner, id, [put('task', first)]);
  assert.equal(added.data.tasks.find(task => task.id === first.id).number, 130);
  assert.equal(added.data.tasks.find(task => task.id === first.id).createdAt, CREATED);
  assert.equal(added.data.tasks.find(task => task.id === first.id).updatedAt, UPDATED);
  const second = makeTask({id: 'other-browser-addition', number: 130, title: 'Competing number', area: 'career', updatedAt: UPDATED}, CREATED);
  const current = await commit(owner, id, [put('task', second)]);
  assert.equal(current.data.tasks.find(task => task.id === second.id).number, 131);
  assert.equal(current.data.tasks.find(task => task.id === second.id).createdAt, CREATED);
});

test('a private board does not consume shared organizer quota and the existing shared invitation flow still works', async () => {
  const owner = await identity(), member = await identity();
  await create(owner, richBoard());
  await db.query('insert into dayboard_private.organizer_approvals(email,workspace_limit) values($1,1)', [owner.email]);
  assert.deepEqual(await rpc(owner, 'dayboard_capabilities'), {mayCreateWorkspace: true, workspaceLimit: 1, ownedWorkspaceCount: 0});
  const shared = await rpc(owner, 'dayboard_create_workspace', ['Still shared', crypto.randomUUID()]);
  assert.equal(shared.workspace.kind, 'shared');
  assert.deepEqual(await rpc(owner, 'dayboard_capabilities'), {mayCreateWorkspace: false, workspaceLimit: 1, ownedWorkspaceCount: 1});
  await assert.rejects(rpc(owner, 'dayboard_create_workspace', ['Over allowance', crypto.randomUUID()]), errorCode('22023'));
  const invitation = await rpc(owner, 'dayboard_invite', [shared.workspace.id, member.email]);
  assert.equal((await rpc(member, 'dayboard_accept_invite', [invitation.token])).workspace.id, shared.workspace.id);
  assert.equal((await rpc(member, 'dayboard_workspaces')).length, 1);
  assert.deepEqual((await rpc(owner, 'dayboard_workspaces')).map(item => item.kind).sort(), ['personal', 'shared']);
});
