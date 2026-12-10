-- The earnings calendar, and a standard error on the study curves. Additive only.

begin;

create table drift.schedule (
  ticker text,
  report_date date,
  announced_at timestamptz,
  eps_estimate float8,
  fetched_at timestamptz not null default now(),
  primary key (ticker, report_date)
);

comment on table drift.schedule is
  'Yahoo''s scheduled earnings reports, and those of the last week at the time of the fetch; each ticker''s rows are replaced on every fetch. announced_at is Yahoo''s time to the hour, null when it gives none.';

-- Previous quarter's breakpoints: surprise >= cut_bull is decile 9-10, < cut_bear is decile 1-2.
create view public.drift_schedule
with (security_invoker = true) as
with breaks as (
  select quarter,
         percentile_cont(array[.1, .2, .3, .4, .5, .6, .7, .8, .9])
           within group (order by surprise) as cuts
  from drift.events
  where surprise is not null
  group by quarter
  having count(*) >= 100
)
select s.ticker, s.report_date, s.announced_at, s.eps_estimate, s.fetched_at,
       p.close as price, b.cuts[8] as cut_bull, b.cuts[2] as cut_bear
from drift.schedule s
left join lateral (
  select d.close from raw.daily_prices d where d.ticker = s.ticker order by d.date desc limit 1
) p on true
left join breaks b
  on b.quarter = (date_trunc('quarter', s.report_date)::date - interval '3 months')::date;

alter table drift.study_curves add column se float8;

create or replace view public.drift_study_curves
with (security_invoker = true) as
select study, grp, grp_label, day, car, events, se
from drift.study_curves;

grant select on drift.schedule, public.drift_schedule to anon, authenticated, service_role;

commit;
