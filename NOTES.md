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
- **Season replay button: built** (below).

## 2026-11-29: Season replay button
- 4th button in the weather replay: **Season** = the WHEN part per 250 m forest square, 1 September → today.
- Each square carries one number `fr` (its first-rain day from 1 Sep) in `cells.pmtiles`; the map works WHEN out per day
  from it + `meta.season_replay` (season table, window 7/14/75/105 days, island average per day for the bars).
- Rain, Temperature and Soil unchanged (30 days). Switching keeps the date when it is on both timelines.
