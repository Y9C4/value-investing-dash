-- Event-drift and analyst-signal study results for the research page; rewritten only when the studies are rerun (publish_studies.py).

create table drift.study_results (
  study text,
  hypothesis text,
  study_name text not null,
  claim text not null,
  metric text not null,
  value float8,
  t_stat float8,
  n int,
  quarters int,
  verdict text not null check (verdict in ('pass', 'fail', 'descriptive')),
  sample text,
  note text,
  sort int not null default 0,
  as_of date not null default current_date,
  primary key (study, hypothesis)
);

comment on table drift.study_results is
  'One row per pre-registered hypothesis: its primary metric, quarter-clustered t and verdict. Return metrics are fractions (0.01 = 1%).';

create table drift.study_curves (
  study text,
  grp text,
  grp_label text not null,
  day int,
  car float8 not null,
  events int not null,
  primary key (study, grp, day)
);

comment on table drift.study_curves is
  'Mean cumulative abnormal return (a fraction) by event day for each group of a study, over the events still in their window; signed by shock direction or relative to the quarter average, as grp_label states.';

create or replace view public.drift_study_results
with (security_invoker = true) as
select study, hypothesis, study_name, claim, metric, value, t_stat, n, quarters, verdict, sample, note, sort, as_of
from drift.study_results;

create or replace view public.drift_study_curves
with (security_invoker = true) as
select study, grp, grp_label, day, car, events
from drift.study_curves;

grant select on drift.study_results, drift.study_curves to anon, authenticated, service_role;
grant select on public.drift_study_results, public.drift_study_curves to anon, authenticated, service_role;
