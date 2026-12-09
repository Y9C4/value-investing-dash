"""The second pass over tickers Yahoo throttled: bounded, slower, counted. A fake fetch stands in for Yahoo."""

import ingest

THROTTLED = "RuntimeError: no annual statements returned"


def result(ticker, error=None, warnings=()):
    return {"ticker": ticker, "items": [], "shares": [], "earnings": [], "profile": None, "vendor": {},
            "error": error, "warnings": list(warnings)}


def throttle_once(calls):
    """Throttles each ticker's first call, serves its second."""
    def fetch(ticker):
        calls.append(ticker)
        return result(ticker) if calls.count(ticker) > 1 else result(ticker, THROTTLED)
    return fetch


def test_throttled_tickers_are_fetched_again_after_a_pause_and_counted():
    calls, pauses = [], []
    fetch = throttle_once(calls)
    first = [result("OK"), fetch("A"), fetch("B")]
    out, throttled, recovered = ingest._retry_throttled(first, fetch, sleep=pauses.append)
    assert (throttled, recovered) == (2, 2) and sorted(calls) == ["A", "A", "B", "B"] and pauses == [ingest.RETRY_PAUSE_SECONDS]
    assert [r["error"] for r in out] == [None, None, None] and out[0] is first[0]


def test_a_ticker_still_throttled_keeps_the_better_result_and_is_not_counted():
    first = [result("A", THROTTLED), result("B", warnings=["profile: Too Many Requests"])]
    second = {"A": result("A", "YFRateLimitError: Too Many Requests"), "B": result("B", warnings=["shares: Too Many Requests"])}
    out, throttled, recovered = ingest._retry_throttled(first, lambda t: second[t], sleep=lambda s: None)
    assert (throttled, recovered) == (2, 0)
    assert out[0] is first[0] and out[1] is second["B"]  # an error never replaces a result with none


def test_the_second_pass_stops_at_its_time_cap():
    now = [0.0]

    def fetch(ticker):
        now[0] += ingest.RETRY_MAX_SECONDS  # the first retry uses up the whole budget
        return result(ticker)

    first = [result(t, THROTTLED) for t in "ABCDEF"]
    out, throttled, recovered = ingest._retry_throttled(first, fetch, sleep=lambda s: None, clock=lambda: now[0])
    assert throttled == 6 and 0 < recovered < 6
    assert sum(1 for r in out if r["error"]) == 6 - recovered


def test_nothing_throttled_means_no_pause():
    out, throttled, recovered = ingest._retry_throttled([result("A")], None, sleep=lambda s: 1 / 0)
    assert (throttled, recovered) == (0, 0)


def test_a_rate_limit_warning_counts_as_throttled_but_an_ordinary_one_does_not():
    assert ingest._throttled(result("A", warnings=["shares: Too Many Requests. Rate limited."]))
    assert not ingest._throttled(result("A", warnings=["earnings dates: no data"]))
