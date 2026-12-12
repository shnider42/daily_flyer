-- One private client workspace per operator. Snapshot revisions also cover bulk
-- imports and audit edits, which must commit atomically with their evidence.
create table public.mm_workspaces (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  document jsonb not null,
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  constraint mm_valid_document check ((
    jsonb_typeof(document) = 'object' and document->'version' = '1'::jsonb
    and jsonb_typeof(document->'name') = 'string' and length(trim(document->>'name')) between 1 and 100
    and jsonb_typeof(document->'objective') = 'string' and length(document->>'objective') <= 500
    and jsonb_typeof(document->'personas') = 'array' and jsonb_typeof(document->'records') = 'array'
    and jsonb_typeof(document->'reviews') = 'array' and octet_length(document::text) <= 8388608
  ) is true)
);
alter table public.mm_workspaces enable row level security;
revoke all on public.mm_workspaces from public, anon, authenticated;
grant select on public.mm_workspaces to authenticated;
grant insert (document), update (document) on public.mm_workspaces to authenticated;

create policy mm_owner_access on public.mm_workspaces to authenticated
  using (owner_id = (select auth.uid()) and (select auth.jwt()->>'is_anonymous') is distinct from 'true')
  with check (owner_id = (select auth.uid()) and (select auth.jwt()->>'is_anonymous') is distinct from 'true');

create function public.mm_next_revision() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := statement_timestamp();
  return new;
end;
$$;
revoke all on function public.mm_next_revision() from public, anon, authenticated;
create trigger mm_revision before update on public.mm_workspaces
for each row execute function public.mm_next_revision();
