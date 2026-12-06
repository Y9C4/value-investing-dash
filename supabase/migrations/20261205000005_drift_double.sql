-- Double surprise (Livnat & Mendenhall 2006, Table 8): analyst-based surprise against the year-on-year change in EPS; report timing on setups.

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
  'Livnat and Mendenhall Table 8: drift to day 60 by time-series surprise quintile (sue_q) and analyst surprise quintile (sueaf_q), against the index and against the average reported stock in the quarter.';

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
  return jsonb_build_object(
    'events', (select count(*) from drift.events),
    'latest', (select max(report_date) from drift.events),
    'duration_seconds', round(extract(epoch from clock_timestamp() - started)::numeric, 1)
  );
end
$$;

revoke execute on function drift.refresh() from public, anon, authenticated;
grant execute on function drift.refresh() to service_role;

create or replace view public.drift_double
with (security_invoker = true) as
select sue_q, sueaf_q, events, vs_index, vs_average, t_stat, quarters from drift.double;

create or replace view public.drift_latest_double
with (security_invoker = true) as
select distinct on (ticker) ticker, report_date, sue_ts, sue_q, sueaf_q
from drift.double_events
order by ticker, report_date desc;

grant select on drift.double_events, drift.double to anon, authenticated, service_role;
grant select on public.drift_double, public.drift_latest_double to anon, authenticated, service_role;

-- When the report came out: Yahoo's timestamp classified in New York time.
alter table drift.setups
  add column announced_at timestamptz,
  add column timing text check (timing in ('bmo', 'amc', 'during', 'unknown'));

comment on table drift.setups is
  'Top- and bottom-fifth announcements inside their 60-day window with the option chain, calls and puts, as [expiry, type, strike, bid, ask, iv, open_interest, volume] tuples, and when the report came out. Replaced daily.';

-- Replacing the view with columns appended keeps existing grants.
create or replace view public.drift_setups
with (security_invoker = true) as
select ticker, report_date, decile, side, surprise, days_elapsed, drift_to_date,
       entry_date, next_report, next_report_estimated, spot, spot_at, rate, chain, note, fetched_at,
       announced_at, timing
from drift.setups;
