-- The value signal is the median of the models' alphas, not their mean, and
-- carries a low-confidence flag. One outlier model no longer sets the headline
-- (CNC: revenue model 58.5% beside 6.3% and 4.3%).
--
-- Each implied return is clipped to [-20%, +50%] before its own hurdle is
-- subtracted; the median is taken over the models that solved. A stock is
-- low confidence when fewer than min(3, applicable) models solved (applicable
-- = models with a hurdle, so a financial, which has no WACC, needs both of its
-- two), when its clipped implied returns span more than 15 pp, or more than 5 pp
-- and more than their median, or when any was clipped. These thresholds are
-- practitioner choices, not literature values
-- (research_notes/Valuation demonstrator methodology fixes/q1_aggregation.md).
-- Mirrored by python-api/backtest/aggregate.py and lib/aggregate.ts.
--
-- Materialised views cannot be create-or-replaced: signals, stock_snapshot and
-- the screener are dropped and rebuilt as 20261124000000 and 20261125000000
-- left them. They hold derived data only; warehouse.refresh() repopulates them.
-- signal_history keeps its old rows (value there is the mean before this date).

create or replace function warehouse.aggregate_alphas(
  r double precision[],
  k double precision[]
)
returns table (value double precision, models integer, low_confidence boolean)
language sql
immutable
as $$
  with v as (
    select least(greatest(x, -0.2), 0.5) as c, x as raw, h
    from unnest(r, k) as t(x, h)
    where x is not null and h is not null
  ),
  s as (
    select
      percentile_cont(0.5) within group (order by c - h) as alpha,
      percentile_cont(0.5) within group (order by c)     as median_c,
      count(*)::integer                                  as n,
      max(c) - min(c)                                    as spread,
      coalesce(bool_or(c <> raw), false)                 as clipped,
      (select count(h) from unnest(k) as h)              as applicable
    from v
  )
  select
    alpha,
    n,
    case when n = 0 then null
      else n < least(3, applicable)
        or spread > 0.15 or (spread > 0.05 and spread > abs(median_c)) or clipped
    end
  from s
$$;

revoke execute on function warehouse.aggregate_alphas(double precision[], double precision[]) from public, anon, authenticated;
grant execute on function warehouse.aggregate_alphas(double precision[], double precision[]) to service_role;

drop view public.screener;
drop materialized view warehouse.stock_snapshot;
drop materialized view warehouse.signals;

-- The tested signal: four reverse-DCF expected alphas and their median,
-- 12-1 momentum, the latest earnings surprise, and each one's percentile in
-- today's universe. Alphas are r - WACC for firm-level models (FCFF, revenue)
-- and r - Ke for equity-level ones (RIM, shareholder yield).
create materialized view warehouse.signals as
with solved as (
  select
    i.ticker,
    i.as_of,
    i.price,
    i.ke,
    i.wacc,
    i.momentum,
    warehouse.implied_return_cashflow(i.fcff, i.g0_used, i.g_l, i.ev, s.horizon_years, s.r_max) as r_fcff,
    warehouse.implied_return_rim(i.book_equity, i.roe, i.roe_sector, i.payout, i.g_l, i.equity,
                                 s.horizon_years, s.r_max)                                  as r_rim,
    warehouse.implied_return_revenue(i.revenue, i.g0_used, i.g_l, i.margin, i.margin_sector, i.ev,
                                     s.horizon_years, s.r_max)                              as r_rev,
    warehouse.implied_return_cashflow(i.shareholder_payout, i.g0_used, i.g_l, i.equity,
                                      s.horizon_years, s.r_max)                             as r_shy
  from warehouse.inputs i
  cross join warehouse.spec s
),
surprise as (
  -- The latest report strictly before the as-of date, if within ~a quarter.
  select distinct on (e.ticker)
    e.ticker,
    e.report_date,
    e.reported_eps - e.eps_estimate as eps_surprise
  from raw.earnings e, warehouse.as_of a, warehouse.spec s
  where e.report_date < a.as_of
    and e.report_date >= a.as_of - s.surprise_window_days
    and e.eps_estimate is not null
    and e.reported_eps is not null
  order by e.ticker, e.report_date desc
),
alphas as (
  select
    sv.*,
    sv.r_fcff - sv.wacc as alpha_fcff,
    sv.r_rim  - sv.ke   as alpha_rim,
    sv.r_rev  - sv.wacc as alpha_rev,
    sv.r_shy  - sv.ke   as alpha_shy,
    su.report_date      as surprise_date,
    su.eps_surprise / nullif(sv.price, 0) as surprise
  from solved sv
  left join surprise su using (ticker)
),
components as (
  select a.*, g.value, g.models as value_models, g.low_confidence
  from alphas a
  cross join lateral warehouse.aggregate_alphas(
    array[a.r_fcff, a.r_rim, a.r_rev, a.r_shy],
    array[a.wacc, a.ke, a.wacc, a.ke]) g
)
select
  c.*,
  -- Percentile within today's universe among stocks with the component, so
  -- every component is on the same 0-1 scale (the arithmetic the blends were
  -- tested with). Null where the component is.
  case when c.value    is not null then cume_dist() over (partition by c.value    is null order by c.value)    end as value_rank,
  case when c.momentum is not null then cume_dist() over (partition by c.momentum is null order by c.momentum) end as momentum_rank,
  case when c.surprise is not null then cume_dist() over (partition by c.surprise is null order by c.surprise) end as surprise_rank
from components c;

create unique index signals_ticker_idx on warehouse.signals (ticker);

create materialized view warehouse.stock_snapshot as
select
  i.ticker,
  coalesce(i.name, i.ticker)                                      as name,
  coalesce(i.sector, 'Unclassified')                              as sector,
  i.as_of,
  i.price,
  -- Price × split-adjusted daily shares, the market value the models discount
  -- against. Statement share counts are not split-adjusted and, for BRK-B,
  -- not even in the same share class.
  i.equity / 1e9                                                  as market_cap_bn,
  i.beta                                                          as beta,
  i.realised_return,
  i.volatility,
  -- Market value of equity over trailing-twelve-month net income (Damodaran's
  -- definition of the equity multiple), which is immune to splits. Withheld
  -- unless all four quarters report net income: a sum over three understates
  -- earnings by a quarter. Summed quarterly EPS had both faults (AAPL 50.8).
  case when t.quarters_used = 4 and t.net_income_quarters = 4 and t.ttm_net_income > 0
    then i.equity / t.ttm_net_income end                          as pe_ratio,
  coalesce(d.trailing / nullif(i.price, 0), 0)                    as dividend_yield,
  -- Classic ratios, as context beside the signal (not part of it). Each is
  -- withheld where its denominator makes it meaningless rather than signed.
  case when i.ev > 0 then i.fcff / i.ev end                       as fcf_yield,
  case when i.ev > 0 and i.ebitda > 0 then i.ev / i.ebitda end    as ev_ebitda,
  case when i.book_equity > 0 then i.equity / i.book_equity end   as pb_ratio,
  case when i.equity > 0 then i.shareholder_payout / i.equity end as shareholder_yield,
  i.roe,
  -- Trailing revenue CAGR as reported, before the model's winsorisation.
  i.g0_raw                                                        as revenue_growth,
  i.revenue / 1e9                                                 as revenue_bn,
  jsonb_build_object(
    'risk_free', dr.rf,
    'cost_of_equity', dr.ke,
    'wacc', dr.wacc,
    'cost_of_debt', dr.kd,
    'equity_weight', dr.equity_weight,
    'tax_rate', dr.tax,
    'beta_raw', dr.beta_raw,
    'interest_coverage', dr.interest_coverage,
    'synthetic_rating', dr.synthetic_rating
  )                                                               as discount_rates,
  jsonb_build_object(
    'value', s.value,
    'value_models', s.value_models,
    'low_confidence', s.low_confidence,
    'momentum', s.momentum,
    'surprise', s.surprise,
    'surprise_date', s.surprise_date,
    'value_rank', s.value_rank,
    'momentum_rank', s.momentum_rank,
    'surprise_rank', s.surprise_rank,
    'implied_returns', jsonb_build_object(
      'fcff', s.r_fcff, 'rim', s.r_rim, 'revenue', s.r_rev, 'shareholder_yield', s.r_shy),
    'required_return_equity', s.ke,
    'required_return_firm', s.wacc,
    'implied_growth', warehouse.implied_growth_cashflow(
      i.fcff, i.g_l, i.ev, sp.horizon_years, i.wacc, sp.r_max),
    -- True when the inputs are solvable but even g_max does not reach EV: the
    -- price needs more growth than the bracket allows. A reading, not a gap.
    'implied_growth_above_max', case when i.fcff > 0 and i.ev > 0 and i.wacc > i.g_l
      then warehouse.pv(i.wacc, warehouse.grow(i.fcff, sp.r_max, i.g_l, sp.horizon_years), i.g_l) < i.ev
    end
  )                                                               as signals
from warehouse.inputs i
left join warehouse.fundamentals_ttm t using (ticker)
left join warehouse.dividend_stats d using (ticker)
left join warehouse.discount_rates dr using (ticker)
left join warehouse.signals s using (ticker)
cross join warehouse.spec sp
where i.price is not null;

create unique index stock_snapshot_ticker_idx on warehouse.stock_snapshot (ticker);

-- Joined here rather than carried through the materialised views: nothing is
-- derived from it. Any later rebuild of this view must keep the join.
create view public.screener
with (security_invoker = true) as
select
  s.ticker,
  s.name,
  s.sector,
  s.as_of,
  s.price,
  s.market_cap_bn,
  s.beta,
  s.realised_return,
  s.volatility,
  s.pe_ratio,
  s.dividend_yield,
  s.fcf_yield,
  s.ev_ebitda,
  s.pb_ratio,
  s.shareholder_yield,
  s.roe,
  s.revenue_growth,
  s.revenue_bn,
  s.discount_rates,
  s.signals,
  c.exchange
from warehouse.stock_snapshot s
left join raw.company_profile c on c.ticker = s.ticker;

comment on view public.screener is
  'One row per stock in the universe: price, risk statistics, the required returns, and the signal (median alpha, low-confidence flag) with its four implied returns (backtests.md §16). Refreshed by warehouse.refresh().';

grant select on warehouse.signals to service_role;
grant select on warehouse.stock_snapshot to anon, authenticated, service_role;
grant select on public.screener to anon, authenticated;
