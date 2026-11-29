"""Before / after picture of staging's colour levels: today's cut-offs (Fair 45, Good 65, Very good 80) vs a
proposal (Fair 50, Good 70, Very good 85). Same scores, only the colour steps move. -> data/compare/levels_<day>.png
Run: cd pipeline && uv run python ../scripts/staging-levels-picture.py"""
import json, math, runpy, tempfile
from datetime import date
from pathlib import Path
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

C = runpy.run_path(str(Path(__file__).with_name("staging-compare.py")), run_name="lib")
ROOT = C["ROOT"]; Z = C["Z"]
day = json.loads((C["STAGING"] / "meta.json").read_text())["weather_run"]
fx0, fy0 = C["tile_xy"](32.55, 35.12, Z); fx1, fy1 = C["tile_xy"](33.45, 34.68, Z)      # Troodos + Paphos forest
x0, y0, x1, y1 = int(fx0), int(fy0), int(fx1) + 1, int(fy1) + 1
b = C["merc_bounds"](x0, y0, x1, y1, Z); w, h = (x1 - x0) * 256, (y1 - y0) * 256
elev = C["terrain"](x0, y0, x1, y1)
hs = C["hillshade"](elev, (b[2] - b[0]) / w * math.cos(math.radians(35)))
base = np.where((elev > 0.5)[..., None], (0.8 + 0.2 * hs[..., None]) * np.array([0.94, 0.93, 0.89]), np.array([0.79, 0.85, 0.88]))
with tempfile.TemporaryDirectory(dir=ROOT / "data") as t:
    t = Path(t); (t / "s").mkdir(); (t / "s" / "cells.pmtiles").symlink_to(C["STAGING"] / "cells.pmtiles")
    s = C["rasterize"](t / "s" / "cells.pmtiles", b, w, h, 0, t / "s")
st = C["stops"]()                                   # [(0,..),(30,..),(50,..),(65,..),(80,..),(100,..)]
cx0, cy0, cx1, cy1 = int((fx0 - x0) * 256), int((fy0 - y0) * 256), int((fx1 - x0) * 256), int((fy1 - y0) * 256)
def draw(stops, cuts):
    rgb, a = C["colour"](s, stops); on = s >= 0; img = base.copy()
    img[on] = img[on] * (1 - a[on, None]) + rgb[on] * a[on, None]
    v = s[on]
    return img[cy0:cy1, cx0:cx1], [(v >= c).mean() for c in cuts]
prop = [(0, st[0][1]), (35, st[1][1]), (50, st[2][1]), (70, st[3][1]), (85, st[4][1]), (100, st[5][1])]
panels = [("NOW: Fair 45 · Good 65 · Very good 80", st, (45, 65, 80)),
          ("PROPOSAL: Fair 50 · Good 70 · Very good 85", prop, (50, 70, 85))]
fig, ax = plt.subplots(1, 2, figsize=(18, 7.6), dpi=110)
for a_, (ti, stops, cuts) in zip(ax, panels):
    img, sh = draw(stops, cuts)
    a_.imshow(img, interpolation="lanczos"); a_.set_axis_off()
    a_.set_title(ti, fontsize=16, fontweight="bold", loc="left")
    a_.text(0.99, 0.03, f"In this view: Fair or better {sh[0]:.0%} of forest\nGood or better: {sh[1]:.0%}\nVery good: {sh[2]:.1%}",
            transform=a_.transAxes, ha="right", va="bottom", fontsize=12, bbox=dict(facecolor="white", alpha=0.85, edgecolor="none"))
fig.suptitle(f"STAGING colour levels · forest × weather · {date.fromisoformat(day).strftime('%a %-d %b %Y')} · same scores, only the steps move",
             fontsize=13, x=0.01, ha="left")
fig.text(0.5, 0.01, "Conditions only. Never eat a wild mushroom based on this map, an app or an AI. Emergency 112 · Poison Centre 1401.", ha="center", fontsize=10, color="#8a2a1a")
fig.subplots_adjust(left=0.01, right=0.99, top=0.88, bottom=0.05, wspace=0.03)
out = ROOT / f"data/compare/levels_{day}.png"; fig.savefig(out); print("->", out)
