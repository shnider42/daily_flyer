-- Apply once, replacing the placeholder with the hexadecimal SHA-256
-- digest of PF_RECORDS_SECRET. Never commit the secret itself.
create schema pf_private;
revoke all on schema pf_private from public, anon, authenticated, service_role;
create table pf_private.access_key (
  singleton boolean primary key default true check (singleton),
  digest text not null check (digest ~ '^[a-f0-9]{64}$')
);
insert into pf_private.access_key(digest) values ('__RECORDS_DIGEST__');
create table pf_private.best (
  track text not null check (track in ('spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma','isleman','mugello','lemans','canyon','foundry','endurance','mesa','forest')),
  series text not null check (series in ('formula','stock','bike','pod','chariot','prototype','atv','rally','tuner')),
  mode text not null check (mode in ('trial','sprint','hotlap')),
  driver text not null check (driver ~ '^[a-f0-9]{64}$'),
  alias text not null check (alias ~ '^[A-Za-z0-9 _-]{2,12}$' and alias = btrim(alias)),
  ms integer not null check (ms between 1000 and
    case when series in ('chariot','atv') and track='isleman' and mode='trial' then 18000000 else 7200000 end),
  recorded_at timestamptz not null default now(),
  primary key (track, series, mode, driver)
);
create index pf_order on pf_private.best(track,series,mode,ms,recorded_at,driver);
alter table pf_private.best enable row level security;
alter table pf_private.access_key enable row level security;
revoke all on all tables in schema pf_private from public, anon, authenticated, service_role;

-- The race server can read a top 10 and a personal rank or submit one
-- result. No client role can read driver IDs or operate on tables directly.
create function public.pf_records(p_secret text, p_track text, p_series text, p_mode text,
                                 p_driver text, p_ms integer, p_alias text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare answer jsonb;
begin
  if not exists (select 1 from pf_private.access_key
    where digest = encode(sha256(convert_to(p_secret,'UTF8')),'hex')) then
    raise insufficient_privilege using message = 'Race service only';
  end if;
  if p_ms is not null then
    insert into pf_private.best as b(track,series,mode,driver,alias,ms)
    values (p_track,p_series,p_mode,p_driver,p_alias,p_ms)
    on conflict (track,series,mode,driver) do update
    set ms=excluded.ms, alias=excluded.alias, recorded_at=now()
    where excluded.ms < b.ms;
  end if;
  with top_ten as (
    select row_number() over (order by ms, recorded_at, driver) as rank, alias, ms,
      coalesce(driver=p_driver,false) as mine
    from pf_private.best where track=p_track and series=p_series and mode=p_mode
    order by ms,recorded_at,driver limit 10
  ), personal as (
    select (select count(*)+1 from pf_private.best b
      where b.track=p_track and b.series=p_series and b.mode=p_mode
      and (b.ms,b.recorded_at,b.driver)<(a.ms,a.recorded_at,a.driver)) as rank,
      alias, ms, true as mine
    from pf_private.best a where track=p_track and series=p_series and mode=p_mode and driver=p_driver
  )
  select jsonb_build_object(
    'rows',coalesce((select jsonb_agg(t order by rank) from top_ten t),'[]'::jsonb),
    'personal',(select to_jsonb(p) from personal p)
  ) into answer;
  return answer;
end
$$;
revoke all on function public.pf_records(text,text,text,text,text,integer,text)
  from public, anon, authenticated, service_role;
grant execute on function public.pf_records(text,text,text,text,text,integer,text) to anon;
notify pgrst, 'reload schema';
