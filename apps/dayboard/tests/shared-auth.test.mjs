import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {TeamService} from '../public/shared.mjs';

const USER = 'e0000000-0000-4000-8000-000000000001';
const NOW = '2026-12-11T12:00:00.000Z';
const config = {enabled: true, url: 'https://shared-accounts.supabase.co', publishableKey: 'sb_publishable_test', hostingMode: 'shared-project', authMode: 'password'};
const verifiedUser = overrides => ({id: USER, email: 'person@example.test', email_confirmed_at: NOW, is_anonymous: false, ...overrides});
const signedIn = (overrides = {}) => {
  const user = verifiedUser(overrides);
  return {data: {user, session: {user, access_token: 'synthetic-access-token', refresh_token: 'synthetic-refresh-token'}}, error: null};
};

class MemoryStorage {
  constructor() {
    this.values = new Map([['dfe.dayboard.v1', 'unchanged-personal-workspace'], ['another-app.fixture', 'unchanged-other-app']]);
    this.writes = [];
  }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.writes.push([key, String(value)]); this.values.set(key, String(value)); }
  removeItem(key) { this.writes.push([key, null]); this.values.delete(key); }
}

function setup({configuration = config, passwordResponse = signedIn(), passwordThrows = null} = {}) {
  const storage = new MemoryStorage(), calls = {factory: [], password: [], otp: [], signOut: [], signup: [], rpc: []};
  let authCallback, currentSession = null, sdkOptions;
  const client = {
    auth: {
      onAuthStateChange(callback) { authCallback = callback; return {data: {subscription: {unsubscribe() {}}}}; },
      async getSession() { return {data: {session: currentSession}, error: null}; },
      async signInWithPassword(args) {
        calls.password.push({...args});
        if (passwordThrows) throw passwordThrows;
        if (passwordResponse.data?.session) {
          currentSession = passwordResponse.data.session;
          // The SDK owns session persistence. Simulate its auth event and token
          // storage to ensure rejected sessions are actively cleared.
          sdkOptions.auth.storage?.setItem(sdkOptions.auth.storageKey, JSON.stringify(currentSession));
          authCallback?.('SIGNED_IN', currentSession);
        }
        return passwordResponse;
      },
      async signInWithOtp(args) { calls.otp.push(structuredClone(args)); return {error: null}; },
      async signOut(args) {
        calls.signOut.push(args); currentSession = null;
        sdkOptions.auth.storage?.removeItem(sdkOptions.auth.storageKey);
        authCallback?.('SIGNED_OUT', null);
        return {error: null};
      },
      async signUp(args) { calls.signup.push(args); throw new Error('Dayboard must not create an account while signing in.'); },
    },
    async rpc(name, args) { calls.rpc.push({name, args}); throw new Error('Sign-in must not read or write workspace data.'); },
  };
  const service = new TeamService(configuration, {storage, clientFactory: async (url, key, options) => {
    calls.factory.push({url, key}); sdkOptions = options; return client;
  }});
  return {service, storage, calls, get currentSession() { return currentSession; }, get sdkOptions() { return sdkOptions; }};
}

function assertWorkspaceUnchanged(storage, calls) {
  assert.equal(storage.getItem('dfe.dayboard.v1'), 'unchanged-personal-workspace');
  assert.equal(storage.getItem('another-app.fixture'), 'unchanged-other-app');
  assert.equal(calls.signup.length, 0);
  assert.equal(calls.rpc.length, 0, 'sign-in does not grant or create a Dayboard workspace');
}

test('shared-project password sign-in uses the existing identity and preserves the exact password without storing it', async () => {
  const {service, storage, calls, ...fixture} = setup();
  const password = '  intentional password spaces\t';
  const result = await service.signInWithPassword('  PERSON@EXAMPLE.TEST ', password);
  assert.deepEqual(calls.password, [{email: 'person@example.test', password}]);
  assert.equal(service.user?.id, USER);
  assert.equal(service.user?.email_confirmed_at, NOW);
  assert.equal(calls.otp.length, 0);
  const returned = JSON.stringify(result) || '';
  for (const hidden of [password, 'synthetic-access-token', 'synthetic-refresh-token', '"password"', '"access_token"', '"refresh_token"']) {
    assert(!returned.includes(hidden), `sign-in result must exclude ${hidden.includes('password') ? 'password data' : 'tokens'}`);
  }
  assert(!JSON.stringify(storage.writes).includes(password));
  assert(!JSON.stringify(service.config).includes(password));
  assertWorkspaceUnchanged(storage, calls);
});

test('password failures leave personal work untouched and never fall back to signup or email delivery', async () => {
  const response = {data: {user: null, session: null}, error: {code: 'invalid_credentials', message: 'Invalid login credentials'}};
  const {service, storage, calls} = setup({passwordResponse: response});
  const password = 'incorrect-private-password';
  await assert.rejects(service.signInWithPassword('person@example.test', password));
  assert.equal(service.session, null);
  assert.equal(service.user, null);
  assert.equal(calls.otp.length, 0);
  assert(!JSON.stringify(storage.writes).includes(password));
  assertWorkspaceUnchanged(storage, calls);
});

test('unverified or anonymous password responses are rejected and the SDK session is cleared', async () => {
  for (const override of [{email_confirmed_at: null}, {is_anonymous: true}]) {
    const fixture = setup({passwordResponse: signedIn(override)});
    await assert.rejects(fixture.service.signInWithPassword('person@example.test', 'do-not-retain'));
    assert.equal(fixture.service.user, null);
    assert.equal(fixture.service.session, null);
    assert.equal(fixture.currentSession, null);
    assert(fixture.calls.signOut.some(call => call?.scope === 'local'));
    assert(![...fixture.storage.values.values()].some(value => value.includes('synthetic-access-token')));
    assert(!JSON.stringify(fixture.storage.writes).includes('do-not-retain'));
    assertWorkspaceUnchanged(fixture.storage, fixture.calls);
  }
});

test('password sign-in requires a complete session for the same verified identity', async () => {
  const scenarios = [
    {data: {user: verifiedUser(), session: null}, error: null},
    {data: {user: verifiedUser(), session: {...signedIn().data.session, user: verifiedUser({id: 'e0000000-0000-4000-8000-000000000002'})}}, error: null},
  ];
  for (const passwordResponse of scenarios) {
    const fixture = setup({passwordResponse});
    await assert.rejects(fixture.service.signInWithPassword('person@example.test', 'temporary-password'));
    assert.equal(fixture.service.user, null);
    assert.equal(fixture.service.session, null);
    assertWorkspaceUnchanged(fixture.storage, fixture.calls);
  }
});

test('the deployment auth mode blocks unavailable sign-in methods before sending credentials', async () => {
  const passwordOnly = setup();
  await assert.rejects(passwordOnly.service.requestSignIn('person@example.test'));
  assert.equal(passwordOnly.calls.otp.length, 0);
  const emailOnly = setup({configuration: {...config, authMode: 'email-link'}});
  await assert.rejects(emailOnly.service.signInWithPassword('person@example.test', 'not-sent'));
  assert.equal(emailOnly.calls.password.length, 0);
  for (const fixture of [passwordOnly, emailOnly]) assertWorkspaceUnchanged(fixture.storage, fixture.calls);
});

test('shared-project email links never create accounts while dedicated legacy configuration retains its admission flow', async () => {
  const previousLocation = globalThis.location;
  globalThis.location = {origin: 'https://dayboard.example.test', pathname: '/', hash: '#invite=private-invitation'};
  try {
    for (const mode of ['email-link', 'password-and-email-link']) {
      const fixture = setup({configuration: {...config, authMode: mode}});
      await fixture.service.requestSignIn(' PERSON@EXAMPLE.TEST ');
      assert.deepEqual(fixture.calls.otp[0], {email: 'person@example.test', options: {emailRedirectTo: 'https://dayboard.example.test/', shouldCreateUser: false}});
      assertWorkspaceUnchanged(fixture.storage, fixture.calls);
      if (mode === 'password-and-email-link') {
        await fixture.service.signInWithPassword('person@example.test', 'existing-account-password');
        assert.equal(fixture.calls.password.length, 1);
      }
    }
    const legacy = setup({configuration: {enabled: true, url: config.url, publishableKey: config.publishableKey}});
    await legacy.service.requestSignIn('person@example.test');
    assert.equal(legacy.calls.otp[0].options.shouldCreateUser, true);
    assert.equal(legacy.calls.otp[0].options.emailRedirectTo, 'https://dayboard.example.test/');
    assertWorkspaceUnchanged(legacy.storage, legacy.calls);
  } finally {
    if (previousLocation === undefined) delete globalThis.location; else globalThis.location = previousLocation;
  }
});

test('unknown hosting or auth modes cannot initialize an SDK client', async () => {
  for (const configuration of [{...config, authMode: 'automatic-signup'}, {...config, hostingMode: 'unrestricted'}]) {
    const fixture = setup({configuration});
    await fixture.service.init();
    assert.equal(fixture.service.configured, false);
    assert.equal(fixture.calls.factory.length, 0);
    await assert.rejects(fixture.service.signInWithPassword('person@example.test', 'must-not-send'));
    await assert.rejects(fixture.service.requestSignIn('person@example.test'));
    assert.equal(fixture.calls.factory.length, 0);
    assertWorkspaceUnchanged(fixture.storage, fixture.calls);
  }
});

test('cohosted application identities need Dayboard approval or invitation and existing application data stays intact', async () => {
  const {PGlite} = await import('@electric-sql/pglite');
  const db = new PGlite();
  const member = 'e0000000-0000-4000-8000-000000000002';
  try {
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
      grant usage on schema auth to authenticated;
      -- A representative existing application's table, policy and records.
      -- It is deliberately outside Dayboard's namespace and predates migration.
      create table public.other_app_clients_fixture(id text primary key,owner_id uuid,payload jsonb);
      alter table public.other_app_clients_fixture enable row level security;
      create policy other_app_owner on public.other_app_clients_fixture to authenticated using(owner_id=auth.uid());
      grant select on public.other_app_clients_fixture to authenticated;
    `);
    for (const [id, email] of [[USER, 'owner@cohost.invalid'], [member, 'member@cohost.invalid']]) {
      await db.query('insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values($1,$2,$3,$4)', [id, email, NOW, JSON.stringify({app: 'MayhemManaged', role: 'owner', organizer: true})]);
    }
    await db.query('insert into public.other_app_clients_fixture values($1,$2,$3)', ['existing-client', USER, JSON.stringify({name: 'Existing client', source: 'unchanged'})]);
    const beforeRows = (await db.query('select * from public.other_app_clients_fixture')).rows;
    const beforePolicy = (await db.query("select policyname,roles,cmd,qual from pg_policies where tablename='other_app_clients_fixture'")).rows;
    const directory = fileURLToPath(new URL('../supabase/migrations/', import.meta.url));
    for (const file of readdirSync(directory).filter(file => file.endsWith('.sql')).sort()) await db.exec(readFileSync(`${directory}/${file}`, 'utf8'));

    const rpc = (id, name, args = []) => db.transaction(async tx => {
      await tx.exec('set local role authenticated');
      await tx.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({sub: id, role: 'authenticated', user_metadata: {app: 'MayhemManaged', role: 'owner', organizer: true}})]);
      return (await tx.query(`select public.${name}(${args.map((_, i) => `$${i + 1}`).join(',')}) as result`, args)).rows[0].result;
    });
    assert.deepEqual(await rpc(USER, 'dayboard_workspaces'), []);
    await assert.rejects(rpc(USER, 'dayboard_create_workspace', ['Unapproved board', crypto.randomUUID()]), error => error.code === '42501');
    await db.query('insert into dayboard_private.organizer_approvals(email) values($1)', ['owner@cohost.invalid']);
    const board = await rpc(USER, 'dayboard_create_workspace', ['Authorized board', crypto.randomUUID()]);
    assert.deepEqual(await rpc(member, 'dayboard_workspaces'), []);
    await assert.rejects(rpc(member, 'dayboard_snapshot', [board.workspace.id]), error => error.code === '42501');
    const invite = await rpc(USER, 'dayboard_invite', [board.workspace.id, 'member@cohost.invalid']);
    assert.deepEqual(await rpc(member, 'dayboard_workspaces'), [], 'an invitation alone does not join the board');
    const joined = await rpc(member, 'dayboard_accept_invite', [invite.token]);
    assert.equal(joined.workspace.role, 'member');
    await assert.rejects(rpc(member, 'dayboard_create_workspace', ['No organizer rights', crypto.randomUUID()]), error => error.code === '42501');
    assert.equal((await db.query('select count(*)::int as count from auth.users')).rows[0].count, 2, 'existing app identities are reused, not copied or replaced');
    assert.deepEqual((await db.query('select * from public.other_app_clients_fixture')).rows, beforeRows);
    assert.deepEqual((await db.query("select policyname,roles,cmd,qual from pg_policies where tablename='other_app_clients_fixture'")).rows, beforePolicy);
    assert.equal((await db.query("select has_table_privilege('authenticated','public.other_app_clients_fixture','select') as permitted")).rows[0].permitted, true);
  } finally { await db.close(); }
});
