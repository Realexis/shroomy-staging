"""STAGING: the forest squares come from OUR tree map (Real, 29 Nov 2026), not from the 2018 Copernicus forest map.

A 250 m square is forest when, in our tree map (scoring.yaml where.trees_file; the one-file swap):
  - trees cover at least where.forest_min_cover (15%) of it (any trees: pine, oak or other), and
  - it is on land (height above 0.5 m in data/processed/elev_250m.tif). This also drops the tree squares that the tree
    map puts in the sea (NOTES.md, known problem).
Same rules as live for the rest:
  - burned forest: a square more than half burned since 2018 (EFFIS, config/effis_burned_areas.geojson; live's own
    code, habitat/burns.py) is not scored. Our tree map only half-sees fires since 2019 (its tree height is 2018-19).
  - nature reserves: a square touching a reserve (live's published reserves.geojson) is closed (score 0, no pin).
  - height bands: scoring.yaml habitat.altitude_bands (low / mid / high).
Likely tree for the card (codes as live): the biggest group in the square: pine -> black pine (2) at 1,273 m and above
(the tree map's own pine split), else Calabrian pine (1); oak -> golden oak (3); other trees -> "Other broadleaf" (4);
burned -> 6 (recent) / 7 (older), as live.

The 250 m height grid is made once from the site's own terrain tiles (terrarium PNG, Copernicus DEM):
    uv run python -m shroomy.staging.forest --elevation <terrain.pmtiles>
"""
import io
import json
import math
import subprocess
import sys
from datetime import date
from pathlib import Path

import numpy as np
import rasterio
from pyproj import Transformer

from .. import config
from ..grid import habitat_grid
from ..score import where as WH

ELEV = config.PROCESSED / "elev_250m.tif"
BLACK_PINE_FROM_M = 1273          # the tree map's own pine split (README: GBIF P. nigra vs P. brutia, 50/50 point)


def make_elevation(terrain: Path, z: int = 12):
    """250 m mean height grid from terrarium tiles (3 x 3 samples per square)."""
    g = habitat_grid()
    to_ll = Transformer.from_crs(g.crs, "EPSG:4326", always_xy=True)
    off = (np.arange(3) + 0.5) / 3
    rr, cc = np.meshgrid(np.arange(g.height), np.arange(g.width), indexing="ij")
    xs = g.west + (cc[..., None, None] + off[None, None, None, :]) * g.res
    ys = g.north - (rr[..., None, None] + off[None, None, :, None]) * g.res
    xs, ys = np.broadcast_arrays(xs, ys)
    lon, lat = to_ll.transform(xs.ravel(), ys.ravel())
    n = 2 ** z
    px = (np.asarray(lon) + 180) / 360 * n * 256
    py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n * 256
    tx0, ty0, tx1, ty1 = int(px.min() // 256), int(py.min() // 256), int(px.max() // 256), int(py.max() // 256)
    from PIL import Image
    mosaic = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256), "float32")
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            r = subprocess.run(["pmtiles", "tile", str(terrain), str(z), str(tx), str(ty)], capture_output=True)
            if r.returncode == 0 and r.stdout:
                a = np.asarray(Image.open(io.BytesIO(r.stdout)).convert("RGB"), "float64")
                mosaic[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = \
                    a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    v = mosaic[(py - ty0 * 256).astype(int), (px - tx0 * 256).astype(int)].reshape(g.height, g.width, 9)
    elev = v.mean(axis=2).astype("float32")
    ELEV.parent.mkdir(parents=True, exist_ok=True)
    with rasterio.open(ELEV, "w", driver="GTiff", width=g.width, height=g.height, count=1, dtype="float32",
                       crs=g.crs, transform=g.transform, compress="deflate") as d:
        d.write(elev, 1)
        d.set_band_description(1, "elevation_m")
    print(f"250 m heights -> {ELEV} (max {elev.max():.0f} m)")


def squares(reserves_geojson: Path, today: str):
    """The forest squares (row-major order) and what the map and the card need about each."""
    S = config.load("scoring")
    g = habitat_grid()
    if not ELEV.exists():
        raise SystemExit(f"no 250 m heights: uv run python -m shroomy.staging.forest --elevation <terrain.pmtiles>")
    with rasterio.open(ELEV) as s:
        elev = s.read(1)
    t = WH.tree_layers()
    tot = t["pine"] + t["oak"] + t["other"]
    cover = t["tree_cover"]
    forest = (cover >= S["where"]["forest_min_cover"]) & (tot > 0) & (elev > 0.5)
    rows, cols = np.nonzero(forest)
    n = len(rows)
    el = elev[rows, cols]
    ab = S["habitat"]["altitude_bands"]
    band = np.where(el >= ab["high_min_m"], 3, np.where(el >= ab["mid_min_m"], 2, 1)).astype(int)
    grp = np.argmax(np.stack([t["pine"], t["oak"], t["other"]]), axis=0)[rows, cols]
    tree = np.select([grp == 0, grp == 1], [np.where(el >= BLACK_PINE_FROM_M, 2, 1), 3], 4).astype(int)
    # burned since 2018 (live's rule and code)
    from ..habitat import burns
    bc = S["habitat"]["burned"]
    burned = np.zeros(n, bool)
    if bc.get("enabled"):
        share, latest = burns.burned_layer()
        burned = share[rows, cols] > bc["min_fraction"]
        day = date.fromisoformat(today)
        recent = np.array([burned[k] and day <= burns.morel_until(date.fromordinal(int(latest[rows[k], cols[k]])), bc["morel_springs"])
                           for k in range(n)])
        tree = np.where(burned, np.where(recent, 6, 7), tree)
    # nature reserves: a square touching one is closed
    from shapely.geometry import box, shape
    from shapely.ops import transform as stransform
    from shapely.strtree import STRtree
    to_utm = Transformer.from_crs("EPSG:4326", g.crs, always_xy=True).transform
    polys = [stransform(to_utm, shape(f["geometry"])) for f in json.loads(Path(reserves_geojson).read_text())["features"]]
    tree_idx = STRtree(polys)
    boxes = [box(g.west + c * g.res, g.north - (r + 1) * g.res, g.west + (c + 1) * g.res, g.north - r * g.res) for r, c in zip(rows, cols)]
    hit = tree_idx.query(boxes, predicate="intersects")
    closed = np.zeros(n, bool); closed[np.unique(hit[0])] = True
    general = ~burned & ~closed
    return {"rows": rows, "cols": cols, "elev": el, "band": band, "tree": tree, "closed": closed,
            "general": general, "burned": burned, "g": g}


def make_points(habitat_tif: Path):
    """Save live's 3 km weather points (one per 3 km block with land, at its land's middle; weather/points.py)
    from live's habitat file, so our own weather download asks for exactly the same places as live."""
    from ..weather import points as WP
    with rasterio.open(habitat_tif) as s:
        land = s.read(list(s.descriptions).index("land_fraction") + 1) > 0.5
    g = habitat_grid()
    k = int(config.load("region")["grids"]["weather_m"] / g.res)
    t = WP._to_table(WP.block_points(land, k), g)
    WP.POINTS.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(WP.POINTS, **t)
    print(f"{len(t['x'])} weather points -> {WP.POINTS}")


def make_shade(shade50: Path):
    """250 m square shade (0..1) = the mean of its 50 m terrain-shade squares (the site's shade50 tiles), for the
    50 m map's shade step (scripts/lab-heat50.py). Made once: terrain does not change."""
    import subprocess, tempfile
    g = habitat_grid()
    te = [g.west, g.north - g.height * g.res, g.west + g.width * g.res, g.north]
    with tempfile.TemporaryDirectory(dir=config.DATA) as t:
        t = Path(t)
        subprocess.run(["ogr2ogr", "-q", "-f", "GPKG", "-nln", "x", "-t_srs", g.crs, str(t / "s.gpkg"), str(shade50), "hotspots"], check=True)
        subprocess.run(["gdal_rasterize", "-q", "-l", "x", "-a", "sh", "-te", *map(str, te), "-tr", "50", "50", "-ot", "Float32",
                        "-a_nodata", "-1", "-init", "-1", str(t / "s.gpkg"), str(t / "s.tif")], check=True)
        with rasterio.open(t / "s.tif") as r:
            a = r.read(1)
    a = np.where(a >= 0, a / 100.0, np.nan).reshape(g.height, 5, g.width, 5)
    import warnings
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        sq = np.nanmean(a, axis=(1, 3)).astype("float32")
    out = config.PROCESSED / "shade_250m.tif"
    with rasterio.open(out, "w", driver="GTiff", width=g.width, height=g.height, count=1, dtype="float32", crs=g.crs,
                       transform=g.transform, compress="deflate", nodata=np.nan) as d:
        d.write(sq, 1); d.set_band_description(1, "shade")
    print(f"250 m shade (mean of 50 m) -> {out}, {np.isfinite(sq).sum():,} squares")


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "--points":
        make_points(Path(sys.argv[2]))
    elif len(sys.argv) >= 3 and sys.argv[1] == "--shade":
        make_shade(Path(sys.argv[2]))
    elif len(sys.argv) >= 3 and sys.argv[1] == "--elevation":
        make_elevation(Path(sys.argv[2]))
    else:
        print(__doc__)
