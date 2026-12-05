-- Open drift setups with their option quotes; the app scores them, so no model lives in the database.

create table drift.setups (
  ticker text not null,
  report_date date not null,
  decile int,
  side text check (side in ('bull', 'bear')),
  surprise float8,
  days_elapsed int,
  drift_to_date float8,
  entry_date date,
  next_report date,
  next_report_estimated bool,
  spot float8,
  spot_at timestamptz,
  rate float8,
  chain jsonb,
  note text,
  fetched_at timestamptz not null default now(),
  primary key (ticker, report_date)
);

comment on table drift.setups is
  'Top- and bottom-fifth announcements inside their 60-day window with the side''s option chain as [expiry, type, strike, bid, ask, iv, open_interest, volume] tuples. Replaced daily.';

create or replace view public.drift_setups
with (security_invoker = true) as
select ticker, report_date, decile, side, surprise, days_elapsed, drift_to_date,
       entry_date, next_report, next_report_estimated, spot, spot_at, rate, chain, note, fetched_at
from drift.setups;

grant select on drift.setups to anon, authenticated, service_role;
grant select on public.drift_setups to anon, authenticated, service_role;
