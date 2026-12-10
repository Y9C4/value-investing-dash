-- Current matches of the anomalies beyond earnings drift, replaced per anomaly.

create table drift.signals (
  anomaly text,
  ticker text,
  event_date date,
  side text check (side in ('bull', 'bear')),
  grp text not null,
  days_elapsed int not null,
  horizon int not null,
  entry_date date not null,
  next_report date not null,
  next_report_estimated boolean not null,
  detail text not null,
  strength float8,
  curve float8[] not null,
  drift_se float8[],
  beta float8,
  rv_ratio float8,
  spot float8,
  spot_at timestamptz,
  rate float8,
  chain jsonb,
  note text,
  fetched_at timestamptz not null default now(),
  primary key (anomaly, ticker, event_date, side)
);

comment on table drift.signals is
  'Stocks matching an anomaly''s tested rule now. curve[d + 1] is the study''s mean abnormal return at session d (0..horizon) after the event day, measured from the study''s entry close (0 before it), so the drift expected from days_elapsed to day d is curve[d + 1] - curve[days_elapsed + 1]; drift_se is its quarter-clustered standard error, null up to days_elapsed. chain tuples are as in drift.setups.';

create or replace view public.drift_signals
with (security_invoker = true) as
select anomaly, ticker, event_date, side, grp, days_elapsed, horizon, entry_date, next_report, next_report_estimated,
       detail, strength, curve, drift_se, beta, rv_ratio, spot, spot_at, rate, chain, note, fetched_at
from drift.signals;

grant select on drift.signals to anon, authenticated, service_role;
grant select on public.drift_signals to anon, authenticated, service_role;
