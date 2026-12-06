"""Figures for the event drift / news sentiment report. Every number is copied from the cited papers (see captions in the report)."""
import sys
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

OUT = sys.argv[1]
BLUE, ORANGE, AQUA, GRAY = "#257de0", "#f47230", "#00b894", "#b8b8b8"
INK, INK2 = "#191919", "#666666"
plt.rcParams.update({
    "font.family": "sans-serif", "font.size": 10, "text.color": INK, "axes.labelcolor": INK2,
    "xtick.color": INK2, "ytick.color": INK2, "axes.edgecolor": "#d0d0d0",
    "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True,
    "grid.color": "#ececec", "grid.linewidth": 0.8, "axes.axisbelow": True,
    "figure.dpi": 160, "savefig.bbox": "tight", "savefig.facecolor": "white",
})


def label_bars(ax, bars, fmt, pad):
    for b in bars:
        v = b.get_height()
        ax.text(b.get_x() + b.get_width() / 2, v + (pad if v >= 0 else -pad), fmt.format(v),
                ha="center", va="bottom" if v >= 0 else "top", fontsize=9, color=INK)


# Fig 1: where the news move happens (Heston-Sinha daily quintile L-S; Ke-Kelly-Xiu SESTM EW L-S)
fig, axes = plt.subplots(1, 2, figsize=(9.5, 3.6))
for ax, days, vals, title, unit in [
    (axes[0], ["-1", "0", "+1", "+2"], [0.50, 1.99, 0.17, 0.04], "Heston & Sinha (2003-2010)\ndaily sentiment quintile long-short", "%"),
    (axes[1], ["-1", "0", "+1"], [50, 108, 32], "Ke, Kelly & Xiu (2004-2020)\nSESTM 50/50 long-short, equal weight", " bps"),
]:
    colors = [GRAY if d in ("-1", "0") else BLUE for d in days]
    bars = ax.bar(days, vals, color=colors, width=0.6)
    label_bars(ax, bars, "{:g}" + unit, max(vals) * 0.02)
    ax.set_title(title, fontsize=10, loc="left")
    ax.set_xlabel("Trading day relative to the story")
    ax.set_ylim(0, max(vals) * 1.18)
    ax.grid(axis="x", visible=False)
axes[0].set_ylabel("Long-short return that day")
fig.text(0.01, -0.06, "Grey: not tradable (before or on the day the story is scored).  Blue: tradable after the story.", color=INK2, fontsize=9)
fig.savefig(f"{OUT}/fig1-news-move-by-day.png")
plt.close(fig)

# Fig 2: method edge vs cost (Ke-Kelly-Xiu Table 5, day +1 bps/day)
methods = ["SESTM (return-supervised\nbag of words)", "RavenPack (commercial)", "Word power\n(Jegadeesh-Wu)", "Loughran-McDonald\ndictionary"]
ew, vw = [32, 19, 21, 15], [9, 5, 5, 5]
y = np.arange(len(methods))[::-1]
fig, ax = plt.subplots(figsize=(8.5, 3.8))
b1 = ax.barh(y + 0.18, ew, height=0.34, color=BLUE, label="Equal weight")
b2 = ax.barh(y - 0.18, vw, height=0.34, color=ORANGE, label="Value weight")
for bars in (b1, b2):
    for b in bars:
        ax.text(b.get_width() + 0.5, b.get_y() + b.get_height() / 2, f"{b.get_width():g}", va="center", fontsize=9)
ax.axvline(10, color=INK2, lw=1.2, ls="--")
ax.axvline(20, color=INK2, lw=1.2, ls=":")
ax.text(10.4, 4.0, "10 bp/day cost, large caps", fontsize=8.5, color=INK2, va="bottom")
ax.text(20.4, 3.62, "20 bp/day cost, small caps", fontsize=8.5, color=INK2, va="bottom")
ax.set_ylim(-0.55, 4.25)
ax.set_yticks(y, methods)
ax.set_xlabel("Day +1 long-short return, bps per day (gross)")
ax.set_xlim(0, 37)
ax.grid(axis="y", visible=False)
ax.legend(loc="lower right", frameon=False)
fig.savefig(f"{OUT}/fig2-method-edge-vs-cost.png")
plt.close(fig)

# Fig 3: non-earnings event drifts in the original papers, by post-2000 status
events = [
    ("Spinoff (VW)", 2.08, "untested"), ("Credit downgrade", 1.32, "front-loaded"),
    ("Dividend omission", 0.92, "untested"), ("Opportunistic insider buys (VW)", 0.82, "untested"),
    ("Dividend initiation", 0.625, "untested"), ("Analyst EPS revision", 0.46, "untested"),
    ("Exchange switch", 0.455, "untested"), ("Recommendation change", 0.225, "gone"),
    ("Buyback (Compustat proxy)", 0.17, "gone"),
]
col = {"untested": BLUE, "front-loaded": AQUA, "gone": GRAY}
name = {"untested": "No post-2015 test found", "front-loaded": "Mostly in days 0-3 (replication)", "gone": "Gone or ~0 after 2003"}
fig, ax = plt.subplots(figsize=(8.5, 4.2))
yy = np.arange(len(events))[::-1]
for yi, (n, v, s) in zip(yy, events):
    ax.barh(yi, v, height=0.6, color=col[s], label=name[s])
    ax.text(v + 0.03, yi, f"{v:g}%", va="center", fontsize=9)
ax.set_yticks(yy, [e[0] for e in events])
ax.set_xlabel("Long-short return in the original paper, % per month (Chen-Zimmermann / Cohen-Malloy-Pomorski)")
ax.set_xlim(0, 2.45)
ax.grid(axis="y", visible=False)
h, l = ax.get_legend_handles_labels()
seen = dict(zip(l, h))
ax.legend(seen.values(), seen.keys(), loc="lower right", frameon=False)
fig.savefig(f"{OUT}/fig3-event-drift-catalogue.png")
plt.close(fig)

# Fig 4: S&P 500 index effect by decade (Greenwood & Sammon 2025)
dec = ["1980s", "1990s", "2000s", "2010-2020"]
add = [3.4, 7.4, np.nan, 0.8]
dele = [-4.6, -16.6, -12.3, -0.6]
x = np.arange(4)
fig, ax = plt.subplots(figsize=(7.5, 3.6))
ba = ax.bar(x - 0.18, [0 if np.isnan(a) else a for a in add], width=0.34, color=BLUE, label="Addition")
bd = ax.bar(x + 0.18, dele, width=0.34, color=ORANGE, label="Deletion")
for b, a in zip(ba, add):
    ax.text(b.get_x() + b.get_width() / 2, (0 if np.isnan(a) else a) + 0.4, "n/a" if np.isnan(a) else f"{a:+g}%", ha="center", fontsize=9)
for b in bd:
    ax.text(b.get_x() + b.get_width() / 2, b.get_height() - 0.4, f"{b.get_height():+g}%", ha="center", va="top", fontsize=9)
ax.axhline(0, color=INK2, lw=0.8)
ax.set_xticks(x, dec)
ax.set_ylabel("Announcement effect")
ax.set_ylim(-19.5, 10)
ax.grid(axis="x", visible=False)
ax.legend(frameon=False, loc="lower left")
fig.savefig(f"{OUT}/fig4-index-effect-decay.png")
plt.close(fig)

# Fig 5: illustrative 100/105 call vertical, net delta 0.25, debit ~$2.15
mu = np.linspace(0, 0.04, 81)
gross = 0.25 * 100 * mu / 2.15 * 100
fig, ax = plt.subplots(figsize=(7.5, 3.6))
ax.axhspan(6, 10, color="#f3f3f3", lw=0)
ax.text(2.2, 8, "Round-trip cost, 6-10% of debit", fontsize=9, color=INK2, va="center")
ax.plot(mu * 100, gross, color=BLUE, lw=2)
for m in (1, 2, 3):
    g = 0.25 * 100 * m / 100 / 2.15 * 100
    ax.plot(m, g, "o", color=BLUE, ms=8, mec="white", mew=2)
    ax.text(m + 0.08, g - 2.2, f"{g:.0f}%", fontsize=9)
ax.axvspan(0, 0.5, color=AQUA, alpha=0.18, lw=0)
ax.text(0.04, 33, "Next-day news\ndrift, large to\nsmall caps\n(0.1-0.5%)", fontsize=8.5, color=INK, va="top")
ax.set_xlabel("Stock drift captured over the hold, %")
ax.set_ylabel("Expected gain, % of debit (gross)")
ax.set_xlim(0, 4)
ax.set_ylim(0, 50)
fig.savefig(f"{OUT}/fig5-vertical-breakeven.png")
plt.close(fig)

# Fig 6: next-day return per 1 SD of each signal (Cookson et al., "The Social Signal")
sig = ["Dow Jones news sentiment", "Seeking Alpha sentiment", "Twitter sentiment", "StockTwits attention"]
val = [8, 7.8, 2.2, -14]
fig, ax = plt.subplots(figsize=(7.5, 3.0))
yy = np.arange(4)[::-1]
bars = ax.barh(yy, val, height=0.55, color=[BLUE, AQUA, AQUA, ORANGE])
for yi, v in zip(yy, val):
    ax.text(v + (0.4 if v > 0 else -0.4), yi, f"{v:+g} bps", va="center", ha="left" if v > 0 else "right", fontsize=9)
ax.axvline(0, color=INK2, lw=0.8)
ax.set_yticks(yy, sig)
ax.set_xlim(-18, 12)
ax.set_xlabel("Next-day abnormal return per 1 SD of the signal, bps")
ax.grid(axis="y", visible=False)
fig.savefig(f"{OUT}/fig6-social-vs-news.png")
plt.close(fig)

# Fig 7: decay of a published news strategy (Lopez-Lira & Tang, GPT-4 headline strategy Sharpe)
per = ["2021 Q4", "2022", "2023", "2024 Jan-May"]
sh = [6.54, 3.68, 2.33, 1.22]
fig, ax = plt.subplots(figsize=(6.5, 3.0))
ax.plot(per, sh, color=BLUE, lw=2, marker="o", ms=8, mec="white", mew=2)
for p, s in zip(per, sh):
    ax.text(p, s + 0.35, f"{s:g}", ha="center", fontsize=9)
ax.set_ylabel("Annualised Sharpe (gross)")
ax.set_ylim(0, 7.5)
ax.grid(axis="x", visible=False)
fig.savefig(f"{OUT}/fig7-news-alpha-decay.png")
plt.close(fig)
print("ok")
