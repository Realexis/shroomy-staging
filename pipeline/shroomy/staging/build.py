"""The daily STAGING build: live's weather, the new forest x weather score. No weather calls.

1. Download live's published map files (https://shroomymap.cy/data/...) for today. They hold live's
   own numbers for every 250 m forest square and day (7-day temperature, frost days, rain, soil, shade)
   and the rain at every weather point. So staging shows the SAME weather as live, to the decimal.
2. Keep live's past rain (rain.py) and find each square's first soaking rain of the season (15 mm+).
3. Score: map = 100 x WHERE x (0.5 + 0.5 x WHEN)   (score/where.py, score/when.py, scoring.yaml)
4. Write the site's data files in web/public/data (same names and layout as live, plus the new parts).
   Then scripts/lab-heat50.py redraws the 50 m map and the site is built (scripts/staging-daily.sh).

Run:  cd pipeline && uv run python -m shroomy.staging.build [--any-day]
      --any-day: use live's files even when they are not from today (testing).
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
from ..export.web import public_credits, write_pmtiles, _write_geojson
from ..grid import habitat_grid
from ..score import factors as F
from ..score import when as WN
from ..score import where as WH
from ..score.downscale import Interpolator
from . import rain as RAIN

LIVE = "https://shroomymap.cy/"
LIVE_DIR = config.DATA / "staging" / "live"
PUBLIC = config.ROOT / "web" / "public" / "data"
# file on live -> name on the published site (GitHub Pages serves .pmtiles and .bin as .zip, files.ts)
LIVE_FILES = {"meta.json": "meta.json", "cells_info.json": "cells_info.json", "cells_info.bin": "cells_info.bin.zip",
              "cells_road.bin": "cells_road.bin.zip", "cells.pmtiles": "cells.pmtiles.zip",
              "rain.geojson": "rain.geojson", "reserves.geojson": "reserves.geojson", "views.json": "views.json"}
COPY_AS_IS = ["cells_road.bin", "rain.geojson", "reserves.geojson", "views.json"]
FACTORS = ["forest", "temperature", "season_altitude", "first_rain", "shade"]
EXTRA_INPUTS = ["tree_cover_pct", "not_pine_pct", "first_rain_age_d"]
N_DAYS = 8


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
def first_rain(props, rows, cols, g, meta, C):
    """Days since each square's first soaking rain of the season, for days 0..7. Also the date per square."""
    x, y, pr = RAIN.live_points(LIVE_DIR / "rain.geojson")
    rain_days = meta["rain_days"]
    today = meta["weather_run"]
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
    # Season replay: the first soaking rain as a day number from the season start (1 Sep = 0), -1 = none yet today
    s0 = dates.index(start) if start in dates else 0
    fr = np.where(age[:, 0] >= 0, (t0 - age[:, 0]) - s0, -1)
    sources["season_days"] = t0 - s0 + 1                               # 1 Sep .. today
    return age, first_date, sources, fr


def troodos_first_rain(age0, props, rows, g, today):
    """'First good autumn rain in Troodos': the usual date over the open Troodos forest above 1,000 m."""
    north_cut = 3_885_000                                   # UTM northing ~35.1 N: leaves out the Kyrenia range
    y = g.north - (rows + 0.5) * g.res
    m = (props["g"].to_numpy() == 1) & (props["closed"].to_numpy() == 0) & (props["elev"].to_numpy() >= 1000) & (y < north_cut)
    a = age0[m]
    had = a >= 0
    if m.sum() == 0 or had.mean() < 0.5:
        return {"date": None, "squares": int(m.sum()), "share_with_rain": float(had.mean()) if m.sum() else 0.0}
    med = int(np.round(np.median(a[had])))
    return {"date": WN.iso_plus(today, -med), "squares": int(m.sum()), "share_with_rain": round(float(had.mean()), 3)}


def main():
    any_day = "--any-day" in sys.argv
    S = config.load("scoring")
    Wc, Cw, T = S["where"], S["when"], S["score"]["temperature"]
    meta = fetch_live(any_day)
    ix = json.loads((LIVE_DIR / "cells_info.json").read_text())
    props, rows, cols, g = read_squares(ix)
    fac, inp, road = read_details(ix)
    n = ix["cells"]
    today = meta["weather_run"]
    dates8 = [d["date"] for d in meta["days"]][:N_DAYS]
    say(f"{n:,} squares, days {dates8[0]} .. {dates8[-1]}")

    # WHERE: temperature (live's own 7-day mean and frost days, new band) + our tree map
    t7 = inp["t7_mean_c"] / 10.0
    frost = np.clip(inp["frost_days"], 0, None) / 10.0
    f_temp = F.temperature_factor(t7, frost, T)
    trees = WH.tree_layers(rows, cols)
    forest = WH.forest_factors(trees, Wc)
    where = WH.where_score(f_temp, {k: v[:, None] for k, v in forest.items()}, Wc)
    f_forest = WH.forest_part(forest, Wc)

    # WHEN: season x altitude + first-rain window
    band = props["band"].to_numpy().astype(int)
    season = np.stack([F.season_factor(int(d[5:7]), band, S["score"]["season_altitude"]) for d in dates8], axis=1)
    age, first_age0, rain_src, fr = first_rain(props, rows, cols, g, meta, Cw)
    f_first = WN.window(age, Cw)
    when = WN.when_score(season, f_first)
    score = WN.map_score(where, when, Cw)
    general = (props["g"].to_numpy() == 1) & (props["closed"].to_numpy() == 0)
    score[~general] = np.nan

    # ------------------------------------------------------------------ 4. write the site's data
    PUBLIC.mkdir(parents=True, exist_ok=True)
    for f in COPY_AS_IS:
        shutil.copy(LIVE_DIR / f, PUBLIC / f)

    # details file: same layout as live, new parts (shade kept for the 50 m map)
    has_parts = fac["shade"] >= 0                                    # live: parts only on open forest
    parts = {"forest": np.broadcast_to(f_forest[:, None], (n, N_DAYS)), "temperature": f_temp,
             "season_altitude": season, "first_rain": f_first, "shade": fac["shade"] / 100.0}
    f100 = np.stack([np.where(has_parts, np.round(parts[k] * 100), -1) for k in FACTORS], axis=2)
    extra = {"tree_cover_pct": np.broadcast_to((trees["tree_cover"] * 100)[:, None], (n, N_DAYS)),
             "not_pine_pct": np.broadcast_to((WH.not_pine_share(trees) * 100)[:, None], (n, N_DAYS)),
             "first_rain_age_d": age}
    i10 = np.stack([inp[k] for k in ix["inputs"]] + [np.round(extra[k] * 10) for k in EXTRA_INPUTS], axis=2)
    body = np.concatenate([f100, i10], axis=2).reshape(n, -1)
    out = np.concatenate([body, road], axis=1).astype("<i2")
    out.tofile(PUBLIC / "cells_info.bin")
    (PUBLIC / "cells_info.json").write_text(json.dumps({
        **ix, "factors": FACTORS, "inputs": ix["inputs"] + EXTRA_INPUTS,
        "staging": "forest x weather score; inputs and road distances copied from live"}))

    # map squares: same properties as live; s<day> = the new score, a<day> = days since the first rain
    to_ll = Transformer.from_crs(g.crs, "EPSG:4326", always_xy=True)
    keep = ["tree", "band", "g", "elev", "closed", "h"]
    feats = []
    for i in range(n):
        r, c = rows[i], cols[i]
        x0 = g.west + c * g.res; y1 = g.north - r * g.res
        xs, ys = to_ll.transform([x0, x0 + g.res, x0 + g.res, x0, x0], [y1, y1, y1 - g.res, y1 - g.res, y1])
        pr = {"i": i}
        for k in keep:
            v = props.at[i, k]
            if v is not None and np.isfinite(float(v)):
                pr[k] = int(v)
        pr.update({f"s{k}": (int(round(score[i, k])) if np.isfinite(score[i, k]) else None) for k in range(N_DAYS)})
        pr.update({f"a{k}": int(age[i, k]) for k in range(N_DAYS)})
        pr["fr"] = int(fr[i])                                         # season replay: first-rain day from 1 Sep
        feats.append({"type": "Feature", "properties": pr, "geometry": {"type": "Polygon", "coordinates": [list(zip(xs, ys))]}})
    gj = PUBLIC / "cells.geojson"
    _write_geojson(gj, feats)
    write_pmtiles(gj, PUBLIC / "cells.pmtiles", "cells", 6, 13)
    gj.unlink()

    # meta: live's, with the new score described
    tro = troodos_first_rain(first_age0, props, rows, g, today)
    m = dict(meta)
    m["generated_utc"] = datetime.now(timezone.utc).isoformat(timespec="minutes")
    m["live_generated_utc"] = meta["generated_utc"]
    m["staging"] = True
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
    m["clock"] = {**meta["clock"], "soak_mm": Cw["first_rain_mm"], "counted_from": None}
    # Season replay (4th replay button): 1 Sep .. today. The map works WHEN out per square from "fr" (cells) and
    # this table; the island average per day draws the timeline bars.
    start = WN.season_start(today, Cw["season_starts"])
    nd = rain_src["season_days"]
    tab = S["score"]["season_altitude"]
    mon = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
    gi = np.nonzero(general)[0]
    island = []
    for k in range(nd):
        d = WN.iso_plus(start, k)
        ag = np.where((fr[gi] >= 0) & (fr[gi] <= k), k - fr[gi], -1)
        sea = F.season_factor(int(d[5:7]), band[gi], tab)
        island.append(round(float(np.mean(WN.when_score(sea, WN.window(ag, Cw)))) * 100, 1))
    m["season_replay"] = {"start": start, "days": nd, "island": island,
                          "table": {b: [tab[b][x] for x in mon] for b in ("low", "mid", "high")},
                          "window": [Cw["wait_days"], Cw["wait_days"] + Cw["rise_days"], Cw["full_to_day"],
                                     Cw["full_to_day"] + Cw["fade_days"]]}
    m["water_gate"] = {**meta.get("water_gate", {}), "enabled": False}
    m["credits"] = public_credits(config.load("sources"))
    (PUBLIC / "meta.json").write_text(json.dumps(m, indent=1))

    say(f"score today: median {np.nanmedian(score[:, 0]):.0f}, 90th {np.nanpercentile(score[:, 0], 90):.0f}, "
        f"max {np.nanmax(score[:, 0]):.0f} ({int(general.sum()):,} squares on the map)")
    say(f"first good rain in Troodos: {tro['date']} ({tro['share_with_rain']:.0%} of {tro['squares']} squares)")
    (config.DATA / "staging" / "last_build.json").write_text(json.dumps({
        "weather_run": today, "live_generated_utc": meta["generated_utc"], "built_utc": m["generated_utc"],
        "median_today": float(np.nanmedian(score[:, 0])), "troodos_first_rain": tro, "rain": rain_src}, indent=1))


if __name__ == "__main__":
    main()
