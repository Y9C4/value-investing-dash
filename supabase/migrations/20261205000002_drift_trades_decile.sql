-- Top-fifth setups: record which decile each trade came from.

alter table drift.trades add column decile int;

create or replace view public.drift_trades
with (security_invoker = true) as
select ticker, report_date, surprise, days_elapsed, drift_to_date, expected_drift,
       entry_date, exit_date, exit_reason, next_report, next_report_estimated,
       spot, spot_at, contract, expiry, strike, bid, ask, mid, iv, delta,
       open_interest, volume, last_trade_at, breakeven_move, modelled_return,
       liquid, note, fetched_at, decile
from drift.trades;
