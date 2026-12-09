-- The option-skew collector (python-api/pipeline.collect_iv_surface) records its runs here, so a missing or
-- partial day shows up in latest_job_runs instead of only in the scheduler's HTTP status.

alter table public.job_runs drop constraint if exists job_runs_job_check;

alter table public.job_runs add constraint job_runs_job_check
  check (job in ('prices', 'factor_returns', 'fundamentals', 'refresh', 'iv_surface'));
