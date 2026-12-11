-- Moneyboard budgets are separate from Mayhem Managed client workspaces.
-- This helper checks current account eligibility using server-owned auth data.
-- It accepts no user identifier and exposes only a boolean for auth.uid().
create schema if not exists moneyboard_private;
revoke all on schema moneyboard_private from public, anon, authenticated;
grant usage on schema moneyboard_private to authenticated;

create function moneyboard_private.verified_budget_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null
    and (select auth.jwt()->>'is_anonymous') is distinct from 'true'
    and exists (
      select 1 from auth.users u
      where u.id = (select auth.uid())
        and u.email_confirmed_at is not null
        and coalesce(u.is_anonymous, false) = false
    );
$$;
revoke all on function moneyboard_private.verified_budget_owner() from public, anon, authenticated;
grant execute on function moneyboard_private.verified_budget_owner() to authenticated;

create table public.mb_budgets (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  document jsonb not null,
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  constraint mb_valid_document check ((
    jsonb_typeof(document) = 'object' and document->'version' = '1'::jsonb
    and jsonb_typeof(document->'profile') = 'object'
    and jsonb_typeof(document->'profile'->'name') = 'string'
    and length(trim(document->'profile'->>'name')) between 1 and 80
    and document->'profile'->>'currency' = 'USD'
    and jsonb_typeof(document->'asOf') = 'string'
    and jsonb_typeof(document->'nextPayday') = 'string'
    and jsonb_typeof(document->'monthlyIncome') = 'number'
    and jsonb_typeof(document->'checking') = 'number'
    and jsonb_typeof(document->'cashBuffer') = 'number'
    and jsonb_typeof(document->'nextPayAmount') = 'number'
    and jsonb_typeof(document->'essentialsReserve') = 'number'
    and jsonb_typeof(document->'transferReserve') = 'number'
    and jsonb_typeof(document->'plan') = 'array'
    and jsonb_typeof(document->'bills') = 'array'
    and jsonb_typeof(document->'goals') = 'array'
    and jsonb_typeof(document->'expenses') = 'array'
    and jsonb_typeof(document->'debt') = 'object'
    and jsonb_typeof(document->'progress') = 'object'
    and octet_length(document::text) <= 2097152
  ) is true)
);
alter table public.mb_budgets enable row level security;
revoke all on public.mb_budgets from public, anon, authenticated;
grant select, delete on public.mb_budgets to authenticated;
grant insert (document), update (document) on public.mb_budgets to authenticated;

create policy mb_owner_access on public.mb_budgets to authenticated
  using (owner_id = (select auth.uid()) and (select moneyboard_private.verified_budget_owner()))
  with check (owner_id = (select auth.uid()) and (select moneyboard_private.verified_budget_owner()));

create function moneyboard_private.next_budget_revision() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := statement_timestamp();
  return new;
end;
$$;
revoke all on function moneyboard_private.next_budget_revision() from public, anon, authenticated;
create trigger mb_revision before update on public.mb_budgets
for each row execute function moneyboard_private.next_budget_revision();
