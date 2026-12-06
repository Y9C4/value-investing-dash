"""XBRL extraction and quarterly revenue on hand-made facts: tag priority, 3-month rows, Q4 = FY - Q1..Q3, first-filed. No network."""

import pandas as pd
import pytest

import xbrl

REV = xbrl.REVENUE


def row(tag, start, end, val, filed, form="10-Q"):
    return {"ticker": "T", "cik": 1, "tag": tag, "fy": 2020, "fp": "Q1", "form": form, "start": start, "end": end,
            "val": val, "filed": filed, "accn": "x"}


def long(*rows):
    df = pd.DataFrame(rows)
    for c in ("start", "end", "filed"):
        df[c] = pd.to_datetime(df[c])
    return df


def year(tag="Revenues", fy=1000.0, filed="2021-02-20", start="2020-01-01"):
    return row(tag, start, "2020-12-31", fy, filed, "10-K")


def test_extract_keeps_fixed_usd_tags_and_instants():
    js = {"facts": {"us-gaap": {
        "Revenues": {"units": {"USD": [{"start": "2020-01-01", "end": "2020-03-31", "val": 5, "accn": "a", "fy": 2020,
                                        "fp": "Q1", "form": "10-Q", "filed": "2020-05-01"}]}},
        "Assets": {"units": {"USD": [{"end": "2020-03-31", "val": 9, "accn": "a", "fy": 2020, "fp": "Q1", "form": "10-Q",
                                      "filed": "2020-05-01"}]}},
        "Other": {"units": {"USD": [{"end": "2020-03-31", "val": 1}]}},
        "NetIncomeLoss": {"units": {"EUR": [{"end": "2020-03-31", "val": 1}]}}}}}
    df = xbrl.extract(js, 7)
    assert list(df.tag) == ["Revenues", "Assets"] and list(df.cik) == [7, 7]
    assert df.start.isna().tolist() == [False, True] and df.val.tolist() == [5.0, 9.0]
    assert xbrl.extract({}, 7).empty


def test_only_three_month_rows_are_quarters_and_six_month_rows_are_ignored():
    q = xbrl.quarterly_revenue(long(row("Revenues", "2020-01-01", "2020-03-31", 10, "2020-05-01"),
                                    row("Revenues", "2020-04-01", "2020-06-30", 12, "2020-08-01"),
                                    row("Revenues", "2020-01-01", "2020-06-30", 22, "2020-08-01")))
    assert list(q.rev) == [10, 12] and list(q.end) == [pd.Timestamp("2020-03-31"), pd.Timestamp("2020-06-30")]


def test_tag_priority_breaks_a_tie_on_the_same_filing():
    q = xbrl.quarterly_revenue(long(row("Revenues", "2020-01-01", "2020-03-31", 11, "2020-05-01"),
                                    row(REV[0], "2020-01-01", "2020-03-31", 10, "2020-05-01"),
                                    row(REV[3], "2020-01-01", "2020-03-31", 12, "2020-05-01")))
    assert list(q.rev) == [10] and list(q.tag) == [REV[0]]


def test_first_filed_wins_so_a_later_restatement_or_retagging_is_ignored():
    q = xbrl.quarterly_revenue(long(row("SalesRevenueNet", "2020-01-01", "2020-03-31", 10, "2020-05-01"),
                                    row(REV[0], "2020-01-01", "2020-03-31", 99, "2021-05-01"),  # comparative in next year's 10-Q
                                    row("SalesRevenueNet", "2020-01-01", "2020-03-31", 77, "2021-02-01", "10-K")))
    assert list(q.rev) == [10] and list(q.filed) == [pd.Timestamp("2020-05-01")]


def test_q4_is_the_year_minus_three_quarters_and_filed_with_the_10k():
    q = xbrl.quarterly_revenue(long(
        row("Revenues", "2020-01-01", "2020-03-31", 100, "2020-05-01"), row("Revenues", "2020-04-01", "2020-06-30", 200, "2020-08-01"),
        row("Revenues", "2020-07-01", "2020-09-30", 300, "2020-11-01"), year(fy=1000)))
    q4 = q.iloc[-1]
    assert q4.rev == 400 and q4.derived and q4.end == pd.Timestamp("2020-12-31") and q4.start == pd.Timestamp("2020-10-01")
    assert q4.filed == pd.Timestamp("2021-02-20") and len(q) == 4


def test_no_q4_when_a_quarter_is_missing_or_one_is_tagged_directly():
    two = long(row("Revenues", "2020-01-01", "2020-03-31", 100, "2020-05-01"), row("Revenues", "2020-04-01", "2020-06-30", 200, "2020-08-01"), year())
    assert not xbrl.quarterly_revenue(two).derived.any()
    direct = long(row("Revenues", "2020-01-01", "2020-03-31", 100, "2020-05-01"), row("Revenues", "2020-04-01", "2020-06-30", 200, "2020-08-01"),
                  row("Revenues", "2020-07-01", "2020-09-30", 300, "2020-11-01"), row("Revenues", "2020-10-01", "2020-12-31", 390, "2021-02-20", "10-K"), year())
    q = xbrl.quarterly_revenue(direct)
    assert list(q.rev) == [100, 200, 300, 390] and not q.derived.any()


def test_52_53_week_quarters_and_year_still_chain():
    q = xbrl.quarterly_revenue(long(
        row("Revenues", "2019-09-29", "2019-12-28", 100, "2020-01-30"), row("Revenues", "2019-12-29", "2020-03-28", 90, "2020-05-01"),
        row("Revenues", "2020-03-29", "2020-06-27", 80, "2020-07-31"), row("Revenues", "2019-09-29", "2020-09-26", 400, "2020-10-30", "10-K")))
    assert q.iloc[-1].rev == 130 and q.iloc[-1].start == pd.Timestamp("2020-06-28")


def test_non_10_forms_and_instants_are_dropped():
    q = xbrl.quarterly_revenue(long(row("Revenues", "2020-01-01", "2020-03-31", 10, "2020-05-01", "8-K"),
                                    row("Assets", None, "2020-03-31", 5, "2020-05-01")))
    assert q.empty


def test_q4_is_not_derived_when_the_year_and_the_quarters_use_different_tags():
    q = xbrl.quarterly_revenue(long(
        row("Revenues", "2020-01-01", "2020-03-31", 100, "2020-05-01"), row("Revenues", "2020-04-01", "2020-06-30", 200, "2020-08-01"),
        row("Revenues", "2020-07-01", "2020-09-30", 300, "2020-11-01"), year(tag=REV[0], fy=1000)))
    assert not q.derived.any() and len(q) == 3


def test_quarter_ends_a_few_days_apart_are_one_period_and_the_first_filed_wins():
    q = xbrl.quarterly_revenue(long(row("Revenues", "2020-01-01", "2020-03-31", 10, "2020-05-01"),
                                    row("Revenues", "2020-01-03", "2020-03-29", 99, "2020-04-20"),  # filed first, ends 2 days earlier
                                    row("Revenues", "2020-04-01", "2020-06-30", 12, "2020-08-01")))
    assert list(q.rev) == [99, 12]


def test_empty_inputs_give_empty_frames_with_columns(tmp_path):
    (tmp_path / "ciks.json").write_text("{}")
    df = xbrl.combine(tmp_path)
    assert df.empty and list(df.columns) == ["ticker", *xbrl.COLUMNS]
    q = xbrl.quarterly_revenue(df)
    assert q.empty and list(q.columns) == ["ticker", "start", "end", "rev", "filed", "tag", "derived"]


def test_show_without_tickers_is_a_usage_error(monkeypatch):
    monkeypatch.setattr("sys.argv", ["xbrl.py", "show"])
    with pytest.raises(SystemExit) as e:
        xbrl.main()
    assert e.value.code == 2
