-- Bearish drift setups (puts, put spreads), bull call spreads, and each fifth's drift against the average stock.

create materialized view drift.sides as
with e as (
  select quarter,
         case when decile >= 9 then 'top' when decile <= 2 then 'bottom' end as side,
         h.horizon, h.car
  from drift.events
  cross join lateral (values (5, drift_5), (20, drift_20), (60, drift_60)) as h(horizon, car)
  where decile is not null and h.car is not null
),
mean as (select horizon, quarter, avg(car) as car from e group by horizon, quarter),
quarterly as (
  select e.side, e.horizon, e.quarter, avg(e.car) - m.car as excess, count(*) as events
  from e join mean m using (horizon, quarter)
  where e.side is not null
  group by e.side, e.horizon, e.quarter, m.car
)
select side, horizon, avg(excess) as excess,
       avg(excess) / nullif(stddev_samp(excess) / sqrt(count(*)), 0) as t_stat,
       avg((excess > 0)::int)::float8 as share_above,
       count(*)::int as quarters, sum(events)::int as events
from quarterly group by side, horizon;

create unique index sides_side_horizon_idx on drift.sides (side, horizon);

comment on materialized view drift.sides is
  'Top and bottom fifth against the average reported stock in the same quarter, per horizon; t-stat of the quarterly excess.';

create or replace function drift.refresh()
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  started timestamptz := clock_timestamp();
begin
  refresh materialized view concurrently drift.events;
  refresh materialized view concurrently drift.curve;
  refresh materialized view concurrently drift.spread;
  refresh materialized view concurrently drift.sides;
  return jsonb_build_object(
    'events', (select count(*) from drift.events),
    'latest', (select max(report_date) from drift.events),
    'duration_seconds', round(extract(epoch from clock_timestamp() - started)::numeric, 1)
  );
end
$$;

revoke execute on function drift.refresh() from public, anon, authenticated;
grant execute on function drift.refresh() to service_role;

create or replace view public.drift_sides
with (security_invoker = true) as
select side, horizon, excess, t_stat, share_above, quarters, events from drift.sides;

grant select on drift.sides to anon, authenticated, service_role;
grant select on public.drift_sides to anon, authenticated, service_role;

-- One row per trade structure per setup.
alter table drift.trades
  add column structure text not null default 'call'
    check (structure in ('call', 'call spread', 'put', 'put spread')),
  add column short_contract text,
  add column short_strike float8,
  add column short_bid float8,
  add column short_ask float8;

alter table drift.trades drop constraint trades_pkey;
alter table drift.trades add primary key (ticker, report_date, structure);

comment on table drift.trades is
  'Top- and bottom-fifth announcements still inside their 60-day window, each with a call, call spread, put or put spread and the return modelled from the historical remaining drift. Replaced daily.';

create or replace view public.drift_trades
with (security_invoker = true) as
select ticker, report_date, surprise, days_elapsed, drift_to_date, expected_drift,
       entry_date, exit_date, exit_reason, next_report, next_report_estimated,
       spot, spot_at, contract, expiry, strike, bid, ask, mid, iv, delta,
       open_interest, volume, last_trade_at, breakeven_move, modelled_return,
       liquid, note, fetched_at, decile,
       structure, short_contract, short_strike, short_bid, short_ask
from drift.trades;
