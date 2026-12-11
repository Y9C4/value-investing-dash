-- drift.drift_se otherwise downloads every drift.events path on each daily run.

begin;

create table drift.se_cache (
  side text check (side in ('bull', 'bear')),
  days_elapsed int,
  se float8[] not null,
  computed_at timestamptz not null default now(),
  primary key (side, days_elapsed)
);

comment on table drift.se_cache is
  'drift.drift_se for every side and days_elapsed, recomputed from drift.events when over 7 days old.';

commit;
