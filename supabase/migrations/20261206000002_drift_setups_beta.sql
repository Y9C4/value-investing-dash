-- The stock's beta on ^GSPC, so the equity premium on an unhedged trade scales by it.

alter table drift.setups add column beta float8;

comment on column drift.setups.beta is
  'Slope of the stock''s latest 252 daily log returns on ^GSPC''s at the snapshot; null with fewer than 120 overlapping returns.';

-- Replacing the view with a column appended keeps existing grants.
create or replace view public.drift_setups
with (security_invoker = true) as
select ticker, report_date, decile, side, surprise, days_elapsed, drift_to_date,
       entry_date, next_report, next_report_estimated, spot, spot_at, rate, chain, note, fetched_at,
       announced_at, timing, drift_se, beta
from drift.setups;
