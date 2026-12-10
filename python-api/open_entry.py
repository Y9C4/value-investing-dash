"""Research CLI: do deciles 9-10 beat, and 1-2 trail, from the first open after the announcement?"""

from __future__ import annotations

import sys
import time
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
import yfinance as yf

import dw
from drift import MARKET_CLOSE, MARKET_OPEN, NEW_YORK, clustered_se

STUDY = "open-entry"
CACHE = Path(__file__).parent / "data" / "open_entry"
MARKET = "SPY"  # ^GSPC's open is stale
START = "2015-01-01"
SESSIONS = 60
T_BAR = 1.96
SPLIT = date(2021, 1, 1)
CHUNK = 50
ATTEMPTS = 3
PAUSE_SECONDS = 2.0
SIDES = {"bull": ("Top fifth of surprises", 1), "bear": ("Bottom fifth of surprises", -1)}
SHOWN = (1, 5, 20, 60)

EVENTS = """
select e.ticker, e.report_date, e.day0, e.quarter, e.decile, e.window_days, e.path,
       (select min(p.date) from raw.daily_prices p
        join raw.daily_prices m on m.ticker = '^GSPC' and m.date = p.date
        where p.ticker = e.ticker and p.adj_close > 0 and p.date > e.day0) as day1
from drift.events e
where e.decile is not null and e.path is not null
order by e.ticker, e.report_date
"""


def announcement_times(frame: pd.DataFrame) -> dict[date, pd.Timestamp]:
    """New York day -> Yahoo's announcement time. A repeated day keeps its latest; midnight is no time."""
    stamps = {s.date(): s for s in sorted(frame.index.tz_convert(NEW_YORK))}
    return {d: s for d, s in stamps.items() if s.hour}


def entry_offset(report_date: date, day0: date, announced: pd.Timestamp | None) -> int:
    """Sessions from day0 (the first session on or after the report date) to the first open after the announcement."""
    if announced is None:
        return 1
    # Yahoo gives the hour only, so "9 AM" may be after the open.
    if announced.hour < MARKET_OPEN.hour:
        return 0
    return 1 if day0 == report_date else 0


def car_path(entry_ar: float, path: list[float], offset: int, window_days: int) -> np.ndarray:
    """Cumulative abnormal return by session 0..60 from the entry open, NaN past the window's end.

    path[i] is drift.events' cumulative return at day i - 1, so the entry session is day `offset`."""
    out = np.full(SESSIONS + 1, np.nan)
    out[0] = 0.0
    last = min(SESSIONS, window_days - offset + 1)
    if last >= 1:
        out[1:last + 1] = entry_ar + np.asarray(path[offset + 1:offset + 1 + last]) - path[offset + 1]
    return out


def demean(x: np.ndarray, quarters: np.ndarray) -> np.ndarray:
    """x less the same-quarter mean of every event (NaN is missing)."""
    return x - pd.DataFrame(x).groupby(quarters).transform("mean").to_numpy().reshape(x.shape)


def stat(x: np.ndarray, quarters: np.ndarray) -> tuple[float, float, int, int]:
    """(mean, quarter-clustered t, events, quarters)."""
    keep = ~np.isnan(x)
    if not keep.any():
        return np.nan, np.nan, 0, 0
    x, codes = x[keep], pd.factorize(quarters[keep])[0]
    se = clustered_se(x[:, None], codes)[0]
    mean = float(x.mean())
    return mean, float(mean / se) if se > 0 else np.nan, len(x), int(codes.max()) + 1


def earnings_times(latest: dict[str, date]) -> dict[str, dict]:
    """Announcement times per ticker, cached; refetched once the cache predates the ticker's latest report."""
    folder = CACHE / "earnings"
    folder.mkdir(parents=True, exist_ok=True)
    out = {}
    for i, (ticker, newest) in enumerate(sorted(latest.items())):
        file = folder / f"{ticker}.parquet"
        if not (file.exists() and date.fromtimestamp(file.stat().st_mtime) > newest):
            for attempt in range(ATTEMPTS):
                try:
                    frame = yf.Ticker(ticker).get_earnings_dates(limit=100)
                    if frame is not None and not frame.empty:
                        frame.to_parquet(file)
                        break
                except Exception as exc:  # noqa: BLE001 - retried; a ticker without times enters a session later
                    print(f"{ticker}: {type(exc).__name__}", file=sys.stderr)
                time.sleep(PAUSE_SECONDS * 2**attempt)
            time.sleep(0.5)
            if i % 50 == 0:
                print(f"earnings dates {i}/{len(latest)}", file=sys.stderr, flush=True)
        if file.exists():
            out[ticker] = announcement_times(pd.read_parquet(file))
    return out


def daily_bars(need: dict[str, pd.Timestamp]) -> pd.DataFrame:
    """ticker, date, open, close (both adjusted), cached; a ticker is refetched when its cache ends before `need`."""
    CACHE.mkdir(parents=True, exist_ok=True)
    file = CACHE / "ohlc.parquet"
    have = pd.read_parquet(file) if file.exists() else pd.DataFrame(
        {"ticker": pd.Series(dtype=str), "date": pd.Series(dtype="datetime64[ns]"), "open": [], "close": []})
    for attempt in range(ATTEMPTS):
        ends = have.groupby("ticker").date.max()
        todo = sorted(t for t, d in need.items() if t not in ends.index or ends[t] < d)
        if not todo:
            break
        time.sleep(PAUSE_SECONDS * attempt * 5)
        for i in range(0, len(todo), CHUNK):
            chunk = todo[i:i + CHUNK]
            data = yf.download(chunk, start=START, auto_adjust=True, group_by="ticker", threads=False, progress=False)
            got = []
            for t in chunk:
                if t in data.columns.get_level_values(0):
                    bars = data[t][["Open", "Close"]].dropna()
                    if len(bars):
                        got.append(pd.DataFrame({"ticker": t, "date": bars.index.astype("datetime64[ns]"),
                                                 "open": bars.Open.to_numpy(), "close": bars.Close.to_numpy()}))
            if got:
                new = pd.concat(got, ignore_index=True)
                # merged: Yahoo's one-bar answer for a delisted ticker must not erase its history
                have = pd.concat([have, new]).drop_duplicates(["ticker", "date"], keep="last")
                have.to_parquet(file, index=False)
            print(f"bars {min(i + CHUNK, len(todo))}/{len(todo)}", file=sys.stderr, flush=True)
            time.sleep(PAUSE_SECONDS)
    return have[(have.open > 0) & (have.close > 0)].sort_values(["ticker", "date"])


def attach_entry(events: pd.DataFrame, times: dict[str, dict], bars: pd.DataFrame) -> pd.DataFrame:
    """Adds hour (-1 for no time), offset, entry_date and the entry session's abnormal return (NaN: no open)."""
    announced = [times.get(t, {}).get(d) for t, d in zip(events.ticker, events.report_date)]
    offset = [entry_offset(r, d, a) for r, d, a in zip(events.report_date, events.day0, announced)]
    entry = pd.to_datetime([d1 if o else d for o, d, d1 in zip(offset, events.day0, events.day1)])
    prev = bars.groupby("ticker").close.shift(1)
    bars = bars.assign(oc=bars.close / bars.open - 1, cc=bars.close / prev - 1,
                       stale=np.isclose(bars.open, prev, rtol=1e-9, atol=0))
    out = events.assign(hour=[-1 if a is None else a.hour for a in announced], offset=offset,
                        entry_date=entry.astype("datetime64[ns]"))
    stock = bars.rename(columns={"date": "entry_date"})[["ticker", "entry_date", "oc", "cc", "stale"]]
    market = bars[bars.ticker == MARKET].rename(columns={"date": "entry_date", "oc": "market_oc", "cc": "market_cc"})
    out = out.merge(stock, on=["ticker", "entry_date"], how="left")
    out = out.merge(market[["entry_date", "market_oc", "market_cc"]], on="entry_date", how="left")
    return out.assign(entry_ar=out.oc - out.market_oc)


def analyse(events: pd.DataFrame) -> tuple[list[tuple], list[tuple], dict]:
    """(study_results rows, study_curves rows, per side and horizon figures) from events with an entry_ar."""
    paths = np.vstack([car_path(a, p, o, w) for a, p, o, w in
                       zip(events.entry_ar, events.path, events.offset, events.window_days)])
    quarters = pd.factorize(events.quarter)[0]
    excess = demean(paths, quarters)
    last = (~np.isnan(paths)).sum(1) - 1
    full = demean(paths[np.arange(len(paths)), last], quarters)

    hour = events.hour.to_numpy()
    pre, post = (hour >= 0) & (hour < MARKET_OPEN.hour), hour >= MARKET_CLOSE.hour
    early = (events.report_date < SPLIT).to_numpy()
    sides = {"bull": (events.decile >= 9).to_numpy(), "bear": (events.decile <= 2).to_numpy()}
    years = f"{events.report_date.min().year}-{events.report_date.max().year}"

    results, curves, shown = [], [], {}
    primary, extra = [], []
    for side, (label, sign) in SIDES.items():
        mine = sides[side]
        s = stat(full[mine], quarters[mine])
        primary.append((side, f"{label}: abnormal return from the entry open to the window's end", s,
                        "pass" if sign * s[1] >= T_BAR else "fail"))
        for name, mask, values, what in (
            (f"2015-{SPLIT.year - 1}", early, full, f"to the window's end, 2015-{SPLIT.year - 1}"),
            (f"{SPLIT.year}-2026", ~early, full, f"to the window's end, {SPLIT.year}-2026"),
            ("before open", pre, full, "to the window's end, announced before the open"),
            ("after close", post, full, "to the window's end, announced after the close"),
            ("entry session", np.ones(len(events), bool), excess[:, 1], "entry session alone, open to close"),
        ):
            m = mine & mask
            extra.append((f"{side} {name}", f"{label}: {what}", stat(values[m], quarters[m]), "descriptive"))

        se = clustered_se(excess[mine], quarters[mine])
        n = (~np.isnan(excess[mine])).sum(0)
        grp_label = f"{label}, from the first open after the report, vs the quarter's average report"
        for day in np.flatnonzero(n):
            car = float(np.nanmean(excess[mine, day]))
            curves.append((STUDY, side, grp_label, int(day), car,
                           int(n[day]), float(se[day]) if np.isfinite(se[day]) else None))
            if day in SHOWN:
                shown[side, int(day)] = (car, float(se[day]), car / float(se[day]), int(n[day]))
        shown[side, "full"] = (s[0], s[0] / s[1], s[1], s[2])

    for i, (hypothesis, metric, (value, t, n, q), verdict) in enumerate(primary + extra):
        results.append((STUDY, hypothesis, "Entry at the first open after the report",
                        "Surprise drift is still there at the first open after the announcement", metric,
                        None if np.isnan(value) else value, None if np.isnan(t) else t, n, q, verdict,
                        f"S&P 500 survivors, reports {years}",
                        "Less the average reporting stock of the quarter; quarter-clustered t; before costs.", 150 + i))
    return results, curves, shown


def write(conn, results: list[tuple], curves: list[tuple]) -> None:
    with conn.transaction(), conn.cursor() as cur:
        cur.execute("delete from drift.study_results where study = %s", (STUDY,))
        cur.execute("delete from drift.study_curves where study = %s", (STUDY,))
        cur.executemany(
            "insert into drift.study_results (study, hypothesis, study_name, claim, metric, value, t_stat, n, quarters,"
            " verdict, sample, note, sort) values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)", results)
        cur.executemany(
            "insert into drift.study_curves (study, grp, grp_label, day, car, events, se)"
            " values (%s, %s, %s, %s, %s, %s, %s)", curves)


def diagnostics(events: pd.DataFrame, times: dict[str, dict]) -> None:
    n, hour = len(events), events.hour.to_numpy()
    first, last = events.report_date.min(), events.report_date.max()
    print(f"\nevents with a decile and a complete window: {n}, reports {first} to {last}")
    print(f"with an announcement time on the report date: {(hour >= 0).sum()} ({(hour >= 0).mean():.1%})")
    for side, mask in (("bull", events.decile >= 9), ("bear", events.decile <= 2)):
        print(f"  {side}: {(hour[mask] >= 0).mean():.1%} of {int(mask.sum())}")
    hours = pd.Series(hour[hour >= 0]).value_counts().sort_index()
    print("hour (New York):", hours.to_dict())
    print(f"announced in the 9 o'clock hour, treated as not before the open: {int((hours.get(9, 0)))}")
    later = [any(0 < (d - r).days <= 7 for d in times.get(t, {})) for t, r, h in
             zip(events.ticker, events.report_date, hour) if h < 0]
    print(f"no time: {len(later)}, of which Yahoo now dates the report 1-7 days after report_date: {sum(later)}")
    print(f"entry on day0: {int((events.offset == 0).sum())}, on the session after: {int((events.offset == 1).sum())}")
    # Where the larger of the day 0 and day +1 moves falls checks Yahoo's times against prices.
    day0 = np.array([abs(p[1] - p[0]) for p in events.path])
    day1 = np.array([abs(p[2] - p[1]) for p in events.path])
    on_session = events.report_date == events.day0
    for name, hit, mask in (
        ("before open, reaction on day 0", day0 > day1, (hour >= 0) & (hour < MARKET_OPEN.hour) & on_session),
        ("after close, reaction on day +1", day1 > day0, (hour >= MARKET_CLOSE.hour) & on_session),
    ):
        print(f"{name}: {hit[mask].mean():.1%} of {int(mask.sum())}")


def main() -> int:
    with dw.connect() as conn:
        with conn.cursor() as cur:
            cur.execute(EVENTS)
            events = pd.DataFrame(cur.fetchall(), columns=[c.name for c in cur.description])
        conn.commit()
        times = earnings_times(events.groupby("ticker").report_date.max().to_dict())
        # the day after day0 bounds every entry session
        need = {t: pd.Timestamp(d) for t, d in events.groupby("ticker").day1.max().items()}
        bars = daily_bars(need | {MARKET: max(need.values())})
        events = attach_entry(events, times, bars)

        missing = events.entry_ar.isna()
        print(f"events without an entry open (dropped): {int(missing.sum())}"
              f" ({sorted(events.ticker[missing].unique())[:20]})")
        events = events[~missing].reset_index(drop=True)
        print(f"entry opens equal to the prior close: {int(events.stale.astype(bool).sum())}")
        # The two sources must agree on the entry day's close-to-close, or the dates are misaligned.
        study = np.array([p[o + 1] - p[o] for p, o in zip(events.path, events.offset)])
        gap = np.abs((events.cc - events.market_cc).to_numpy() - study)
        print(f"entry-day abnormal return, Yahoo vs study: median gap {np.nanmedian(gap):.4%},"
              f" over 1 point {(gap > 0.01).mean():.2%}")
        diagnostics(events, times)

        results, curves, shown = analyse(events)
        write(conn, results, curves)

    print("\nside  s     car%    se%      t  events")
    for side in SIDES:
        for s in (*SHOWN, "full"):
            if (side, s) in shown:
                car, se, t, n = shown[side, s]
                print(f"{side}  {s!s:4}  {car * 100:6.2f}  {se * 100:5.2f}  {t:5.2f}  {n}")
    print("\nrow                  value%      t      n  quarters  verdict")
    for _, h, _, _, _, value, t, n, q, verdict, *_ in results:
        print(f"{h:18}  {np.nan if value is None else value * 100:7.2f}  {np.nan if t is None else t:5.2f}"
              f"  {n:5}  {q:8}  {verdict}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
