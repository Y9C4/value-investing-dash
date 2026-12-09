-- Two figures the stock page needs to say why a reading is blank. Joined into
-- the view, as 20261209000000 asks, because nothing is derived from them.
--   beta_obs: sessions with both a stock and a market return, against spec.min_beta_obs.
--   cash_flow_reported: false when the statement has neither a dividends nor a share-issuance line;
--     shareholder yield is zero-filled then, so its zero is not a real "no cash returned".
-- Any later rebuild of this view must keep both joins.

grant select (ticker, beta_obs) on warehouse.price_stats to anon, authenticated;
grant select (ticker, dividends_paid, net_stock_issuance) on warehouse.inputs to anon, authenticated;

create or replace view public.screener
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
  c.exchange,
  p.beta_obs,
  (i.dividends_paid is not null or i.net_stock_issuance is not null) as cash_flow_reported
from warehouse.stock_snapshot s
left join raw.company_profile c on c.ticker = s.ticker
left join warehouse.price_stats p on p.ticker = s.ticker
left join warehouse.inputs i on i.ticker = s.ticker;
