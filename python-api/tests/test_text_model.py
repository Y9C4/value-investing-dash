"""Text model: purge and training folds, labels and band, SESTM, determinism and the numpy scorer, on synthetic data."""

import itertools

import numpy as np
import pandas as pd
import pytest

import event_drift as ed
import text_model as tm

GOOD, BAD = ["beat", "record", "raised"], ["miss", "decline", "lowered"]
NOISE = ["w" + "".join(c) for c in itertools.product("abcdefg", repeat=3)]  # letters only (the token pattern); wide, so SESTM's kappa cut keeps the frequent sign words


def corpus(n=1500, start="2016-01-04", seed=0) -> pd.DataFrame:
    """Leads whose sign word decides y; one filing per business day, ar01 scaled by a constant sigma."""
    rng = np.random.default_rng(seed)
    up = rng.random(n) < 0.5
    leads = [" ".join(rng.choice(NOISE, 12).tolist() + rng.choice(GOOD if u else BAD, 2).tolist()) for u in up]
    ar01 = np.where(up, 1, -1) * rng.uniform(0.002, 0.03, n)
    day0 = pd.bdate_range(start, periods=n)
    return pd.DataFrame({"ticker": "A", "lead": leads, "items": [["8.01"]] * n, "n8k90": rng.integers(0, 5, n), "ar01": ar01,
                         "sigma": 0.01, "y": (ar01 > 0).astype(int), "day0": day0, "earn": False, "tone": rng.normal(size=n),
                         "drift_5": rng.normal(size=n), "drift_20": rng.normal(size=n)}).assign(quarter=lambda d: d.day0.dt.to_period("Q"))


def test_train_fold_has_no_scored_year_row_and_purge_boundary():
    ev = corpus().assign(earn=lambda d: d.index % 7 == 1)  # 2019-12-24 is row 1033: a non-earnings row
    train, test, cutoff = tm.split(ev, 2020)
    assert cutoff == pd.Timestamp("2019-12-25")  # Jan 1 2020 minus 5 sessions
    assert not (ev.day0[train].dt.year >= 2020).any() and (ev.day0[test].dt.year == 2020).all()
    assert ev.day0[train].max() == pd.Timestamp("2019-12-24") and not (train & ev.earn).any() and (ev.day0[~train & ~ev.earn] >= cutoff).all()
    assert not (train & test).any()


def test_sigma_window_ends_at_minus_2_and_label_is_ar0_plus_ar1():
    rng = np.random.default_rng(1)
    r = rng.normal(0, 0.01, 200)
    r[99:101] = 0.5  # days -1 and 0 of the event on row 100 (0-based 100 is day 0)
    px = ed.abnormal_returns(pd.concat([
        pd.DataFrame({"ticker": ed.BENCH, "date": pd.bdate_range("2018-01-01", periods=201), "close": 100.0, "adj_close": 100.0}),
        pd.DataFrame({"ticker": "A", "date": pd.bdate_range("2018-01-01", periods=201), "close": 100 * np.cumprod(np.r_[1, 1 + r]),
                      "adj_close": 100 * np.cumprod(np.r_[1, 1 + r])})]))
    day0 = px[px.ticker == "A"].date.iloc[101]
    ev = tm.labelled(px, pd.DataFrame({"ticker": ["A"], "date": [day0]}), {})
    ar = px.ar.to_numpy()  # row i of A's session i; day 0 is session 101
    assert ev.sigma.iloc[0] == pytest.approx(np.std(ar[101 - 61:101 - 1], ddof=1))  # days -61..-2, excludes the spike
    assert ev.ar01.iloc[0] == pytest.approx(ar[101] + ar[102]) and ev.y.iloc[0] == 1


def test_band_drops_training_rows_only_and_every_scored_row_is_kept():
    ev = corpus()
    seen = {}
    real = tm.fit_lr

    def spy(vec, items, df, C, keep=None):
        seen["kept"] = None if keep is None else int(keep.sum())
        seen["of"] = len(df)
        return real(vec, items, df, C, keep)

    tm.fit_lr = spy
    try:
        out, _ = tm.fold(ev, 2019, [], log=lambda *_: None)
    finally:
        tm.fit_lr = real
    assert len(out) == int((ev.day0.dt.year == 2019).sum())  # test rows are never banded
    assert seen["of"] > 0 and seen["kept"] is not None and seen["kept"] <= seen["of"]
    train, _, _ = tm.split(ev, 2019)
    banded = (ev[train].ar01.abs() >= 0.5 * ev[train].sigma).sum()
    assert banded < train.sum()  # the band does drop something here


def test_walk_forward_is_deterministic_and_learns_the_sign_words():
    ev = corpus(1800)
    a, last = tm.walk_forward(ev, range(2019, 2021), [], log=lambda *_: None)
    b, _ = tm.walk_forward(ev, range(2019, 2021), [], log=lambda *_: None)
    pd.testing.assert_frame_equal(a, b)
    assert tm.auc(a.y, a.p_lr) > 0.95 and tm.auc(a.y, a.p_sestm) > 0.95
    assert set(a.fold) == {2019, 2020} and last[1] == 2020


def test_skips_a_year_with_too_little_training_data():
    msgs = []
    assert tm.walk_forward(corpus(400), [2017], [], log=msgs.append)[0] is None and "skip 2017" in msgs[0]


def test_sestm_beat_is_up_and_miss_is_down():
    docs = pd.DataFrame({"lead": ["beat results today", "miss results today", "beat record results", "miss decline results"] * 50
                         + [f"results {w}" for w in NOISE[:16]] * 6})
    y = np.r_[np.tile([0.02, -0.02, 0.03, -0.03], 50), np.repeat([0.001, -0.001], 48)]  # noise words are exactly half up
    cv = tm.counts([]).fit(docs.lead)
    fit = tm.sestm_fit(cv.transform(docs.lead), y, 2, 0.5)
    words = set(cv.get_feature_names_out()[fit[0]])
    assert {"beat", "miss"} <= words
    p = tm.sestm_phat(cv.transform(["beat", "miss", "wordzzz"]), fit, [1])[1]
    assert p[0] > 0.6 > 0.4 > p[1] and p[2] == 0.5  # no screened word: neutral


def test_numpy_scorer_matches_sklearn_to_1e_9():
    ev = corpus(600).assign(items=lambda d: [["8.01", "5.02"] if i % 3 else ["7.01"] for i in range(len(d))])
    stop = ["worda", "wordb"]
    vec = tm.tfidf(stop).fit(ev.lead)
    items = ["5.02", "7.01", "8.01"]
    model = tm.fit_lr(vec, items, ev, 1.0)
    test = ev.iloc[:80].assign(lead=lambda d: d.lead + " beat worda unseen terms")
    w = tm.weights_frame(model, stop, "test")
    got = tm.score_numpy(test.lead.tolist(), w, tm.meta(test, items))
    np.testing.assert_allclose(got, tm.proba(model, test), atol=1e-9, rtol=0)
    assert w.model_version.iloc[0] == "test" and tm.score_numpy([""], w)[0] == pytest.approx(1 / (1 + np.exp(-w.intercept.iloc[0])))


def test_rank_ic_is_positive_for_a_score_that_orders_drift():
    ev = corpus(800)
    ev["drift_20"] = ev.tone * 0.01 + np.random.default_rng(3).normal(0, 0.005, len(ev))
    ic, t, n = tm.rank_ic(ev, "tone", "drift_20")
    assert ic > 0.5 and t > 5 and n == 800
    assert tm.rank_ic(ev.assign(tone=-ev.tone), "tone", "drift_20")[0] < -0.5
