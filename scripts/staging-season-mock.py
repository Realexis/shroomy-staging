"""MOCK-UP (not built into the site): a 4th replay button "Season" = the WHEN part, day by day, per 250 m forest square.
WHEN = (season x altitude + first-rain window) / 2, from the staging rain memory (lab back-fill + live's rain).
Frames on chosen days of autumn 2026 -> data/compare/season_mock_<day>.png
Run: cd pipeline && uv run python ../scripts/staging-season-mock.py
"""
import json, math, runpy, sys, tempfile
from datetime import date
from pathlib import Path
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
from shroomy import config  # noqa: E402
from shroomy.score import factors as F, when as WN  # noqa: E402
from shroomy.score.downscale import Interpolator  # noqa: E402
from shroomy.staging import build as B, rain as RAIN  # noqa: E402

C = runpy.run_path(str(Path(__file__).with_name("staging-compare.py")), run_name="lib")
S = config.load("scoring"); Cw = S["when"]
ix = json.loads((B.LIVE_DIR / "cells_info.json").read_text())
props, rows, cols, g = B.read_squares(ix)
meta = json.loads((B.LIVE_DIR / "meta.json").read_text()); today = meta["weather_run"]
gen = (props["g"].to_numpy() == 1) & (props["closed"].to_numpy() == 0)
rows, cols, band = rows[gen], cols[gen], props["band"].to_numpy().astype(int)[gen]
sq = np.c_[g.west + (cols + 0.5) * g.res, g.north - (rows + 0.5) * g.res]

st = dict(np.load(RAIN.STORE)); bf = dict(np.load(RAIN.BACKFILL))
first_live = str(st["dates"][0])
bi = [i for i, d in enumerate(bf["dates"]) if "2026-08-29" <= str(d) < first_live]
dates = [str(bf["dates"][i]) for i in bi] + [str(d) for d in st["dates"]]
P = np.concatenate([Interpolator(np.c_[bf["x"], bf["y"]], sq)(bf["precip"][:, bi]),
                    Interpolator(np.c_[st["x"], st["y"]], sq)(st["precip"])], axis=1)
s3 = WN.soak3(P, Cw["window_days"], Cw["wet_day_mm"])
start = dates.index("2026-09-01")
hit = s3[:, start:] >= Cw["first_rain_mm"]
first = np.where(hit.any(axis=1), start + hit.argmax(axis=1), -1)

FRAMES = ["2026-09-25", "2026-10-06", "2026-10-15", "2026-11-28"]
when = {}
for d in FRAMES:
    t = dates.index(d)
    age = np.where((first >= 0) & (first <= t), t - first, -1)
    season = F.season_factor(int(d[5:7]), band, S["score"]["season_altitude"])
    when[d] = WN.when_score(season, WN.window(age, Cw))

# draw on the site's terrain, z9 whole island
Z = 9
fx0, fy0 = C["tile_xy"](32.25, 35.72, Z); fx1, fy1 = C["tile_xy"](34.62, 34.55, Z)
x0, y0, x1, y1 = int(fx0), int(fy0), int(fx1) + 1, int(fy1) + 1
C["Z"] = Z
import shroomy  # noqa
b = C["merc_bounds"](x0, y0, x1, y1, Z); w, h = (x1 - x0) * 256, (y1 - y0) * 256
glob = C["terrain"].__globals__; glob["Z"] = Z
elev = C["terrain"](x0, y0, x1, y1)
hs = C["hillshade"](elev, (b[2] - b[0]) / w * math.cos(math.radians(35)))
base = np.where((elev > 0.5)[..., None], (0.8 + 0.2 * hs[..., None]) * np.array([0.94, 0.93, 0.89]), np.array([0.79, 0.85, 0.88]))
from pyproj import Transformer  # noqa: E402
mx = b[0] + (np.arange(w) + 0.5) * (b[2] - b[0]) / w; my = b[3] - (np.arange(h) + 0.5) * (b[3] - b[1]) / h
MX, MY = np.meshgrid(mx, my)
lon, lat = Transformer.from_crs("EPSG:3857", "EPSG:4326", always_xy=True).transform(MX, MY)
ux, uy = Transformer.from_crs("EPSG:4326", g.crs, always_xy=True).transform(lon, lat)
grid = np.full((g.height, g.width), -1); grid[rows, cols] = np.arange(len(rows))
pr = np.floor((g.north - uy) / g.res).astype(int); pc = np.floor((ux - g.west) / g.res).astype(int)
ins = (pr >= 0) & (pr < g.height) & (pc >= 0) & (pc < g.width)
k = np.full(elev.shape, -1); k[ins] = grid[pr[ins], pc[ins]]
cmap = LinearSegmentedColormap.from_list("season", ["#3a3f4a", "#5c6f63", "#8fb35a", "#e9d34f", "#ffb347"])
cx0, cy0, cx1, cy1 = int((fx0 - x0) * 256), int((fy0 - y0) * 256), int((fx1 - x0) * 256), int((fy1 - y0) * 256)

fig = plt.figure(figsize=(18, 9.6), dpi=100)
fig.text(0.01, 0.965, "MOCK-UP · Weather replay with a 4th button: Season (not built yet)", fontsize=16, fontweight="bold")
for i, lab in enumerate(["🌧 Rain", "🌡 Temperature", "💧 Soil", "🍂 Season"]):
    fig.text(0.01 + i * 0.105, 0.915, lab.split(" ", 1)[1], fontsize=13, fontweight="bold" if i == 3 else "normal",
             bbox=dict(boxstyle="round,pad=0.5", facecolor="#e9d34f" if i == 3 else "#ece8dc", edgecolor="#b8b29f"))
fig.text(0.45, 0.915, "Season: how far the mushroom season has switched on in each forest square, day by day.\n"
         "Dark = not started. Bright = on: the right month for the height, and 1–11 weeks after the first good rain (15 mm+).",
         fontsize=10.5, va="center")
for i, d in enumerate(FRAMES):
    ax = fig.add_axes([0.005 + (i % 2) * 0.5, 0.47 - (i // 2) * 0.43, 0.49, 0.39])
    v = np.full(elev.shape, np.nan); on = k >= 0; v[on] = when[d][k[on]]
    rgba = cmap(np.nan_to_num(v)); a = np.where(on, 0.9, 0)[..., None]
    img = base * (1 - a) + rgba[..., :3] * a
    ax.imshow(img[cy0:cy1, cx0:cx1], interpolation="lanczos"); ax.set_axis_off()
    share = np.mean(when[d] >= 0.75)
    ax.set_title(f"{date.fromisoformat(d).strftime('%-d %b %Y')}  ·  season well on (75%+) in {share:.0%} of forest", fontsize=12.5, loc="left")
fig.text(0.5, 0.005, "Conditions only. Never eat a wild mushroom based on this map, an app or an AI. Emergency 112 · Poison Centre 1401.",
         ha="center", fontsize=10, color="#8a2a1a")
out = ROOT / f"data/compare/season_mock_{today}.png"; fig.savefig(out); print("->", out)
