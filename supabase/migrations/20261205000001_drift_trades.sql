-- Daily snapshot of live post-earnings-drift setups as at-the-money calls.
-- Replaced wholesale by drift.snapshot_trades() in the pipeline's refresh.

create table drift.trades (
  ticker text not null,
  report_date date not null,
  surprise float8,
  days_elapsed int,
  drift_to_date float8,
  expected_drift float8,
  entry_date date,
  exit_date date,
  exit_reason text,
  next_report date,
  next_report_estimated bool,
  spot float8,
  spot_at timestamptz,
  contract text,
  expiry date,
  strike float8,
  bid float8,
  ask float8,
  mid float8,
  iv float8,
  delta float8,
  open_interest int,
  volume int,
  last_trade_at timestamptz,
  breakeven_move float8,
  modelled_return float8,
  liquid bool,
  note text,
  fetched_at timestamptz not null default now(),
  primary key (ticker, report_date)
);

comment on table drift.trades is
  'Top-decile announcements still inside their 60-day window, each with the nearest-the-money call to buy and the return modelled from the historical remaining drift. Replaced daily.';

create or replace view public.drift_trades
with (security_invoker = true) as
select ticker, report_date, surprise, days_elapsed, drift_to_date, expected_drift,
       entry_date, exit_date, exit_reason, next_report, next_report_estimated,
       spot, spot_at, contract, expiry, strike, bid, ask, mid, iv, delta,
       open_interest, volume, last_trade_at, breakeven_move, modelled_return,
       liquid, note, fetched_at
from drift.trades;

grant select on drift.trades to anon, authenticated, service_role;
grant select on public.drift_trades to anon, authenticated, service_role;
