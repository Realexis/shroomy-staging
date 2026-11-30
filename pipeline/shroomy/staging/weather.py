"""STAGING (go-live prep, 30 Nov 2026): OUR OWN weather, per forest square. No live files needed.

The robot first runs `python -m shroomy.daily` (weather/fetch.py): Open-Meteo, ECMWF IFS, the SAME 1,159 points
as live (data/processed/weather_points.npz, made from live's land mask), 3 past + 8 forecast days a day (~1,159 calls),
merged into the rolling history -> data/processed/weather/run_<day>.npz. This file turns that run into:
  - per square and day: 7-day mean temperature (corrected to the square's height, -0.65 C / 100 m), frost days,
    rain of the last 30 days and soil wetness vs its normal (data/processed/weather/soil_climatology.npz);
    the same maths live used (its old score/today.py day_factors, removed in the cleanup);
  - the replay file rain.geojson (same layout as live's: one 3 km square per point: d = rain 30 past + 7 next days,
    t = temperature and m = soil water, 30 past days);
  - the meta.json basics (days, confidence, rain_days).
"""
import numpy as np
from pyproj import Transformer
from scipy.spatial import cKDTree

from .. import config
from ..score import factors as F
from ..score.downscale import Interpolator

RUN_DIR = config.PROCESSED / "weather"
N_DAYS = 8


def load_run(today: str) -> dict:
    f = RUN_DIR / f"run_{today}.npz"
    if not f.exists():
        raise SystemExit(f"no weather run for {today}: run `uv run python -m shroomy.daily` first")
    with np.load(f) as z:
        w = {k: z[k] for k in z.files}
    w["dates"] = [str(d) for d in w["dates"]]
    w["today"] = str(w["today"])
    w["model"] = str(w["model"])
    return w


def per_square(w, rows, cols, elev, g):
    """(t7, frost, rain30, soil_pct): each (squares, 8 days). soil_pct NaN where the model has no soil."""
    T = config.load("scoring")["score"]["temperature"]
    lapse = T["lapse_rate_c_per_km"]
    dates = w["dates"]
    t0 = dates.index(w["today"])
    sq = np.c_[g.west + (cols + 0.5) * g.res, g.north - (rows + 0.5) * g.res]
    I = Interpolator(np.c_[w["x"], w["y"]], sq)
    up = (lapse * np.asarray(elev, "float64") / 1000)[:, None]
    tm = I(np.nan_to_num(F.to_sea_level(w["tmean"], w["elev_om"][:, None], lapse))) + up
    tn = I(np.nan_to_num(F.to_sea_level(w["tmin"], w["elev_om"][:, None], lapse))) + up
    clim = np.load(RUN_DIR / "soil_climatology.npz")
    _, nn = cKDTree(np.c_[clim["x"], clim["y"]]).query(np.c_[w["x"], w["y"]])
    n = len(rows)
    t7, frost, rain30, soil = (np.full((n, N_DAYS), np.nan) for _ in range(4))
    nd = T["days"]
    for k in range(N_DAYS):
        t = t0 + k
        t7[:, k] = tm[:, t - nd + 1: t + 1].mean(axis=1)
        frost[:, k] = (tn[:, t - nd + 1: t + 1] <= T["frost_threshold_c"]).sum(axis=1)
        rain30[:, k] = I(np.nansum(w["precip"][:, t - 29: t + 1], axis=1))
        if np.isfinite(w["soil"][:, t]).any():
            q = F.percentile_in(w["soil"][:, t], clim["sorted_values"][nn])
            soil[:, k] = I(np.nan_to_num(q, nan=np.nanmedian(q)))
    return t7, frost, rain30, soil


def rain_days(w):
    t0 = w["dates"].index(w["today"])
    return w["dates"][t0 - 29: t0 + N_DAYS]


def replay_features(w):
    """rain.geojson features, the layout live published (web/src/main.ts reads d, t, m)."""
    g_crs = config.load("region")["crs"]
    half = config.load("region")["grids"]["weather_m"] / 2
    to_ll = Transformer.from_crs(g_crs, "EPSG:4326", always_xy=True)
    t0 = w["dates"].index(w["today"])
    p, tm, sm = w["precip"], w["tmean"], w["soil"]
    sl, past = slice(t0 - 29, t0 + N_DAYS), slice(t0 - 29, t0 + 1)

    def series(a, nd, k=1.0):
        return [None if np.isnan(v) else (round(float(v) * k, nd) if nd else int(round(float(v) * k))) for v in a]

    feats = []
    for i in range(len(w["x"])):
        x, y = float(w["x"][i]), float(w["y"][i])
        xs, ys = to_ll.transform([x - half, x + half, x + half, x - half, x - half],
                                 [y - half, y - half, y + half, y + half, y - half])
        props = {"r7": float(np.nansum(p[i, t0 - 6: t0 + 1])), "r30": float(np.nansum(p[i, t0 - 29: t0 + 1])),
                 "d": [round(float(v), 1) for v in np.nan_to_num(p[i, sl])],
                 "t": series(tm[i, past], 1),
                 "m": series(sm[i, past], 0, 100.0) if np.nanmax(np.nan_to_num(sm[i, past])) > 0 else [None] * 30}
        feats.append({"type": "Feature", "properties": props,
                      "geometry": {"type": "Polygon", "coordinates": [list(zip(xs, ys))]}})
    return feats


def day_info(w):
    t0 = w["dates"].index(w["today"])
    conf = lambda k: "high" if k <= 2 else "medium" if k <= 4 else "low"  # noqa: E731  (live's forecast_confidence)
    return [{"offset": k, "date": w["dates"][t0 + k], "confidence": conf(k)} for k in range(N_DAYS)]
