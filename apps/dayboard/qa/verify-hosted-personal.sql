-- Run the entire file using the trusted database connection. No DDL occurs.
-- Every synthetic auth row and application write is inside BEGIN...ROLLBACK.
-- No password, identity, token, or session is created. Never substitute real
-- account data. The final SELECT emits one summary before the rollback.
-- Afterwards independently count auth.users emails matching
-- 'dayboard-private-qa-%@example.invalid'; the expected count is zero.

begin;
set local statement_timeout='30s';
set local lock_timeout='5s';

do $$
declare fixture jsonb;
begin
select jsonb_build_object('ownerId',owner_id,'otherId',other_id,'ownerEmail',
  'dayboard-private-qa-'||owner_id::text||'@example.invalid','otherEmail',
  'dayboard-private-qa-'||other_id::text||'@example.invalid','requestId',
  gen_random_uuid(),'board',
  jsonb_build_object(
    'schemaVersion',3,'revision',7,'updatedAt','2024-06-03T12:00:00.000Z',
    'areas',jsonb_build_array(jsonb_build_object('id','qa-area','name','Synthetic area','color','blue')),
    'projects',jsonb_build_array(jsonb_build_object('id','qa-project','name','Synthetic project','area','qa-area',
      'url','https://example.invalid/project','description','Synthetic project context','starter',false,'archived',false)),
    'tasks',jsonb_build_array(
      task||jsonb_build_object('id','qa-task-one','number',10,'title','Synthetic task one','today',true,
        'source',jsonb_build_object('provider','clickup','scope','Synthetic QA','itemId','fixture-123',
          'url','https://example.invalid/source','fingerprint','synthetic-fingerprint',
          'original',jsonb_build_object('Synthetic',true),'importedAt','2024-06-03T12:00:00.000Z','baseline','{}'::jsonb)),
      task||jsonb_build_object('id','qa-task-two','number',30,'title','Synthetic task two','today',false)),
    'settings',jsonb_build_object('theme','light','density','compact','welcomeDismissed',true,
      'lastBackupAt',null,'lastReviewAt','2024-06-03T12:00:00.000Z'))) into fixture
from (select gen_random_uuid() as owner_id,gen_random_uuid() as other_id,
  '{"area":"qa-area","status":"next","priority":"normal","projectId":"qa-project",
"notes":"Synthetic notes only","due":"","followUp":"","effort":0,"checklist":[{"id":"qa-check","text":"Synthetic checklist","done":true}],
"createdAt":"2024-01-02T09:30:00.000Z","updatedAt":"2024-06-03T12:00:00.000Z","completedAt":null,
"archived":false,"starter":false,"repeat":"none","repeatNextId":"","url":"https://example.invalid/task","order":0}'::jsonb as task) fixture;


  -- Rollback-only verified Auth fixtures, without sign-in credentials.
  insert into auth.users(id,email,email_confirmed_at,is_anonymous,raw_user_meta_data,created_at,updated_at)
  values((fixture->>'ownerId')::uuid,fixture->>'ownerEmail',now(),false,'{}'::jsonb,now(),now()),
    ((fixture->>'otherId')::uuid,fixture->>'otherEmail',now(),false,'{}'::jsonb,now(),now());
  perform set_config('dayboard_qa.fixture',fixture::text,true);
  perform set_config('dayboard_qa.results','[]',true);
end $$;

set local role authenticated;
do $$ begin perform set_config('request.jwt.claims',jsonb_build_object(
  'sub',current_setting('dayboard_qa.fixture')::jsonb->>'ownerId',
  'email',current_setting('dayboard_qa.fixture')::jsonb->>'ownerEmail',
  'role','authenticated','is_anonymous',false)::text,true); end $$;

do $$
declare
  fixture jsonb:=current_setting('dayboard_qa.fixture')::jsonb;
  checks jsonb:='[]'::jsonb;
  fixture_owner_id uuid:=(fixture->>'ownerId')::uuid;
  fixture_other_id uuid:=(fixture->>'otherId')::uuid;
  fixture_other_email text:=fixture->>'otherEmail';
  fixture_request_id uuid:=(fixture->>'requestId')::uuid;
  fixture_board jsonb:=fixture->'board';
  initial jsonb; opened jsonb; changed jsonb; independent jsonb; retried jsonb;
  first_task jsonb; second_task jsonb; empty_board jsonb; change_batch jsonb;
  commit_request uuid:=gen_random_uuid(); workspace_id uuid;
begin
 begin
  checks:=checks||jsonb_build_array(jsonb_build_object('test','private lookup starts absent','passed',(public.dayboard_personal_workspace() is null) is true));
  checks:=checks||jsonb_build_array(jsonb_build_object('test','lookup did not create a workspace','passed',(not exists(select 1 from public.dayboard_workspaces where owner_id=fixture_owner_id)) is true));
  checks:=checks||jsonb_build_array(jsonb_build_object('test','verified account has no organizer approval','passed',(not (public.dayboard_capabilities()->>'mayCreateWorkspace')::boolean) is true));

  initial:=public.dayboard_create_personal_workspace(fixture_board,fixture_request_id);
  workspace_id:=(initial->'workspace'->>'id')::uuid;
  perform set_config('dayboard_qa.workspace',workspace_id::text,true);
  checks:=checks||jsonb_build_array(jsonb_build_object('test','personal creation succeeds without organizer approval','passed',(
    (initial->>'created')::boolean and initial->'workspace'->>'kind'='personal'
    and initial->'workspace'->>'ownerId'=fixture_owner_id::text) is true));
  checks:=checks||jsonb_build_array(jsonb_build_object('test','migration preserves task content and history','passed',(initial->'data'->'tasks'=fixture_board->'tasks') is true));
  checks:=checks||jsonb_build_array(jsonb_build_object('test','migration preserves projects and areas','passed',(
    initial->'data'->'projects'=fixture_board->'projects' and initial->'data'->'areas'=fixture_board->'areas') is true));
  checks:=checks||jsonb_build_array(jsonb_build_object('test','migration retains private settings seed','passed',(initial->'data'->'settings'=fixture_board->'settings') is true));
  checks:=checks||jsonb_build_array(jsonb_build_object('test','Today is stored for the owner','passed',(initial->'versions'->'pins'='{"qa-task-one":1}'::jsonb) is true));
  checks:=checks||jsonb_build_array(jsonb_build_object('test','lookup reopens the same saved board','passed',(public.dayboard_personal_workspace()->'data'=initial->'data') is true));

  empty_board:=fixture_board||jsonb_build_object('tasks','[]'::jsonb,'projects','[]'::jsonb);
  opened:=public.dayboard_create_personal_workspace(empty_board,gen_random_uuid());
  checks:=checks||jsonb_build_array(jsonb_build_object('test','a second empty browser cannot overwrite the account board','passed',(
    not (opened->>'created')::boolean and opened->'workspace'=initial->'workspace' and opened->'data'=initial->'data') is true));
  retried:=public.dayboard_create_personal_workspace(fixture_board,fixture_request_id);
  checks:=checks||jsonb_build_array(jsonb_build_object('test','migration receipt retry is idempotent','passed',(
    (retried->>'created')::boolean and (retried->'receipt'->>'replayed')::boolean
    and retried->'receipt'->>'requestId'=fixture_request_id::text and retried->'data'=initial->'data') is true));
  begin
    execute format('select public.dayboard_create_personal_workspace(%L::jsonb,%L::uuid)',empty_board::text,fixture_request_id::text);
    checks:=checks||jsonb_build_array(jsonb_build_object('test','a migration request cannot substitute its payload','passed',false,'observed','Request unexpectedly succeeded'));
  exception when others then
    checks:=checks||jsonb_build_array(jsonb_build_object('test','a migration request cannot substitute its payload','passed',sqlstate='22023','observed',sqlstate));
  end;

  first_task:=initial->'data'->'tasks'->0;
  second_task:=initial->'data'->'tasks'->1;
  change_batch:=jsonb_build_array(jsonb_build_object('entity','task','id','qa-task-one','operation','put','expectedVersion',1,
    'value',first_task||jsonb_build_object('title','Changed by synthetic browser one')));
  changed:=public.dayboard_commit(workspace_id,commit_request,change_batch);
  independent:=public.dayboard_commit(workspace_id,gen_random_uuid(),jsonb_build_array(jsonb_build_object(
    'entity','task','id','qa-task-two','operation','put','expectedVersion',1,
    'value',second_task||jsonb_build_object('title','Changed by synthetic browser two'))));
  checks:=checks||jsonb_build_array(jsonb_build_object('test','independent browser edits preserve both tasks','passed',(
    independent->'data'->'tasks'->0->>'title'='Changed by synthetic browser one'
    and independent->'data'->'tasks'->1->>'title'='Changed by synthetic browser two') is true));
  begin
    execute format('select public.dayboard_commit(%L::uuid,%L::uuid,%L::jsonb)',workspace_id::text,gen_random_uuid()::text,
      jsonb_build_array(jsonb_build_object('entity','task','id','qa-task-one','operation','put','expectedVersion',1,
        'value',first_task||jsonb_build_object('title','Stale synthetic write')))::text);
    checks:=checks||jsonb_build_array(jsonb_build_object('test','same-task stale writes fail with 40001','passed',false,'observed','Request unexpectedly succeeded'));
  exception when others then
    checks:=checks||jsonb_build_array(jsonb_build_object('test','same-task stale writes fail with 40001','passed',sqlstate='40001','observed',sqlstate));
  end;
  retried:=public.dayboard_commit(workspace_id,commit_request,change_batch);
  checks:=checks||jsonb_build_array(jsonb_build_object('test','lost-response retry preserves newer independent edits','passed',(
    (retried->'receipt'->>'replayed')::boolean and retried->'data'=independent->'data') is true));
  checks:=checks||jsonb_build_array(jsonb_build_object('test','ordinary edits retain original creation history and Today','passed',(
    retried->'data'->'tasks'->0->>'createdAt'='2024-01-02T09:30:00.000Z'
    and (retried->'data'->'tasks'->0->>'today')::boolean) is true));
  begin
    execute format('select public.dayboard_invite(%L::uuid,%L)',workspace_id::text,fixture_other_email);
    checks:=checks||jsonb_build_array(jsonb_build_object('test','the owner cannot invite another person to a private board','passed',false,'observed','Request unexpectedly succeeded'));
  exception when others then
    checks:=checks||jsonb_build_array(jsonb_build_object('test','the owner cannot invite another person to a private board','passed',sqlstate='42501','observed',sqlstate));
  end;
  begin
    execute format('update dayboard_private.tasks set version=version where workspace_id=%L::uuid',workspace_id::text);
    checks:=checks||jsonb_build_array(jsonb_build_object('test','browser roles cannot directly update private task rows','passed',false,'observed','Request unexpectedly succeeded'));
  exception when others then
    checks:=checks||jsonb_build_array(jsonb_build_object('test','browser roles cannot directly update private task rows','passed',sqlstate='42501','observed',sqlstate));
  end;
  begin
    execute format('insert into dayboard_private.members(workspace_id,user_id,role) values(%L::uuid,%L::uuid,%L)',
      workspace_id::text,fixture_other_id::text,'member');
    checks:=checks||jsonb_build_array(jsonb_build_object('test','browser roles cannot directly add private memberships','passed',false,'observed','Request unexpectedly succeeded'));
  exception when others then
    checks:=checks||jsonb_build_array(jsonb_build_object('test','browser roles cannot directly add private memberships','passed',sqlstate='42501','observed',sqlstate));
  end;
exception when others then
  checks:=checks||jsonb_build_array(jsonb_build_object('test','owner lifecycle completed','passed',false,'observed',sqlstate));
 end;
 perform set_config('dayboard_qa.results',checks::text,true);
end $$;


reset role;
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims',jsonb_build_object(
  'sub',current_setting('dayboard_qa.fixture')::jsonb->>'otherId',
  'email',current_setting('dayboard_qa.fixture')::jsonb->>'otherEmail',
  'role','authenticated','is_anonymous',false)::text,true); end $$;

do $$
declare
  fixture jsonb:=current_setting('dayboard_qa.fixture')::jsonb;
  target uuid:=nullif(current_setting('dayboard_qa.workspace',true),'')::uuid;
  checks jsonb:=current_setting('dayboard_qa.results')::jsonb;
begin
 begin
  checks:=checks||jsonb_build_array(jsonb_build_object('test','second identity remains without a personal board','passed',(public.dayboard_personal_workspace() is null) is true));
  checks:=checks||jsonb_build_array(jsonb_build_object('test','a different account cannot see private realtime metadata','passed',(
    target is not null and not exists(select 1 from public.dayboard_workspaces where id=target)) is true));
  checks:=checks||jsonb_build_array(jsonb_build_object('test','a different account cannot list the private board','passed',(
    not exists(select 1 from jsonb_array_elements(public.dayboard_workspaces()) w where w->>'id'=target::text)) is true));
  begin
    execute format('select public.dayboard_snapshot(%L::uuid)',target::text);
    checks:=checks||jsonb_build_array(jsonb_build_object('test','another account cannot read a private snapshot','passed',false,'observed','Request unexpectedly succeeded'));
  exception when others then
    checks:=checks||jsonb_build_array(jsonb_build_object('test','another account cannot read a private snapshot','passed',sqlstate='42501','observed',sqlstate));
  end;
  begin
    execute format('select public.dayboard_commit(%L::uuid,%L::uuid,%L::jsonb)',target::text,gen_random_uuid()::text,'[]');
    checks:=checks||jsonb_build_array(jsonb_build_object('test','another account cannot write the private board','passed',false,'observed','Request unexpectedly succeeded'));
  exception when others then
    checks:=checks||jsonb_build_array(jsonb_build_object('test','another account cannot write the private board','passed',sqlstate='42501','observed',sqlstate));
  end;
  begin
    execute format('select public.dayboard_invite(%L::uuid,%L)',target::text,(fixture->>'otherEmail'));
    checks:=checks||jsonb_build_array(jsonb_build_object('test','another account cannot invite to the private board','passed',false,'observed','Request unexpectedly succeeded'));
  exception when others then
    checks:=checks||jsonb_build_array(jsonb_build_object('test','another account cannot invite to the private board','passed',sqlstate='42501','observed',sqlstate));
  end;
  begin
    execute format('select id from dayboard_private.tasks where workspace_id=%L::uuid',target::text);
    checks:=checks||jsonb_build_array(jsonb_build_object('test','browser roles cannot directly read private task rows','passed',false,'observed','Request unexpectedly succeeded'));
  exception when others then
    checks:=checks||jsonb_build_array(jsonb_build_object('test','browser roles cannot directly read private task rows','passed',sqlstate='42501','observed',sqlstate));
  end;
exception when others then
  checks:=checks||jsonb_build_array(jsonb_build_object('test','outsider lifecycle completed','passed',false,'observed',sqlstate));
 end;
 perform set_config('dayboard_qa.results',checks::text,true);
end $$;


reset role;
with results as (
  select value->>'test' as test,(value->>'passed')::boolean as passed,value->>'observed' as observed
  from jsonb_array_elements(current_setting('dayboard_qa.results')::jsonb)
)
select jsonb_build_object(
  'ok',count(*)=26 and bool_and(passed),
  'checks',count(*),
  'passed',count(*) filter (where passed),
  'failures',coalesce(jsonb_agg(jsonb_build_object('test',test,'observed',observed) order by test) filter (where not passed),'[]'::jsonb),
  'fixtureScope','dayboard-private-qa-*@example.invalid',
  'cleanup','The next statement rolls back all fixtures and verification changes.'
) as verification
from results;

rollback;
