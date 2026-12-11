@AGENTS.md

## How work is done here

The main session coordinates: it plans, writes specs, reviews and decides.

- **Implementers write the code.** Send every code edit, test and test run to the `implementer` agent (`.claude/agents/implementor.md`) with a spec naming the files, the behaviour and the checks. Review its diff before merging, and send fixes back to it.
- **Match the model to the task.** Give easy, mechanical subagent tasks (running checks, screenshots, searches and inventories, copy edits to a given text, file moves) to Haiku (`model: "haiku"`). Keep the default model for design, non-trivial logic, statistics, migrations, debugging and review.
- **Each implementer works in its own git worktree** under the session scratchpad, on a `wp/*` branch. It never switches the main tree's branch. Fast-forward the feature branch, then remove the worktree and branch.
- **Ask the advisor** before committing to an approach, when stuck, and before calling the work done.
- **Research open academic or methodology questions** with research agents (the deep-research skill) and adopt the best-supported answer without asking the user. Notes go in `research_notes/<title>/`, the report in `reports/<title>.md`.
- **Verify before done:** unit tests for new logic, `pnpm test`, `tsc`, lint and `pnpm build`, Python tests, and a browser check of changed pages at desktop and phone widths (use `localhost`, not `127.0.0.1`).

## Rules

- The deployed site is a demonstrator: no live experiments on it, readable by an outsider, and both sides of a signal (bullish and bearish) handled.
- State what the evidence shows, including when a signal has no tradeable edge.
- Keep code comments minimal.
- Commit as the configured git user, with no AI attribution in commits or pull requests.
- Pushing, merging to `master`, deploying and writing to the live database need the user's go-ahead.

## Database budget

Supabase free plan: 500 MB of database and 5 GB of egress a month. Both were exceeded in December 2026, much of the egress by research runs downloading the whole price table from live.

- Development, tests, research and browser checks use the test database, never live. Both `.env` files may point at live, so set `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` and the publishable key for the test database explicitly.
- Live is for the deployed site, the scheduled jobs and operations the user approved. Query it with aggregates (counts, sizes), not by downloading tables.
- One read of all of `raw.daily_prices` costs 55 to 100 MB. Large reads go through `dw.bulk`, cast prices to `::real` and select only the columns and dates needed. A loader that reads the whole table calls `dw.refuse_live` first.
- Before adding a read to a scheduled job or a page, estimate bytes times runs a month. Cache or window anything over about 5 MB a day.
- Before adding a table or column, estimate its size, and store only what something reads. Statement lines are allowlisted by a trigger (`raw.keeps_statement_item`): a view that needs a new line adds it to the list in the same migration.
