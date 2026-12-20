-- Apply after records.sql. Reuse the race service key without exposing
-- casual scores to the timed-records function or altering its tables.
create table pf_private.feats (
  track text not null check (track in ('spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma','isleman','mugello','lemans','canyon','foundry','endurance','mesa','forest')),
  feat text not null check (feat in ('escape','flight','wrecks','rescues','pursuit','steals')),
  driver text not null check (driver ~ '^[a-f0-9]{64}$'),
  alias text not null check (alias ~ '^[A-Za-z0-9 _-]{2,12}$' and alias=btrim(alias)),
  score integer not null check (score between 1 and case
    when feat='rescues' then 64
    when feat='flight' then 1000000
    when feat in ('wrecks','steals') then 2000
    else 18000000 end),
  -- Lower elapsed times win the escape. Larger scores win all other events.
  sort_key integer generated always as (case when feat='escape' then score else -score end) stored,
  recorded_at timestamptz not null default now(),
  primary key (track,feat,driver)
);
create index pf_feats_order on pf_private.feats(track,feat,sort_key,recorded_at,driver);
alter table pf_private.feats enable row level security;
revoke all on pf_private.feats from public, anon, authenticated, service_role;

create function public.pf_feats(p_secret text, p_track text, p_feat text,
                                p_driver text, p_score integer, p_alias text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare answer jsonb;
begin
  if not exists (select 1 from pf_private.access_key
    where digest=encode(sha256(convert_to(p_secret,'UTF8')),'hex')) then
    raise insufficient_privilege using message = 'Race service only';
  end if;
  if p_score is not null then
    insert into pf_private.feats as b(track,feat,driver,alias,score)
    values (p_track,p_feat,p_driver,p_alias,p_score)
    on conflict (track,feat,driver) do update
      set score=excluded.score, alias=excluded.alias, recorded_at=now()
    where case when b.feat='escape' then excluded.score<b.score else excluded.score>b.score end;
  end if;
  with top_ten as (
    select row_number() over (order by sort_key,recorded_at,driver) as rank,
           alias, score, coalesce(driver=p_driver,false) as mine
    from pf_private.feats where track=p_track and feat=p_feat
    order by sort_key,recorded_at,driver limit 10
  ), personal as (
    select (select count(*)+1 from pf_private.feats b
      where b.track=p_track and b.feat=p_feat
      and (b.sort_key,b.recorded_at,b.driver)<(a.sort_key,a.recorded_at,a.driver)) as rank,
      alias, score, true as mine
    from pf_private.feats a where track=p_track and feat=p_feat and driver=p_driver
  )
  select jsonb_build_object(
    'rows',coalesce((select jsonb_agg(t order by rank) from top_ten t),'[]'::jsonb),
    'personal',(select to_jsonb(p) from personal p)
  ) into answer;
  return answer;
end
$$;
revoke all on function public.pf_feats(text,text,text,text,integer,text)
  from public, anon, authenticated, service_role;
grant execute on function public.pf_feats(text,text,text,text,integer,text) to anon;
notify pgrst, 'reload schema';
