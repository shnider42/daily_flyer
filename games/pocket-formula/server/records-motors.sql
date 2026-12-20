-- Upgrade existing Pocket Racing timing and Chaos tables in one transaction.
-- This only expands allowed keys and the three-lap Mountain Course ATV time.
-- Existing rows, functions, grants and row-level security are unchanged.
begin;
alter table pf_private.best
  drop constraint best_track_check,
  drop constraint best_series_check,
  drop constraint best_ms_check,
  add constraint best_track_check check (track in ('spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma','isleman','mugello','lemans','canyon','foundry','endurance','mesa','forest')),
  add constraint best_series_check check (series in ('formula','stock','bike','pod','chariot','prototype','atv','rally')),
  add constraint best_ms_check check (ms between 1000 and
    case when series in ('chariot','atv') and track='isleman' and mode='trial' then 18000000 else 7200000 end);
alter table pf_private.verified
  drop constraint verified_track_check,
  drop constraint verified_series_check,
  add constraint verified_track_check check (track in ('spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma','isleman','mugello','lemans','canyon','foundry','endurance','mesa','forest')),
  add constraint verified_series_check check (series in ('formula','stock','bike','pod','chariot','prototype','atv','rally'));
alter table pf_private.feats
  drop constraint feats_track_check,
  add constraint feats_track_check check (track in ('spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma','isleman','mugello','lemans','canyon','foundry','endurance','mesa','forest'));
commit;
