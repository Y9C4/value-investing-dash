@AGENTS.md

## How work is done here

For the main session. Subagents follow their own definition, plus the rules and database budget below.

The main session plans, writes specs, reviews and decides.

- **Delegate code edits, tests and test runs**, and review the diff before merging:
  - `implementer` (Sonnet): features, bug fixes, logic, statistics, migrations, debugging.
  - `implementer-light` (Haiku): fully specified mechanical work, such as given-text copy edits, renames and moves, running checks, screenshots and inventories. If it reports that judgement is needed, hand the task to `implementer`.
- **Keep agent runs small:** one task each, with files and checks named in the spec. Resume an agent only to fix its own work.
- **Each implementer works in its own git worktree** under the session scratchpad, on a `wp/*` branch. It never switches the main tree's branch. Fast-forward the feature branch, then remove the worktree and branch.
- **Advisor:** once before committing to a non-trivial approach, when stuck, and before calling risky work done. Skip it for routine tasks.
- **Research open academic or methodology questions** with one research agent per question; run the full deep-research skill only when asked or when the answer changes the design. Adopt the best-supported answer without asking. Notes go in `research_notes/<title>/`, the report in `reports/<title>.md`.
- **Verify before done:** unit tests for new logic, `pnpm test`, `tsc` (after `pnpm exec next typegen`), lint, `pnpm build`, Python tests (`python-api/.venv`), and a browser check of changed pages at desktop and phone widths (use `localhost`, not `127.0.0.1`).

## Rules

- The deployed site is a demonstrator: no live experiments on it, readable by an outsider, and both sides of a signal (bullish and bearish) handled.
- State what the evidence shows, including when a signal has no tradeable edge.
- Keep code comments minimal.
- Commit as the configured git user, with no AI attribution in commits or pull requests.
- Pushing, merging to `master`, deploying and writing to the live database need the user's go-ahead.

## Database budget

Supabase free plan: 500 MB of database and 5 GB of egress a month. Both were exceeded in December 2026, much of the egress by research runs downloading the whole price table from live.

- Development, tests, research and browser checks use the test database, never live. Both `.env` files may point at live, so run anything that reads a database as `.claude/testdb.sh <command>`.
- Live is for the deployed site, the scheduled jobs and operations the user approved. Query it with aggregates (counts, sizes), not by downloading tables.
- One read of all of `raw.daily_prices` costs 55 to 100 MB. Large reads go through `dw.bulk`, cast prices to `::real` and select only the columns and dates needed. A loader that reads the whole table calls `dw.refuse_live` first.
- Before adding a read to a scheduled job or a page, estimate bytes times runs a month. Cache or window anything over about 5 MB a day.
- Before adding a table or column, estimate its size, and store only what something reads. Statement lines are allowlisted by a trigger (`raw.keeps_statement_item`): a view that needs a new line adds it to the list in the same migration.
