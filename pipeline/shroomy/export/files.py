"""Small helpers that write the site's files (were in the old export/web.py, kept for staging and for going live)."""
import json
import shutil
import subprocess
from pathlib import Path


def _rnd(o, nd):
    if isinstance(o, float):
        return round(o, nd)
    if isinstance(o, (list, tuple)):
        return [_rnd(x, nd) for x in o]
    if isinstance(o, dict):
        return {k: _rnd(v, nd) for k, v in o.items()}
    return o


def _write_geojson(path, features, ndigits=5):
    path.write_text(json.dumps({"type": "FeatureCollection", "features": _rnd(features, ndigits)},
                               separators=(",", ":")))


def write_pmtiles(geojson: Path, out: Path, layer: str, minzoom: int, maxzoom: int):
    """GeoJSON -> vector PMTiles. tippecanoe when installed (your Mac), else GDAL's PMTiles
    driver bundled with pyogrio (the daily robot has no tippecanoe)."""
    if shutil.which("tippecanoe"):
        subprocess.run(["tippecanoe", "-q", "-f", "-o", str(out), "-l", layer, f"-Z{minzoom}", f"-z{maxzoom}",
                        "--no-feature-limit", "--no-tile-size-limit", "--simplify-only-low-zooms",
                        "--detect-shared-borders", str(geojson)], check=True)
        return
    import pyogrio
    out.unlink(missing_ok=True)
    df = pyogrio.read_dataframe(geojson)
    pyogrio.write_dataframe(df, out, driver="PMTiles", layer=layer,
                            dataset_options={"MINZOOM": str(minzoom), "MAXZOOM": str(maxzoom),
                                             "MAX_SIZE": "2000000", "MAX_FEATURES": "500000"})


def public_credits(sources: dict) -> list:
    """Credits for the About page. Sources marked `public: false` (saved privately, not used by
    the site, licence not cleared) are left out."""
    return [{"name": v["name"], "credit": v["credit"], "licence": v["licence"],
             "status": v["licence_status"], "use": v.get("use", "")}
            for v in sources.values() if isinstance(v, dict) and "credit" in v and v.get("public", True)]
