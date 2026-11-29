"""STAGING experiment: sharper weather layers, shown next to the current ones (Troodos view, today). No score change.

Temperature (7-day mean):
  A  what the weather replay shows: the model's value at each 3 km point (at the model's own, smoothed height)
  B  what the score uses (live and staging, since the start): corrected to each 250 m square's height, -0.65 C per 100 m
  C  experiment: the same correction at ~30 m (terrain tiles z12): patch = its square + lapse x (patch height - square height)
  + how much the score would move if the close-up used C instead of B (WHERE's temperature part, weights unchanged).
Soil (top 7 cm, % water today):
  D  what the replay shows: the model's value per 3 km point
  E  ESTIMATE: D x (0.8 + 0.4 x terrain wetness), wetness = mean of "valley bottom" and "faces north-east" (50 m shade
     map, 0..1): ridges and south slopes up to 20% drier, valley bottoms and north-east slopes up to 20% wetter. A guess,
     not a measurement.
Out: data/compare/sharper_temperature_<day>.png, sharper_soil_<day>.png, sharper.json
Run: cd pipeline && uv run python ../scripts/staging-sharper.py
"""
import io
import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import rasterio  # noqa: E402
from PIL import Image  # noqa: E402
from pyproj import Transformer  # noqa: E402
from scipy.spatial import cKDTree  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
from shroomy import config  # noqa: E402
from shroomy.score import factors as F  # noqa: E402
from shroomy.staging import build as B  # noqa: E402
from shroomy.staging import rain as RAIN  # noqa: E402

Z = 12
W_, E_, S_, N_ = 32.62, 33.22, 34.80, 35.06                       # Troodos massif
LIVE = ROOT / "data/staging/live"
PUB = ROOT / "web/public/data"
OUT = ROOT / "data/compare"
SAFETY = "Conditions only. Never eat a wild mushroom based on this map, an app or an AI. Emergency 112 · Poison Centre 1401."


def tile_xy(lon, lat, z):
    n = 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


fx0, fy0 = tile_xy(W_, N_, Z); fx1, fy1 = tile_xy(E_, S_, Z)
x0, y0, x1, y1 = int(fx0), int(fy0), int(fx1) + 1, int(fy1) + 1
size = 2 * 20037508.342789244 / 2 ** Z
o = -20037508.342789244
mb = (o + x0 * size, -o - y1 * size, o + x1 * size, -o - y0 * size)
w, h = (x1 - x0) * 256, (y1 - y0) * 256

# pixel centres -> lon/lat -> UTM
mx = mb[0] + (np.arange(w) + 0.5) * (mb[2] - mb[0]) / w
my = mb[3] - (np.arange(h) + 0.5) * (mb[3] - mb[1]) / h
MX, MY = np.meshgrid(mx, my)
lon, lat = Transformer.from_crs("EPSG:3857", "EPSG:4326", always_xy=True).transform(MX, MY)
ux, uy = Transformer.from_crs("EPSG:4326", config.load("region")["crs"], always_xy=True).transform(lon, lat)

# elevation at ~30 m from the site's terrain tiles (terrarium)
rows = []
for ty in range(y0, y1):
    row = []
    for tx in range(x0, x1):
        r = subprocess.run(["pmtiles", "tile", str(ROOT / "web/public/tiles/terrain.pmtiles"), str(Z), str(tx), str(ty)], capture_output=True)
        a = np.asarray(Image.open(io.BytesIO(r.stdout)).convert("RGB"), "float64") if r.returncode == 0 and r.stdout else np.zeros((256, 256, 3))
        row.append(a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768)
    rows.append(np.hstack(row))
elev = np.vstack(rows)

# live's squares (order, row/col, height) and their 7-day temperature (live's cells_info: height-corrected at 250 m)
ix = json.loads((LIVE / "cells_info.json").read_text())
props, rr, cc, g = B.read_squares(ix)
fac, inp, _ = B.read_details(ix)
day0 = 0
grid_i = np.full((g.height, g.width), -1, "int64"); grid_i[rr, cc] = np.arange(len(rr))
pr = np.floor((g.north - uy) / g.res).astype(int); pc = np.floor((ux - g.west) / g.res).astype(int)
inside = (pr >= 0) & (pr < g.height) & (pc >= 0) & (pc < g.width)
sq = np.full(elev.shape, -1); sq[inside] = grid_i[pr[inside], pc[inside]]
on = sq >= 0
t250 = np.full(elev.shape, np.nan); t250[on] = inp["t7_mean_c"][sq[on], day0] / 10
sq_elev = np.full(elev.shape, np.nan); sq_elev[on] = props["elev"].to_numpy()[sq[on]]
lapse = config.load("scoring")["score"]["temperature"]["lapse_rate_c_per_km"]
t50 = t250 + lapse * (elev - sq_elev) / 1000

# the 3 km points (replay): 7-day mean of the model temperature, and today's soil
x, y, _ = RAIN.live_points(LIVE / "rain.geojson")
gj = json.loads((LIVE / "rain.geojson").read_text())
tt = np.array([[np.nan if v is None else v for v in f["properties"]["t"][-7:]] for f in gj["features"]])
mm = np.array([np.nan if f["properties"]["m"][-1] is None else f["properties"]["m"][-1] for f in gj["features"]], float)
_, nn = cKDTree(np.c_[x, y]).query(np.c_[ux.ravel(), uy.ravel()])
t3 = np.nanmean(tt, axis=1)[nn].reshape(elev.shape)
m3 = mm[nn].reshape(elev.shape)
land = elev > 0.5

# score change if the close-up used the ~30 m temperature (staging score, weights unchanged)
S = config.load("scoring"); T, Wc = S["score"]["temperature"], S["where"]
meta = json.loads((PUB / "meta.json").read_text())
sc_info = json.loads((PUB / "cells_info.json").read_text())
nf, ni = len(sc_info["factors"]), len(sc_info["inputs"])
info = np.fromfile(PUB / "cells_info.bin", "<i2").reshape(sc_info["cells"], -1)
f_temp_sq = info[:, sc_info["factors"].index("temperature")] / 100
f_forest_sq = info[:, sc_info["factors"].index("forest")] / 100
frost = np.full(elev.shape, 0.0); frost[on] = np.clip(inp["frost_days"][sq[on], day0], 0, None) / 10
ft50 = F.temperature_factor(t50, frost, T)
wt = Wc["weights"]; tot = sum(wt.values())
import pyogrio  # noqa: E402
s_now = pyogrio.read_dataframe(PUB / "cells.pmtiles", layer="cells", read_geometry=False).drop_duplicates("i").set_index("i").sort_index()["s0"].to_numpy(float)
score_sq = np.full(elev.shape, np.nan); score_sq[on] = s_now[sq[on]]
where_sq = np.full(elev.shape, np.nan); where_sq[on] = (wt["temperature"] * f_temp_sq[sq[on]] + (wt["tree_cover"] + wt["mixed"]) * f_forest_sq[sq[on]]) / tot
mult = score_sq / (100 * np.where(where_sq > 0, where_sq, np.nan))          # = 0.5 + 0.5 x WHEN
f_sq = np.full(elev.shape, np.nan); f_sq[on] = f_temp_sq[sq[on]]
d_score = 100 * wt["temperature"] / tot * (ft50 - f_sq) * mult
ok = np.isfinite(d_score) & np.isfinite(score_sq)
dv = d_score[ok]
dt = (t50 - t250)[ok]
stats = {"day": meta["weather_run"], "pixels": int(ok.sum()),
         "temp_change_c": {q: round(float(np.percentile(dt, p)), 2) for q, p in (("p1", 1), ("p5", 5), ("median", 50), ("p95", 95), ("p99", 99))},
         "score_change_points": {q: round(float(np.percentile(dv, p)), 1) for q, p in (("p1", 1), ("p5", 5), ("median", 50), ("p95", 95), ("p99", 99))},
         "share_moving_3plus_points": round(float(np.mean(np.abs(dv) >= 3)), 3),
         "share_changing_word": round(float(np.mean(np.digitize(score_sq[ok], [45, 65, 80]) != np.digitize(score_sq[ok] + dv, [45, 65, 80]))), 3)}

# soil estimate at 50 m from the terrain parts of the 50 m shade map
with tempfile.TemporaryDirectory(dir=ROOT / "data") as tmp:
    tmp = Path(tmp)
    gpkg = tmp / "s.gpkg"
    subprocess.run(["ogr2ogr", "-q", "-f", "GPKG", "-nln", "x", "-spat", *map(str, mb), "-spat_srs", "EPSG:3857", "-t_srs", "EPSG:3857",
                    str(gpkg), str(ROOT / "web/public/tiles/shade50.pmtiles"), "hotspots"], check=True)
    parts = {}
    for a in ("fa", "va"):
        subprocess.run(["gdal_rasterize", "-q", "-l", "x", "-a", a, "-te", *map(str, mb), "-ts", str(w), str(h), "-ot", "Float32",
                        "-a_nodata", "-1", "-init", "-1", str(gpkg), str(tmp / f"{a}.tif")], check=True)
        with rasterio.open(tmp / f"{a}.tif") as r:
            parts[a] = r.read(1)
wet = np.where((parts["fa"] >= 0) & (parts["va"] >= 0), (parts["fa"] + parts["va"]) / 200, np.nan)
m50 = m3 * (0.8 + 0.4 * wet)
stats["soil_estimate_change_pct_points"] = {q: round(float(np.nanpercentile(m50 - m3, p)), 1) for q, p in (("p5", 5), ("median", 50), ("p95", 95))}

# crop + draw
cx0, cy0, cx1, cy1 = int((fx0 - x0) * 256), int((fy0 - y0) * 256), int((fx1 - x0) * 256), int((fy1 - y0) * 256)
crop = lambda a: a[cy0:cy1, cx0:cx1]  # noqa: E731
day = meta["weather_run"]


def show(ax, a, title, cmap, vmin, vmax, mask=None):
    a = np.where(land, a, np.nan) if mask is None else np.where(mask, a, np.nan)
    im = ax.imshow(crop(a), cmap=cmap, vmin=vmin, vmax=vmax, interpolation="nearest")
    ax.set_title(title, fontsize=12.5, loc="left", fontweight="bold"); ax.set_axis_off()
    return im


fig, ax = plt.subplots(1, 3, figsize=(21, 4.9), dpi=100)
show(ax[0], t3, "NOW on the replay: model, 3 km points\n(at the model's own smoothed height)", "RdYlBu_r", 2, 18)
show(ax[1], t250, "NOW in the score: corrected to each\n250 m square's height (−0.65 °C / 100 m)", "RdYlBu_r", 2, 18, on)
im = show(ax[2], t50, "EXPERIMENT: same correction at ~30 m\n(close-up only)", "RdYlBu_r", 2, 18, on)
cb = fig.colorbar(im, ax=ax, orientation="horizontal", fraction=0.05, pad=0.04, aspect=60); cb.set_label("7-day mean temperature, °C")
sc = stats["score_change_points"]
fig.suptitle(f"STAGING experiment · temperature · Troodos · {day} · 250 m and 30 m panels show forest squares only.   "
             f"Score change with the 30 m temperature: middle {sc['median']:+}, 90% between {sc['p5']:+} and {sc['p95']:+} points; "
             f"{stats['share_changing_word']:.0%} of patches change rating word.", fontsize=11, x=0.01, ha="left")
fig.text(0.5, 0.005, SAFETY, ha="center", fontsize=9.5, color="#8a2a1a")
OUT.mkdir(parents=True, exist_ok=True)
fig.savefig(OUT / f"sharper_temperature_{day}.png", bbox_inches="tight")

fig, ax = plt.subplots(1, 2, figsize=(15, 5.2), dpi=100)
vmin, vmax = np.nanpercentile(m3[land], 2), np.nanpercentile(m3[land], 98)
show(ax[0], m3, "NOW on the replay: model soil water,\n3 km points (top 7 cm, % water)", "YlGnBu", vmin, vmax)
im = show(ax[1], m50, "ESTIMATE: sharpened by the terrain at 50 m\n(valleys, north-east slopes wetter; ridges drier)", "YlGnBu", vmin, vmax,
          np.isfinite(wet) & land)
cb = fig.colorbar(im, ax=ax, orientation="horizontal", fraction=0.05, pad=0.04, aspect=50); cb.set_label("top-soil water today, % (estimate on the right)")
fig.suptitle(f"STAGING experiment · soil · Troodos · {day} · the right panel is a GUESS (±20% by terrain), not a measurement",
             fontsize=11, x=0.01, ha="left")
fig.text(0.5, 0.005, SAFETY, ha="center", fontsize=9.5, color="#8a2a1a")
fig.savefig(OUT / f"sharper_soil_{day}.png", bbox_inches="tight")
(OUT / "sharper.json").write_text(json.dumps(stats, indent=1))
print(json.dumps(stats, indent=1))
