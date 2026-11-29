# ShroomyMap STAGING (test copy)

A copy of the live ShroomyMap site (growing **conditions** for wild mushrooms in Cyprus forests), where
changes are tested before Real approves them for the live site. **Nothing here goes live without Real's yes.**

- Copied from the live code: repo `cyprus-mushroom-finder`, branch `lab`, commit `65c4062` (26 Nov 2026).
- Served by GitHub Pages from this repo's `gh-pages` branch. Hidden: `noindex` on every page, no links to it,
  a "STAGING – test copy" label on top, no visit counter, no domain file (CNAME).
- Safety stays exactly as live: *Conditions only. Never eat a wild mushroom based on this map, an app or an AI.*
  Emergency 112 · Poison Centre 1401.

## Same weather as live, no weather calls
The daily build (`scripts/staging-daily.sh`) downloads live's **published** map files for today and uses live's own
numbers for every square (7-day temperature, frost days, rain, soil, shade) and live's rain at every weather point.
It makes **no Open-Meteo calls**, so it never touches live's weather allowance. If live has not published today yet,
it stops and tries again later.

## What differs from live (test 1, 29 Nov 2026)
1. **Score = forest × weather** (lab Tournament of Maps): `100 × WHERE × (0.5 + 0.5 × WHEN)`.
   - WHERE = (0.25 temperature 4–10 °C + 0.10 tree cover + 0.40 mixed forest) / 0.75 — `pipeline/shroomy/score/where.py`
   - WHEN = (season × altitude + first-rain window) / 2 — `pipeline/shroomy/score/when.py`
   - First-rain window: the season's first 3-day rain of 15 mm+ since 1 Sep; rises from 1 week after, full to day 75,
     fades over 30 days. Settings: `config/scoring.yaml` (`where:`, `when:`, temperature band, water gate off).
2. **Forest squares from our own tree map** (Real, 29 Nov): every 250 m square on land with 15%+ tree cover
   (`scoring.yaml where.forest_min_cover`, `pipeline/shroomy/staging/forest.py`). The 2018 Copernicus forest map is not
   used. Live's weather is moved onto these squares (exact where they are also live's squares; else from the 4 nearest,
   height-corrected). Burned forest since 2018 and nature reserves: same rules as live. Heights:
   `data/processed/elev_250m.tif` from the site's terrain tiles (`python -m shroomy.staging.forest --elevation`).
3. **Tree data**: our own tree map (Canopy Atlas tree mix 2025, 250 m summary). **One-file swap**: replace
   `data/processed/trees_250m.tif` (bands tree_cover, pine, oak, other) and rebuild. Path in `scoring.yaml where.trees_file`.
4. **Mushroom clock**: "First good autumn rain here: [date]. Mushrooms usually follow 1–3 weeks later." (15 mm),
   and in the side panel "First good autumn rain in Troodos: [date]…".
5. **Square card**: "Why this score" shows Where (trees, temperature) and When (season, first rain); rain and soil
   as information.
6. **About** (English + Greek): how the map works, our own tree map, sources, limits. Credits for the tree map's
   sources added (`config/sources.yaml`).

## Rain memory back to 1 September
Live's rain memory starts on 12 Oct, after this autumn's first soaking rain (~1 Oct). Staging keeps live's
published past rain each day (`data/staging/rain_live.npz`) and fills the days before it from the lab's saved
weather (same model, 128 points): `uv run python -m shroomy.staging.rain --backfill ../../shroomy-rnd`.

## Daily robot
Timed job `local.shroomy.staging-daily` runs `~/Library/Application Support/shroomy-staging-robot/repo/scripts/staging-daily.sh`
at **07:20, 09:20, 13:20, 19:20** Cyprus time (30 min after live's robot). It takes the newest `main` from this repo,
builds, checks, and pushes `gh-pages` of THIS repo only (push guard: it stops if any address is not
`Realexis/shroomy-staging`). Log: `~/Library/Application Support/shroomy-staging-robot/run.log`.
Set up / repair: `bash scripts/staging-robot-setup.sh`. Off: `launchctl bootout gui/$(id -u)/local.shroomy.staging-daily`.
A manual run from this folder needs `MANUAL=1`.

## Run
    cd pipeline && uv run python -m shroomy.staging.build      # data (needs today's live update)
    uv run python ../scripts/lab-heat50.py                     # 50 m close-up map
    uv run python ../scripts/staging-compare.py                # live vs staging picture -> data/compare/
    bash scripts/staging-daily.sh                              # everything + check + publish
    bash scripts/staging-check.sh                              # before EVERY push

Private (never in git): `data/` (tree map, rain memory, live's downloaded files, pictures), `web/public/data|tiles`.

## Before going live
**Before going live: switch weather from live's files to our own download.**
Staging now borrows live's weather each morning (`pipeline/shroomy/staging/build.py` reads shroomymap.cy/data).
When staging becomes the live site it must run on its own. Kept for that (do not delete):
- weather download: `pipeline/shroomy/daily.py`, `weather/` (fetch, history, points, openmeteo), `shelf.py`,
  `config/weather.yaml` (call budget). `daily.py` makes `data/processed/weather/run_<day>.npz`; `staging/build.py`
  then has to read the temperature, frost days and rain from that run instead of live's files.
- rain memory: `staging/rain.py` (+ `data/staging/rain_live.npz`, `backfill_rain.npz`).
- source downloads and exports the site needs: `habitat/fetch.py` (reserves, heights…), `habitat/burns.py`,
  `export/roads.py` (track / road distances on the card), `export/shade50.py` + `habitat/terrain.py` +
  `export/hotspots.py` (50 m shade for the 50 m map), `export/terrain.py` (terrain tiles), `export/species.py`.
- nature reserves: staging uses live's `data/reserves.geojson`; keep a copy of our own before going live.

## Cleanup (29 Nov 2026)
Removed (tag `staging-before-cleanup-run` has everything): the old six-part score (`score/today.py`, `clock.py`,
`export/web.py`, `summary.py`), old habitat building (`habitat/build.py`), previews, rain-station experiments,
`backtest_v1.py`, their tests and settings, old card text (six bars, water gate, old clock), finished analysis
scripts and live's old planning docs. Site: 2 days of scores (not 8), square files to zoom 12, and no 50 m shade
file online: a close-up tap reads the patch number from the 50 m map itself (`web/src/map/heat50.ts`).
