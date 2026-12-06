"""Loughran-McDonald (2011) tone of press-release text, and day 0 / delta-tone helpers."""

import hashlib
import os
import re
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd

LM_DIR = Path(os.environ.get("LM_DIR") or Path(__file__).parent / "data" / "lm")
LM_FILE = "LM-MasterDictionary.csv"
LM_URL = "https://docs.google.com/spreadsheets/d/1P3KtWuDyQT2Eu_VwTU3D2sEeQxR9dWCS/export?format=csv"
LM_SHA256 = "147cb24a1687ccde60363a0fa29c62be4097debcc698c01a83e51bb8a176dbb3"  # 1993-2025 edition

# LM 2011 p.44 list, plus "n't" contractions (ours)
NEGATORS = frozenset({"no", "not", "none", "neither", "never", "nobody"})
WINDOW = 3


def load_lm(path=None):
    """Return (positive, negative, uncertainty) frozensets of lower-case words."""
    if path is None:
        path = LM_DIR / LM_FILE
        downloaded = not path.exists()
        data = urllib.request.urlopen(LM_URL, timeout=60).read() if downloaded else path.read_bytes()
        if hashlib.sha256(data).hexdigest() != LM_SHA256:  # also catches an HTML error page
            raise ValueError(f"LM dictionary ({path}) does not match the pinned sha256")
        if downloaded:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    df = pd.read_csv(path, usecols=["Word", "Positive", "Negative", "Uncertainty"], encoding="utf-8-sig")
    words = df["Word"].str.lower()
    return tuple(frozenset(words[df[c] > 0]) for c in ("Positive", "Negative", "Uncertainty"))


def tokens(text):
    # "didn't" -> "did not" (a negator token); possessive/contraction 's is dropped, not a word
    text = re.sub(r"n[’']t\b", " not", text.lower())
    return re.findall(r"[a-z]+", re.sub(r"[’']s\b", "", text))


def score(text, lm):
    positive, negative, uncertainty = lm
    pos = neg = unc = n = 0
    for sentence in re.split(r"[.!?;]", text):  # negation does not cross sentence boundaries
        toks = tokens(sentence)
        n += len(toks)
        pos += sum(t in positive and not NEGATORS.intersection(toks[max(0, i - WINDOW):i])
                   for i, t in enumerate(toks))
        neg += sum(t in negative for t in toks)
        unc += sum(t in uncertainty for t in toks)
    return dict(n_words=n, pos=pos, neg=neg, unc=unc,
                tone=(pos - neg) / (pos + neg + 1), neg_share=neg / n if n else np.nan)


def _early_close(d):
    # shortcut: rule-based NYSE calendar (1pm closes only), upgrade if a calendar library is added
    return (
        (d.month == 11 and d.weekday() == 4 and 23 <= d.day <= 29)  # day after Thanksgiving
        or (d.month == 12 and d.day == 24 and d.weekday() < 5)
        or (d.month == 7 and d.day == 3 and d.weekday() < 4)  # Jul 3 Fri is a holiday when Jul 4 is Sat
    )


def day0_date(accepted_et: pd.Timestamp) -> pd.Timestamp:
    """Naive midnight of day 0; weekends/holidays roll forward later, in attach_paths."""
    ts = accepted_et
    if ts.tzinfo is not None:
        ts = ts.tz_convert("America/New_York").tz_localize(None)  # a naive input is ET wall time
    d = ts.normalize()
    return d + pd.Timedelta(days=1) if ts.hour >= (13 if _early_close(d) else 16) else d


def delta_tone(df):
    """Tone minus the mean of the same ticker's previous 4 releases (strictly earlier day0)."""
    out = np.full(len(df), np.nan)
    d0, tone = df["day0"].to_numpy(), df["tone"].to_numpy()
    for pos in df.groupby("ticker", sort=False).indices.values():  # positions, so any index works
        pos = pos[np.argsort(d0[pos], kind="stable")]
        for k, i in enumerate(pos):
            prior = tone[pos[: np.searchsorted(d0[pos], d0[i], side="left")]][-4:]  # ties are not "earlier"
            if len(prior) == 4:
                out[i] = tone[i] - prior.mean()
    return pd.Series(out, index=df.index)
