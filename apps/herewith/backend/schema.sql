-- Herewith only. No grants to Data API roles. Only the authenticated Edge Function runs these queries.
create schema herewith;
revoke all on schema herewith from public, anon, authenticated;
create table herewith.pairs (
  id uuid primary key default gen_random_uuid(),
  version integer not null default 0,
  state jsonb not null check (jsonb_typeof(state) = 'object')
);
create table herewith.members (
  account uuid primary key,
  pair_id uuid not null references herewith.pairs(id) on delete cascade,
  member_role text not null check(member_role in ('caregiver','client')),
  unique(pair_id, member_role)
);
create table herewith.invites (
  owner_id uuid primary key,
  code uuid not null unique default gen_random_uuid(),
  expires timestamptz not null default (now() + interval '10 minutes')
);
alter table herewith.pairs enable row level security;
alter table herewith.members enable row level security;
alter table herewith.invites enable row level security;
revoke all on all tables in schema herewith from public, anon, authenticated;
create policy block_direct_access on herewith.pairs as restrictive for all to anon, authenticated using (false) with check (false);
create policy block_direct_access on herewith.members as restrictive for all to anon, authenticated using (false) with check (false);
create policy block_direct_access on herewith.invites as restrictive for all to anon, authenticated using (false) with check (false);
