-- The drift's standard error per setup, so a trade is recommended only if it still earns at the cautious end.

alter table drift.setups add column drift_se float8[];

comment on column drift.setups.drift_se is
  'drift_se[d + 1] is the standard error of the side''s mean drift from day days_elapsed to day d (0..60), clustered by calendar quarter; null up to days_elapsed.';

-- Replacing the view with a column appended keeps existing grants.
create or replace view public.drift_setups
with (security_invoker = true) as
select ticker, report_date, decile, side, surprise, days_elapsed, drift_to_date,
       entry_date, next_report, next_report_estimated, spot, spot_at, rate, chain, note, fetched_at,
       announced_at, timing, drift_se
from drift.setups;
