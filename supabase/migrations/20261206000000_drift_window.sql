-- The drift window ends at the next report's day -2 close, capped at day +60.
-- drift.events is rebuilt, so every view on it is recreated as it was, except where noted.

-- The CLI runs no transaction of its own: this one makes the drop and rebuild atomic and lets set local apply.
begin;

-- The cascade takes AccessExclusive locks on 14 relations: fail fast instead of queueing every reader.
set local lock_timeout = '5s';

drop materialized view drift.events cascade;

create materialized view drift.events as
with px as (
  select p.ticker, p.date, p.close,
         row_number() over w as n,
         p.adj_close / lag(p.adj_close) over w - m.close / lag(m.close) over w as ar
  from raw.daily_prices p
  join raw.daily_prices m on m.ticker = '^GSPC' and m.date = p.date
  where p.ticker not like '^%' and p.adj_close > 0
  window w as (partition by p.ticker order by p.date)
),
cum as (
  select ticker, date, close, n,
         sum(coalesce(ar, 0)) over (partition by ticker order by n) as car
  from px
),
marks as (
  select ticker, date, n,
         lag(car, 2)   over w as car_m2,
         lag(close, 1) over w as close_m1,
         lead(car, 1)  over w as car_p1,
         last_value(n) over (w rows between unbounded preceding and unbounded following) as n_last
  from cum
  window w as (partition by ticker order by n)
),
-- Every report ends the previous one's window, including one whose EPS is missing.
nxt as (
  select ticker, report_date, lead(report_date) over (partition by ticker order by report_date) as next_report
  from raw.earnings
),
ev as (
  select e.ticker, e.report_date, m.date as day0, m.n as n0, m.n_last,
         date_trunc('quarter', e.report_date)::date as quarter,
         e.eps_estimate, e.reported_eps,
         m.close_m1 as price,
         -- Price from the day before day 0: known before the announcement.
         (e.reported_eps - e.eps_estimate) / nullif(m.close_m1, 0) as surprise,
         m.car_p1 - m.car_m2 as reaction,
         m.car_m2,
         -- Its reaction starts after its day -2 close; the cap applies until its prices exist.
         least(60, coalesce(nm.n - m.n - 2, 60)) as window_days
  from raw.earnings e
  cross join lateral (
    select min(p.date) as date from raw.daily_prices p
    where p.ticker = e.ticker and p.date >= e.report_date
  ) d
  join marks m on m.ticker = e.ticker and m.date = d.date
  join nxt x on x.ticker = e.ticker and x.report_date = e.report_date
  left join lateral (
    select min(p.date) as date from raw.daily_prices p
    where p.ticker = e.ticker and p.date >= x.next_report
  ) dn on true
  left join marks nm on nm.ticker = e.ticker and nm.date = dn.date
  where e.reported_eps is not null
    and e.eps_estimate is not null
    and d.date < e.report_date + 7
    and m.car_m2 is not null
),
-- Breakpoints from the previous calendar quarter, so a decile never uses a
-- surprise reported after the event it classifies.
breaks as (
  select quarter,
         percentile_cont(array[.1, .2, .3, .4, .5, .6, .7, .8, .9])
           within group (order by surprise) as cuts
  from ev
  where surprise is not null
  group by quarter
  having count(*) >= 100
),
-- CAR from the close of day -2 through each observed day -1..window_days; p[k + 2] is day k.
paths as (
  select ev.ticker, ev.report_date, array_agg(c.car - ev.car_m2 order by k) as p
  from ev
  cross join lateral generate_series(-1, ev.window_days) as k
  join cum c on c.ticker = ev.ticker and c.n = ev.n0 + k
  where ev.window_days >= 1
  group by ev.ticker, ev.report_date
)
select ev.ticker, ev.report_date, ev.day0, ev.quarter,
       ev.eps_estimate, ev.reported_eps, ev.price, ev.surprise,
       width_bucket(ev.surprise, b.cuts) + 1 as decile,
       ev.reaction,
       -- Drift from day +1 to day h, or to the window's end when it closes first.
       case when cardinality(p.p) >= least(5, ev.window_days) + 2 then p.p[least(5, ev.window_days) + 2] - p.p[3] end as drift_5,
       case when cardinality(p.p) >= least(20, ev.window_days) + 2 then p.p[least(20, ev.window_days) + 2] - p.p[3] end as drift_20,
       case when cardinality(p.p) >= least(60, ev.window_days) + 2 then p.p[least(60, ev.window_days) + 2] - p.p[3] end as drift_60,
       case when cardinality(p.p) >= 3 then p.p[cardinality(p.p)] - p.p[3] end as drift_to_date,
       greatest(least(ev.n_last - ev.n0 - 1, ev.window_days - 1), 0) + 1 as days_elapsed,
       case when cardinality(p.p) = ev.window_days + 2 then p.p end as path,
       ev.window_days
from ev
left join breaks b on b.quarter = (ev.quarter - interval '3 months')::date
left join paths p on p.ticker = ev.ticker and p.report_date = ev.report_date;

create unique index events_ticker_date_idx on drift.events (ticker, report_date);

comment on materialized view drift.events is
  'One row per earnings announcement since prices begin: surprise scaled by the prior close, its decile on the previous quarter''s breakpoints, the [-1,+1] reaction and the drift from day +1 to day window_days (60, or the day -2 close of the next report if sooner). Refreshed by drift.refresh().';

-- Summed mean daily steps, so events leaving at their next report do not shift the curve.
create materialized view drift.curve as
with steps as (
  select e.decile, (u.k - 2)::int as day,
         u.car - coalesce(lag(u.car) over (partition by e.ticker, e.report_date order by u.k), 0) as step
  from drift.events e
  cross join lateral unnest(e.path) with ordinality as u(car, k)
  where e.decile is not null and e.path is not null
),
daily as (
  select decile, day, avg(step) as step, count(*)::int as events from steps group by decile, day
)
select decile, day, sum(step) over (partition by decile order by day) as car, events from daily;

create unique index curve_decile_day_idx on drift.curve (decile, day);

comment on materialized view drift.curve is
  'Mean cumulative abnormal return by surprise decile from day -1 to +60: the sum of each day''s mean step over events whose window (ended before the next report) includes that day.';

create materialized view drift.spread as
with long as (
  select e.quarter, e.decile, h.horizon, h.car
  from drift.events e
  cross join lateral (values
    (1, e.reaction), (5, e.drift_5), (20, e.drift_20), (60, e.drift_60)
  ) as h(horizon, car)
  where e.decile in (1, 10) and h.car is not null
),
quarterly as (
  select horizon, quarter,
         avg(car) filter (where decile = 10) - avg(car) filter (where decile = 1) as spread,
         count(*) as events
  from long
  group by horizon, quarter
)
-- One spread per quarter, so events in the same season count once together.
select horizon,
       avg(spread) as spread,
       avg(spread) / nullif(stddev_samp(spread) / sqrt(count(spread)), 0) as t_stat,
       count(spread)::int as quarters,
       sum(events)::int as events,
       min(quarter) as first_quarter,
       max(quarter) as last_quarter
from quarterly
group by horizon;

create unique index spread_horizon_idx on drift.spread (horizon);

comment on materialized view drift.spread is
  'Top minus bottom surprise decile: horizon 1 is the [-1,+1] reaction, 5/20/60 the drift from day +1 to that day or the window''s end. t-stat of the quarterly spreads.';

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

create materialized view drift.double_events as
with prior as (
  select ticker, report_date, lag(reported_eps, 4) over w as eps_4, lag(report_date, 4) over w as date_4
  from raw.earnings
  where reported_eps is not null
  window w as (partition by ticker order by report_date)
),
ev as (
  select e.ticker, e.report_date, e.quarter, e.surprise, e.drift_60,
         -- Only a report about a year earlier is the same fiscal quarter.
         case when e.report_date - p.date_4 between 300 and 430
              then (e.reported_eps - p.eps_4) / nullif(e.price, 0) end as sue_ts
  from drift.events e
  join prior p using (ticker, report_date)
),
-- Previous quarter's breakpoints, as drift.events does for deciles, so no quintile uses later data.
breaks as (
  select quarter,
         percentile_cont(array[.2, .4, .6, .8]) within group (order by surprise)
           filter (where surprise is not null) as sueaf_cuts,
         percentile_cont(array[.2, .4, .6, .8]) within group (order by sue_ts)
           filter (where sue_ts is not null) as sue_cuts
  from ev
  group by quarter
  having count(surprise) >= 100 and count(sue_ts) >= 100
)
select ev.ticker, ev.report_date, ev.quarter, ev.sue_ts, ev.drift_60,
       width_bucket(ev.sue_ts, b.sue_cuts) + 1 as sue_q,
       width_bucket(ev.surprise, b.sueaf_cuts) + 1 as sueaf_q
from ev
left join breaks b on b.quarter = (ev.quarter - interval '3 months')::date;

create unique index double_events_ticker_date_idx on drift.double_events (ticker, report_date);

comment on materialized view drift.double_events is
  'Each announcement''s time-series surprise (EPS change on four reports earlier over price) and its quintile, with the analyst-surprise quintile, on the previous quarter''s breakpoints.';

create materialized view drift.double as
with ranked as (select * from drift.double_events where sue_q is not null and sueaf_q is not null and drift_60 is not null),
market as (
  select e.quarter, avg(e.drift_60) as mean
  from drift.events e
  where e.drift_60 is not null and e.quarter in (select quarter from ranked)
  group by e.quarter
),
quarterly as (
  select r.sue_q, r.sueaf_q, r.quarter, avg(r.drift_60 - m.mean) as excess
  from ranked r join market m using (quarter)
  group by r.sue_q, r.sueaf_q, r.quarter
),
cell as (
  select sue_q, sueaf_q, avg(drift_60) as vs_index, count(*)::int as events
  from ranked group by sue_q, sueaf_q
),
t as (
  select sue_q, sueaf_q, avg(excess) as vs_average,
         avg(excess) / nullif(stddev_samp(excess) / sqrt(count(*)), 0) as t_stat,
         count(*)::int as quarters
  from quarterly group by sue_q, sueaf_q
)
select sue_q::int, sueaf_q::int, events, vs_index, vs_average, t_stat, quarters
from cell join t using (sue_q, sueaf_q);

create unique index double_cell_idx on drift.double (sue_q, sueaf_q);

comment on materialized view drift.double is
  'Livnat and Mendenhall Table 8: drift to day 60 (or the window''s end) by time-series surprise quintile (sue_q) and analyst surprise quintile (sueaf_q), against the index and against the average reported stock in the quarter.';

-- Changed: realised volatility whose 20 sessions include the next report's day -1 is left out.
create materialized view drift.calibration as
with px as (
  select ticker, date, stddev_samp(r) over w * sqrt(252) as rv, count(r) over w as n,
         max(date) over (partition by ticker order by date rows between 1 following and 21 following) as d21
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
  select iv.atm_iv, iv.iv_change, iv.date - e.day0 as days_since,
         case when not exists (
           select 1 from raw.earnings r where r.ticker = iv.ticker and r.report_date >= iv.date and r.report_date <= px.d21
         ) then px.rv end as rv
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
  'Median and mean realised-over-implied volatility (next 20 sessions, left out when they include the next report''s reaction, against ATM IV at 20-60 days to expiry) and the day-over-day ATM IV change by calendar days since the report.';

grant select on drift.events, drift.curve, drift.spread, drift.sides, drift.double_events, drift.double, drift.calibration
  to anon, authenticated, service_role;

-- Serving layer, as before; drift_latest gains window_days and in_window.

create view public.drift_curve
with (security_invoker = true) as
select decile, day, car, events from drift.curve;

create view public.drift_spread
with (security_invoker = true) as
select horizon, spread, t_stat, quarters, events, first_quarter, last_quarter
from drift.spread;

create view public.drift_latest
with (security_invoker = true) as
select distinct on (ticker)
       ticker, report_date, eps_estimate, reported_eps, surprise, decile,
       reaction, drift_to_date, days_elapsed, window_days, days_elapsed < window_days as in_window
from drift.events
order by ticker, report_date desc;

comment on view public.drift_latest is
  'Each stock''s most recent announcement: surprise decile, reaction and drift so far, up to day window_days (60, or before the next report''s reaction if one is already in raw.earnings).';

create view public.drift_sides
with (security_invoker = true) as
select side, horizon, excess, t_stat, share_above, quarters, events from drift.sides;

create view public.drift_double
with (security_invoker = true) as
select sue_q, sueaf_q, events, vs_index, vs_average, t_stat, quarters from drift.double;

create view public.drift_latest_double
with (security_invoker = true) as
select distinct on (ticker) ticker, report_date, sue_ts, sue_q, sueaf_q
from drift.double_events
order by ticker, report_date desc;

create view public.drift_calibration
with (security_invoker = true) as
select metric, bucket, n, median, mean from drift.calibration;

grant select on public.drift_curve, public.drift_spread, public.drift_latest, public.drift_sides,
  public.drift_double, public.drift_latest_double, public.drift_calibration
  to anon, authenticated, service_role;

commit;
