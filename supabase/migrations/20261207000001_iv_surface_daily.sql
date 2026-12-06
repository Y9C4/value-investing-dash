-- Daily option-skew summary, one row per ticker per day; collected by iv_surface.py from Yahoo chains (never full chains).

create table drift.iv_surface_daily (
  ticker text,
  date date,
  expiry date not null,
  spot float8 not null,
  atm_call_iv float8,
  atm_put_iv float8,
  otm_put_iv float8,
  otm_call_iv float8,
  call_oi bigint,
  put_oi bigint,
  call_vol bigint,
  put_vol bigint,
  primary key (ticker, date)
);

comment on table drift.iv_surface_daily is
  'IVs solved from bid/ask mids at the expiry nearest 30 days: ATM call and put (K/S 1.00), OTM put (K/S ~0.95), OTM call (K/S ~1.05); ATM call and put share one strike (the strike nearest spot quoted on both sides). A null IV means no quoted strike near the target, or the solver failed (mid outside no-arbitrage bounds, or volatility outside 0.1%-500%). IVs are Black-Scholes with no dividend yield, so they are European and yield-free and biased for dividend payers. date is the underlying''s last trade date. Open interest and volume are summed over the expiry. Skew = otm_put_iv - atm_call_iv; IV spread = atm_call_iv - atm_put_iv.';

create or replace view public.drift_iv_surface_daily
with (security_invoker = true) as
select ticker, date, expiry, spot, atm_call_iv, atm_put_iv, otm_put_iv, otm_call_iv, call_oi, put_oi, call_vol, put_vol
from drift.iv_surface_daily;

grant select on drift.iv_surface_daily to anon, authenticated, service_role;
grant select on public.drift_iv_surface_daily to anon, authenticated, service_role;
