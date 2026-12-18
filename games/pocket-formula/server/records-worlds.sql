-- Upgrade only the accepted board keys and the maximum elapsed time
-- for a three-lap chariot time trial on the 60.725 km Mountain Course.
alter table pf_private.best
  drop constraint best_track_check,
  drop constraint best_series_check,
  drop constraint best_ms_check,
  add constraint best_track_check check (track in ('spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma','isleman','mugello','lemans','canyon','foundry')),
  add constraint best_series_check check (series in ('formula','stock','bike','pod','chariot')),
  add constraint best_ms_check check (ms between 1000 and
    case when series='chariot' and track='isleman' and mode='trial' then 18000000 else 7200000 end);
