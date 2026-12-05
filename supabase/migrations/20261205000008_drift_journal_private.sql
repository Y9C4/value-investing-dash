-- Manual rows are real fills: keep them out of anon's reach. Row-level security limits anon and authenticated to paper rows;
-- the Python service connects as postgres, the tables' owner, which bypasses RLS, so its writes and manual reads are unaffected.

-- Which anomaly a trade tests; earnings drift is the only one so far. Validated by the API, so a new anomaly needs no migration.
alter table drift.journal add column if not exists anomaly text not null default 'earnings-drift';

alter table drift.journal enable row level security;
create policy journal_paper_only on drift.journal for select to anon, authenticated using (source = 'paper');

alter table drift.journal_marks enable row level security;
create policy journal_marks_paper_only on drift.journal_marks for select to anon, authenticated
  using (exists (select 1 from drift.journal j where j.id = journal_marks.journal_id and j.source = 'paper'));

-- The views already filter, so the intent is explicit; security_invoker keeps RLS in force for the caller.
create or replace view public.drift_journal
with (security_invoker = true) as
select id, source, ticker, report_date, side, structure, expiry, legs, contracts, opened_on, entry_spot,
       planned_exit, expected_return, expected, entry_greeks, status, closed_on, exit_spot, exit_legs,
       realized_pnl, close_reason, notes, created_at, anomaly
from drift.journal
where source = 'paper';

create or replace view public.drift_journal_marks
with (security_invoker = true) as
select m.journal_id, m.date, m.spot, m.legs, m.value
from drift.journal_marks m
join drift.journal j on j.id = m.journal_id
where j.source = 'paper';
