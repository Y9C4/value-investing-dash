-- Paper ledger of what the live setups page recommends, marked to market daily from real quotes, plus the ATM IV history that calibrates the model.

create table drift.journal (
  id bigint generated always as identity primary key,
  source text not null check (source in ('paper', 'manual')),
  ticker text not null,
  report_date date not null,
  side text not null check (side in ('bull', 'bear')),
  structure text not null,
  expiry date not null,
  -- [{type, strike, qty, entry_price, entry_iv}]; entry_price is the fill: ask for a long leg, bid for a short one.
  legs jsonb not null,
  contracts int not null default 1,
  opened_on date not null,
  entry_spot float8 not null,
  planned_exit date,
  expected_return float8,
  -- {parts, greekParts, probProfit, p10, p50, p90}, per share.
  expected jsonb,
  entry_greeks jsonb,
  status text not null default 'open' check (status in ('open', 'closed')),
  closed_on date,
  exit_spot float8,
  exit_legs jsonb,
  -- Per contract, dollars (per share x 100).
  realized_pnl float8,
  close_reason text,
  notes text,
  created_at timestamptz not null default now(),
  unique (source, ticker, report_date, structure, expiry, opened_on)
);

create index journal_open_idx on drift.journal (ticker) where status = 'open';

comment on table drift.journal is
  'Trades logged from the live setups page (paper) or entered by hand (manual), open until the planned exit or the next report.';

create table drift.journal_marks (
  journal_id bigint not null references drift.journal on delete cascade,
  date date not null,
  spot float8,
  -- [{bid, ask, mid, iv}] in the order of the journal row's legs; iv is solved from the mid.
  legs jsonb not null,
  -- Net mid per share: long legs minus short legs.
  value float8,
  primary key (journal_id, date)
);

comment on table drift.journal_marks is 'One daily quote of each leg of an open journal row.';

create table drift.iv_history (
  ticker text not null,
  date date not null,
  expiry date not null,
  days_to_expiry int not null,
  -- Average of the call and put nearest spot, each solved from its mid.
  atm_iv float8,
  spot float8,
  primary key (ticker, date, expiry)
);

comment on table drift.iv_history is 'Daily at-the-money implied volatility per expiry for every setup, kept to calibrate the realised-to-implied ratio.';

create or replace view public.drift_journal
with (security_invoker = true) as
select id, source, ticker, report_date, side, structure, expiry, legs, contracts, opened_on, entry_spot,
       planned_exit, expected_return, expected, entry_greeks, status, closed_on, exit_spot, exit_legs,
       realized_pnl, close_reason, notes, created_at
from drift.journal;

create or replace view public.drift_journal_marks
with (security_invoker = true) as
select journal_id, date, spot, legs, value from drift.journal_marks;

create or replace view public.drift_iv_history
with (security_invoker = true) as
select ticker, date, expiry, days_to_expiry, atm_iv, spot from drift.iv_history;

grant select on drift.journal, drift.journal_marks, drift.iv_history to anon, authenticated, service_role;
grant select on public.drift_journal, public.drift_journal_marks, public.drift_iv_history to anon, authenticated, service_role;
