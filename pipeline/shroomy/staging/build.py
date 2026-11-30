"""The daily STAGING build: OUR OWN weather + the forest x weather score (go-live prep, 30 Nov 2026).

0. Before this, the robot runs `python -m shroomy.daily`: our own Open-Meteo download (same model and points as live)
   -> data/processed/weather/run_<today>.npz. No live files are needed any more.
1. Forest squares from our tree map (forest.py); per square: temperature, frost, rain, soil (weather.py).
2. The season's first soaking rain (15 mm+) per square from the rain memory (rain.py, back to 1 September).
3. Score: map = 100 x WHERE x (0.5 + 0.5 x WHEN)   (score/where.py, score/when.py, scoring.yaml)
4. Write the site's data files in web/public/data. Then scripts/lab-heat50.py redraws the 50 m map and the site is
   built (scripts/staging-daily.sh).
The old "live's files" helpers below (fetch_live, read_squares, read_details) are kept only for
scripts/staging-vs-live.py, which compares our weather with live's while both run.

Run:  cd pipeline && uv run python -m shroomy.staging.build
"""
import json
import shutil
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
import pyogrio
import requests
from pyproj import Transformer

from .. import config
from ..export.files import public_credits, write_pmtiles, _write_geojson
from ..grid import habitat_grid
from ..score import factors as F
from ..score import when as WN
from ..score import where as WH
from ..score.downscale import Interpolator
from . import rain as RAIN
from . import forest as FOREST
from . import history as HIST
from . import weather as WX
from ..export import roads as ROADS
import rasterio

LIVE = "https://shroomymap.cy/"
LIVE_DIR = config.DATA / "staging" / "live"
PUBLIC = config.ROOT / "web" / "public" / "data"
# file on live -> name on the published site (GitHub Pages serves .pmtiles and .bin as .zip, files.ts)
LIVE_FILES = {"meta.json": "meta.json", "cells_info.json": "cells_info.json", "cells_info.bin": "cells_info.bin.zip",
              "cells_road.bin": "cells_road.bin.zip", "cells.pmtiles": "cells.pmtiles.zip",
              "rain.geojson": "rain.geojson", "reserves.geojson": "reserves.geojson", "views.json": "views.json"}
INPUTS = ["rain_30d_mm", "t7_mean_c", "soil_percentile", "frost_days"]   # per square and day, x10 in cells_info.bin
# Clean-up (Real, 30 Nov 2026, UX work): only what the site reads is published.
RAIN_KEEP = ["d", "t", "m"]                  # rain.geojson: daily rain, temperature, soil (the replay); not r7 / r30
OLD_META = ["clock", "water_gate", "season_share", "public_hexagon_resolution", "general_map_trees"]   # old score
FACTORS = ["forest", "temperature", "season_altitude", "first_rain", "shade"]
EXTRA_INPUTS = ["tree_cover_pct", "not_pine_pct", "first_rain_age_d"]
N_DAYS = 8                   # live's days (today + 7); the score is worked out for all of them
PUB_DAYS = 2                 # published: today, and tomorrow as a fallback when an update is late (the map shows today)
MAX_ZOOM = 12                # square files: 250 m squares stay sharp when the map zooms past 12 (it reuses zoom 12)


def say(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


# ------------------------------------------------------------------ 1. live's files
def fetch_live(any_day: bool) -> dict:
    today = datetime.now(ZoneInfo("Asia/Nicosia")).date().isoformat()
    LIVE_DIR.mkdir(parents=True, exist_ok=True)
    meta = requests.get(LIVE + "data/meta.json", params={"t": int(time.time())}, timeout=60).json()
    if meta["weather_run"] != today and not any_day:
        raise SystemExit(f"live has not published today's update yet (live: {meta['weather_run']}, today: {today})")
    for name, served in LIVE_FILES.items():
        for attempt in range(3):
            try:
                r = requests.get(LIVE + "data/" + served, params={"t": int(time.time())}, timeout=180)
                r.raise_for_status()
                (LIVE_DIR / name).write_bytes(r.content)
                break
            except requests.RequestException as e:
                if attempt == 2:
                    raise SystemExit(f"could not download live's {served}: {e}")
                time.sleep(10)
    got = json.loads((LIVE_DIR / "meta.json").read_text())
    if got["weather_run"] != meta["weather_run"]:
        raise SystemExit("live published a new update while we were downloading: run again")
    say(f"live's files for {got['weather_run']} (made {got['generated_utc']})")
    return got


# ------------------------------------------------------------------ 2. live's squares
def read_squares(ix):
    """Every forest square in live's order: its map properties and its row / column on the 250 m grid."""
    g = habitat_grid()
    df = pyogrio.read_dataframe(LIVE_DIR / "cells.pmtiles", layer="cells")
    df = df.to_crs(g.crs)
    b = df.geometry.bounds
    b["i"] = df["i"].astype(int)
    bb = b.groupby("i").agg(minx=("minx", "min"), miny=("miny", "min"), maxx=("maxx", "max"), maxy=("maxy", "max"))
    if len(bb) != ix["cells"] or bb.index.min() != 0 or bb.index.max() != ix["cells"] - 1:
        raise SystemExit(f"live's map has {len(bb)} squares, its details file {ix['cells']}: not the same update?")
    cx, cy = (bb["minx"] + bb["maxx"]).to_numpy() / 2, (bb["miny"] + bb["maxy"]).to_numpy() / 2
    cols = np.floor((cx - g.west) / g.res).astype(int)
    rows = np.floor((g.north - cy) / g.res).astype(int)
    props = df.drop(columns="geometry").drop_duplicates("i").set_index("i").sort_index()
    return props, rows, cols, g


def read_details(ix):
    nf, ni = len(ix["factors"]), len(ix["inputs"])
    stride = ix["days"] * (nf + ni) + 2
    a = np.fromfile(LIVE_DIR / "cells_info.bin", dtype="<i2").reshape(ix["cells"], stride)
    body = a[:, : ix["days"] * (nf + ni)].reshape(ix["cells"], ix["days"], nf + ni)
    fac = {k: body[:, :, j] for j, k in enumerate(ix["factors"])}                 # x100, -1 = none
    inp = {k: body[:, :, nf + j] for j, k in enumerate(ix["inputs"])}              # x10
    return fac, inp, a[:, -2:]


# ------------------------------------------------------------------ 3. the score
def first_rain(x, y, pr, rain_days, today, rows, cols, g, C):
    """Days since each square's first soaking rain of the season, for days 0..7. Also the date per square.
    x, y, pr: the weather points and their daily rain on `rain_days` (30 past days + today + 7 next)."""
    store = RAIN.update_store(x, y, pr, rain_days, today)
    if not RAIN.BACKFILL.exists():
        raise SystemExit("no back-fill rain yet: uv run python -m shroomy.staging.rain --backfill ../../shroomy-rnd")
    bf = dict(np.load(RAIN.BACKFILL))
    sq = np.c_[g.west + (cols + 0.5) * g.res, g.north - (rows + 0.5) * g.res]
    start = WN.season_start(today, C["season_starts"])
    first_live = str(store["dates"][0])
    bf_days = [i for i, d in enumerate(bf["dates"]) if WN.iso_plus(start, -3) <= str(d) < first_live]
    future = [i for i, d in enumerate(rain_days) if d >= today]
    dates = [str(bf["dates"][i]) for i in bf_days] + [str(d) for d in store["dates"]] + [rain_days[i] for i in future]
    gaps = [d for d0, d in zip(dates, dates[1:]) if WN.iso_plus(d0, 1) != d]
    if gaps:
        say(f"⚠ days missing in the rain memory before {gaps[:3]} (counted as dry)")
    P = np.concatenate([Interpolator(np.c_[bf["x"], bf["y"]], sq)(bf["precip"][:, bf_days]),
                        Interpolator(np.c_[x, y], sq)(np.c_[store["precip"], pr[:, future]])], axis=1)
    t0 = dates.index(today)
    idx = list(range(t0, t0 + N_DAYS))
    age = WN.ages(P, dates, idx, C)
    first_date = np.where(age[:, 0] >= 0, age[:, 0], -1)
    sources = {"backfill_until": str(bf["dates"][bf_days[-1]]) if bf_days else None, "live_from": first_live,
               "counted_from": dates[0] if dates[0] > start else start}
    return age, first_date, sources


def troodos_first_rain(age0, general, elev, rows, g, today):
    """'First good autumn rain in Troodos': the usual date over the open Troodos forest above 1,000 m."""
    north_cut = 3_885_000                                   # UTM northing ~35.1 N: leaves out the Kyrenia range
    y = g.north - (rows + 0.5) * g.res
    m = general & (elev >= 1000) & (y < north_cut)
    a = age0[m]
    had = a >= 0
    if m.sum() == 0 or had.mean() < 0.5:
        return {"date": None, "squares": int(m.sum()), "share_with_rain": float(had.mean()) if m.sum() else 0.0}
    med = int(np.round(np.median(a[had])))
    return {"date": WN.iso_plus(today, -med), "squares": int(m.sum()), "share_with_rain": round(float(had.mean()), 3)}


def live_weather_on(F_, lrows, lcols, lprops, fac, inp, road, lapse):
    """Live's per-square weather (7-day temperature, frost days, card inputs, shade, road distances), moved onto OUR
    forest squares. A square that is also one of live's squares keeps live's numbers exactly. A new square gets the
    temperature of its 4 nearest live squares, brought to sea level and back up to its own height (live's own method,
    -0.65 C per 100 m), and the frost days and shade of its nearest live square. Rain, soil and road distances are only
    known for live's squares (else -1: the card leaves them out)."""
    from scipy.spatial import cKDTree
    g = F_["g"]
    rows, cols, el = F_["rows"], F_["cols"], F_["elev"]
    lkey = np.full((g.height, g.width), -1, "int64"); lkey[lrows, lcols] = np.arange(len(lrows))
    li = lkey[rows, cols]
    have = li >= 0
    lx = g.west + (lcols + 0.5) * g.res; ly = g.north - (lrows + 0.5) * g.res
    x = g.west + (cols + 0.5) * g.res; y = g.north - (rows + 0.5) * g.res
    kd = cKDTree(np.c_[lx, ly])
    dist, nn = kd.query(np.c_[x, y], k=4)
    lel = lprops["elev"].to_numpy(float)
    t7l = inp["t7_mean_c"] / 10.0                                             # (live squares, days)
    sea = t7l - lapse * lel[:, None] / 1000
    w = 1 / np.maximum(dist, 1.0); w /= w.sum(axis=1, keepdims=True)
    t7 = np.einsum("nk,nkd->nd", w, sea[nn]) + lapse * el[:, None] / 1000
    t7[have] = t7l[li[have]]
    near = nn[:, 0]
    frost = np.clip(inp["frost_days"], 0, None)[near] / 10.0
    frost[have] = np.clip(inp["frost_days"][li[have]], 0, None) / 10.0
    shade = fac["shade"][near] / 100.0
    shade[have] = fac["shade"][li[have]] / 100.0
    n = len(rows)
    inputs = {k: np.full((n, inp[k].shape[1]), -1, "int16") for k in inp}
    for k in inp:
        inputs[k][have] = inp[k][li[have]]
    inputs["t7_mean_c"] = np.round(t7 * 10).astype("int16")
    inputs["frost_days"] = np.round(frost * 10).astype("int16")
    rd = np.full((n, 2), -1, "int16"); rd[have] = road[li[have]]
    return t7, frost, shade, inputs, rd, have


def main():
    S = config.load("scoring")
    Wc, Cw, T = S["where"], S["when"], S["score"]["temperature"]
    today = datetime.now(ZoneInfo("Asia/Nicosia")).date().isoformat()
    w = WX.load_run(today)                                      # our own weather (shroomy.daily ran first)
    g = habitat_grid()
    days_info = WX.day_info(w)
    dates8 = [d["date"] for d in days_info]
    rdays = WX.rain_days(w)

    # OUR forest squares (tree map, 15%+ tree cover, on land) and our weather on them
    F_ = FOREST.squares(config.CONFIG_DIR / "reserves.geojson", today)
    rows, cols, band, elev = F_["rows"], F_["cols"], F_["band"], F_["elev"]
    n = len(rows)
    general = F_["general"]
    t7, frost, rain30, soil = WX.per_square(w, rows, cols, elev, g)
    with rasterio.open(config.PROCESSED / "shade_250m.tif") as sh:
        shade = np.nan_to_num(sh.read(1)[rows, cols], nan=0.5)
    sx, sy = g.west + (cols + 0.5) * g.res, g.north - (rows + 0.5) * g.res
    rd = ROADS.load()
    road = np.full((n, 2), -1, "int16")
    if rd:
        dt, dr, _ = rd.distances(sx, sy)
        road[:, 0] = np.clip(np.nan_to_num(dt, nan=-1), -1, 32000)
        road[:, 1] = np.clip(np.nan_to_num(dr, nan=-1), -1, 32000)
    inputs = {"rain_30d_mm": rain30, "t7_mean_c": t7, "soil_percentile": soil, "frost_days": frost}
    inputs = {k: np.where(np.isfinite(v), np.round(v * 10), -10).astype("int16") for k, v in inputs.items()}
    say(f"{n:,} forest squares from our tree map ({int(general.sum()):,} scored); our weather {w['model']}, "
        f"days {dates8[0]} .. {dates8[-1]}")

    # WHERE: temperature (live's 7-day mean and frost days, new band) + our tree map
    f_temp = F.temperature_factor(t7, frost, T)
    trees = WH.tree_layers(rows, cols)
    forest = WH.forest_factors(trees, Wc)
    where = WH.where_score(f_temp, {k: v[:, None] for k, v in forest.items()}, Wc)
    f_forest = WH.forest_part(forest, Wc)

    # WHEN: season x altitude + first-rain window
    season = np.stack([F.season_factor(int(d[5:7]), band, S["score"]["season_altitude"]) for d in dates8], axis=1)
    age, first_age0, rain_src = first_rain(w["x"], w["y"], w["precip"][:, [w["dates"].index(d) for d in rdays]],
                                           rdays, today, rows, cols, g, Cw)
    f_first = WN.window(age, Cw)
    when = WN.when_score(season, f_first)
    score = WN.map_score(where, when, Cw)
    score[~general] = np.nan

    # ------------------------------------------------------------------ 4. write the site's data
    PUBLIC.mkdir(parents=True, exist_ok=True)
    shutil.copy(config.CONFIG_DIR / "reserves.geojson", PUBLIC / "reserves.geojson")
    feats = WX.replay_features(w)                                                  # the weather replay
    for ft in feats:
        ft["properties"] = {k: v for k, v in ft["properties"].items() if k in RAIN_KEEP}
    _write_geojson(PUBLIC / "rain.geojson", feats, ndigits=4)

    # details file: same layout as live, new parts (shade kept for the 50 m map); parts only on scored squares
    parts = {"forest": np.broadcast_to(f_forest[:, None], (n, N_DAYS)), "temperature": f_temp,
             "season_altitude": season, "first_rain": f_first, "shade": np.broadcast_to(shade[:, None], (n, N_DAYS))}
    f100 = np.stack([np.where(general[:, None], np.round(parts[k] * 100), -1) for k in FACTORS], axis=2)[:, :PUB_DAYS]
    extra = {"tree_cover_pct": np.broadcast_to((trees["tree_cover"] * 100)[:, None], (n, N_DAYS)),
             "not_pine_pct": np.broadcast_to((WH.not_pine_share(trees) * 100)[:, None], (n, N_DAYS)),
             "first_rain_age_d": age}
    i10 = np.stack([inputs[k] for k in INPUTS] + [np.round(extra[k] * 10) for k in EXTRA_INPUTS], axis=2)[:, :PUB_DAYS]
    body = np.concatenate([f100, i10], axis=2).reshape(n, -1)
    np.concatenate([body, road], axis=1).astype("<i2").tofile(PUBLIC / "cells_info.bin")
    (PUBLIC / "cells_info.json").write_text(json.dumps({
        "cells": n, "days": PUB_DAYS, "factors": FACTORS, "inputs": INPUTS + EXTRA_INPUTS,
        "layout": "int16 little-endian; per cell: days x (factors x100, inputs x10), then track_m, road_m; -1 = none",
        "road_layout": "cells_road.bin: float32 little-endian; per cell: lat, lon of the square's centre; NaN = in/touching a nature reserve",
        "staging": "forest squares from our tree map; our own weather (Open-Meteo, same model and points as live)"}))
    # "Drive there" pins: the square's middle, NaN in / touching a nature reserve (as live)
    to_ll = Transformer.from_crs(g.crs, "EPSG:4326", always_xy=True)
    clo, cla = to_ll.transform(g.west + (cols + 0.5) * g.res, g.north - (rows + 0.5) * g.res)
    pins = np.c_[cla, clo].astype("float32"); pins[F_["closed"]] = np.nan
    pins.astype("<f4").tofile(PUBLIC / "cells_road.bin")

    # map squares: s<day> = the score, a<day> = days since the first good rain
    feats = []
    for i in range(n):
        r, c = rows[i], cols[i]
        x0 = g.west + c * g.res; y1 = g.north - r * g.res
        xs, ys = to_ll.transform([x0, x0 + g.res, x0 + g.res, x0, x0], [y1, y1, y1 - g.res, y1 - g.res, y1])
        pr = {"i": i, "tree": int(F_["tree"][i]), "band": int(band[i]), "g": int(general[i]),
              "elev": int(round(float(elev[i]))), "closed": int(F_["closed"][i])}
        pr.update({f"s{k}": (int(round(score[i, k])) if np.isfinite(score[i, k]) else None) for k in range(PUB_DAYS)})
        pr.update({f"a{k}": int(age[i, k]) for k in range(PUB_DAYS)})
        feats.append({"type": "Feature", "properties": pr, "geometry": {"type": "Polygon", "coordinates": [list(zip(xs, ys))]}})
    gj = PUBLIC / "cells.geojson"
    _write_geojson(gj, feats)
    write_pmtiles(gj, PUBLIC / "cells.pmtiles", "cells", 6, MAX_ZOOM)
    gj.unlink()
    (PUBLIC / "trees.pmtiles").unlink(missing_ok=True)          # the Tree map view was removed (29 Nov 2026)
    # STAGING: the Year replay (last 12 months, every 2 weeks): keep today's score, write the frames
    HIST.add_today(rows[general], cols[general], today, score[general, 0])
    hist_info = HIST.export(PUBLIC, g, rows[general], cols[general], today)

    # meta: live's, with the new score described
    tro = troodos_first_rain(first_age0, general, elev, rows, g, today)
    m = {"generated_utc": datetime.now(timezone.utc).isoformat(timespec="minutes"), "weather_run": today,
         "model": w["model"], "weather_source": "own: Open-Meteo, same model and points as live",
         "rain_days": rdays, "safety": "Conditions only. Never eat a wild mushroom based on this map, an app or an AI."}
    m["staging"] = True
    m["days"] = days_info[:PUB_DAYS]
    wsum = sum(Wc["weights"].values())
    m["weights"] = {"forest": round((Wc["weights"]["tree_cover"] + Wc["weights"]["mixed"]) / wsum, 4),
                    "temperature": round(Wc["weights"]["temperature"] / wsum, 4),
                    "season_altitude": 0.5, "first_rain": 0.5, "shade": 0.0}
    m["score"] = {"name": "forest x weather", "formula": "100 x WHERE x (0.5 + 0.5 x WHEN)",
                  "where_parts": ["forest", "temperature"], "when_parts": ["season_altitude", "first_rain"],
                  "where_weights": Wc["weights"], "tree_cover_ramp": Wc["tree_cover_ramp"], "mixed_ramp": Wc["mixed_ramp"],
                  "temperature_band": [T["zero_at_c"], T["best_from_c"], T["best_to_c"], T["zero_again_c"]],
                  "trees": Wc["trees_name"]}
    m["first_rain"] = {"mm": Cw["first_rain_mm"], "days": Cw["window_days"], "wait": Cw["wait_days"],
                       "full_from": Cw["wait_days"] + Cw["rise_days"], "full_to": Cw["full_to_day"],
                       "fade": Cw["fade_days"], "season_starts": Cw["season_starts"], "troodos": tro, **rain_src}
    for k in OLD_META:
        m.pop(k, None)
    m["credits"] = public_credits(config.load("sources"))
    m["history"] = hist_info
    (PUBLIC / "meta.json").write_text(json.dumps(m, indent=1))

    say(f"score today: median {np.nanmedian(score[:, 0]):.0f}, 90th {np.nanpercentile(score[:, 0], 90):.0f}, "
        f"max {np.nanmax(score[:, 0]):.0f} ({int(general.sum()):,} squares on the map)")
    say(f"first good rain in Troodos: {tro['date']} ({tro['share_with_rain']:.0%} of {tro['squares']} squares)")
    (config.DATA / "staging" / "last_build.json").write_text(json.dumps({
        "weather_run": today, "weather": "own", "built_utc": m["generated_utc"],
        "median_today": float(np.nanmedian(score[:, 0])), "troodos_first_rain": tro, "rain": rain_src}, indent=1))


if __name__ == "__main__":
    main()
