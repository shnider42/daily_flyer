import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {authStorage} from '../public/cloud.mjs';

test('tab sessions stay separate while a confirmation link can use the initiating verifier',()=>{
  const storage=()=>{const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};};
  const shared=storage(), first=authStorage(storage(),shared,'tab1'), second=authStorage(storage(),shared,'tab2');
  first.setItem('tab1','session');first.setItem('tab1-flow-id-code-verifier','proof');
  assert.equal(second.getItem('tab2'),null);
  assert.equal(second.getItem('tab2-flow-id-code-verifier'),'proof');
  second.removeItem('tab2-flow-id-code-verifier');
  assert.equal(first.getItem('tab1-flow-id-code-verifier'),null);
});

test('Postgres enforces owner access, managed columns, document constraints and stale-write protection',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.jwt() returns jsonb language sql stable as
        $$ select nullif(current_setting('request.jwt.claims',true),'')::jsonb $$;
      create function auth.uid() returns uuid language sql stable as
        $$ select (auth.jwt()->>'sub')::uuid $$;
      grant usage on schema auth to authenticated;
      insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');`);
    const dir=new URL('../supabase/migrations/',import.meta.url);
    for(const file of (await readdir(dir)).filter(n=>n.endsWith('.sql')).sort())await db.exec(await readFile(new URL(file,dir),'utf8'));
    const login=async n=>{
      await db.exec('reset role; set role authenticated;');
      await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:'00000000-0000-4000-8000-00000000000'+n,is_anonymous:false})]);
    };
    const document={version:1,name:'First',objective:'',records:[],reviews:[],personas:[]};
    const insert='insert into public.mm_workspaces(document) values($1) returning revision';
    await db.exec('set role anon');
    await assert.rejects(db.query('select * from public.mm_workspaces'),{code:'42501'});
    await assert.rejects(db.query(insert,[document]),{code:'42501'});
    await login(1);
    assert.equal((await db.query(insert,[document])).rows.length,1);
    await assert.rejects(db.query(insert,[document]),{code:'23505'});
    await assert.rejects(db.query("update public.mm_workspaces set document='{}'"),{code:'23514'});
    await assert.rejects(db.query('update public.mm_workspaces set owner_id=owner_id'),{code:'42501'});
    await assert.rejects(db.query('update public.mm_workspaces set revision=9'),{code:'42501'});
    await assert.rejects(db.query('delete from public.mm_workspaces'),{code:'42501'});
    await login(2);
    assert.equal((await db.query('select * from public.mm_workspaces')).rows.length,0);
    assert.equal((await db.query('update public.mm_workspaces set document=$1 returning revision',[document])).rows.length,0);
    await db.query(insert,[{...document,name:'Second'}]);
    assert.deepEqual((await db.query("select document->>'name' as name from public.mm_workspaces")).rows,[{name:'Second'}]);
    await login(1);
    const save='update public.mm_workspaces set document=$1 where revision=1 returning revision';
    assert.equal(Number((await db.query(save,[{...document,name:'Edited'}])).rows[0].revision),2);
    assert.equal((await db.query(save,[document])).rows.length,0);
    await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:'00000000-0000-4000-8000-000000000001',is_anonymous:true})]);
    assert.equal((await db.query('select * from public.mm_workspaces')).rows.length,0);
    await assert.rejects(db.query(insert,[document]),{code:'42501'});
  }finally{await db.close();}
});
