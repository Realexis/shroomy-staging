"""STAGING: growing conditions over the last 12 months, every 2 weeks (Real's ask, 29 Nov 2026: "Year" in the replay).

The score history lives in data/staging/score_history.npz: one score (0..100, 255 = none) per 250 m square per day,
keyed by the square's row / column on the 250 m grid.
  - Past days: worked out once from the lab's saved weather (same model as live, ECMWF IFS via Open-Meteo, 128 points
    0.1 degree apart; shroomy-rnd experiments/*/weather), with the SAME maths as today's score (where.py, when.py):
        uv run python -m shroomy.staging.history --backfill ../../shroomy-rnd
  - Every daily build adds today's score (live's weather) with add_today(), so the history fills with live's own
    weather from now on.
The daily build then writes web/public/data/history.pmtiles: the map's forest squares with y0..y26 = the score on
27 days, 2 weeks apart (y26 = today, y0 = 52 weeks ago), and meta.history (dates + island average per frame).
"""
import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np

from .. import config
from ..export.web import _write_geojson, write_pmtiles
from ..score import factors as F
from ..score import when as WN
from ..score import where as WH
from ..score.downscale import Interpolator

STORE = config.DATA / "staging" / "score_history.npz"
FRAMES, STEP = 27, 14
NONE = 255


def _load():
    if not STORE.exists():
        return None
    with np.load(STORE) as z:
        return {k: z[k] for k in z.files}


def _save(rows, cols, dates, scores):
    o = np.argsort(dates)
    STORE.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(STORE, rows=rows.astype("int16"), cols=cols.astype("int16"),
                        dates=np.array(dates)[o], scores=scores[:, o].astype("uint8"))


def _merge(rows, cols, new_dates, new_scores):
    """Add days (columns) to the store; squares are matched by row / column; newer values win."""
    h = _load()
    if h is None:
        _save(rows, cols, list(new_dates), new_scores)
        return
    key = {(int(r), int(c)): k for k, (r, c) in enumerate(zip(h["rows"], h["cols"]))}
    extra = [(int(r), int(c)) for r, c in zip(rows, cols) if (int(r), int(c)) not in key]
    R = np.r_[h["rows"], np.array([r for r, _ in extra], "int16")]
    C = np.r_[h["cols"], np.array([c for _, c in extra], "int16")]
    key.update({rc: len(h["rows"]) + k for k, rc in enumerate(extra)})
    dates = [str(d) for d in h["dates"]]
    S = np.full((len(R), len(dates)), NONE, "uint8"); S[: len(h["rows"])] = h["scores"]
    for j, d in enumerate(new_dates):
        if d in dates:
            col = dates.index(d)
        else:
            dates.append(d); S = np.c_[S, np.full(len(R), NONE, "uint8")]; col = len(dates) - 1
        S[:, col] = NONE
        idx = np.array([key[(int(r), int(c))] for r, c in zip(rows, cols)])
        S[idx, col] = new_scores[:, j]
    _save(R, C, dates, S)


def to_u8(score):
    s = np.asarray(score, "float64")
    return np.where(np.isfinite(s), np.clip(np.round(s), 0, 100), NONE).astype("uint8")


def add_today(rows, cols, today: str, score_today):
    """Daily build: keep today's score (live's weather) for every square on the map (NaN = not scored)."""
    _merge(rows, cols, [today], to_u8(score_today)[:, None])


def backfill(lab: Path, rows, cols, elev, band, upto: str, days_back: int = 380):
    """Past daily scores from the lab's saved weather, for the given squares (the map's forest squares)."""
    S = config.load("scoring")
    T, Wc, Cw = S["score"]["temperature"], S["where"], S["when"]
    files = sorted((lab / "experiments/02-backtest/weather").glob("season_*.npz")) \
        + sorted((lab / "experiments/typical-year/weather").glob("summer_*.npz")) \
        + sorted((lab / "experiments/sim-2026/weather").glob("topup_*.npz"))
    ref = np.load(files[0])
    end = date.fromisoformat(upto)
    first = end - timedelta(days=days_back)
    season0 = date.fromisoformat(WN.season_start(first.isoformat(), Cw["season_starts"])) - timedelta(days=3)
    want = [(season0 + timedelta(k)).isoformat() for k in range((end - season0).days + 1)]
    got = {}
    for f in files:
        z = np.load(f)
        assert np.allclose(z["x"], ref["x"]) and np.allclose(z["y"], ref["y"]), "lab weather points differ"
        for i, d in enumerate(z["dates"]):
            d = str(d)
            if season0.isoformat() <= d <= upto and np.isfinite(z["precip"][:, i]).all() and np.isfinite(z["tmean"][:, i]).all():
                got[d] = (z["precip"][:, i], z["tmean"][:, i], z["tmin"][:, i])
    have = np.array([d in got for d in want])
    if not have.any():
        raise SystemExit("no lab weather for these days")
    blank = np.full(len(ref["x"]), np.nan)
    P = np.stack([got.get(d, (blank,) * 3)[0] for d in want], 1)
    TM = np.stack([got.get(d, (blank,) * 3)[1] for d in want], 1)
    TN = np.stack([got.get(d, (blank,) * 3)[2] for d in want], 1)
    g = __import__("shroomy.grid", fromlist=["habitat_grid"]).habitat_grid()
    sq = np.c_[g.west + (cols + 0.5) * g.res, g.north - (rows + 0.5) * g.res]
    I = Interpolator(np.c_[ref["x"], ref["y"]], sq)
    lapse = T["lapse_rate_c_per_km"]
    up = (lapse * np.asarray(elev, "float64") / 1000)[:, None]
    tm = (I(np.nan_to_num(F.to_sea_level(TM, ref["elev_om"][:, None], lapse))) + up).astype("float32")
    tn = (I(np.nan_to_num(F.to_sea_level(TN, ref["elev_om"][:, None], lapse))) + up).astype("float32")
    pr = I(np.nan_to_num(P)).astype("float32")
    s3 = WN.soak3(pr, Cw["window_days"], Cw["wet_day_mm"])
    forest = WH.forest_factors(WH.tree_layers(rows, cols), Wc)
    out_dates, cols_out = [], []
    firstrain = np.full(len(rows), -1)
    for t, d in enumerate(want):
        if d[5:] == Cw["season_starts"]:
            firstrain[:] = -1
        new = (firstrain < 0) & (s3[:, t] >= Cw["first_rain_mm"]) & (d >= WN.season_start(d, Cw["season_starts"]))
        firstrain[new] = t
        if d < first.isoformat() or t < 6 or not have[t - 6: t + 1].all():
            continue
        t7 = tm[:, t - 6: t + 1].mean(axis=1)
        frost = (tn[:, t - 6: t + 1] <= T["frost_threshold_c"]).sum(axis=1)
        f_temp = F.temperature_factor(t7, frost, T)
        where = WH.where_score(f_temp, forest, Wc)
        age = np.where(firstrain >= 0, t - firstrain, -1)
        season = F.season_factor(int(d[5:7]), band, S["score"]["season_altitude"])
        cols_out.append(to_u8(WN.map_score(where, WN.when_score(season, WN.window(age, Cw)), Cw)))
        out_dates.append(d)
    _merge(rows, cols, out_dates, np.stack(cols_out, 1))
    print(f"history: {len(out_dates)} past days ({out_dates[0]} .. {out_dates[-1]}) for {len(rows):,} squares -> {STORE}")


def export(public, g, rows, cols, today: str):
    """history.pmtiles (y0..y26, 2 weeks apart, y26 = today) for the given squares + the meta block."""
    h = _load()
    dates = [(date.fromisoformat(today) - timedelta(days=STEP * (FRAMES - 1 - k))).isoformat() for k in range(FRAMES)]
    have = [str(d) for d in h["dates"]] if h is not None else []
    key = {(int(r), int(c)): k for k, (r, c) in enumerate(zip(h["rows"], h["cols"]))} if h is not None else {}
    idx = np.array([key.get((int(r), int(c)), -1) for r, c in zip(rows, cols)])
    Y = np.full((len(rows), FRAMES), NONE, "uint8")
    for k, d in enumerate(dates):
        if d in have:
            col = h["scores"][:, have.index(d)]
            Y[idx >= 0, k] = col[idx[idx >= 0]]
    from pyproj import Transformer
    to_ll = Transformer.from_crs(g.crs, "EPSG:4326", always_xy=True)
    feats = []
    for n, (r, c) in enumerate(zip(rows, cols)):
        x0 = g.west + c * g.res; y1 = g.north - r * g.res
        xs, ys = to_ll.transform([x0, x0 + g.res, x0 + g.res, x0, x0], [y1, y1, y1 - g.res, y1 - g.res, y1])
        pr = {f"y{k}": int(Y[n, k]) for k in range(FRAMES) if Y[n, k] != NONE}
        feats.append({"type": "Feature", "properties": pr, "geometry": {"type": "Polygon", "coordinates": [list(zip(xs, ys))]}})
    gj = public / "history.geojson"
    _write_geojson(gj, feats)
    write_pmtiles(gj, public / "history.pmtiles", "history", 6, 13)
    gj.unlink()
    island = [round(float(Y[Y[:, k] != NONE, k].mean()), 1) if (Y[:, k] != NONE).any() else None for k in range(FRAMES)]
    missing = [d for d, v in zip(dates, island) if v is None]
    print(f" - year replay: {FRAMES} frames {dates[0]} .. {dates[-1]}, island averages {[round(v) for v in island if v is not None][::6]}"
          + (f", missing {missing}" if missing else ""))
    return {"dates": dates, "island": island, "step_days": STEP}


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "--backfill":
        import json
        from . import build as B
        ix = json.loads((B.LIVE_DIR / "cells_info.json").read_text())
        props, rows, cols, g = B.read_squares(ix)
        gen = (props["g"].to_numpy() == 1) & (props["closed"].to_numpy() == 0)
        upto = sys.argv[3] if len(sys.argv) > 3 else "2026-11-28"
        backfill(Path(sys.argv[2]), rows[gen], cols[gen], props["elev"].to_numpy()[gen], props["band"].to_numpy().astype(int)[gen], upto)
    else:
        print(__doc__)
