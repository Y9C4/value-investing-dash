-- Calibration of the option model's assumptions against what the market then did: realised over implied volatility, and how IV moves after a report.
-- Empty until drift.iv_history has 20 sessions of history; the daily snapshot fills it.

create materialized view drift.calibration as
with px as (
  select ticker, date, stddev_samp(r) over w * sqrt(252) as rv, count(r) over w as n
  from (
    select ticker, date, ln(adj_close / lag(adj_close) over (partition by ticker order by date)) as r
    from raw.daily_prices
    where adj_close > 0 and ticker in (select ticker from drift.iv_history)
  ) x
  window w as (partition by ticker order by date rows between 1 following and 20 following)
),
iv as (
  select h.ticker, h.date, h.days_to_expiry, h.atm_iv,
         -- A gap of more than a long weekend is not a day-over-day change.
         case when h.date - lag(h.date) over w <= 4 then h.atm_iv - lag(h.atm_iv) over w end as iv_change
  from drift.iv_history h
  where h.atm_iv > 0
  window w as (partition by h.ticker, h.expiry order by h.date)
),
obs as (
  select iv.atm_iv, iv.iv_change, px.rv, iv.date - e.day0 as days_since
  from iv
  left join px on px.ticker = iv.ticker and px.date = iv.date and px.n = 20
  -- The ticker's latest report on or before the date, in calendar days.
  left join lateral (
    select max(day0) as day0 from drift.events ev where ev.ticker = iv.ticker and ev.day0 <= iv.date
  ) e on true
  where iv.days_to_expiry between 20 and 60
)
select 'rv_iv_ratio'::text as metric, 'all'::text as bucket, count(*)::int as n,
       percentile_cont(0.5) within group (order by rv / atm_iv) as median, avg(rv / atm_iv) as mean
from obs
where rv is not null
union all
select 'iv_change', bucket, count(*)::int, percentile_cont(0.5) within group (order by iv_change), avg(iv_change)
from (
  select iv_change,
         case when days_since <= 1 then days_since::text
              when days_since <= 3 then '2-3'
              when days_since <= 7 then '4-7'
              when days_since <= 14 then '8-14'
              when days_since <= 30 then '15-30'
              else '31+' end as bucket
  from obs
  where iv_change is not null and days_since is not null
) c
group by bucket;

create unique index calibration_idx on drift.calibration (metric, bucket);

comment on materialized view drift.calibration is
  'Median and mean realised-over-implied volatility (next 20 sessions against ATM IV at 20-60 days to expiry) and the day-over-day ATM IV change by calendar days since the report.';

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
  refresh materialized view concurrently drift.double_events;
  refresh materialized view concurrently drift.double;
  refresh materialized view concurrently drift.calibration;
  return jsonb_build_object(
    'events', (select count(*) from drift.events),
    'latest', (select max(report_date) from drift.events),
    'duration_seconds', round(extract(epoch from clock_timestamp() - started)::numeric, 1)
  );
end
$$;

revoke execute on function drift.refresh() from public, anon, authenticated;
grant execute on function drift.refresh() to service_role;

create or replace view public.drift_calibration
with (security_invoker = true) as
select metric, bucket, n, median, mean from drift.calibration;

grant select on drift.calibration to anon, authenticated, service_role;
grant select on public.drift_calibration to anon, authenticated, service_role;
