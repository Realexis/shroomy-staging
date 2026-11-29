"""How big are "Good" and "Very good" with the forest x weather score? (STAGING, read-only on the lab's data)

Uses the lab weather tournament's saved data (shroomy-rnd experiments/weather-tournament/results/data.npz):
4,000 random forest squares (2018 forest) + every find square, real daily weather 2022-2026 (same model as the map).
For each day: the staging score (same maths as pipeline/shroomy/score/where.py + when.py) and the live score
(the six-part sum x water gate, live's settings). Then: what share of forest is Fair / Good / Very good, per month,
and where finds sit. Prints tables; writes nothing outside data/compare.
Run: cd pipeline && uv run python ../scripts/staging-levels.py
"""
import json
import sys
from datetime import date
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
from shroomy import config  # noqa: E402
from shroomy.score import factors as F  # noqa: E402
from shroomy.score import when as WN  # noqa: E402
from shroomy.score import where as WH  # noqa: E402

LAB = ROOT.parent / "shroomy-rnd"
Z = dict(np.load(LAB / "experiments/weather-tournament/results/data.npz"))
S = config.load("scoring")
SC, Wc, Cw = S["score"], S["where"], S["when"]
days = [date.fromisoformat(str(d)) for d in Z["dates"]]
month = np.array([d.month for d in days])
have = Z["have"]
n, D = Z["P"].shape


def roll(a, k):
    c = np.concatenate([np.zeros((a.shape[0], 1)), np.cumsum(np.nan_to_num(a), axis=1)], axis=1)
    out = np.full(a.shape, np.nan)
    out[:, k - 1:] = c[:, k:] - c[:, :-k]
    return out


t7 = roll(Z["TM"], 7) / 7
frost7 = roll((Z["TN"] <= 0).astype(float), 7)

# ---- staging score
f_temp = F.temperature_factor(t7, frost7, SC["temperature"])                     # 4-10 band (staging config)
trees = {k: Z[f"tr_{k}"] for k in ("tree_cover", "pine", "oak", "other")}
forest = WH.forest_factors(trees, Wc)
where = WH.where_score(f_temp, {k: v[:, None] for k, v in forest.items()}, Wc)
season = np.zeros((n, D))
for m in range(1, 13):
    season[:, month == m] = F.season_factor(m, Z["band"], SC["season_altitude"])[:, None]
s3 = WN.soak3(Z["P"], 3, 1.0)
age = np.full((n, D), -1)
first = np.full(n, -1)
for t, d in enumerate(days):
    if d.month == 9 and d.day == 1:
        first[:] = -1
    new = (first < 0) & (s3[:, t] >= Cw["first_rain_mm"]); first[new] = t
    age[:, t] = np.where(first >= 0, t - first, -1)
new_score = WN.map_score(where, WN.when_score(season, WN.window(age, Cw)), Cw)

# ---- live score (live's settings: 3/8-18/24 band, six-part weights, water gate 20 mm)
LT = dict(SC["temperature"], zero_at_c=3, best_from_c=8, best_to_c=18, zero_again_c=24)
W = dict(rain_total=0.20, rain_pulse=0.15, temperature=0.25, soil_moisture=0.15, season_altitude=0.15, shade=0.10)
fl = {"rain_total": F.ramp(roll(Z["P"], 30), 20, 80), "rain_pulse": F.ramp(Z["PULSE"], 10, 25),
      "temperature": F.temperature_factor(t7, frost7, LT), "soil_moisture": F.ramp(Z["SP"], 20, 80),
      "season_altitude": season, "shade": np.broadcast_to(Z["shade"][:, None], (n, D))}
base = sum(W[k] * np.nan_to_num(fl[k]) for k in W) / sum(W.values()) * 100
best = np.zeros((n, D))
for a in range(31):
    w = 1.0 if a <= 20 else (30 - a) / 10
    sh = np.zeros_like(best); sh[:, a:] = s3[:, : D - a]; best = np.maximum(best, sh * w)
live_score = base * np.clip(best / 20.0, 0, 1)

ok = have & (np.arange(D) >= 60)
# the 4,000 random forest squares: their (row, col) are in rand_rc
idx = {(int(r), int(c)): i for i, (r, c) in enumerate(zip(Z["rows"], Z["cols"]))}
R = np.array([idx[(int(r), int(c))] for r, c in Z["rand_rc"]])
R = R[Z["forest"][R]]

LEVELS = [("Very good", 80, 101), ("Good", 65, 80), ("Fair", 45, 65), ("Poor", -1, 45)]


def shares(sc, cols, cuts=(45, 65, 80)):
    v = sc[np.ix_(R, cols)]
    v = v[np.isfinite(v)]
    return {"fair+": float((v >= cuts[0]).mean()), "good+": float((v >= cuts[1]).mean()), "very": float((v >= cuts[2]).mean())}


def pct(sc, cols, qs):
    v = sc[np.ix_(R, cols)]
    return [float(np.nanpercentile(v, q)) for q in qs]


out = {"squares": int(len(R)), "months": {}}
peak = ok & np.isin(month, [11, 12, 1])
season_cols = ok & np.isin(month, [10, 11, 12, 1, 2, 3, 4])
print(f"{len(R)} random forest squares, days with weather {int(ok.sum())}")
print("\nShare of forest per level (cut-offs today: Fair 45, Good 65, Very good 80)")
print(f"{'month':<6}{'live Good+':>12}{'live VG':>9}{'new Good+':>11}{'new VG':>8}{'new p90':>9}{'new p97':>9}")
for m in [9, 10, 11, 12, 1, 2, 3, 4]:
    cols = np.nonzero(ok & (month == m))[0]
    a, b = shares(live_score, cols), shares(new_score, cols)
    p90, p97 = pct(new_score, cols, [90, 97])
    out["months"][m] = {"live": a, "new": b, "new_p90": p90, "new_p97": p97}
    print(f"{date(2026, m, 1).strftime('%b'):<6}{a['good+']:>12.0%}{a['very']:>9.0%}{b['good+']:>11.0%}{b['very']:>8.0%}{p90:>9.0f}{p97:>9.0f}")
cols = np.nonzero(peak)[0]
p = pct(new_score, cols, [50, 75, 90, 95, 97, 99])
pl = pct(live_score, cols, [50, 75, 90, 95, 97, 99])
print("\nPeak season (Nov-Jan), percentiles 50/75/90/95/97/99:")
print("  new :", [round(x) for x in p])
print("  live:", [round(x) for x in pl])
# days: how the Good+ share moves day to day in peak season
gd = np.array([np.mean(new_score[R, t] >= 65) for t in cols])
print(f"  new Good+ per peak day: median {np.median(gd):.0%}, 10-90% range {np.percentile(gd, 10):.0%}-{np.percentile(gd, 90):.0%}")
out["peak"] = {"new_pct": p, "live_pct": pl, "new_goodplus_daily_median": float(np.median(gd))}


# finds: their square's score on the find day, as a rank among the random forest that day
def finds():
    sys.path.insert(0, str(LAB / "experiments/sim-2026"))
    import sim
    recs = [r for r in sim.finds() if r["tier"] in ("exact", "candidate")]
    di = {d.isoformat(): t for t, d in enumerate(days)}
    got = []
    for r in recs:
        t = di.get(r["date"]); k = idx.get((r["row"], r["col"]))
        if t is None or k is None or not ok[t] or not Z["forest"][k]:
            continue
        got.append((k, t))
    return got


try:
    fs = finds()
    for name, sc in (("live", live_score), ("new", new_score)):
        v = np.array([sc[k, t] for k, t in fs]); v = v[np.isfinite(v)]
        print(f"  finds inside forest ({len(v)}), {name}: Good+ {np.mean(v >= 65):.0%}, Very good {np.mean(v >= 80):.0%}, median {np.median(v):.0f}")
        out[f"finds_{name}"] = {"n": int(len(v)), "good+": float(np.mean(v >= 65)), "very": float(np.mean(v >= 80)), "median": float(np.median(v))}
    vals = np.array([new_score[k, t] for k, t in fs])
    for cut in (65, 70, 75, 80, 85):
        area = np.mean([np.mean(new_score[R, t] >= cut) for _, t in fs])
        print(f"  new cut {cut}: forest area {area:.0%} of the forest on find days, finds {np.mean(vals >= cut):.0%} (lift {np.mean(vals >= cut) / max(area, 1e-9):.1f}x)")
        out.setdefault("cuts", {})[cut] = {"area": float(area), "finds": float(np.mean(vals >= cut))}
except Exception as e:  # finds are private and optional for this check
    print("finds part skipped:", e)

(ROOT / "data/compare").mkdir(parents=True, exist_ok=True)
(ROOT / "data/compare/levels.json").write_text(json.dumps(out, indent=1))
