-- Per-stock realised over implied volatility, shrunk toward the pooled mean (all the way for a stock with no
-- observations). Empty until enough reports have implied-vol history, so the flat default applies until then.
-- The ratio is the root-mean-square (variance) ratio: exp of the shrunk mean log ratio plus the pooled within-stock
-- variance. Realised-variance noise lowers the mean log, and the engine prices with variance.

create materialized view drift.vol_ratio as
with spec as (
  -- Below this many pooled observations the between-stock variance is too noisy to estimate.
  select 200 as min_observations
),
px as (
  select ticker, date, stddev_samp(r) over w * sqrt(252) as rv, count(r) over w as n,
         max(date) over (partition by ticker order by date rows between 1 following and 21 following) as d21
  from (
    select ticker, date, ln(adj_close / lag(adj_close) over (partition by ticker order by date)) as r
    from raw.daily_prices
    where adj_close > 0 and ticker in (select ticker from drift.iv_history)
  ) x
  window w as (partition by ticker order by date rows between 1 following and 20 following)
),
-- One IV per report: the first day within 5 days of day 0 with a 20-60 day expiry, the expiry nearest 30 days.
iv as (
  select distinct on (e.ticker, e.day0) e.ticker, e.day0, h.date, h.atm_iv
  from drift.events e
  join drift.iv_history h
    on h.ticker = e.ticker and h.date > e.day0 and h.date <= e.day0 + 5
   and h.days_to_expiry between 20 and 60 and h.atm_iv > 0
  order by e.ticker, e.day0, h.date, abs(h.days_to_expiry - 30), h.expiry
),
-- The 20 sessions after the IV date, left out when they include the next report's reaction (as drift.calibration).
obs as (
  select iv.ticker, ln(px.rv / iv.atm_iv) as y
  from iv
  join px on px.ticker = iv.ticker and px.date = iv.date and px.n = 20 and px.rv > 0
  where not exists (
    select 1 from raw.earnings r where r.ticker = iv.ticker and r.report_date >= iv.date and r.report_date <= px.d21
  )
),
per as (
  select ticker, count(*) as n, avg(y) as m, var_samp(y) as s2 from obs group by ticker
),
pool as (
  select (select avg(y) from obs) as mu,
         (select count(*) from obs) as total,
         -- Within-stock variance pooled over stocks with 2+ reports, by degrees of freedom.
         (select sum((n - 1) * s2) / sum(n - 1) from per where n > 1) as sigma2
),
tau as (
  select greatest(var_samp(per.m) - avg(pool.sigma2 / per.n), 0) as tau2
  from per cross join pool
)
select t.ticker, coalesce(per.n, 0)::int as n,
       exp(pool.sigma2 + case when per.n is null or tau.tau2 = 0 then pool.mu
                else (tau.tau2 / (tau.tau2 + pool.sigma2 / per.n)) * per.m
                     + (1 - tau.tau2 / (tau.tau2 + pool.sigma2 / per.n)) * pool.mu end) as ratio
from (select distinct ticker from drift.events) t
left join per on per.ticker = t.ticker
cross join pool
cross join tau
cross join spec
where pool.total >= spec.min_observations and tau.tau2 is not null and pool.sigma2 is not null;

create unique index vol_ratio_idx on drift.vol_ratio (ticker);

comment on materialized view drift.vol_ratio is
  'Per stock, the ratio of realised volatility (20 sessions after the first IV reading within 5 days of the report) to ATM implied volatility, shrunk toward the pooled mean by empirical Bayes and back-transformed as exp(shrunk mean log ratio + pooled within-stock variance), the root-mean-square (variance) ratio; a stock with no observations gets the pooled mean. Empty until 200 observations.';

create view public.drift_vol_ratio
with (security_invoker = true) as
select ticker, n, ratio from drift.vol_ratio;

grant select on drift.vol_ratio to anon, authenticated, service_role;
grant select on public.drift_vol_ratio to anon, authenticated, service_role;

alter table drift.setups add column rv_ratio float8;

comment on column drift.setups.rv_ratio is
  'The stock''s realised over implied volatility from drift.vol_ratio at the snapshot; null when the view has no row for it.';

-- Replacing the view with a column appended keeps existing grants.
create or replace view public.drift_setups
with (security_invoker = true) as
select ticker, report_date, decile, side, surprise, days_elapsed, drift_to_date,
       entry_date, next_report, next_report_estimated, spot, spot_at, rate, chain, note, fetched_at,
       announced_at, timing, drift_se, beta, rv_ratio
from drift.setups;
