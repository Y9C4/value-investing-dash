-- Share counts: 130-day window, was 90. A company publishes a count only with
-- its 10-Q/10-K (about 91 days apart) and up to about 45 days after the period,
-- so a count can be about 135 days old and still be the latest one it has published.
-- Only shares_window_days changes; every other column is as in 20261123000001.

create or replace view warehouse.spec as
select
  60    as pit_lag_days,
  440   as stale_days,
  130   as shares_window_days,
  5     as horizon_years,
  0.025::double precision as long_run_growth,
  1.0::double precision   as r_max,
  5     as min_peers,
  252   as beta_days,
  120   as min_beta_obs,
  0.25::double precision  as beta_second_shrink,
  0.9::double precision   as beta_target,
  0.01::double precision  as winsor_lower,
  0.99::double precision  as winsor_upper,
  100   as surprise_window_days;
