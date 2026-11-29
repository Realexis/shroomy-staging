"""Side-by-side picture: LIVE vs STAGING for the same day, drawn from the two sites' own map files.

Both maps use the site's colours (web/src/map/layers.ts SCORE_STOPS + square opacity) over the site's own
terrain tiles, at the same view. Only the score differs: the weather is the same (staging reads live's).
In:  data/staging/live/cells.pmtiles (live, downloaded by the staging build), web/public/data/cells.pmtiles
     (staging), web/public/tiles/terrain.pmtiles, data/staging/live/meta.json
Out: data/compare/compare_<day>.png   (private folder: never in git)
Run: cd pipeline && uv run python ../scripts/staging-compare.py
Needs GDAL and the pmtiles tool (Homebrew).
"""
import io
import json
import math
import re
import subprocess
import tempfile
from datetime import date
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
LIVE = ROOT / "data/staging/live"
STAGING = ROOT / "web/public/data"
TERRAIN = ROOT / "web/public/tiles/terrain.pmtiles"
OUT = ROOT / "data/compare"
Z = 10
WEST, EAST, SOUTH, NORTH = 32.25, 34.62, 34.55, 35.72


def tile_xy(lon, lat, z):
    n = 2 ** z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y


def merc_bounds(x0, y0, x1, y1, z):
    """tile range -> EPSG:3857 bounds (minx, miny, maxx, maxy)"""
    size = 2 * 20037508.342789244 / 2 ** z
    o = -20037508.342789244
    return o + x0 * size, -o - y1 * size, o + x1 * size, -o - y0 * size


def terrain(x0, y0, x1, y1):
    rows = []
    for ty in range(y0, y1):
        row = []
        for tx in range(x0, x1):
            r = subprocess.run(["pmtiles", "tile", str(TERRAIN), str(Z), str(tx), str(ty)], capture_output=True)
            if r.returncode == 0 and r.stdout:
                a = np.asarray(Image.open(io.BytesIO(r.stdout)).convert("RGB"), "float64")
                row.append(a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768)
            else:
                row.append(np.zeros((256, 256)))
        rows.append(np.hstack(row))
    return np.vstack(rows)


def hillshade(elev, px_m):
    gy, gx = np.gradient(elev, px_m)
    slope = np.pi / 2 - np.arctan(np.hypot(gx, gy) * 2.0)
    aspect = np.arctan2(-gx, gy)
    az, alt = np.radians(315), np.radians(45)
    hs = np.sin(alt) * np.sin(slope) + np.cos(alt) * np.cos(slope) * np.cos(az - aspect)
    return np.clip(hs, 0, 1)


def stops():
    ts = (ROOT / "web/src/map/layers.ts").read_text()
    body = re.search(r"SCORE_STOPS[^=]*=\s*\[(.*?)\];", ts, re.S).group(1)
    return [(float(v), c) for v, c in re.findall(r'\[(\d+),\s*"(#[0-9a-fA-F]{6})"\]', body)]


def colour(score, st):
    xs = [s for s, _ in st]
    rgb = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] for _, c in st], "float64") / 255
    v = np.clip(score, xs[0], xs[-1])
    out = np.stack([np.interp(v, xs, rgb[:, k]) for k in range(3)], axis=-1)
    alpha = np.interp(v, [0, 50, 65, 80], [0.62, 0.7, 0.85, 0.95])
    return out, alpha


def rasterize(pm, b, w, h, day, tmp):
    gpkg, tif = tmp / f"{pm.parent.name}.gpkg", tmp / f"{pm.parent.name}.tif"
    subprocess.run(["ogr2ogr", "-q", "-f", "GPKG", "-nln", "x", "-where", f"g = 1 AND closed = 0 AND s{day} IS NOT NULL",
                    str(gpkg), str(pm), "cells"], check=True)
    subprocess.run(["gdal_rasterize", "-q", "-l", "x", "-a", f"s{day}", "-te", *map(str, b), "-ts", str(w), str(h),
                    "-ot", "Float32", "-a_nodata", "-1", "-init", "-1", str(gpkg), str(tif)], check=True)
    import rasterio
    with rasterio.open(tif) as r:
        return r.read(1)


def main():
    meta_live = json.loads((LIVE / "meta.json").read_text())
    meta_st = json.loads((STAGING / "meta.json").read_text())
    day_iso = meta_live["weather_run"]
    if meta_st["weather_run"] != day_iso:
        raise SystemExit(f"live is {day_iso}, staging {meta_st['weather_run']}: not the same day")
    fx0, fy0 = tile_xy(WEST, NORTH, Z)
    fx1, fy1 = tile_xy(EAST, SOUTH, Z)
    x0, y0, x1, y1 = int(fx0), int(fy0), int(fx1) + 1, int(fy1) + 1
    b = merc_bounds(x0, y0, x1, y1, Z)
    w, h = (x1 - x0) * 256, (y1 - y0) * 256
    elev = terrain(x0, y0, x1, y1)
    px_m = (b[2] - b[0]) / w * math.cos(math.radians(35.1))
    hs = hillshade(elev, px_m)
    land = elev > 0.5
    base = np.where(land[..., None], (0.80 + 0.20 * hs[..., None]) * np.array([0.94, 0.93, 0.89]), np.array([0.79, 0.85, 0.88]))
    st = stops()
    imgs, stats = [], []
    with tempfile.TemporaryDirectory(dir=ROOT / "data") as t:
        t = Path(t)
        for name, pm in (("live", LIVE / "cells.pmtiles"), ("staging", STAGING / "cells.pmtiles")):
            (t / name).mkdir()
            link = t / name / "cells.pmtiles"
            link.symlink_to(pm)
            s = rasterize(link, b, w, h, 0, t / name)
            rgb, a = colour(s, st)
            on = s >= 0
            img = base.copy()
            img[on] = img[on] * (1 - a[on, None]) + rgb[on] * a[on, None]
            # crop to the island view
            cx0, cy0 = int((fx0 - x0) * 256), int((fy0 - y0) * 256)
            cx1, cy1 = int((fx1 - x0) * 256), int((fy1 - y0) * 256)
            imgs.append(img[cy0:cy1, cx0:cx1])
            v = s[on]
            stats.append({"median": float(np.median(v)), "good": float((v >= 65).mean()), "fair": float(((v >= 45) & (v < 65)).mean())})
    d = date.fromisoformat(day_iso)
    label = d.strftime("%a %-d %b %Y")
    tro = (meta_st.get("first_rain") or {}).get("troodos", {}).get("date")
    fig, axes = plt.subplots(1, 2, figsize=(20, 8.2), dpi=110)
    titles = [f"LIVE  ·  shroomymap.cy  ·  {label}",
              f"STAGING  ·  forest × weather  ·  {label}  (same weather)"]
    subs = ["today's score: rain, soil, temperature, season, shade, × water gate",
            "100 × WHERE (tree mix + temperature) × (0.5 + 0.5 × WHEN: season + first 15 mm rain)"
            + (f"\nfirst good autumn rain in Troodos: {date.fromisoformat(tro).strftime('%-d %b')}" if tro else "")]
    for ax, img, ti, sub, sta in zip(axes, imgs, titles, subs, stats):
        ax.imshow(img, interpolation="lanczos")
        ax.set_axis_off()
        ax.set_title(ti, fontsize=17, fontweight="bold", loc="left", color="#14211b")
        ax.text(0.01, 0.98, sub, transform=ax.transAxes, va="top", fontsize=10.5, color="#14211b",
                bbox=dict(facecolor="white", alpha=0.8, edgecolor="none", boxstyle="round,pad=0.4"))
        ax.text(0.99, 0.03, f"median score {sta['median']:.0f}/100\nGood or better (65+): {sta['good']:.0%} of forest squares\n"
                f"Fair (45–64): {sta['fair']:.0%}", transform=ax.transAxes, ha="right", va="bottom", fontsize=11,
                color="#14211b", bbox=dict(facecolor="white", alpha=0.85, edgecolor="none", boxstyle="round,pad=0.4"))
    cax = fig.add_axes([0.38, 0.115, 0.24, 0.025])
    grad = np.linspace(0, 100, 256)[None, :]
    cax.imshow(colour(grad, st)[0], aspect="auto", extent=[0, 100, 0, 1])
    cax.set_yticks([]); cax.set_xticks([0, 30, 50, 65, 80, 100])
    cax.set_xlabel("Growing conditions (same colours as the site): Poor → Very good", fontsize=10)
    fig.text(0.5, 0.015, "Conditions only. Never eat a wild mushroom based on this map, an app or an AI. Emergency 112 · Poison Centre 1401.",
             ha="center", fontsize=10, color="#8a2a1a")
    fig.subplots_adjust(left=0.01, right=0.99, top=0.92, bottom=0.17, wspace=0.03)
    OUT.mkdir(parents=True, exist_ok=True)
    out = OUT / f"compare_{day_iso}.png"
    fig.savefig(out, dpi=110)
    print(f"-> {out}")
    print(json.dumps({"live": stats[0], "staging": stats[1]}, indent=1))


if __name__ == "__main__":
    main()
