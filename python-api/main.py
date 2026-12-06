"""HTTP surface of the market-data service.

Routes only. Each one delegates to the module that owns the work:

    pipeline    the scheduled stages, in dependency order, recorded in job_runs
    ingest      extract and load: yfinance and Ken French rows into `raw`
    dw          direct Postgres: bulk upserts and warehouse.refresh()
    market      prices and the cash rate, with their caches
    frontier    mean-variance optimisation

Everything between ingest and the serving layer — statement pivots, betas,
valuations, the signal — is SQL in the `warehouse` schema
(supabase/migrations/20261117000001_create_warehouse.sql). The screener reads
it straight from Postgres, so the only reason this service exists at request
time is the optimiser.
"""

from __future__ import annotations

import logging
import secrets
import threading
from contextlib import asynccontextmanager
from datetime import date
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, model_validator

import config
import drift
import dw
import frontier
import market
import membership
import pipeline


def _warm_price_cache() -> None:
    """Pull the full price frame into the process cache.

    Runs on a background thread at startup so the first visitor does not pay
    for it. On a scale-to-zero host every cold start begins with an empty
    cache, and that read is most of what a small solve costs: ~6.5s of a 6.8s
    request, only 0.25s of which is actually solving.

    Failure is silent by design. This is an optimisation, not a dependency —
    if Supabase is unreachable at boot the service must still start and answer
    /health, or the platform will restart it in a loop.
    """
    try:
        market.prices_df(membership.tickers())
    except Exception:  # noqa: BLE001 - see docstring
        pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    threading.Thread(target=_warm_price_cache, daemon=True).start()
    yield


log = logging.getLogger("uvicorn.error")

app = FastAPI(title="Value Investing Dash market data service", lifespan=lifespan)

# The scored universe is ~350KB of highly repetitive JSON and compresses about
# 5.7x. It is read on every screener revalidation, so this is the single
# cheapest reduction available in the egress bill.
app.add_middleware(GZipMiddleware, minimum_size=1000)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


def require_backfill_token(x_backfill_token: str = Header(default="")) -> None:
    """Gate the ingest routes on a shared secret.

    CORS does not protect these: it is a browser convention, and `curl` ignores
    it. Without this, anyone holding the service URL can start a ten-minute
    yfinance crawl, pin the CPU and spend the Supabase egress quota.

    `compare_digest` rather than `==` so the comparison does not leak the
    token's prefix through its own runtime.
    """
    if not config.BACKFILL_TOKEN:
        raise HTTPException(
            status_code=503,
            detail="BACKFILL_TOKEN is not configured; backfills are closed.",
        )
    if not secrets.compare_digest(x_backfill_token, config.BACKFILL_TOKEN):
        raise HTTPException(
            status_code=401, detail="Invalid or missing backfill token."
        )


def require_margin_origin(x_margin_origin: str = Header(default="")) -> None:
    """Require that a solve arrived through the dashboard's own proxy.

    The browser never sees the service URL — it calls the Next route handler,
    which calls this service server-side — so making that structural costs a
    header and removes the whole class of "someone found the Cloud Run URL and
    looped it".

    Off when the secret is unset, which is what keeps `pnpm dev` against a
    local service and the sweep script working with no extra configuration.
    """
    if not config.MARGIN_ORIGIN_SECRET:
        return
    if not secrets.compare_digest(x_margin_origin, config.MARGIN_ORIGIN_SECRET):
        raise HTTPException(
            status_code=403,
            detail="This endpoint is only callable through the Value Investing Dash dashboard.",
        )


@app.exception_handler(Exception)
def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Give a crash the same JSON shape as a deliberate error.

    FastAPI answers an unhandled error with the bare text `Internal Server
    Error`. The dashboard parses every response as JSON, so that reply threw a
    second time in the browser and the page died with nothing to show.
    """
    # The message stays in the log: it can name hosts, SQL or keys, and this
    # body reaches the browser through the Next proxy.
    log.error("unhandled error on %s", request.url.path, exc_info=exc)
    return JSONResponse(status_code=500, content={"detail": "Internal error"})


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/backfill/all", dependencies=[Depends(require_backfill_token)])
def post_backfill_all(full: bool = False, skip_fundamentals: bool = False):
    """Every stage in dependency order, then the warehouse refresh.

    `skip_fundamentals=true` is the daily shape: statements change quarterly,
    prices change every session. `full=true` re-pulls every price from 2015.
    """
    return pipeline.everything(full=full, skip_fundamentals=skip_fundamentals)


@app.post("/backfill/prices", dependencies=[Depends(require_backfill_token)])
def post_backfill_prices(full: bool = False):
    """Daily bars, dividends and splits for the constituents, ^GSPC, ^TNX and ^IRX."""
    return pipeline.prices(full=full)


@app.post("/backfill/factor-returns", dependencies=[Depends(require_backfill_token)])
def post_backfill_factor_returns():
    """Fama-French daily factors from the Ken French library."""
    return pipeline.factor_returns()


@app.post("/backfill/fundamentals", dependencies=[Depends(require_backfill_token)])
def post_backfill_fundamentals():
    """Statements, share counts, earnings dates and profiles — the heavy one."""
    return pipeline.fundamentals()


@app.post("/backfill/iv-surface", dependencies=[Depends(require_backfill_token)])
def post_backfill_iv_surface():
    """Collect today's option-skew summary for the universe (research data; see iv_surface.py)."""
    return pipeline.collect_iv_surface()


@app.post("/backfill/refresh", dependencies=[Depends(require_backfill_token)])
def post_backfill_refresh():
    """Rebuild the warehouse from what is loaded. Run after any stage above."""
    return pipeline.refresh()


class JournalLeg(BaseModel):
    type: Literal["C", "P"]
    strike: float = Field(gt=0)
    qty: Literal[1, -1]
    entry_price: float = Field(gt=0)
    entry_iv: float | None = Field(default=None, gt=0)


# structure -> (side, [(type, qty)] of its legs, where the long leg's strike sits against the short's); mirrors lib/drift-journal.ts.
JOURNAL_STRUCTURES = {
    "call": ("bull", [("C", 1)], None),
    "bull call spread": ("bull", [("C", 1), ("C", -1)], "lower"),
    "bull put spread": ("bull", [("P", -1), ("P", 1)], "lower"),
    "put": ("bear", [("P", 1)], None),
    "bear put spread": ("bear", [("P", 1), ("P", -1)], "higher"),
    "bear call spread": ("bear", [("C", -1), ("C", 1)], "higher"),
}


class JournalTrade(BaseModel):
    ticker: str = Field(pattern=r"^[A-Z0-9.\-]{1,10}$")
    report_date: date
    side: Literal["bull", "bear"]
    structure: Literal["call", "bull call spread", "bull put spread", "put", "bear put spread", "bear call spread"]
    expiry: date
    legs: list[JournalLeg] = Field(min_length=1, max_length=2)
    contracts: int = Field(default=1, ge=1)
    opened_on: date
    entry_spot: float = Field(gt=0)
    planned_exit: date
    notes: str | None = Field(default=None, max_length=1000)
    anomaly: Literal["earnings-drift"] = "earnings-drift"

    @model_validator(mode="after")
    def _consistent(self):
        side, shape, long_strike = JOURNAL_STRUCTURES[self.structure]
        if self.side != side:
            raise ValueError(f"a {self.structure} is a {side} trade")
        if sorted((l.type, l.qty) for l in self.legs) != sorted(shape):
            raise ValueError(f"legs do not make a {self.structure}")
        if long_strike:
            long = next(l for l in self.legs if l.qty > 0)
            short = next(l for l in self.legs if l.qty < 0)
            if not (long.strike < short.strike if long_strike == "lower" else long.strike > short.strike):
                raise ValueError(f"a {self.structure} buys the {long_strike} strike")
        if not self.opened_on <= self.planned_exit <= self.expiry:
            raise ValueError("planned_exit must fall between opened_on and expiry")
        return self


@app.post("/drift/journal", dependencies=[Depends(require_backfill_token)])
def post_drift_journal(trade: JournalTrade):
    """Log a trade you actually made, with its fill prices, so it is marked to market with the paper ones."""
    with dw.connect() as conn:
        return {"ok": True, "id": drift.journal_add(conn, trade.model_dump())}


@app.get("/drift/journal", dependencies=[Depends(require_backfill_token)])
def get_drift_journal(source: Literal["paper", "manual"] = "manual"):
    """Journal rows of one source. Manual rows are real fills and are served only behind the token."""
    with dw.connect() as conn:
        return drift.journal_rows(conn, source)


@app.get("/drift/journal/{journal_id}/marks", dependencies=[Depends(require_backfill_token)])
def get_drift_journal_marks(journal_id: int):
    with dw.connect() as conn:
        return drift.journal_marks_of(conn, journal_id)


@app.post("/efficient-frontier", dependencies=[Depends(require_margin_origin)])
def post_efficient_frontier(
    short_allowed: bool = False,
    n_portfolios: int = frontier.ENVELOPE_POINTS,
    tickers: str | None = None,
    min_weight: float | None = None,
    max_weight: float | None = None,
    gamma: float = frontier.DEFAULT_L2_GAMMA,
):
    """Solve the frontier over a screened subset, or the full index.

    `tickers` is comma-separated; omit it for everything. `min_weight` and
    `max_weight` are fractions, not percents (0.03 is 3%); omit either to let
    the service scale it to the universe. A negative `min_weight` permits
    shorting on its own, so `short_allowed` is only the shorthand. `gamma` is
    the L2 penalty that spreads weight across more holdings.
    """
    return frontier.build(
        short_allowed,
        n_portfolios,
        tickers.split(",") if tickers else None,
        min_weight,
        max_weight,
        gamma,
    )
