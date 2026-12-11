import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('Postgres isolates owners, rejects unverified identities and stale writes, and limits deletion to the current owner', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key, email_confirmed_at timestamptz, is_anonymous boolean default false);
      create function auth.jwt() returns jsonb language sql stable as
        $$ select nullif(current_setting('request.jwt.claims',true),'')::jsonb $$;
      create function auth.uid() returns uuid language sql stable as
        $$ select (auth.jwt()->>'sub')::uuid $$;
      grant usage on schema auth to authenticated;
      insert into auth.users values
        ('00000000-0000-4000-8000-000000000001',now(),false),
        ('00000000-0000-4000-8000-000000000002',now(),false),
        ('00000000-0000-4000-8000-000000000003',null,false),
        ('00000000-0000-4000-8000-000000000004',now(),true);`);
    const dir = new URL('../supabase/migrations/', import.meta.url);
    for (const file of (await readdir(dir)).filter(n => n.endsWith('.sql')).sort()) await db.exec(await readFile(new URL(file, dir), 'utf8'));
    const id = n => '00000000-0000-4000-8000-00000000000' + n;
    const login = async (n, extra = {}) => {
      await db.exec('reset role; set role authenticated;');
      await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({sub: id(n), is_anonymous: false, ...extra})]);
    };
    const document = {
      version: 1, profile: {name: 'First', currency: 'USD'}, asOf: '2026-12-11', nextPayday: '2026-12-15',
      monthlyIncome: 280000, checking: 50000, cashBuffer: 10000, nextPayAmount: 140000,
      essentialsReserve: 10000, transferReserve: 0, plan: [], bills: [], goals: [], expenses: [],
      debt: {balance: 0, apr: 0, payment: 0}, progress: {lessons: [], scenarios: [], reviews: [], milestones: []}
    };
    const insert = 'insert into public.mb_budgets(document) values($1) returning revision';
    await db.exec('set role anon');
    await assert.rejects(db.query('select * from public.mb_budgets'), {code: '42501'});
    await assert.rejects(db.query(insert, [document]), {code: '42501'});
    await assert.rejects(db.query('select moneyboard_private.verified_budget_owner()'), {code: '42501'});
    await login(3, {user_metadata: {email_verified: true}});
    await assert.rejects(db.query(insert, [document]), {code: '42501'});
    await login(4);
    await assert.rejects(db.query(insert, [document]), {code: '42501'});
    await login(5);
    await assert.rejects(db.query(insert, [document]), {code: '42501'});

    await login(1);
    assert.equal(Number((await db.query(insert, [document])).rows[0].revision), 1);
    await assert.rejects(db.query(insert, [document]), {code: '23505'});
    await assert.rejects(db.query("update public.mb_budgets set document='{}'"), {code: '23514'});
    await assert.rejects(db.query('update public.mb_budgets set owner_id=owner_id'), {code: '42501'});
    await assert.rejects(db.query('update public.mb_budgets set revision=99'), {code: '42501'});
    await assert.rejects(db.query('update public.mb_budgets set updated_at=now()'), {code: '42501'});
    await assert.rejects(db.query('insert into public.mb_budgets(owner_id,document) values($1,$2)', [id(2), document]), {code: '42501'});
    await login(2);
    assert.equal((await db.query('select * from public.mb_budgets')).rows.length, 0);
    assert.equal((await db.query('update public.mb_budgets set document=$1 returning revision', [document])).rows.length, 0);
    assert.equal((await db.query('delete from public.mb_budgets returning owner_id')).rows.length, 0);
    await db.query(insert, [{...document, profile: {...document.profile, name: 'Second'}}]);
    assert.deepEqual((await db.query("select document->'profile'->>'name' as name from public.mb_budgets")).rows, [{name: 'Second'}]);

    await login(1);
    const update = 'update public.mb_budgets set document=$1 where owner_id=$2 and revision=1 returning revision';
    assert.equal(Number((await db.query(update, [{...document, checking: 45000}, id(1)])).rows[0].revision), 2);
    assert.equal((await db.query(update, [document, id(1)])).rows.length, 0);
    assert.equal((await db.query('delete from public.mb_budgets where revision=1 returning owner_id')).rows.length, 0);
    await login(1, {is_anonymous: true});
    assert.equal((await db.query('select * from public.mb_budgets')).rows.length, 0);
    await db.exec("reset role; update auth.users set email_confirmed_at=null where id='00000000-0000-4000-8000-000000000001';");
    await login(1);
    assert.equal((await db.query('select * from public.mb_budgets')).rows.length, 0);
    await db.exec("reset role; update auth.users set email_confirmed_at=now() where id='00000000-0000-4000-8000-000000000001';");
    await login(1);
    assert.equal((await db.query('delete from public.mb_budgets where revision=2 returning owner_id')).rows.length, 1);
    await login(2);
    assert.equal((await db.query('select * from public.mb_budgets')).rows.length, 1);
  } finally { await db.close(); }
});
