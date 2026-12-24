-- Run after records.sql. Old, client-reported results stay in pf_private.best.
-- A ghost UUID identifies one driver on one board only. Challenge links
-- keep following that driver's fastest verified run when it improves.
create table if not exists pf_private.verified (
  track text not null check (track in ('spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma','isleman','mugello','lemans','canyon','foundry','endurance','mesa','forest')),
  series text not null check (series in ('formula','stock','bike','pod','chariot','prototype','atv','rally','tuner')),
  mode text not null check (mode in ('trial','sprint','hotlap')),
  driver text not null check (driver ~ '^[a-f0-9]{64}$'),
  ghost uuid unique not null default gen_random_uuid(),
  alias text not null check (alias ~ '^[A-Za-z0-9 _-]{2,12}$' and alias = btrim(alias)),
  ms integer not null check (ms between 1000 and 18000000),
  replay jsonb not null check (jsonb_typeof(replay) = 'object' and octet_length(replay::text) <= 400000),
  recorded_at timestamptz not null default now(),
  primary key (track, series, mode, driver)
);
create index if not exists pf_verified_order on pf_private.verified(track,series,mode,ms,recorded_at,driver);
alter table pf_private.verified enable row level security;
revoke all on pf_private.verified from public, anon, authenticated, service_role;

create or replace function public.pf_verified(
  p_secret text, p_track text, p_series text, p_mode text, p_driver text,
  p_ms integer, p_alias text, p_replay jsonb, p_ghost uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare answer jsonb;
begin
  if not exists (select 1 from pf_private.access_key
    where digest = encode(sha256(convert_to(p_secret,'UTF8')),'hex')) then
    raise insufficient_privilege using message = 'Race service only';
  end if;

  if p_ghost is not null then
    select jsonb_build_object('alias',alias,'ms',ms,'replay',replay)
    into answer from pf_private.verified
    where track=p_track and series=p_series and mode=p_mode and ghost=p_ghost;
    return coalesce(answer, '{}'::jsonb);
  end if;

  if p_ms is not null then
    insert into pf_private.verified as b(track,series,mode,driver,alias,ms,replay)
    values (p_track,p_series,p_mode,p_driver,p_alias,p_ms,p_replay)
    on conflict (track,series,mode,driver) do update
    set ms=excluded.ms, alias=excluded.alias, recorded_at=now(), replay=excluded.replay
    where excluded.ms < b.ms;
  end if;
  with top_ten as (
    select row_number() over (order by ms, recorded_at, driver) as rank,
      alias, ms, ghost, coalesce(driver=p_driver,false) as mine
    from pf_private.verified where track=p_track and series=p_series and mode=p_mode
    order by ms,recorded_at,driver limit 10
  ), personal as (
    select (select count(*)+1 from pf_private.verified b
      where b.track=p_track and b.series=p_series and b.mode=p_mode
      and (b.ms,b.recorded_at,b.driver)<(a.ms,a.recorded_at,a.driver)) as rank,
      alias, ms, ghost, true as mine
    from pf_private.verified a where track=p_track and series=p_series and mode=p_mode and driver=p_driver
  )
  select jsonb_build_object(
    'rows',coalesce((select jsonb_agg(t order by rank) from top_ten t),'[]'::jsonb),
    'personal',(select to_jsonb(p) from personal p)
  ) into answer;
  return answer;
end
$$;
revoke all on function public.pf_verified(text,text,text,text,text,integer,text,jsonb,uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.pf_verified(text,text,text,text,text,integer,text,jsonb,uuid) to anon;
notify pgrst, 'reload schema';
