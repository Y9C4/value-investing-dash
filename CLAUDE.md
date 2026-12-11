@AGENTS.md

## Database budget

Supabase free plan: 500 MB of database and 5 GB of egress a month. Both were exceeded in December 2026, much of the egress by research runs downloading the whole price table from live.

- Development, tests, research and browser checks use the test database, never live. Both `.env` files may point at live, so set `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` and the publishable key for the test database explicitly.
- Live is for the deployed site, the scheduled jobs and operations the user approved. Query it with aggregates (counts, sizes), not by downloading tables.
- One read of all of `raw.daily_prices` costs 55 to 100 MB. Large reads go through `dw.bulk`, cast prices to `::real` and select only the columns and dates needed. A loader that reads the whole table calls `dw.refuse_live` first.
- Before adding a read to a scheduled job or a page, estimate bytes times runs a month. Cache or window anything over about 5 MB a day.
- Before adding a table or column, estimate its size, and store only what something reads. Statement lines are allowlisted by a trigger (`raw.keeps_statement_item`): a view that needs a new line adds it to the list in the same migration.
