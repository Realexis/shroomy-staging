"""Daily rain for the first-rain window, back to 1 September. STAGING.

Two sources, both the map's own weather model (ECMWF IFS ~9 km via Open-Meteo), no new weather calls:
  1. live.  Every day the staging build reads live's published rain (data/rain.geojson: ~1,159 weather
            points, the last 30 days + the 7-day forecast) and keeps the past days in
            data/staging/rain_live.npz. So the memory grows by one day each day.
  2. backfill.  Days before that memory starts (1 Sep - 30 Oct 2026 on day one) come from the lab's saved
            weather (128 points, 0.1 degree apart; shroomy-rnd experiments/*/weather), copied once into
            data/staging/backfill_rain.npz by `python -m shroomy.staging.rain --backfill <lab folder>`.
            Live's own rain memory only starts on 12 Oct, after this autumn's first soaking rain.
Both are spread to the 250 m squares with the map's own interpolation (score/downscale.py).
"""
import json
import sys
from pathlib import Path

import numpy as np
from pyproj import Transformer

from .. import config

STORE = config.DATA / "staging" / "rain_live.npz"
BACKFILL = config.DATA / "staging" / "backfill_rain.npz"


def live_points(rain_geojson: Path):
    """live's weather points: (x, y in metres, UTM 36N), rain per point (points, days)."""
    g = json.loads(Path(rain_geojson).read_text())
    to_utm = Transformer.from_crs("EPSG:4326", config.load("region")["crs"], always_xy=True)
    xs, ys, d = [], [], []
    for f in g["features"]:
        ring = f["geometry"]["coordinates"][0][:4]
        x, y = to_utm.transform([p[0] for p in ring], [p[1] for p in ring])
        xs.append(float(np.mean(x))); ys.append(float(np.mean(y)))
        d.append([np.nan if v is None else float(v) for v in f["properties"]["d"]])
    return np.array(xs), np.array(ys), np.array(d, "float64")


def update_store(x, y, precip, rain_days, today: str):
    """Keep the past days (before today) of live's rain in the store; newer values win (live re-fetches the
    last 3 days every morning). Returns the store as a dict."""
    past = [i for i, d in enumerate(rain_days) if d < today]
    new = {d: precip[:, i] for d, i in zip([rain_days[i] for i in past], past)}
    if STORE.exists():
        with np.load(STORE) as s:
            same = len(s["x"]) == len(x) and np.allclose(s["x"], x, atol=50) and np.allclose(s["y"], y, atol=50)
            if not same:
                raise SystemExit("live's weather points changed: move data/staging/rain_live.npz away and run again")
            old = {str(d): s["precip"][:, i] for i, d in enumerate(s["dates"])}
        old.update(new)
        new = old
    dates = sorted(new)
    STORE.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(STORE, x=x, y=y, dates=np.array(dates), precip=np.stack([new[d] for d in dates], axis=1))
    with np.load(STORE) as s:
        return {k: s[k] for k in s.files}


def make_backfill(lab: Path, until: str = "2026-11-28"):
    """One-off: copy the lab's saved autumn-2026 rain (128 points) into data/staging/backfill_rain.npz."""
    files = sorted((lab / "experiments/02-backtest/weather").glob("season_2026.npz")) \
        + sorted((lab / "experiments/sim-2026/weather").glob("topup_*.npz"))
    if not files:
        raise SystemExit(f"no saved lab weather in {lab}")
    ref = np.load(files[0])
    day = {}
    for f in files:
        z = np.load(f)
        assert np.allclose(z["x"], ref["x"]) and np.allclose(z["y"], ref["y"]), "lab weather points differ"
        for i, d in enumerate(z["dates"]):
            if str(d) <= until and np.isfinite(z["precip"][:, i]).all():
                day[str(d)] = z["precip"][:, i]
    dates = sorted(day)
    BACKFILL.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(BACKFILL, x=ref["x"], y=ref["y"], dates=np.array(dates),
                        precip=np.stack([day[d] for d in dates], axis=1),
                        source=np.array("shroomy-rnd lab weather: ECMWF IFS via Open-Meteo, 128 points, " + ", ".join(f.name for f in files)))
    print(f"backfill: {len(ref['x'])} points, {dates[0]} .. {dates[-1]} ({len(dates)} days) -> {BACKFILL}")


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "--backfill":
        make_backfill(Path(sys.argv[2]))
    else:
        print(__doc__)
