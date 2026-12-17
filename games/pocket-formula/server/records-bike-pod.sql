-- Existing records installations only. Fresh installations use records.sql.
-- Keep every prior result, grant, policy and RPC unchanged.
begin;
alter table pf_private.best
  drop constraint best_series_check,
  add constraint best_series_check check (series in ('formula','stock','bike','pod'));
commit;
