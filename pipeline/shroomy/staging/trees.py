"""STAGING: the Tree map view (Real's ask, 29 Nov 2026): our own tree map of Cyprus as 250 m squares.

From the same tree file the score reads (scoring.yaml where.trees_file), so the one-file swap updates this map too.
Every 250 m square with 10%+ tree cover -> web/public/data/trees.pmtiles (layer "trees"), properties:
  c  tree cover, % of the square under trees
  p, o, x  share of the trees that is pine / oak / other trees, % (they add up to 100)
  f  1 = one of the map's forest squares (the ones the score colours), else 0
The file's bands are amounts (tree cover x share), so shares = band / (pine + oak + other).
"""
import json

import numpy as np
from pyproj import Transformer

from .. import config
from ..export.files import _write_geojson, write_pmtiles
from ..score import where as WH

MIN_COVER = 0.10


def export(public, g, forest_rows, forest_cols):
    d = WH.tree_layers()
    cover = d["tree_cover"]
    tot = d["pine"] + d["oak"] + d["other"]
    rows, cols = np.nonzero((cover >= MIN_COVER) & (tot > 0))
    forest = np.zeros(cover.shape, bool)
    forest[forest_rows, forest_cols] = True
    to_ll = Transformer.from_crs(g.crs, "EPSG:4326", always_xy=True)
    feats = []
    for r, c in zip(rows, cols):
        t = tot[r, c]
        p, o = d["pine"][r, c] / t, d["oak"][r, c] / t
        pp, oo = int(round(p * 100)), int(round(o * 100))
        x0 = g.west + c * g.res; y1 = g.north - r * g.res
        xs, ys = to_ll.transform([x0, x0 + g.res, x0 + g.res, x0, x0], [y1, y1, y1 - g.res, y1 - g.res, y1])
        feats.append({"type": "Feature",
                      "properties": {"c": int(round(cover[r, c] * 100)), "p": pp, "o": oo, "x": max(0, 100 - pp - oo),
                                     "f": int(forest[r, c])},
                      "geometry": {"type": "Polygon", "coordinates": [list(zip(xs, ys))]}})
    gj = public / "trees.geojson"
    _write_geojson(gj, feats)
    write_pmtiles(gj, public / "trees.pmtiles", "trees", 6, 12)   # zoom 12 is enough for 250 m squares
    gj.unlink()
    dom = np.argmax(np.stack([d["pine"], d["oak"], d["other"]]), axis=0)[rows, cols]
    info = {"squares": int(len(rows)), "min_cover_pct": int(MIN_COVER * 100),
            "mostly": {"pine": int((dom == 0).sum()), "oak": int((dom == 1).sum()), "other": int((dom == 2).sum())},
            "name": config.load("scoring")["where"]["trees_name"]}
    print(f" - tree map: {info['squares']:,} squares with {info['min_cover_pct']}%+ tree cover "
          f"(mostly pine {info['mostly']['pine']:,}, oak {info['mostly']['oak']:,}, other {info['mostly']['other']:,})")
    return info


if __name__ == "__main__":
    print(json.dumps({"doc": __doc__}))
