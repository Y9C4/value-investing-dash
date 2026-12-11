-- raw.statement_items keeps only what warehouse.fundamentals_annual and _quarterly read, each its own lines. A trigger,
-- not an ingest filter, so the deployed ingest keeps working. The space comes back only after
-- `vacuum full raw.statement_items;`, run by hand.

begin;

create or replace function raw.keeps_statement_item(frequency text, item text) returns boolean
language sql immutable as $$
  select item = any (case frequency
    when 'annual' then array[
      'Capital Expenditure', 'Capital Lease Obligations', 'Cash And Cash Equivalents',
      'Cash Cash Equivalents And Short Term Investments', 'Cash Dividends Paid', 'Change In Working Capital',
      'Common Stock Equity', 'Depreciation And Amortization', 'EBIT', 'EBITDA', 'Interest Expense',
      'Invested Capital', 'Net Common Stock Issuance', 'Net Income Common Stockholders', 'Operating Cash Flow',
      'Operating Income', 'Tax Rate For Calcs', 'Total Assets', 'Total Debt', 'Total Revenue'
    ]
    when 'quarterly' then array[
      'Basic EPS', 'Capital Expenditure', 'Capital Lease Obligations', 'Cash And Cash Equivalents',
      'Cash Cash Equivalents And Short Term Investments', 'Cash Dividends Paid',
      'Cash Flow From Continuing Operating Activities', 'Change In Working Capital', 'Common Stock Dividend Paid',
      'Common Stock Equity', 'Depreciation Amortization Depletion', 'Depreciation And Amortization', 'Diluted EPS',
      'EBIT', 'EBITDA', 'Interest Expense', 'Interest Expense Non Operating', 'Net Income',
      'Net Income Common Stockholders', 'Net Income From Continuing Operation Net Minority Interest',
      'Net Income From Continuing Operations', 'Net Issuance Payments Of Debt', 'Net Long Term Debt Issuance',
      'Normalized EBITDA', 'Operating Cash Flow', 'Operating Income', 'Operating Revenue',
      'Ordinary Shares Number', 'Purchase Of PPE', 'Share Issued', 'Stockholders Equity', 'Tax Rate For Calcs',
      'Total Debt', 'Total Equity Gross Minority Interest', 'Total Revenue'
    ]
  end)
$$;

create or replace function raw.skip_unused_statement_item() returns trigger
language plpgsql as $$
begin
  if raw.keeps_statement_item(new.frequency, new.item) then
    return new;
  end if;
  return null;
end
$$;

create or replace trigger statement_items_allowlist
  before insert on raw.statement_items
  for each row execute function raw.skip_unused_statement_item();

delete from raw.statement_items where not raw.keeps_statement_item(frequency, item);

drop index if exists raw.statement_items_item_idx;

commit;
