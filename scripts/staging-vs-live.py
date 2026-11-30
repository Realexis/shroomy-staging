"""Go-live check: is staging's OWN weather the same as live's? (same day, published files of both sites)

Compares, for today (day 0) and tomorrow (day 1):
  - every weather point (1,159): rain on each of the 30 past days + the 7 next days, temperature and soil (30 past days)
    from both sites' rain.geojson;
  - every 250 m square that both sites score: 7-day temperature, frost days, rain of the last 30 days, soil wetness
    (cells_info.bin of both, matched by the square's place).
Prints a small table and writes data/compare/weather_vs_live_<day>.json. Reads only public files.
Run: cd pipeline && uv run python ../scripts/staging-vs-live.py
"""
import json
import sys
import tempfile
from pathlib import Path

import numpy as np
import pyogrio
import requests
from pyproj import Transformer

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
from shroomy.grid import habitat_grid  # noqa: E402

SITES = {"live": "https://shroomymap.cy/data/", "staging": "https://realexis.github.io/shroomy-staging/data/"}
SERVED = {"cells_info.bin": "cells_info.bin.zip", "cells.pmtiles": "cells.pmtiles.zip"}


def get(site, name, tmp):
    r = requests.get(SITES[site] + SERVED.get(name, name), timeout=180)
    r.raise_for_status()
    f = tmp / f"{site}_{name}"
    f.write_bytes(r.content)
    return f


def squares(site, tmp, g):
    ix = json.loads(get(site, "cells_info.json", tmp).read_text())
    df = pyogrio.read_dataframe(get(site, "cells.pmtiles", tmp), layer="cells").to_crs(g.crs)
    b = df.geometry.bounds
    b["i"] = df["i"].astype(int)
    bb = b.groupby("i").agg(minx=("minx", "min"), miny=("miny", "min"), maxx=("maxx", "max"), maxy=("maxy", "max"))
    cx, cy = (bb["minx"] + bb["maxx"]).to_numpy() / 2, (bb["miny"] + bb["maxy"]).to_numpy() / 2
    col = np.floor((cx - g.west) / g.res).astype(int); row = np.floor((g.north - cy) / g.res).astype(int)
    nf, ni = len(ix["factors"]), len(ix["inputs"])
    a = np.fromfile(get(site, "cells_info.bin", tmp), "<i2").reshape(ix["cells"], -1)
    body = a[:, : ix["days"] * (nf + ni)].reshape(ix["cells"], ix["days"], nf + ni)
    inp = {k: body[:, :, nf + j] / 10.0 for j, k in enumerate(ix["inputs"])}
    raw = {k: body[:, :, nf + j] for j, k in enumerate(ix["inputs"])}
    key = {(int(r), int(c)): i for i, (r, c) in zip(bb.index, zip(row, col))}
    return key, inp, raw


def stat(d):
    d = np.abs(d[np.isfinite(d)])
    if not len(d):
        return None
    return {"n": int(len(d)), "same": round(float(np.mean(d < 0.05)), 3), "median": round(float(np.median(d)), 2),
            "p95": round(float(np.percentile(d, 95)), 2), "max": round(float(d.max()), 2)}


def main():
    g = habitat_grid()
    out = {}
    with tempfile.TemporaryDirectory(dir=ROOT / "data") as t:
        t = Path(t)
        ml, ms = (json.loads(get(s, "meta.json", t).read_text()) for s in ("live", "staging"))
        out["days"] = {"live": ml["weather_run"], "staging": ms["weather_run"], "live_made": ml["generated_utc"],
                       "staging_made": ms["generated_utc"], "staging_weather": ms.get("weather_source")}
        if ml["weather_run"] != ms["weather_run"]:
            raise SystemExit(f"not the same day: {out['days']}")
        # weather points
        gl, gs = (json.loads(get(s, "rain.geojson", t).read_text())["features"] for s in ("live", "staging"))
        assert len(gl) == len(gs), "different weather points"
        days = ml["rain_days"]
        past = [i for i, d in enumerate(days) if d < ml["weather_run"]]
        fut = [i for i, d in enumerate(days) if d >= ml["weather_run"]]
        arr = lambda feats, k: np.array([[np.nan if v is None else v for v in f["properties"][k]] for f in feats], float)  # noqa: E731
        dl, ds = arr(gl, "d"), arr(gs, "d")
        out["points_rain_past_mm"] = stat((dl - ds)[:, past].ravel())
        out["points_rain_today_and_next_mm"] = stat((dl - ds)[:, fut].ravel())
        out["points_temp_past_C"] = stat((arr(gl, "t") - arr(gs, "t")).ravel())
        out["points_soil_past_pct"] = stat((arr(gl, "m") - arr(gs, "m")).ravel())
        # squares
        kl, il, _ = squares("live", t, g)
        ks, is_, rs = squares("staging", t, g)
        both = [(kl[k], ks[k]) for k in kl if k in ks]
        li = np.array([a for a, _ in both]); si = np.array([b for _, b in both])
        out["squares_compared"] = len(both)
        for name, k in (("temperature_7day_C", "t7_mean_c"), ("frost_days", "frost_days"), ("rain_30day_mm", "rain_30d_mm"),
                        ("soil_wetness_pct", "soil_percentile")):
            for day in (0, 1):
                a = il[k][li, day]; b = is_[k][si, day]
                ok = (a > -0.5) & (rs[k][si, day] > -10)
                out[f"squares_{name}_day{day}"] = stat((a - b)[ok])
    (ROOT / "data/compare").mkdir(parents=True, exist_ok=True)
    f = ROOT / f"data/compare/weather_vs_live_{ml['weather_run']}.json"
    f.write_text(json.dumps(out, indent=1))
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
