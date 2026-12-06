"""LM tone scoring, negation, day 0 and delta-tone, on a tiny fake dictionary."""

import numpy as np
import pandas as pd
import pytest

import tone

LM = (frozenset({"good", "great"}), frozenset({"bad", "loss"}), frozenset({"may"}))


def test_load_lm_reads_columns(tmp_path):
    f = tmp_path / "lm.csv"
    f.write_text("Word,Negative,Positive,Uncertainty\nGOOD,0,2009,0\nBAD,2009,0,0\nMAYBE,0,0,2012\nDULL,0,0,0\n")
    assert tone.load_lm(f) == (frozenset({"good"}), frozenset({"bad"}), frozenset({"maybe"}))


def test_counting():
    s = tone.score("Good results, great margins, bad loss, loss. It may rise.", LM)
    assert (s["pos"], s["neg"], s["unc"], s["n_words"]) == (2, 3, 1, 10)


def test_formulas():
    s = tone.score("good great bad x x x x x x x", LM)
    assert s["tone"] == pytest.approx((2 - 1) / (2 + 1 + 1))
    assert s["neg_share"] == pytest.approx(1 / 10)


@pytest.mark.parametrize("text,pos", [
    ("not good", 0),
    ("not a very good", 0),            # negator 3 tokens back
    ("not a very big good", 1),        # 4 tokens back: outside the window
    ("good not", 1),                   # preceding only
    ("never great", 0),
    ("the results didn't look good", 0),
    ("nor good", 1),                   # nor is not in LM's list
])
def test_negation_of_positive(text, pos):
    assert tone.score(text, LM)["pos"] == pos


def test_negated_positive_is_not_added_to_neg_and_negatives_unaffected():
    s = tone.score("not good, not bad", LM)
    assert (s["pos"], s["neg"]) == (0, 1)


def test_didnt_yields_negator_token():
    assert "not" in tone.tokens("It didn’t work") and "not" in tone.tokens("It didn't work")


def test_empty_text():
    s = tone.score("", LM)
    assert s["n_words"] == 0 and s["tone"] == 0 and np.isnan(s["neg_share"])


@pytest.mark.parametrize("ts,want", [
    ("2026-03-05 15:59", "2026-03-05"),
    ("2026-03-05 16:00", "2026-03-06"),
    ("2026-03-05 22:00", "2026-03-06"),
    ("2026-03-07 10:00", "2026-03-07"),  # Saturday stays; attach_paths rolls it to Monday
    ("2026-11-27 12:59", "2026-11-27"),  # day after Thanksgiving closes at 13:00
    ("2026-11-27 14:30", "2026-11-28"),
    ("2026-12-24 13:00", "2026-12-25"),
    ("2026-07-03 15:00", "2026-07-03"),  # Friday, Jul 4 is Saturday: not an early close
    ("2028-07-03 14:00", "2028-07-04"),  # Monday before Jul 4
])
def test_day0(ts, want):
    got = tone.day0_date(pd.Timestamp(ts))
    assert got == pd.Timestamp(want) and got.tzinfo is None


def test_day0_converts_tz_aware_to_et():
    assert tone.day0_date(pd.Timestamp("2026-07-06T19:30:00Z")) == pd.Timestamp("2026-07-06")  # 15:30 ET
    assert tone.day0_date(pd.Timestamp("2026-07-06T20:00:00Z")) == pd.Timestamp("2026-07-07")  # 16:00 ET


def test_negation_stops_at_sentence_boundary():
    assert tone.score("Results were not. Strong demand followed. Great, good.", (frozenset({"strong", "great", "good"}),) + LM[1:])["pos"] == 3
    assert tone.score("Results were not. Good demand followed.", LM)["pos"] == 1


def test_possessive_is_not_a_word():
    assert tone.tokens("the company's results, it’s fine") == ["the", "company", "results", "it", "fine"]


def test_delta_tone_works_with_a_duplicated_index():
    days = pd.to_datetime(["2025-01-01", "2025-04-01", "2025-07-01", "2025-10-01", "2026-01-01"])
    df = pd.concat([pd.DataFrame({"ticker": k, "day0": days, "tone": [0.0, 0.0, 0.0, 0.0, v]}) for k, v in (("A", 1.0), ("B", 2.0))])
    assert tone.delta_tone(df).tolist()[4::5] == [1.0, 2.0] and tone.delta_tone(df).isna().sum() == 8


def test_delta_tone_uses_only_strictly_earlier_releases():
    days = pd.to_datetime(["2025-01-01", "2025-04-01", "2025-07-01", "2025-10-01", "2026-01-01", "2026-04-01"])
    df = pd.DataFrame({"ticker": "A", "day0": days, "tone": [0.0, 0.2, 0.4, 0.6, 1.0, 5.0]})
    df = pd.concat([df, pd.DataFrame({"ticker": "B", "day0": days[:2], "tone": [9.0, 9.0]})])
    shuffled = df.sample(frac=1, random_state=0).reset_index(drop=True)
    res = shuffled.assign(d=tone.delta_tone(shuffled))
    a = res[res.ticker == "A"].set_index("day0")["d"]
    assert a.iloc[:4].isna().all()
    assert a.loc["2026-01-01"] == pytest.approx(1.0 - np.mean([0.0, 0.2, 0.4, 0.6]))
    assert a.loc["2026-04-01"] == pytest.approx(5.0 - np.mean([0.2, 0.4, 0.6, 1.0]))  # later release never leaks backward
    assert res[res.ticker == "B"]["d"].isna().all()


def test_delta_tone_same_day_release_is_not_earlier():
    days = pd.to_datetime(["2025-01-01", "2025-04-01", "2025-07-01", "2025-10-01", "2026-01-01", "2026-01-01"])
    df = pd.DataFrame({"ticker": "A", "day0": days, "tone": [0.0, 0.0, 0.0, 0.0, 1.0, 3.0]})
    assert df.assign(d=tone.delta_tone(df))["d"].tolist()[4:] == [1.0, 3.0]
