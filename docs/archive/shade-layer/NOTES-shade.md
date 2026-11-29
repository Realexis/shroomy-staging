
## 2026-11-29: SHADE replay layer (Real's direct ask) — LOCAL COPY ONLY (`shroomy-shade`, no remote)
- New replay button **🌥 Shade** next to Rain, Temperature, Soil: shade on the forest floor, day by day, last 30 days,
  50 m squares, the map's own forest squares. Label: "Shade on the forest floor, from the sun's angle, the hills, the
  trees and the clouds. An estimate." EN + GR. **Not in the score** (own settings `config/shade.yaml`; score code untouched).
- Maths `pipeline/shroomy/staging/shade.py`: light = trees × [(1 − cloud) × direct sun + sky light(cloud)].
  Direct sun: the sun's real path every 20 min, slope + facing, hill shadows up to 8 km (25 m Copernicus DEM → 50 m).
  Clear-sky strength: Meinel + Kasten & Young air mass. Clouds: Kasten & Czeplak (1980). Trees: crowns pass 22% of the
  light (Beer–Lambert, leaf area 3: [DRAFT]); our tree map's 250 m tree cover. Shade % = 1 − light / clear 21 June, open flat.
- Clouds `pipeline/shroomy/staging/clouds.py`: live's files have NO cloud cover → Open-Meteo ECMWF IFS hourly
  `cloud_cover`, 140 points (one per 9 km block with forest), mean of 08:00–16:00. First 30 days: **300 calls**
  (Real's OK, 29 Nov 15:55, shared counter). Keeping it going: **140 calls a day** (1 new day per point).
- Build `pipeline/shroomy/staging/shade_build.py` → `web/public/data/shade/d00..d29.pmtiles` (WebP tiles, zoom 7–12)
  + `web/public/data/shade.json` (island average shade + cloud per day, colour stretch). Sun + hills every 5 days, blended.
- Colours: numbers stay real; the colour scale is stretched to the window's range (1st–99.5th percentile, same for all
  30 days), legend shows the real % at both ends + "Colours stretched for this time of year." (Real).
- Still pictures (Troodos, summer/winter, sunny/cloudy): `scripts/shade-preview.py` → `data/shade/preview_troodos.png`.
- Built 29 Nov 16:09: 30 days 31 Oct → 29 Nov, **22.9 MB** (WebP quality 60; 28.7 MB at 80). One day ≈ 0.4–1.0 MB for the
  whole island; the browser only loads the pieces in view. Island average shade 78–93%; colour stretch 55–100%.
  Sunniest 23 Nov (4% cloud, 78% shade), cloudiest 26 Nov (97% cloud, 93% shade).
- Web: `web/src/map/layers.ts` (30 raster layers, all loaded, only the day shown visible), `ui/controls.ts` (5th button;
  5 buttons → icon above word), `ui/legend.ts` (real % at the ends + note), `main.ts` (reads data/shade.json), i18n EN + EL.
- Clouds were fetched once at 15:55 (away from robot times). No daily job set up: keeping the replay going = 140 calls/day.
