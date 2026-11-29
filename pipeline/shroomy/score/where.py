"""WHERE part of the forest x weather score (Tournament of Maps 🥈 "Mixed forest"). STAGING.

    where = (0.25 x temperature + 0.10 x tree cover + 0.40 x mixed forest) / 0.75        (0..1)

  temperature  = the map's 7-day temperature factor (scoring.yaml "temperature", the tuned 4-10 C band):
                 in practice "the right height for this time of year"
  tree cover   = tree map, share of the 250 m square under trees: 0 at 10%, full at 60%
  mixed forest = share of the canopy that is NOT pine (oak + other broadleaf): 0 at 0%, full at 40%

Tree data: data/<scoring.yaml where.trees_file> (bands tree_cover, pine, oak, other, 0..1). ONE-FILE SWAP:
replace that file with a newer tree map (same bands) and rebuild; nothing else changes.
Copied from the lab (shroomy-rnd site/pipeline/shroomy/score/where.py), same maths.
"""
import numpy as np
import rasterio

from .. import config
from . import factors as F


def trees_path():
    return config.DATA / config.load("scoring")["where"]["trees_file"]


def tree_layers(rows=None, cols=None):
    with rasterio.open(trees_path()) as s:
        d = {s.descriptions[i]: np.nan_to_num(s.read(i + 1)) for i in range(s.count)}
    for k in ("tree_cover", "pine", "oak", "other"):
        if k not in d:
            raise SystemExit(f"tree map {trees_path()} has no band '{k}' (needs tree_cover, pine, oak, other)")
    return {k: v[rows, cols] for k, v in d.items()} if rows is not None else d


def not_pine_share(trees):
    canopy = trees["pine"] + trees["oak"] + trees["other"]
    return np.where(canopy > 0, (trees["oak"] + trees["other"]) / np.maximum(canopy, 1e-9), 0.0)


def forest_factors(trees, W):
    """the two fixed forest layers (0..1): tree cover and mixed forest"""
    return {"tree_cover": F.ramp(trees["tree_cover"], *W["tree_cover_ramp"]),
            "mixed": F.ramp(not_pine_share(trees), *W["mixed_ramp"])}


def forest_part(forest, W):
    """the forest share of WHERE alone (0..1): tree cover and mixed forest with their own weights"""
    w = W["weights"]
    return (w["tree_cover"] * forest["tree_cover"] + w["mixed"] * forest["mixed"]) / (w["tree_cover"] + w["mixed"])


def where_score(f_temperature, forest, W):
    """0..1. f_temperature: the map's temperature factor (same shape as forest layers, or broadcastable)."""
    w = W["weights"]
    tot = w["temperature"] + w["tree_cover"] + w["mixed"]
    return (w["temperature"] * np.asarray(f_temperature) + w["tree_cover"] * forest["tree_cover"]
            + w["mixed"] * forest["mixed"]) / tot
