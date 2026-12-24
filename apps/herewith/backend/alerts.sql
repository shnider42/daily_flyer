-- Private routes belong to a membership, so unpairing deletes permission and delivery history.
create table herewith.alert_routes (
  id uuid primary key default gen_random_uuid(),
  account uuid not null references herewith.members(account) on delete cascade,
  channel text not null check(channel in ('email','push')),
  endpoint text not null default '' check(length(endpoint)<=1800),
  subscription jsonb,
  email_tag bytea,
  enrolled timestamptz not null default clock_timestamp(),
  checked timestamptz not null default 'epoch',
  unique(account,channel,endpoint),
  check((channel='push' and endpoint<>'' and subscription is not null and email_tag is null)
     or (channel='email' and endpoint='' and subscription is null and email_tag is not null))
);
create unique index herewith_push_owner on herewith.alert_routes(endpoint) where channel='push';
create index herewith_alert_rotation on herewith.alert_routes(checked);
create table herewith.alert_events (
  route uuid not null references herewith.alert_routes(id) on delete cascade,
  event text not null check(length(event)<=128),
  delivery uuid not null,
  attempts smallint not null default 1,
  result text not null default 'sending' check(result in ('sending','sent','retry','failed')),
  updated timestamptz not null default now(),
  retry_at timestamptz not null default now()+interval '90 seconds',
  primary key(route,event)
);
create index herewith_event_expiry on herewith.alert_events(updated);
-- Only anonymous counters for the global daily budget. Per-member limits cannot be
-- reset by turning a channel off and on. Clear these when membership ends.
create table herewith.alert_limits (
  account uuid not null references herewith.members(account) on delete cascade,
  channel text not null,
  utc_day date not null,
  attempts int not null default 0,
  last_test timestamptz,
  primary key(account,channel)
);
create table herewith.alert_totals (
  utc_day date primary key,
  emails int not null default 0,
  pushes int not null default 0,
  kicks int not null default 0
);
create table herewith.alert_ticks (
  token uuid primary key default gen_random_uuid(),
  created timestamptz not null default clock_timestamp(),
  request_id bigint,
  finished timestamptz,
  result jsonb
);
create index herewith_tick_expiry on herewith.alert_ticks(created);
do $$
declare t text;
begin
  foreach t in array array['alert_routes','alert_events','alert_limits','alert_totals','alert_ticks'] loop
    execute format('alter table herewith.%I enable row level security',t);
    execute format('revoke all on herewith.%I from public, anon, authenticated',t);
    execute format('create policy no_direct_access on herewith.%I as restrictive for all to anon, authenticated using (false) with check (false)',t);
  end loop;
end $$;
