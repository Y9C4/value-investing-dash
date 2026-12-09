/**
 * The warehouse.spec constants the pages quote. Change them with the migration
 * that changes the spec (shares window: 20261209000001_shares_window_130.sql).
 *
 * No imports, so `node --test` can run what imports it.
 */

/** Share counts older than this are ignored (spec.shares_window_days). */
export const SHARES_WINDOW_DAYS = 130
/** Annual statements older than this are treated as missing (spec.stale_days). */
export const STATEMENT_STALE_DAYS = 440
/** Sessions with a stock and a market return a beta needs (spec.min_beta_obs). */
export const MIN_BETA_SESSIONS = 120
