-- One private account board, separate from invitation-based shared workspaces.
-- No local browser data is read by this migration. Initial data is copied only
-- through the authenticated, explicit, atomic create-personal RPC below.

alter table public.dayboard_workspaces
  add column kind text not null default 'shared' check (kind in ('shared','personal'));
create unique index dayboard_one_personal_workspace_per_owner
  on public.dayboard_workspaces(owner_id) where kind='personal';

-- Initial preferences are a seed, not a synchronized display-settings store.
-- Keep them out of the public realtime metadata table.
create table dayboard_private.personal_workspace_metadata (
  workspace_id uuid primary key references public.dayboard_workspaces(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings)='object'),
  schema_version integer not null check (schema_version in (2,3))
);
alter table dayboard_private.personal_workspace_metadata enable row level security;
revoke all on dayboard_private.personal_workspace_metadata from public,anon,authenticated,supabase_auth_admin;

alter table dayboard_private.receipts drop constraint receipts_operation_check;
alter table dayboard_private.receipts add constraint receipts_operation_check
  check (operation in ('create','commit','create-personal'));

create function dayboard_private.protect_workspace_kind() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.kind<>old.kind or (old.kind='personal' and new.owner_id<>old.owner_id) then
    raise exception using errcode='42501',message='A private board cannot be shared or transferred.';
  end if;
  return new;
end $$;
create trigger dayboard_immutable_workspace_kind before update of kind,owner_id
  on public.dayboard_workspaces for each row execute function dayboard_private.protect_workspace_kind();

create function dayboard_private.protect_personal_membership() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_workspace public.dayboard_workspaces;
begin
  select * into v_workspace from public.dayboard_workspaces where id=new.workspace_id for share;
  if v_workspace.kind='personal' and (new.user_id<>v_workspace.owner_id or new.role<>'owner') then
    raise exception using errcode='42501',message='A private board is available only to its owner.';
  end if;
  return new;
end $$;
create trigger dayboard_personal_membership before insert or update
  on dayboard_private.members for each row execute function dayboard_private.protect_personal_membership();

create function dayboard_private.protect_personal_invitation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.dayboard_workspaces where id=new.workspace_id and kind='personal') then
    raise exception using errcode='42501',message='Private boards cannot have invitations.';
  end if;
  return new;
end $$;
create trigger dayboard_no_personal_invitations before insert or update
  on dayboard_private.invitations for each row execute function dayboard_private.protect_personal_invitation();
revoke all on function dayboard_private.protect_workspace_kind(),dayboard_private.protect_personal_membership(),
  dayboard_private.protect_personal_invitation() from public,anon,authenticated,supabase_auth_admin;


create or replace function dayboard_private.is_member(p_workspace_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from dayboard_private.members m join auth.users u on u.id=m.user_id
    join public.dayboard_workspaces w on w.id=m.workspace_id
    where m.workspace_id=p_workspace_id and m.user_id=auth.uid()
      and (w.kind='shared' or (w.owner_id=auth.uid() and m.role='owner'))
      and u.email is not null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
      and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
  )
$$;

create or replace function dayboard_private.lock_workspace(p_workspace_id uuid,p_owner boolean default false)
returns public.dayboard_workspaces language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=dayboard_private.actor(); v_row public.dayboard_workspaces;
begin
  select w.* into v_row from public.dayboard_workspaces w
    join dayboard_private.members m on m.workspace_id=w.id and m.user_id=v_actor
    where w.id=p_workspace_id and (not p_owner or (m.role='owner' and w.kind='shared'))
      and (w.kind='shared' or (w.owner_id=v_actor and m.role='owner')) for update of w;
  if not found then raise exception using errcode='42501',message='You do not have access to that workspace or action.'; end if;
  -- Membership can be removed while this statement waits for a workspace lock.
  if not exists(select 1 from dayboard_private.members where workspace_id=p_workspace_id and user_id=v_actor and (not p_owner or role='owner')) then
    raise exception using errcode='42501',message='You do not have access to that workspace or action.';
  end if;
  return v_row;
end $$;

create or replace function dayboard_private.snapshot(p_workspace_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=dayboard_private.actor(); v_workspace public.dayboard_workspaces; v_role text; v_result jsonb;
begin
  select w.* into v_workspace from public.dayboard_workspaces w
    join dayboard_private.members m on m.workspace_id=w.id and m.user_id=v_actor
    where w.id=p_workspace_id and (w.kind='shared' or (w.owner_id=v_actor and m.role='owner')) for share of w;
  if not found then raise exception using errcode='42501',message='You do not have access to that workspace.'; end if;
  select role into v_role from dayboard_private.members where workspace_id=p_workspace_id and user_id=v_actor;
  if v_role is null or (v_workspace.kind='personal' and (v_workspace.owner_id<>v_actor or v_role<>'owner')) then raise exception using errcode='42501',message='You do not have access to that workspace.'; end if;
  select jsonb_build_object(
    'workspace',jsonb_build_object('id',v_workspace.id,'name',v_workspace.name,'revision',v_workspace.revision,'role',v_role,'kind',v_workspace.kind,'ownerId',v_workspace.owner_id),
    'data',jsonb_build_object(
      'schemaVersion',case when (select schema_version from dayboard_private.personal_workspace_metadata where workspace_id=p_workspace_id)=3 then 3 when exists(select 1 from dayboard_private.tasks where workspace_id=p_workspace_id and not deleted and value?'source') then 3 else 2 end,'revision',v_workspace.revision,'updatedAt',dayboard_private.iso_stamp(v_workspace.updated_at),'settings',coalesce((select settings from dayboard_private.personal_workspace_metadata where workspace_id=p_workspace_id),'{}'::jsonb),
      'areas',coalesce((select jsonb_agg(a.value order by a.position) from dayboard_private.areas a where a.workspace_id=p_workspace_id and not a.deleted),'[]'::jsonb),
      'projects',coalesce((select jsonb_agg(p.value order by p.id) from dayboard_private.projects p where p.workspace_id=p_workspace_id and not p.deleted),'[]'::jsonb),
      'tasks',coalesce((select jsonb_agg(t.value||jsonb_build_object('today',coalesce(pin.pinned,false)) order by t.task_number) from dayboard_private.tasks t
        left join dayboard_private.pins pin on pin.workspace_id=t.workspace_id and pin.task_id=t.id and pin.user_id=v_actor
        where t.workspace_id=p_workspace_id and not t.deleted),'[]'::jsonb)
    ),
    'versions',jsonb_build_object(
      'areas',coalesce((select jsonb_object_agg(id,version) from dayboard_private.areas where workspace_id=p_workspace_id),'{}'::jsonb),
      'projects',coalesce((select jsonb_object_agg(id,version) from dayboard_private.projects where workspace_id=p_workspace_id),'{}'::jsonb),
      'tasks',coalesce((select jsonb_object_agg(id,version) from dayboard_private.tasks where workspace_id=p_workspace_id),'{}'::jsonb),
      'pins',coalesce((select jsonb_object_agg(task_id,version) from dayboard_private.pins where workspace_id=p_workspace_id and user_id=v_actor),'{}'::jsonb)
    ),
    'assignees',coalesce((select jsonb_object_agg(id,assignee_id) from dayboard_private.tasks where workspace_id=p_workspace_id and not deleted),'{}'::jsonb),
    'audit',coalesce((select jsonb_object_agg(id,jsonb_build_object('createdBy',created_by,'updatedBy',updated_by)) from dayboard_private.tasks where workspace_id=p_workspace_id and not deleted),'{}'::jsonb),
    'members',coalesce((select jsonb_agg(jsonb_build_object('userId',m.user_id,'email',u.email,
      'displayName',left(coalesce(nullif(btrim(u.raw_user_meta_data->>'display_name'),''),nullif(btrim(u.raw_user_meta_data->>'full_name'),''),split_part(u.email,'@',1)),80),'role',m.role) order by m.joined_at,m.user_id)
      from dayboard_private.members m join auth.users u on u.id=m.user_id where m.workspace_id=p_workspace_id and (v_workspace.kind='shared' or m.user_id=v_workspace.owner_id)),'[]'::jsonb),
    'activity',coalesce((select jsonb_agg(x.entry order by x.id desc) from (
      select a.id,jsonb_build_object('id',a.id,'actorId',a.actor_id,'action',a.action,'entity',a.entity,'entityId',a.entity_id,'createdAt',dayboard_private.iso_stamp(a.created_at)) entry
      from dayboard_private.activity a where a.workspace_id=p_workspace_id order by a.id desc limit 30) x),'[]'::jsonb)
  ) into v_result;
  return v_result;
end $$;

create or replace function dayboard_private.workspaces() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_actor uuid:=dayboard_private.actor(); v_result jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'name',w.name,'role',m.role,'kind',w.kind,'ownerId',w.owner_id,
    'memberCount',(select count(*) from dayboard_private.members c where c.workspace_id=w.id)) order by w.created_at,w.id),'[]'::jsonb)
    into v_result from public.dayboard_workspaces w join dayboard_private.members m on m.workspace_id=w.id and m.user_id=v_actor
    where w.kind='shared' or (w.owner_id=v_actor and m.role='owner');
  return v_result;
end $$;

create or replace function dayboard_private.checked_invitation(p_token text) returns dayboard_private.invitations
language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=dayboard_private.actor(); v_email text; v_invite dayboard_private.invitations;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception using errcode='42501',message='This invitation is invalid, expired, or belongs to a different email account.'; end if;
  select lower(email) into v_email from auth.users where id=v_actor;
  select * into v_invite from dayboard_private.invitations where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') and email=v_email;
  if not found or not exists(select 1 from public.dayboard_workspaces where id=v_invite.workspace_id and kind='shared')
    or v_invite.revoked_at is not null or v_invite.expires_at<=now()
    or (v_invite.accepted_at is not null and not (v_invite.accepted_by=v_actor and exists(select 1 from dayboard_private.members where workspace_id=v_invite.workspace_id and user_id=v_actor))) then
    raise exception using errcode='42501',message='This invitation is invalid, expired, or belongs to a different email account.';
  end if;
  return v_invite;
end $$;

-- A private account board never consumes organizer allowance for teams.
create or replace function dayboard_private.capabilities() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_actor uuid:=dayboard_private.actor(); v_limit integer:=0; v_count bigint;
begin
  select a.workspace_limit into v_limit from dayboard_private.organizer_approvals a
    join auth.users u on lower(btrim(u.email))=a.email
    where u.id=v_actor and a.enabled;
  select count(*) into v_count from public.dayboard_workspaces where owner_id=v_actor and kind='shared';
  return jsonb_build_object('mayCreateWorkspace',coalesce(v_limit,0)>v_count,
    'workspaceLimit',coalesce(v_limit,0),'ownedWorkspaceCount',v_count);
end $$;

create or replace function dayboard_private.create_workspace(p_name text,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=dayboard_private.actor(); v_id uuid; v_existing dayboard_private.receipts;
  v_name text:=btrim(p_name); v_hash text; v_email text; v_limit integer;
begin
  if v_name is null or length(v_name) not between 1 and 100 or p_request_id is null then
    raise exception using errcode='22023',message='Give the workspace a name of 1 to 100 characters.';
  end if;
  -- Serialize quota checks and retries for this actual account. Recheck the
  -- verified identity after waiting; an Auth ban/email change may have raced.
  select lower(btrim(email)) into v_email from auth.users where id=v_actor for update;
  perform dayboard_private.actor();
  v_hash:=encode(sha256(convert_to(v_name,'UTF8')),'hex');
  select * into v_existing from dayboard_private.receipts where user_id=v_actor and request_id=p_request_id;
  if found then
    if v_existing.operation<>'create' or v_existing.fingerprint<>v_hash then
      raise exception using errcode='22023',message='That request ID was already used for another action.';
    end if;
    -- A retry returns the already-created authorized board; it never allocates
    -- another board, even if approval was subsequently disabled or quota fell.
    return dayboard_private.snapshot(v_existing.workspace_id);
  end if;
  -- FOR SHARE also serializes this decision with operator approval changes.
  select workspace_limit into v_limit from dayboard_private.organizer_approvals
    where email=v_email and enabled for share;
  if not found then
    raise exception using errcode='42501',message='Creating shared workspaces requires host approval.';
  end if;
  if (select count(*) from public.dayboard_workspaces where owner_id=v_actor and kind='shared')>=v_limit then
    raise exception using errcode='22023',message='This account has reached its approved workspace limit.';
  end if;
  insert into public.dayboard_workspaces(name,owner_id) values(v_name,v_actor) returning id into v_id;
  insert into dayboard_private.members(workspace_id,user_id,role) values(v_id,v_actor,'owner');
  insert into dayboard_private.areas(workspace_id,id,value,updated_by)
    values(v_id,'general','{"id":"general","name":"General","color":"blue"}',v_actor);
  insert into dayboard_private.receipts(user_id,request_id,workspace_id,operation,fingerprint)
    values(v_actor,p_request_id,v_id,'create',v_hash);
  insert into dayboard_private.activity(workspace_id,actor_id,action) values(v_id,v_actor,'created workspace');
  return dayboard_private.snapshot(v_id);
end $$;

-- Preserve private import history and existing cross-Area project links.
-- All shared validation, version checks, receipts, and quotas remain in force.
create or replace function dayboard_private.commit_changes(p_workspace_id uuid,p_request_id uuid,p_changes jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=dayboard_private.actor(); v_workspace public.dayboard_workspaces; v_change jsonb; v_entity text; v_id text; v_operation text;
  v_expected bigint; v_actual bigint; v_value jsonb; v_existing jsonb; v_number bigint; v_assignee uuid; v_seen text[]:='{}'; v_marker text;
  v_hash text; v_receipt dayboard_private.receipts; v_versions jsonb:='{"tasks":{},"projects":{},"areas":{},"pins":{}}'; v_group text; v_stamp text;
begin
  v_workspace:=dayboard_private.lock_workspace(p_workspace_id);
  if p_request_id is null or jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes)>12000 or octet_length(p_changes::text)>12582912 then
    raise exception using errcode='22023',message='The change batch is invalid or too large.';
  end if;
  v_hash:=encode(sha256(convert_to(p_changes::text,'UTF8')),'hex');
  select * into v_receipt from dayboard_private.receipts where user_id=v_actor and request_id=p_request_id;
  if found then
    if v_receipt.operation<>'commit' or v_receipt.workspace_id<>p_workspace_id or v_receipt.fingerprint<>v_hash then raise exception using errcode='22023',message='That request ID was already used for another action.'; end if;
    return dayboard_private.snapshot(p_workspace_id)||jsonb_build_object('receipt',jsonb_build_object('requestId',p_request_id,'replayed',true,'versions',v_receipt.versions));
  end if;
  v_stamp:=dayboard_private.iso_stamp(clock_timestamp());
  for v_change in select value from jsonb_array_elements(p_changes) loop
    if jsonb_typeof(v_change) is distinct from 'object' or exists(select 1 from jsonb_object_keys(v_change) k where k not in ('entity','id','operation','expectedVersion','value','assigneeId')) then raise exception using errcode='22023',message='The change contains unsupported fields.'; end if;
    v_entity:=dayboard_private.text_field(v_change,'entity',10,true);
    v_id:=dayboard_private.text_field(v_change,'id',200,true);
    v_operation:=dayboard_private.text_field(v_change,'operation',10,true);
    if v_entity not in ('task','project','area','pin') or v_operation not in ('put','delete') or jsonb_typeof(v_change->'expectedVersion') is distinct from 'number'
      or (v_change->>'expectedVersion')::numeric<0 or (v_change->>'expectedVersion')::numeric>9007199254740991
      or trunc((v_change->>'expectedVersion')::numeric)<>(v_change->>'expectedVersion')::numeric then
      raise exception using errcode='22023',message='The change or expected version is invalid.';
    end if;
    v_expected:=(v_change->>'expectedVersion')::bigint; v_actual:=null; v_existing:=null; v_number:=null; v_assignee:=null;
    v_marker:=v_entity||':'||v_id;
    if v_marker=any(v_seen) then raise exception using errcode='22023',message='A batch cannot change the same record twice.'; end if;
    v_seen:=array_append(v_seen,v_marker);
    if v_entity='task' then select version,value,task_number,assignee_id into v_actual,v_existing,v_number,v_assignee from dayboard_private.tasks where workspace_id=p_workspace_id and id=v_id;
    elsif v_entity='project' then select version,value into v_actual,v_existing from dayboard_private.projects where workspace_id=p_workspace_id and id=v_id;
    elsif v_entity='area' then select version,value into v_actual,v_existing from dayboard_private.areas where workspace_id=p_workspace_id and id=v_id;
    else select version into v_actual from dayboard_private.pins where workspace_id=p_workspace_id and user_id=v_actor and task_id=v_id;
    end if;
    if coalesce(v_actual,0)<>v_expected then raise exception using errcode='40001',message='This '||v_entity||' changed. Review the latest version before saving.'; end if;
    if v_operation='delete' and v_actual is null and v_entity<>'pin' then raise exception using errcode='22023',message='The record no longer exists.'; end if;
    if v_entity='pin' then
      if v_operation='put' and (jsonb_typeof(v_change->'value') is distinct from 'object' or jsonb_typeof(v_change->'value'->'pinned') is distinct from 'boolean'
        or exists(select 1 from jsonb_object_keys(v_change->'value') k where k<>'pinned')) then raise exception using errcode='22023',message='A Today selection needs a pinned value.'; end if;
      -- A deletion and its conditional unpin belong in the same transaction;
      -- the task may already be a tombstone earlier in this command batch.
      if not exists(select 1 from dayboard_private.tasks where workspace_id=p_workspace_id and id=v_id
        and (not deleted or v_operation='delete' or not (v_change->'value'->>'pinned')::boolean)) then
        raise exception using errcode='22023',message='That task is no longer available to pin.';
      end if;
      insert into dayboard_private.pins(workspace_id,user_id,task_id,pinned,version)
        values(p_workspace_id,v_actor,v_id,v_operation='put' and (v_change->'value'->>'pinned')::boolean,coalesce(v_actual,0)+1)
        on conflict(workspace_id,user_id,task_id) do update set pinned=excluded.pinned,version=excluded.version;
    else
      if v_operation='put' then v_value:=dayboard_private.validate_value(v_entity,v_id,v_change->'value'); else v_value:=v_existing; end if;
      if v_entity='area' then
        insert into dayboard_private.areas(workspace_id,id,value,version,deleted,updated_by,updated_at) values(p_workspace_id,v_id,v_value,coalesce(v_actual,0)+1,v_operation='delete',v_actor,clock_timestamp())
          on conflict(workspace_id,id) do update set value=excluded.value,version=excluded.version,deleted=excluded.deleted,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
      elsif v_entity='project' then
        insert into dayboard_private.projects(workspace_id,id,value,version,deleted,updated_by,updated_at) values(p_workspace_id,v_id,v_value,coalesce(v_actual,0)+1,v_operation='delete',v_actor,clock_timestamp())
          on conflict(workspace_id,id) do update set value=excluded.value,version=excluded.version,deleted=excluded.deleted,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
      else
        if v_actual is null then
          -- Private backup merges keep available local task numbers. Concurrent
          -- browsers proposing the same number still get distinct server IDs.
          if v_workspace.kind='personal' and (v_value->>'number')::bigint between 1 and 9007199254740990
            and not exists(select 1 from dayboard_private.tasks where workspace_id=p_workspace_id and task_number=(v_value->>'number')::bigint) then
            v_number:=(v_value->>'number')::bigint;
            update public.dayboard_workspaces set next_task_number=greatest(next_task_number,v_number+1) where id=p_workspace_id;
          else
            update public.dayboard_workspaces set next_task_number=next_task_number+1 where id=p_workspace_id returning next_task_number-1 into v_number;
          end if;
        end if;
        if v_change?'assigneeId' then
          if jsonb_typeof(v_change->'assigneeId') not in ('string','null') then raise exception using errcode='22023',message='Choose a workspace member as assignee.'; end if;
          begin v_assignee:=nullif(v_change->>'assigneeId','')::uuid; exception when invalid_text_representation then raise exception using errcode='22023',message='Choose a workspace member as assignee.'; end;
        end if;
        if v_assignee is not null and not exists(select 1 from dayboard_private.members where workspace_id=p_workspace_id and user_id=v_assignee) then raise exception using errcode='22023',message='The assignee is not a workspace member.'; end if;
        v_value:=v_value||jsonb_build_object('number',v_number,'today',false,
          'updatedAt',case when v_workspace.kind='personal' and v_actual is null then dayboard_private.iso_stamp((v_value->>'updatedAt')::timestamptz) else v_stamp end,
          'createdAt',coalesce(v_existing->>'createdAt',case when v_workspace.kind='personal' then dayboard_private.iso_stamp((v_value->>'createdAt')::timestamptz) else v_stamp end));
        insert into dayboard_private.tasks(workspace_id,id,value,task_number,version,deleted,assignee_id,created_by,updated_by,updated_at)
          values(p_workspace_id,v_id,v_value,v_number,coalesce(v_actual,0)+1,v_operation='delete',v_assignee,v_actor,v_actor,clock_timestamp())
          on conflict(workspace_id,id) do update set value=excluded.value,version=excluded.version,deleted=excluded.deleted,assignee_id=excluded.assignee_id,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
      end if;
      insert into dayboard_private.activity(workspace_id,actor_id,action,entity,entity_id) values(p_workspace_id,v_actor,case when v_operation='delete' then 'removed' when v_actual is null then 'created' else 'updated' end,v_entity,v_id);
    end if;
    v_group:=case v_entity when 'task' then 'tasks' when 'project' then 'projects' when 'area' then 'areas' else 'pins' end;
    v_versions:=jsonb_set(v_versions,array[v_group,v_id],to_jsonb(coalesce(v_actual,0)+1),true);
  end loop;
  -- Clear personal pins for completed/archived/removed work after explicit pin
  -- commands, so task+pin transactions do not race their own side effects.
  update dayboard_private.pins p set pinned=false,version=p.version+1 from dayboard_private.tasks t
    where t.workspace_id=p_workspace_id and p.workspace_id=t.workspace_id and p.task_id=t.id and p.pinned
      and (t.deleted or (t.value->>'archived')::boolean or t.value->>'status' in ('done','someday'));
  for v_id,v_actual in select task_id,version from dayboard_private.pins where workspace_id=p_workspace_id and user_id=v_actor and (v_versions->'pins')?task_id loop
    v_versions:=jsonb_set(v_versions,array['pins',v_id],to_jsonb(v_actual),true);
  end loop;
  if not exists(select 1 from dayboard_private.areas where workspace_id=p_workspace_id and not deleted) then raise exception using errcode='22023',message='A workspace needs at least one area.'; end if;
  if exists(select 1 from dayboard_private.projects p left join dayboard_private.areas a on a.workspace_id=p.workspace_id and a.id=p.area_id
      where p.workspace_id=p_workspace_id and not p.deleted and (a.id is null or a.deleted)) then raise exception using errcode='22023',message='Every project must belong to an existing area in this workspace.'; end if;
  if exists(select 1 from dayboard_private.tasks t left join dayboard_private.areas a on a.workspace_id=t.workspace_id and a.id=t.area_id
      left join dayboard_private.projects p on p.workspace_id=t.workspace_id and p.id=t.project_id
      where t.workspace_id=p_workspace_id and not t.deleted and (a.id is null or a.deleted or (t.project_id is not null and (p.id is null or p.deleted or (v_workspace.kind='shared' and p.area_id<>t.area_id))))) then
    raise exception using errcode='22023',message='Every task must use an existing area and a matching project in this workspace.';
  end if;
  if exists(select 1 from dayboard_private.tasks t where t.workspace_id=p_workspace_id and not t.deleted and t.value->>'repeatNextId'<>''
      and not exists(select 1 from dayboard_private.tasks n where n.workspace_id=p_workspace_id and n.id=t.value->>'repeatNextId')) then raise exception using errcode='22023',message='The next recurring task must belong to this workspace.'; end if;
  if exists(select 1 from dayboard_private.tasks where workspace_id=p_workspace_id and not deleted and value->>'repeatNextId'<>'' group by value->>'repeatNextId' having count(*)>1) then raise exception using errcode='22023',message='A recurring occurrence cannot belong to two parent tasks.'; end if;
  if (select count(*) from dayboard_private.tasks where workspace_id=p_workspace_id and not deleted)>10000 or (select count(*) from dayboard_private.projects where workspace_id=p_workspace_id and not deleted)>1000 then raise exception using errcode='22023',message='The workspace has reached its task or project limit.'; end if;
  if (select coalesce(sum(octet_length(v.value::text)),0) from (
      select value from dayboard_private.tasks where workspace_id=p_workspace_id and not deleted union all
      select value from dayboard_private.projects where workspace_id=p_workspace_id and not deleted union all
      select value from dayboard_private.areas where workspace_id=p_workspace_id and not deleted) v)>10485760 then raise exception using errcode='22023',message='The workspace is too large to save.'; end if;
  update public.dayboard_workspaces set revision=revision+1,updated_at=clock_timestamp() where id=p_workspace_id;
  insert into dayboard_private.receipts(user_id,request_id,workspace_id,operation,fingerprint,versions) values(v_actor,p_request_id,p_workspace_id,'commit',v_hash,v_versions);
  return dayboard_private.snapshot(p_workspace_id)||jsonb_build_object('receipt',jsonb_build_object('requestId',p_request_id,'replayed',false,'versions',v_versions));
end $$;


create function dayboard_private.validate_personal_settings(p_settings jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare v_key text; v_result jsonb;
begin
  if jsonb_typeof(p_settings) is distinct from 'object' or
    exists(select 1 from jsonb_object_keys(p_settings) k where k not in ('theme','density','welcomeDismissed','lastBackupAt','lastReviewAt')) then
    raise exception using errcode='22023',message='The board settings are invalid.';
  end if;
  v_result:=jsonb_build_object('theme','dark','density','comfortable','welcomeDismissed',false,'lastBackupAt',null,'lastReviewAt',null)||p_settings;
  if dayboard_private.text_field(v_result,'theme',20,true) not in ('dark','light')
    or dayboard_private.text_field(v_result,'density',20,true) not in ('comfortable','compact')
    or jsonb_typeof(v_result->'welcomeDismissed') is distinct from 'boolean' then
    raise exception using errcode='22023',message='The board settings are invalid.';
  end if;
  foreach v_key in array array['lastBackupAt','lastReviewAt'] loop
    if v_result->v_key is distinct from 'null'::jsonb then
      perform dayboard_private.check_instant(dayboard_private.text_field(v_result,v_key,40,true));
      v_result:=jsonb_set(v_result,array[v_key],to_jsonb(dayboard_private.iso_stamp((v_result->>v_key)::timestamptz)));
    end if;
  end loop;
  return v_result;
end $$;
revoke all on function dayboard_private.validate_personal_settings(jsonb) from public,anon,authenticated,supabase_auth_admin;

create function dayboard_private.personal_workspace() returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=dayboard_private.actor(); v_id uuid;
begin
  select id into v_id from public.dayboard_workspaces where owner_id=v_actor and kind='personal';
  if not found then return null; end if;
  return dayboard_private.snapshot(v_id);
end $$;

create function dayboard_private.create_personal_workspace(p_board jsonb,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=dayboard_private.actor(); v_id uuid; v_receipt dayboard_private.receipts;
  v_hash text; v_value jsonb; v_settings jsonb; v_record_id text; v_number bigint;
  v_schema integer; v_pin boolean;
begin
  if p_request_id is null or jsonb_typeof(p_board) is distinct from 'object' or octet_length(p_board::text)>12582912 then
    raise exception using errcode='22023',message='Choose a valid Dayboard board of at most 12 MB.';
  end if;
  -- This serializes different browsers as well as retries. Authorization is
  -- rechecked after waiting in case the account was banned or deleted.
  perform 1 from auth.users where id=v_actor for update;
  perform dayboard_private.actor();
  v_hash:=encode(sha256(convert_to(p_board::text,'UTF8')),'hex');
  select * into v_receipt from dayboard_private.receipts where user_id=v_actor and request_id=p_request_id;
  if found then
    if v_receipt.operation<>'create-personal' or v_receipt.fingerprint<>v_hash then
      raise exception using errcode='22023',message='That request ID was already used for another action.';
    end if;
    return dayboard_private.snapshot(v_receipt.workspace_id)||jsonb_build_object(
      'created',coalesce((v_receipt.versions->>'created')::boolean,false),
      'receipt',jsonb_build_object('requestId',p_request_id,'replayed',true));
  end if;
  select id into v_id from public.dayboard_workspaces where owner_id=v_actor and kind='personal';
  if v_id is not null then
    -- A new/empty browser can only open the existing account board. Its local
    -- payload is never merged, replaced, or otherwise applied by this RPC.
    insert into dayboard_private.receipts(user_id,request_id,workspace_id,operation,fingerprint,versions)
      values(v_actor,p_request_id,v_id,'create-personal',v_hash,'{"created":false}'::jsonb);
    return dayboard_private.snapshot(v_id)||jsonb_build_object('created',false,
      'receipt',jsonb_build_object('requestId',p_request_id,'replayed',false));
  end if;
  if exists(select 1 from jsonb_object_keys(p_board) k where k not in ('schemaVersion','revision','updatedAt','tasks','projects','areas','settings'))
    or p_board->'schemaVersion' not in ('2'::jsonb,'3'::jsonb) or not p_board?'schemaVersion'
    or jsonb_typeof(p_board->'tasks') is distinct from 'array' or jsonb_array_length(p_board->'tasks')>10000
    or jsonb_typeof(p_board->'projects') is distinct from 'array' or jsonb_array_length(p_board->'projects')>1000
    or jsonb_typeof(p_board->'areas') is distinct from 'array' or jsonb_array_length(p_board->'areas')<1 then
    raise exception using errcode='22023',message='The initial board has an unsupported format or too many records.';
  end if;
  if p_board?'revision' and (jsonb_typeof(p_board->'revision') is distinct from 'number'
    or (p_board->>'revision')::numeric not between 0 and 9007199254740991
    or trunc((p_board->>'revision')::numeric)<>(p_board->>'revision')::numeric) then
    raise exception using errcode='22023',message='The board revision is invalid.';
  end if;
  if p_board?'updatedAt' then perform dayboard_private.check_instant(dayboard_private.text_field(p_board,'updatedAt',40,true)); end if;
  v_schema:=(p_board->>'schemaVersion')::integer;
  v_settings:=dayboard_private.validate_personal_settings(coalesce(p_board->'settings','{}'::jsonb));
  insert into public.dayboard_workspaces(name,owner_id,kind,revision)
    values('My Dayboard',v_actor,'personal',1) returning id into v_id;
  insert into dayboard_private.members(workspace_id,user_id,role) values(v_id,v_actor,'owner');
  insert into dayboard_private.personal_workspace_metadata(workspace_id,settings,schema_version) values(v_id,v_settings,v_schema);
  for v_value in select value from jsonb_array_elements(p_board->'areas') loop
    v_record_id:=dayboard_private.text_field(v_value,'id',200,true);
    v_value:=dayboard_private.validate_value('area',v_record_id,v_value);
    insert into dayboard_private.areas(workspace_id,id,value,updated_by) values(v_id,v_record_id,v_value,v_actor);
  end loop;
  -- The catalog constraint is deferred so ordinary rename batches can work.
  -- Report invalid initial names here, inside this atomic RPC, not at COMMIT.
  if exists(select 1 from dayboard_private.areas where workspace_id=v_id group by name_key having count(*)>1) then
    raise exception using errcode='22023',message='Area names must be unique. Nothing was saved.';
  end if;
  for v_value in select value from jsonb_array_elements(p_board->'projects') loop
    v_record_id:=dayboard_private.text_field(v_value,'id',200,true);
    v_value:=dayboard_private.validate_value('project',v_record_id,v_value);
    insert into dayboard_private.projects(workspace_id,id,value,updated_by) values(v_id,v_record_id,v_value,v_actor);
  end loop;
  for v_value in select value from jsonb_array_elements(p_board->'tasks') loop
    v_record_id:=dayboard_private.text_field(v_value,'id',200,true);
    v_value:=dayboard_private.validate_value('task',v_record_id,v_value);
    if v_value?'source' and v_schema<>3 then raise exception using errcode='22023',message='Imported source data requires board format 3.'; end if;
    v_number:=(v_value->>'number')::bigint;
    if v_number<1 or v_number>=9007199254740991 then raise exception using errcode='22023',message='Initial task numbers must be positive and leave room for the next task.'; end if;
    v_pin:=(v_value->>'today')::boolean;
    v_value:=v_value||jsonb_build_object('today',false,
      'createdAt',dayboard_private.iso_stamp((v_value->>'createdAt')::timestamptz),
      'updatedAt',dayboard_private.iso_stamp((v_value->>'updatedAt')::timestamptz));
    insert into dayboard_private.tasks(workspace_id,id,value,task_number,created_by,updated_by)
      values(v_id,v_record_id,v_value,v_number,v_actor,v_actor);
    if v_pin then insert into dayboard_private.pins(workspace_id,user_id,task_id,pinned) values(v_id,v_actor,v_record_id,true); end if;
  end loop;
  -- All relationship checks complete before this transaction can become
  -- visible. Personal projects may keep valid legacy cross-Area task links.
  if exists(select 1 from dayboard_private.projects p left join dayboard_private.areas a on a.workspace_id=p.workspace_id and a.id=p.area_id
      where p.workspace_id=v_id and a.id is null) then raise exception using errcode='22023',message='Every project must belong to an existing area.'; end if;
  if exists(select 1 from dayboard_private.tasks t left join dayboard_private.areas a on a.workspace_id=t.workspace_id and a.id=t.area_id
      left join dayboard_private.projects p on p.workspace_id=t.workspace_id and p.id=t.project_id
      where t.workspace_id=v_id and (a.id is null or (t.project_id is not null and p.id is null))) then
    raise exception using errcode='22023',message='Every task must use an existing area and project.';
  end if;
  if exists(select 1 from dayboard_private.tasks t where t.workspace_id=v_id and t.value->>'repeatNextId'<>''
      and not exists(select 1 from dayboard_private.tasks n where n.workspace_id=v_id and n.id=t.value->>'repeatNextId')) then
    raise exception using errcode='22023',message='The next recurring task must belong to this board.';
  end if;
  if exists(select 1 from dayboard_private.tasks where workspace_id=v_id and value->>'repeatNextId'<>''
      group by value->>'repeatNextId' having count(*)>1) then raise exception using errcode='22023',message='A recurring occurrence cannot belong to two parent tasks.'; end if;
  if (select coalesce(sum(octet_length(v.value::text)),0) from (
      select value from dayboard_private.tasks where workspace_id=v_id union all
      select value from dayboard_private.projects where workspace_id=v_id union all
      select value from dayboard_private.areas where workspace_id=v_id) v)>10485760 then
    raise exception using errcode='22023',message='The board is too large to save.';
  end if;
  update public.dayboard_workspaces set next_task_number=coalesce((select max(task_number)+1 from dayboard_private.tasks where workspace_id=v_id),1) where id=v_id;
  insert into dayboard_private.receipts(user_id,request_id,workspace_id,operation,fingerprint,versions)
    values(v_actor,p_request_id,v_id,'create-personal',v_hash,'{"created":true}'::jsonb);
  insert into dayboard_private.activity(workspace_id,actor_id,action) values(v_id,v_actor,'saved personal board');
  return dayboard_private.snapshot(v_id)||jsonb_build_object('created',true,
    'receipt',jsonb_build_object('requestId',p_request_id,'replayed',false));
exception when unique_violation or foreign_key_violation or check_violation then
  raise exception using errcode='22023',message='The board contains duplicate or invalid records. Nothing was saved.';
end $$;

create function public.dayboard_personal_workspace() returns jsonb
language sql security invoker set search_path='' as $$select dayboard_private.personal_workspace()$$;
create function public.dayboard_create_personal_workspace(p_board jsonb,p_request_id uuid) returns jsonb
language sql security invoker set search_path='' as $$select dayboard_private.create_personal_workspace(p_board,p_request_id)$$;
revoke all on function dayboard_private.personal_workspace(),dayboard_private.create_personal_workspace(jsonb,uuid),
  public.dayboard_personal_workspace(),public.dayboard_create_personal_workspace(jsonb,uuid)
  from public,anon,authenticated,supabase_auth_admin;
grant execute on function dayboard_private.personal_workspace(),dayboard_private.create_personal_workspace(jsonb,uuid),
  public.dayboard_personal_workspace(),public.dayboard_create_personal_workspace(jsonb,uuid) to authenticated;
