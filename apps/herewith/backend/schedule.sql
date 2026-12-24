-- Install only if absent. On an older pg_net release, keep its new tables private
-- from API clients. Preserve unrelated installations and scheduled jobs.
create extension if not exists pg_cron;
do $$
begin
  if not exists (select from pg_extension where extname='pg_net') then
    create extension pg_net with schema extensions;
    revoke all on schema net from public,anon,authenticated;
    revoke all on all tables in schema net from public,anon,authenticated;
    revoke execute on all functions in schema net from public,anon,authenticated;
  end if;
end $$;

-- Each delivery worker request gets a short-lived single-use ticket. No
-- service-role token, user token or permanent credential enters the queue.
create or replace function herewith.kick_alerts(probe boolean default false)
returns bigint language plpgsql security invoker set search_path='' as $$
declare
  ticket uuid;
  rid bigint;
  d date := (clock_timestamp() at time zone 'UTC')::date;
begin
  if not probe and not exists(select from herewith.alert_routes) then return null; end if;
  if not pg_try_advisory_xact_lock(41712,41718) then return null; end if;
  if not probe and exists(select from herewith.alert_ticks where created>clock_timestamp()-interval '3 seconds') then return null; end if;
  insert into herewith.alert_totals(utc_day,kicks) values(d,1)
    on conflict (utc_day) do update set kicks=herewith.alert_totals.kicks+1
    where herewith.alert_totals.kicks<2200;
  if not found then return null; end if;
  insert into herewith.alert_ticks default values returning token into ticket;
  select net.http_post(
    url := 'https://yogviezrkcpkdibcrarg.supabase.co/functions/v1/herewith-dispatch',
    headers := jsonb_build_object('Content-Type','application/json','x-herewith-job',ticket::text),
    body := jsonb_build_object('probe',probe),
    timeout_milliseconds := 40000
  ) into rid;
  update herewith.alert_ticks set request_id=rid where token=ticket;
  return rid;
end $$;
revoke all on function herewith.kick_alerts(boolean) from public,anon,authenticated;

-- Wake up promptly on a change. A temporary delivery outage must never
-- prevent a check-in from being saved. Cron catches outstanding work.
create or replace function herewith.on_activity()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if exists(select from herewith.members m join herewith.alert_routes r on r.account=m.account where m.pair_id=new.id)
     and new.state->'seq' is distinct from old.state->'seq' then
    perform herewith.kick_alerts();
  end if;
  return new;
exception when others then return new;
end $$;
revoke all on function herewith.on_activity() from public,anon,authenticated;
create trigger herewith_activity after update of state on herewith.pairs
  for each row execute function herewith.on_activity();

select cron.schedule('herewith-alert-tick','* * * * *', 'select herewith.kick_alerts()');
select cron.schedule('herewith-alert-cleanup','13 * * * *', $cleanup$
  delete from herewith.alert_ticks where created<now()-interval '24 hours';
  delete from herewith.alert_events where updated<now()-interval '48 hours';
  delete from herewith.alert_totals where utc_day<(now() at time zone 'UTC')::date-3;
  delete from herewith.alert_limits where utc_day<(now() at time zone 'UTC')::date-3;
  delete from herewith.alert_routes r where not exists(
    select 1 from auth.users u where u.id=r.account and u.deleted_at is null and u.email_confirmed_at is not null
    and (r.channel='push' or r.email_tag=sha256(convert_to(lower(u.email),'UTF8'))));
$cleanup$);
