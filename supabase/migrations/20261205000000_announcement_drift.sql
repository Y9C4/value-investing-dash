-- Post-earnings announcement drift. Abnormal return = total return minus ^GSPC's.
-- report_date has no time of day, so the reaction spans days -1..+1 and drift
-- starts at the close of day +1.

create schema if not exists drift;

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
         lead(car, 5)  over w as car_p5,
         lead(car, 20) over w as car_p20,
         lead(car, 60) over w as car_p60,
         last_value(car) over (w rows between unbounded preceding and unbounded following) as car_last,
         last_value(n)   over (w rows between unbounded preceding and unbounded following) as n_last
  from cum
  window w as (partition by ticker order by n)
),
ev as (
  select e.ticker, e.report_date, m.date as day0, m.n as n0,
         date_trunc('quarter', e.report_date)::date as quarter,
         e.eps_estimate, e.reported_eps,
         m.close_m1 as price,
         -- Price from the day before day 0: known before the announcement.
         (e.reported_eps - e.eps_estimate) / nullif(m.close_m1, 0) as surprise,
         m.car_p1 - m.car_m2 as reaction,
         m.car_p5 - m.car_p1 as drift_5,
         m.car_p20 - m.car_p1 as drift_20,
         m.car_p60 - m.car_p1 as drift_60,
         case when m.n + 1 <= m.n_last
              then coalesce(m.car_p60, m.car_last) - m.car_p1 end as drift_to_date,
         greatest(least(m.n_last - m.n - 1, 59), 0) + 1 as days_elapsed,
         m.car_m2
  from raw.earnings e
  cross join lateral (
    select min(p.date) as date from raw.daily_prices p
    where p.ticker = e.ticker and p.date >= e.report_date
  ) d
  join marks m on m.ticker = e.ticker and m.date = d.date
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
-- CAR from the close of day -2 through each day -1..+60; complete events only.
paths as (
  select ev.ticker, ev.report_date, array_agg(c.car - ev.car_m2 order by k) as path
  from ev
  cross join generate_series(-1, 60) as k
  join cum c on c.ticker = ev.ticker and c.n = ev.n0 + k
  where ev.drift_60 is not null
  group by ev.ticker, ev.report_date
)
select ev.ticker, ev.report_date, ev.day0, ev.quarter,
       ev.eps_estimate, ev.reported_eps, ev.price, ev.surprise,
       width_bucket(ev.surprise, b.cuts) + 1 as decile,
       ev.reaction, ev.drift_5, ev.drift_20, ev.drift_60,
       ev.drift_to_date, ev.days_elapsed, p.path
from ev
left join breaks b on b.quarter = (ev.quarter - interval '3 months')::date
left join paths p on p.ticker = ev.ticker and p.report_date = ev.report_date;

create unique index events_ticker_date_idx on drift.events (ticker, report_date);

comment on materialized view drift.events is
  'One row per earnings announcement since prices begin: surprise scaled by the prior close, its decile on the previous quarter''s breakpoints, the [-1,+1] reaction and the drift from day +1. Refreshed by drift.refresh().';

create materialized view drift.curve as
select e.decile, (u.k - 2)::int as day, avg(u.car) as car, count(*)::int as events
from drift.events e
cross join lateral unnest(e.path) with ordinality as u(car, k)
where e.decile is not null and e.path is not null
group by e.decile, u.k;

create unique index curve_decile_day_idx on drift.curve (decile, day);

comment on materialized view drift.curve is
  'Mean cumulative abnormal return by surprise decile, from day -1 to +60, over announcements with all 60 days observed.';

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
  'Top minus bottom surprise decile: horizon 1 is the [-1,+1] reaction, 5/20/60 the drift from day +1. t-stat of the quarterly spreads.';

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
  return jsonb_build_object(
    'events', (select count(*) from drift.events),
    'latest', (select max(report_date) from drift.events),
    'duration_seconds', round(extract(epoch from clock_timestamp() - started)::numeric, 1)
  );
end
$$;

revoke execute on function drift.refresh() from public, anon, authenticated;
grant execute on function drift.refresh() to service_role;

-- ---------------------------------------------------------------------------
-- Serving layer
-- ---------------------------------------------------------------------------

create or replace view public.drift_curve
with (security_invoker = true) as
select decile, day, car, events from drift.curve;

create or replace view public.drift_spread
with (security_invoker = true) as
select horizon, spread, t_stat, quarters, events, first_quarter, last_quarter
from drift.spread;

create or replace view public.drift_latest
with (security_invoker = true) as
select distinct on (ticker)
       ticker, report_date, eps_estimate, reported_eps, surprise, decile,
       reaction, drift_to_date, days_elapsed
from drift.events
order by ticker, report_date desc;

comment on view public.drift_latest is
  'Each stock''s most recent announcement: surprise decile, reaction and drift so far (up to day +60).';

grant usage on schema drift to anon, authenticated, service_role;
grant select on drift.events, drift.curve, drift.spread to anon, authenticated, service_role;
grant select on public.drift_curve, public.drift_spread, public.drift_latest
  to anon, authenticated, service_role;
