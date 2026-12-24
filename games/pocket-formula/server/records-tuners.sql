-- Existing installations, after records-motors.sql. Extend the series
-- allowlist only. Both timing tables and their rows, RPCs, grants and RLS
-- stay in place. The verified replay JSON already holds model metadata.
begin;
set local lock_timeout = '3s';
alter table pf_private.best
  drop constraint best_series_check,
  add constraint best_series_check check (series in ('formula','stock','bike','pod','chariot','prototype','atv','rally','tuner'));
alter table pf_private.verified
  drop constraint verified_series_check,
  add constraint verified_series_check check (series in ('formula','stock','bike','pod','chariot','prototype','atv','rally','tuner'));
commit;
