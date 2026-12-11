-- Keep imported source evidence when a personal schema-v3 board is explicitly
-- copied into a shared workspace. This migration changes validation and snapshot
-- serialization only: existing records, membership, RLS and public RPC grants are
-- unchanged. It does not copy any personal browser data or connect external apps.
--
-- Validation is inside the existing atomic, version-checked commit path. New
-- helpers are private and are not callable by browser roles.

create function dayboard_private.validate_import_source(p_source jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare
  v_source jsonb; v_original jsonb; v_baseline jsonb; v_key text; v_entry jsonb;
  v_count integer:=0; v_size integer:=2; v_number double precision;
  v_text text; v_provider text; v_scope text; v_item_id text; v_url text;
begin
  if jsonb_typeof(p_source) is distinct from 'object' then
    raise exception using errcode='22023',message='Import source must be an object.';
  end if;
  if exists(select 1 from jsonb_object_keys(p_source) k where k not in
    ('provider','scope','itemId','url','fingerprint','original','importedAt','baseline')) then
    raise exception using errcode='22023',message='The import source contains an unsupported field.';
  end if;
  v_source:=jsonb_build_object('scope','','itemId','','url','','fingerprint','','original','{}'::jsonb,'baseline','{}'::jsonb)||p_source;
  v_provider:=dayboard_private.trim_text(dayboard_private.text_field(v_source,'provider',80,true));
  v_scope:=dayboard_private.trim_text(dayboard_private.text_field(v_source,'scope',500,false));
  v_item_id:=dayboard_private.trim_text(dayboard_private.text_field(v_source,'itemId',500,false));
  v_url:=dayboard_private.trim_text(dayboard_private.text_field(v_source,'url',4096,false));
  perform dayboard_private.check_url(v_url);
  perform dayboard_private.text_field(v_source,'fingerprint',200,false);
  perform dayboard_private.check_instant(dayboard_private.text_field(v_source,'importedAt',40,true));

  v_original:=v_source->'original';
  if jsonb_typeof(v_original) is distinct from 'object' then
    raise exception using errcode='22023',message='Original source fields must be an object.';
  end if;
  for v_key,v_entry in select key,value from jsonb_each(v_original) loop
    v_count:=v_count+1;
    if v_count>128 then raise exception using errcode='22023',message='An import source can retain at most 128 original fields.'; end if;
    if dayboard_private.utf16_length(v_key)>200 or length(dayboard_private.trim_text(v_key))=0
      or v_key in ('__proto__','constructor','prototype') then
      raise exception using errcode='22023',message='The original source contains an unsupported field name.';
    end if;
    if jsonb_typeof(v_entry)='string' then
      if dayboard_private.utf16_length(v_entry#>>'{}')>50000 then
        raise exception using errcode='22023',message='An original source value is too long.';
      end if;
    elsif jsonb_typeof(v_entry)='number' then
      -- JSONB can hold numbers outside JavaScript's finite range. Such a value
      -- would turn a readable server snapshot into invalid browser data.
      begin
        v_number:=(v_entry#>>'{}')::double precision;
      exception when numeric_value_out_of_range then
        raise exception using errcode='22023',message='Original source numbers must be finite browser numbers.';
      end;
      if v_number in ('Infinity'::double precision,'-Infinity'::double precision,'NaN'::double precision) then
        raise exception using errcode='22023',message='Original source numbers must be finite browser numbers.';
      end if;
    elsif jsonb_typeof(v_entry) not in ('boolean','null') then
      raise exception using errcode='22023',message='Original source values must be text, finite numbers, booleans, or null.';
    end if;
    -- Count compact JSON, excluding PostgreSQL's formatting spaces. Escaped
    -- strings use their serialized UTF-16 length, as in the browser. JSONB's
    -- expanded numeric representation is conservatively bounded as well.
    v_size:=v_size+case when v_count>1 then 1 else 0 end
      +dayboard_private.utf16_length(to_jsonb(v_key)::text)+1
      +dayboard_private.utf16_length(v_entry::text);
    if v_size>100000 then raise exception using errcode='22023',message='Original source information exceeds 100,000 characters.'; end if;
  end loop;

  v_baseline:=v_source->'baseline';
  if jsonb_typeof(v_baseline) is distinct from 'object' then
    raise exception using errcode='22023',message='Imported field baseline must be an object.';
  end if;
  for v_key,v_entry in select key,value from jsonb_each(v_baseline) loop
    if v_key not in ('title','notes','status','priority','due','followUp','effort','checklist','url') then
      raise exception using errcode='22023',message='The imported field baseline contains an unsupported field.';
    end if;
    perform dayboard_private.text_field(v_baseline,v_key,200,true);
  end loop;
  return v_source||jsonb_build_object('provider',v_provider,'scope',v_scope,'itemId',v_item_id,'url',v_url,
    'importedAt',dayboard_private.iso_stamp((v_source->>'importedAt')::timestamptz));
end $$;
revoke all on function dayboard_private.validate_import_source(jsonb) from public,anon,authenticated;

create or replace function dayboard_private.validate_value(p_entity text,p_id text,p_value jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare v_keys text[]; v_key text; v_item jsonb; v_seen text[]:='{}'; v_item_id text; v_text text; v_checklist jsonb:='[]';
begin
  if jsonb_typeof(p_value) is distinct from 'object' or length(btrim(p_id)) not between 1 and 200 then
    raise exception using errcode='22023',message='A record needs an ID and an object value.';
  end if;
  if dayboard_private.text_field(p_value,'id',200,true)<>p_id or dayboard_private.trim_text(p_id)<>p_id then raise exception using errcode='22023',message='Record IDs cannot be changed or contain surrounding whitespace.'; end if;
  if p_entity='area' then
    v_keys:=array['id','name','color'];
    if p_id !~ '^[a-z0-9][a-z0-9_-]{0,199}$' or p_id='all' then raise exception using errcode='22023',message='The area ID is invalid.'; end if;
    v_text:=dayboard_private.trim_text(dayboard_private.text_field(p_value,'name',80,true));
    if dayboard_private.text_field(p_value,'color',20,true) not in ('blue','green','amber','purple','teal','rose','slate') then raise exception using errcode='22023',message='Choose a supported area color.'; end if;
    p_value:=jsonb_set(p_value,'{name}',to_jsonb(v_text));
  elsif p_entity='project' then
    v_keys:=array['id','name','area','url','description','starter','archived'];
    v_text:=dayboard_private.trim_text(dayboard_private.text_field(p_value,'name',200,true));
    p_value:=jsonb_set(p_value,'{name}',to_jsonb(v_text));
    perform dayboard_private.text_field(p_value,'area',200,true);
    perform dayboard_private.text_field(p_value,'description',10000,false);
    perform dayboard_private.check_url(dayboard_private.text_field(p_value,'url',4096,false));
    foreach v_key in array array['starter','archived'] loop
      if jsonb_typeof(p_value->v_key) is distinct from 'boolean' then raise exception using errcode='22023',message=v_key||' must be true or false.'; end if;
    end loop;
  elsif p_entity='task' then
    v_keys:=array['id','number','title','area','status','priority','projectId','notes','due','followUp','effort','today','checklist','createdAt','updatedAt','completedAt','archived','starter','repeat','repeatNextId','url','order','source'];
    v_text:=dayboard_private.trim_text(dayboard_private.text_field(p_value,'title',500,true));
    p_value:=jsonb_set(p_value,'{title}',to_jsonb(v_text));
    perform dayboard_private.text_field(p_value,'area',200,true);
    perform dayboard_private.text_field(p_value,'projectId',200,false);
    perform dayboard_private.text_field(p_value,'notes',200000,false);
    perform dayboard_private.text_field(p_value,'repeatNextId',200,false);
    if p_value->>'repeatNextId'=p_id then raise exception using errcode='22023',message='A repeating task cannot point to itself.'; end if;
    if dayboard_private.text_field(p_value,'status',20,true) not in ('inbox','next','doing','waiting','done','someday') then raise exception using errcode='22023',message='The task status is invalid.'; end if;
    if dayboard_private.text_field(p_value,'priority',20,true) not in ('high','normal','low') then raise exception using errcode='22023',message='The task priority is invalid.'; end if;
    if dayboard_private.text_field(p_value,'repeat',20,true) not in ('none','daily','weekly','monthly') then raise exception using errcode='22023',message='The recurrence is invalid.'; end if;
    foreach v_key in array array['today','archived','starter'] loop
      if jsonb_typeof(p_value->v_key) is distinct from 'boolean' then raise exception using errcode='22023',message=v_key||' must be true or false.'; end if;
    end loop;
    foreach v_key in array array['number','effort','order'] loop
      if jsonb_typeof(p_value->v_key) is distinct from 'number' or abs((p_value->>v_key)::numeric)>9007199254740991 then raise exception using errcode='22023',message=v_key||' must be a safe number.'; end if;
    end loop;
    if (p_value->>'number')::numeric<0 or trunc((p_value->>'number')::numeric)<>(p_value->>'number')::numeric then raise exception using errcode='22023',message='Task number must be a nonnegative integer.'; end if;
    if (p_value->>'effort')::numeric not in (0,15,30,60,90) then raise exception using errcode='22023',message='Choose a supported estimate.'; end if;
    perform dayboard_private.check_date(dayboard_private.text_field(p_value,'due',10,false));
    perform dayboard_private.check_date(dayboard_private.text_field(p_value,'followUp',10,false));
    perform dayboard_private.check_instant(dayboard_private.text_field(p_value,'createdAt',40,true));
    perform dayboard_private.check_instant(dayboard_private.text_field(p_value,'updatedAt',40,true));
    if p_value->'completedAt' is distinct from 'null'::jsonb then
      perform dayboard_private.check_instant(dayboard_private.text_field(p_value,'completedAt',40,true));
      p_value:=jsonb_set(p_value,'{completedAt}',to_jsonb(dayboard_private.iso_stamp((p_value->>'completedAt')::timestamptz)));
    end if;
    perform dayboard_private.check_url(dayboard_private.text_field(p_value,'url',4096,false));
    if jsonb_typeof(p_value->'checklist') is distinct from 'array' or jsonb_array_length(p_value->'checklist')>500 then raise exception using errcode='22023',message='A checklist may contain at most 500 items.'; end if;
    for v_item in select value from jsonb_array_elements(p_value->'checklist') loop
      if jsonb_typeof(v_item) is distinct from 'object' or exists(select 1 from jsonb_object_keys(v_item) k where k not in ('id','text','done')) then raise exception using errcode='22023',message='The checklist item is invalid.'; end if;
      v_item_id:=dayboard_private.trim_text(dayboard_private.text_field(v_item,'id',200,true));
      v_text:=dayboard_private.trim_text(dayboard_private.text_field(v_item,'text',2000,true));
      if v_item_id=any(v_seen) or jsonb_typeof(v_item->'done') is distinct from 'boolean' then raise exception using errcode='22023',message='Checklist IDs must be unique and completion must be true or false.'; end if;
      v_seen:=array_append(v_seen,v_item_id);
      v_checklist:=v_checklist||jsonb_build_array(jsonb_build_object('id',v_item_id,'text',v_text,'done',v_item->'done'));
    end loop;
    p_value:=jsonb_set(p_value,'{checklist}',v_checklist);
    if p_value?'source' then
      p_value:=jsonb_set(p_value,'{source}',dayboard_private.validate_import_source(p_value->'source'));
    end if;
  else raise exception using errcode='22023',message='Unsupported record type.';
  end if;
  if exists(select 1 from jsonb_object_keys(p_value) k where not k=any(v_keys)) then raise exception using errcode='22023',message='The record contains an unsupported field.'; end if;
  return p_value;
end $$;

create or replace function dayboard_private.snapshot(p_workspace_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=dayboard_private.actor(); v_workspace public.dayboard_workspaces; v_role text; v_result jsonb;
begin
  select w.* into v_workspace from public.dayboard_workspaces w
    join dayboard_private.members m on m.workspace_id=w.id and m.user_id=v_actor
    where w.id=p_workspace_id for share of w;
  if not found then raise exception using errcode='42501',message='You do not have access to that workspace.'; end if;
  select role into v_role from dayboard_private.members where workspace_id=p_workspace_id and user_id=v_actor;
  if v_role is null then raise exception using errcode='42501',message='You do not have access to that workspace.'; end if;
  select jsonb_build_object(
    'workspace',jsonb_build_object('id',v_workspace.id,'name',v_workspace.name,'revision',v_workspace.revision,'role',v_role),
    'data',jsonb_build_object(
      'schemaVersion',case when exists(select 1 from dayboard_private.tasks where workspace_id=p_workspace_id and not deleted and value?'source') then 3 else 2 end,'revision',v_workspace.revision,'updatedAt',dayboard_private.iso_stamp(v_workspace.updated_at),'settings','{}'::jsonb,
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
      from dayboard_private.members m join auth.users u on u.id=m.user_id where m.workspace_id=p_workspace_id),'[]'::jsonb),
    'activity',coalesce((select jsonb_agg(x.entry order by x.id desc) from (
      select a.id,jsonb_build_object('id',a.id,'actorId',a.actor_id,'action',a.action,'entity',a.entity,'entityId',a.entity_id,'createdAt',dayboard_private.iso_stamp(a.created_at)) entry
      from dayboard_private.activity a where a.workspace_id=p_workspace_id order by a.id desc limit 30) x),'[]'::jsonb)
  ) into v_result;
  return v_result;
end $$;
