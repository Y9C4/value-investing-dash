alter table drift.journal add column if not exists next_report date;

update drift.journal j
set next_report = s.next_report
from drift.setups s
where s.ticker = j.ticker and s.report_date = j.report_date and j.next_report is null;

alter table drift.journal alter column planned_exit set not null;
alter table drift.journal add constraint journal_planned_exit_in_life check (planned_exit >= opened_on and planned_exit <= expiry);

alter table drift.journal drop constraint journal_source_ticker_report_date_structure_expiry_opened_o_key;
create unique index journal_paper_once_idx on drift.journal (ticker, report_date, structure, expiry, opened_on) where source = 'paper';

create or replace view public.drift_journal
with (security_invoker = true) as
select id, source, ticker, report_date, side, structure, expiry, legs, contracts, opened_on, entry_spot,
       planned_exit, expected_return, expected, entry_greeks, status, closed_on, exit_spot, exit_legs,
       realized_pnl, close_reason, notes, created_at, anomaly, next_report
from drift.journal
where source = 'paper';

-- The list page needs only the newest mark; invoker RLS keeps manual rows hidden.
create or replace view public.drift_journal_latest_marks
with (security_invoker = true) as
select distinct on (m.journal_id) m.journal_id, m.date, m.spot, m.legs, m.value
from drift.journal_marks m
join drift.journal j on j.id = m.journal_id
where j.source = 'paper'
order by m.journal_id, m.date desc;

grant select on public.drift_journal, public.drift_journal_latest_marks to anon, authenticated, service_role;
