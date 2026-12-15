# Shroomy STAGING: running notes

Test copy of live (shroomymap.cy). **Nothing goes live without Real's yes.** Live and the lab are never touched.
Folder rule: work only inside `~/Desktop/WORK/Claude_Code`; the one exception is the robot copy in
`~/Library/Application Support/shroomy-staging-robot` (Real, 29 Nov 2026).

---

## 2026-11-29: staging set up, test 1 (forest × weather)
- Site `realexis.github.io/shroomy-staging` (repo `Realexis/shroomy-staging`, `main` + `gh-pages`). Hidden: noindex,
  STAGING label, no counter, no CNAME. Weather = live's published files (no Open-Meteo calls).
- Test 1: forest × weather score, first-rain clock (15 mm), new About (EN + GR). See README "What differs from live".
- First good autumn rain in Troodos this season: **1 Oct 2026** (rain memory before 12 Oct from the lab's saved weather).

## 2026-11-29: daily robot
- Timed job `local.shroomy.staging-daily`: **07:20, 09:20, 13:20, 19:20** Cyprus time (30 min after live's robot).
- Push guard: stops if any push address is not `Realexis/shroomy-staging`. Tested with a fake copy pointing at live: stopped.
- Test run through launchd on 29 Nov 13:13: published. It takes the newest `main` by itself.

## 2026-11-29: decisions (Real)
- **Colour levels: keep 45 / 65 / 80.** On a normal peak-season day only ~3% of forest is Good+ (2022–26, 4,000 random
  forest squares); a strong week like late Nov 2026 lights up ~10–20%, which is the weather part working. Good+ holds
  ~2× its share of finds, Very good ~4×. Script: `scripts/staging-levels.py`, picture `scripts/staging-levels-picture.py`.
- **Weather square size:** the model's own squares are ~9 km; we read it every 3 km (1,159 points, only 117 different
  rain series). About + replay note now say so (EN + GR).
- **Sharper temperature: tested, not worth it yet.** The score already corrects temperature to each 250 m square's height
  (−0.65 °C / 100 m, live and staging). Doing it at ~30 m for the close-up moves patches ±0.3 °C → score ±1.5 points
  (rarely >3), 3% of patches change rating word. Script: `scripts/staging-sharper.py`.
- **Sharper soil: tested, not worth it yet.** A terrain estimate (valleys / north-east slopes up to 20% wetter, ridges drier)
  moves soil water about ±5 points; still a guess on top of 3 km model blocks. Same script.
- **Finer rain: nothing usable yet.** CHIRPS v3 (~5 km, CC BY) arrives days late and its days are split from 5-day totals;
  finer Open-Meteo models don't clearly cover Cyprus; Dept. of Meteorology station feed (~58 stations, XML) has no reuse
  licence → would need DoM's OK. Kept the current rain.
- **Season replay button: built, then removed** (below).

## 2026-11-29: Season replay: built, then removed. Maybe later.
- A 4th replay button ("Season": the WHEN part per forest square, 1 Sep → today) was built and published, then removed
  the same day at Real's request: it was an extra idea, not part of the plan.
- Replay is back to Rain, Temperature, Soil, last 30 days (code identical to live's). Season code, text (EN + GR),
  data (`fr` in cells, `season_replay` in meta) and the mock-up script are gone. To rebuild later: commit `e3d240b`.

## Rule (Real, 29 Nov 2026)
- **Staging only gets changes that come from the tournaments or that Real asks for directly.** No extra ideas built
  without being asked; suggest them in words only.

## 2026-11-29: Tree map view (Real's ask)
- New button **🌲 Tree map** under "Weather replay": our own tree map (Canopy Atlas 2025) as 250 m squares,
  every square with 10%+ tree cover (48,908). Same tree file as the score, so the one-file swap updates it too.
- Colours: **pine green #1f7a4d, oak gold #e3a21a, other trees violet #7e57c2**; "All" blends them by each square's mix.
- Controls: All / Pine / Oak / Other (isolate one group), "Density" slider (10–80%, Real renamed it: hides thinner woods), "Colour strength"
  slider, "Only the map's forest squares" switch; tap or hover a square for its cover and pine / oak / other shares.
- Data: `web/public/data/trees.pmtiles` (~3.8 MB), made by `pipeline/shroomy/staging/trees.py` in the daily build.

## 2026-11-29: KNOWN PROBLEM: tree squares in the sea (to fix later)
- Real spotted it on the Tree map: some tree squares sit **in the sea**, off the coast. Seen off the north coast of
  Akamas / Polis bay (small green patches a few km offshore), west of the Akamas tip, and south of Paphos near the coast.
- So something is wrong in the tree data or how it is placed. Not investigated yet. Things to check then:
  1. sea pixels with tree cover in the 10 m file (no land mask before the 250 m summary)?
  2. a shift between the tree map's grid and the map's grid?
  3. satellite artefacts (sun glint, waves, clouds) read as trees?
- **Plan (Real):** fix it after the new, more detailed multi-year tree map arrives (another chat is making it). Check the
  new file for squares in the sea before swapping it in. Possible simple fix: drop tree squares that are not on land.
- The score is probably not affected much: it only colours the map's forest squares (all on land), but a coastal
  forest square could get wrong tree cover / mix from a bad pixel. Check this too.

## 2026-11-29: Year replay (Real's ask: "mushroom weather history")
- Replay button **🍄** (icon only, first in the row; Real changed it from "🍂 Year"): the growing-conditions score (same score and colours as today's map) every 2 weeks
  over the last 12 months: 27 frames, 52 weeks ago → today. Rain, Temperature, Soil unchanged (30 days).
- History store `data/staging/score_history.npz` (private): one score per forest square per day.
  - Past days (13 Nov 2025 → 28 Nov 2026) computed once from the lab's saved weather (same model, 128 points), same
    maths as today's score: `uv run python -m shroomy.staging.history --backfill ../../shroomy-rnd`. Copied to the robot.
  - Every daily build adds today's score (live's weather), so the frames fill with live's own weather from now on.
- Web file `history.pmtiles` (~6.5 MB, loads only when Year is opened). Island average by frame: Dec 2025 30 →
  Jan 2026 57 → summer 16 → Nov 2026 45.

## 2026-11-29: disk full → robot keeps going without the 50 m close-up
- At 14:37 the robot's 50 m close-up step failed: "database or disk is full" (1.3 GB free on the Mac).
- The robot now publishes without the 50 m close-up when that step fails (notification + log line). The site then
  shows the plain 50 m shade squares close up. Everything else updates as normal. Needs more free disk to come back.
- 14:57: disk freed by Real (18 GB) → 50 m close-up back. Map credit line (the "i") now also names our own tree map
  and the weather; the 2018 forest map stays credited ("Forest squares"), because it still decides which squares are forest.

## 2026-11-29: forest squares now from OUR tree map (Real's check list, item 1)
- Found: staging still took its forest squares from live's 2018 Copernicus map (only the tree MIX was ours). Fixed:
  forest = every 250 m square on land with 15%+ tree cover in our tree map (any trees): 39,094 squares, 37,243 scored
  (921 touch a reserve, 930 burned since 2018). Squares in the sea are dropped (land = height > 0.5 m).
- Live's weather moved onto the new squares: exact for the 33,741 that are also live's squares; new ones from the
  4 nearest live squares, height-corrected (check: 95% within 0.07 C of live's own value). Rain/soil/road distances
  only for live's squares (card leaves them out otherwise).
- Card tree label from our tree map (biggest group; black pine from 1,273 m). 2018 forest map and the rock map are no
  longer used: removed from About and credits. Tag before the switch: `staging-before-forest-switch`.

## 2026-11-29: cleanup (Real's list) — tag `staging-before-cleanup-run` before it
- Site: scores for 2 days (today + tomorrow fallback) instead of 8; square files (map, year, trees) to zoom 12;
  the 50 m shade file is no longer published or loaded: a close-up tap reads the patch number from the 50 m map
  (exact colour -> number, WebGL). Close-ups download ~75% less (zoom 12 view: 4.3 MB shade + 0.9 MB map -> 0.9 MB).
- Robot: weekly reset of the site branch history (force-push to the staging site branch only), deletes its build
  folder after publishing.
- Code: old six-part score, habitat building, previews, rain-station experiments, old tests, settings and text
  removed. Weather download and everything needed to run on our own kept (README "Before going live").
- 16:01 (Real): Full map button removed (?full=1 still works for screenshots); colour key titles 'Growing conditions' (no 'today' / 'that day'); smaller 'Reserve: closed' line.
- 16:12 (Real): replay colour keys just 'Rain' / 'Temperature' / 'Soil wetness'; location button bottom-right (above the phone panel; CSS now wins over MapLibre's bottom: 0); 🍄 note shortened to 2 lines so the panel keeps its height.
- 16:34 (Real): ⓘ credits box removed; one small '© OpenStreetMap · Credits' line (bottom left) links to the About credits, because the OSM licence (ODbL) needs a visible credit on the map. Location button now right above the panel.

## 2026-11-29: Tree map view: built, then removed. Maybe later.
- Real: "a nice idea for a later time". Removed the 🌲 Tree map button, its map layer, controls, colour key, text
  (EN + GR), `pipeline/shroomy/staging/trees.py` and `data/trees.pmtiles`. To bring it back: tag `staging-with-tree-map`.
- Kept: our tree map itself (`data/processed/trees_250m.tif`), which the forest squares and the score use.
- Weather replay unchanged (🍄 year, Rain, Temperature, Soil).

## 2026-11-29: Shade replay layer: built in a local copy, archived (Real: "kinda lame")
- Never online. Code saved as a patch + notes + one picture in `docs/archive/shade-layer/` (how to bring it back there).
- The local copy `shroomy-shade` (646 MB incl. copied tools, 73 MB data, 22.9 MB shade tiles) was deleted.
- 20:21 (Real): credit line smaller (9 px), bottom right under the location button; new 🏠 'whole island' button bottom left (computers: beside the location button) zooms back to the start view.
- 20:24 (Real): 🏠 now returns to exactly the opening view (saved centre + zoom), not a new fit around the panel.

## 2026-11-29 20:30: BACKUP (Real: "I really like what we have now")
- GitHub tags: code `backup-2026-11-29`, published site `site-backup-2026-11-29` (kept after the weekly history reset).
- Local backup (81 MB): `~/Desktop/WORK/Claude_Code/backups/shroomy-staging-2026-11-29/` = `code.bundle` (main + tags),
  `site.bundle` (the site as online), `private-data/` (tree map, heights, rain memory, year history), `README.md` (restore).
  Both bundles tested: they clone and open.

## 2026-11-29/30: UX refinements (branch `ux`, made in the UX test copy realexis.github.io/shroomy-ux; Real: "bring back")
Tested by Real on the phone at realexis.github.io/shroomy-ux (it reads staging's own data). Tag before: `before-ux-panel-2026-11-29`.
- **Panel tucks away with the zoom** (`web/src/ui/tuck.ts`): whole island = as before; zooming in pushes the panel
  down step by step until only the date + Weather replay / Mushroom cards show; map buttons ride along; soft spring
  when the gesture ends; handle tab / drag / flick / tap brings it up (stays up while zooming until closed or back at
  the whole island). Transforms only; "reduce motion" = fade. Zoomed in, a tapped square's card slides in from below
  and stays down with its top two boxes (bar + rating); tap the rating or the tab for the whole card.
- **Card order** (250 m and 50 m): rating, No rakes, Drive there + Share, trees/altitude/nearest, in season, clock.
  No "This 50 m patch… Its 250 m square…" line. Colour key close up without "50 m patches · shade counted in";
  phones keep the key while the card is down.
- Computers: 🏠 sits on the left beside the colour key.
- **About rewritten** (Real's text, EN + EL); "Where the data comes from" moved above Full credits; shade line
  "Close up, shady slopes and valleys score a bit higher." Word check (`web/scripts/check-words.mjs`) now allows the new
  Greek "never shows … whether it can be eaten" sentence instead of the old one.
- **Shade kept** in the 50 m close-up (heat50, unchanged).
- **Tree words:** card label 3 = "Broadleaf trees (likely)" / "Πλατύφυλλα δέντρα (πιθανόν)"; tips and credits make no
  oak claims (`config/sources.yaml`). `en.ts`/`el.ts` also map the OLD credit texts to the new ones until the data is
  rebuilt; remove those aliases after the first robot run.
- **Clean-up:** `staging/build.py` publishes only the card's inputs (rain_30d_mm, t7_mean_c, soil_percentile,
  frost_days + tree/first-rain extras; cells_info.bin −0.6 MB), drops meta clock / water_gate / season_share /
  public_hexagon_resolution / general_map_trees, rain.geojson keeps only d/t/m (−24 KB). No empty
  maplibre-gl-shared.mjs. Greek pages link ../brand and ../site.webmanifest (no el/brand copy; `staging-daily.sh`
  excludes them). Old six-part score functions + their tests removed (58 tests pass). Unused logos and text removed.
- Test copy only (harmless here): `VITE_UX` label, `scripts/ux-publish.sh`, `VITE_DATA_PROXY` dev proxy in vite.config.ts.

## 2026-11-30: GO-LIVE PREP (Real: do NOT switch until "go live")
- Own weather: Open-Meteo ECMWF IFS, live's 1,159 points; first full download ~3,229 calls, then ~1,160 a day.
  Robot published 12:32 on its own weather. Past rain identical to live; today/forecast differ (later forecast run).
- Made automatic: burned-forest outlines every Monday (`data/processed/effis_burned_areas.geojson`, used instead of the
  committed file); weather run files older than 14 days deleted.
- Checklist, switch plan and undo: `GO-LIVE.md`. Tag before: `before-own-weather-2026-11-30`.

## 2026-11-30: UX merged into staging (Real). Tag before: `before-ux-merge-2026-11-30`.
- build.py: own weather kept; the UX clean-up (rain.geojson d/t/m only, no old meta fields) applied to it.

## 2026-11-30 ~12:55: WENT LIVE (Real: "GO LIVE")
- Tags `live-before-switch-2026-11-30` (shroomy gh-pages 4e29cad, cyprus-mushroom-finder lab 65c4062). Old robot booted out + disabled.
- Staging robot step 6 published shroomymap.cy (gh-pages 3f579cd) at 12:52; switch file `live-on` in the robot folder. Undo: GO-LIVE.md.

## 2026-12-15: Amanita proxima is now Deadly (was Toxic). LIVE 16:09 (Real: "Yes, go live")
- A reader's comment on Real's Facebook post. Sources and caveat: `config/lookalikes.yaml`; still to confirm: docs/TODO-facts.md L5.
- Deadly count 4 -> 5 on all 6 cards (counted by the code). Card text unchanged. Commit 2bc54b6, robot run 49558983972 (shroomy-robot).
- Undo: tag `before-proxima-deadly-2026-12-15` (code here, and gh-pages of Realexis/shroomy). Lite and Lab still say Toxic.
