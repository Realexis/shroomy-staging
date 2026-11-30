# GO-LIVE PLAN: staging replaces the live site (shroomymap.cy)

**Status: LIVE since 30 Nov 2026 ~12:55 (Real: "GO LIVE").** What was done:
- Tags `live-before-switch-2026-11-30`: `Realexis/shroomy` gh-pages `4e29cad` (the old site) and
  `Realexis/cyprus-mushroom-finder` lab `65c4062` (the old code).
- Old robot stopped AND disabled (so a restart does not bring it back):
  `launchctl bootout gui/$(id -u)/local.shroomy.lab-daily` + `launchctl disable gui/$(id -u)/local.shroomy.lab-daily`.
- Staging robot step 6 (`scripts/staging-daily.sh`, `publish_live`) publishes the live build; it runs only while the
  switch file `~/Library/Application Support/shroomy-staging-robot/live-on` exists.

### UNDO NOW (about 5 minutes)
1. `rm "$HOME/Library/Application Support/shroomy-staging-robot/live-on"` (staging robot stops publishing live).
2. Old site back as a new commit (no force-push):
   `cd "$HOME/Library/Application Support/shroomy-staging-robot/repo/data/staging/live-site" && git fetch -q origin gh-pages --tags && git reset -q --hard origin/gh-pages && git rm -rq . && git checkout live-before-switch-2026-11-30 -- . && git commit -qm "Back to the old site" && git push -q origin HEAD:gh-pages`
3. Old robot back: `launchctl enable gui/$(id -u)/local.shroomy.lab-daily && launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/local.shroomy.lab-daily.plist`
   (its next run, or `FORCE=1 bash "$HOME/Library/Application Support/shroomy-lab-robot/repo/scripts/lab-daily.sh"`, updates live as before).


## 1. Own weather (done)
- Staging downloads its own weather: Open-Meteo, ECMWF IFS, the same 1,159 points as live (made from live's land mask).
- Rain memory (`data/staging/rain_live.npz`, back to 1 Sep), the first-rain date and the year history
  (`data/staging/score_history.npz`, 27 frames from 1 Dec 2025) were copied over, so nothing starts from zero.
- Comparison with live, 30 Nov (`scripts/staging-vs-live.py`, `data/compare/weather_vs_live_2026-11-30.json`):
  - past 29 days of rain at all 1,159 points: **identical** (100%);
  - past temperature and soil: identical at 97% of values, the rest differ by at most 0.7 °C / 7%;
  - today and the next days: different, because live downloaded at 07:52 and staging at 12:17 (Cyprus time) and got
    a newer forecast run (today's island rain: live 17.1 mm, staging 14.2 mm). Per square this shows as a 30-day
    rain difference of ~3 mm (median) and 7-day temperature within 0.2 °C. Frost days: identical.
  - The fair test is the next normal morning, when both robots download within 30 minutes of each other.
- Calls a day (free limit 10,000):
  - one full download (first day or after a gap): ~3,230;
  - normal day: ~1,160 per robot. While live and staging both run: ~2,320 (plus Shroomy Lite's robot, if on:
    ~3,500). After the switch: ~1,160. Re-runs on the same day cost nothing (today's file is reused).

## 2. Everything updates by itself (staging robot, 07:20 / 09:20 / 13:20 / 19:20)
Automatic every day: weather download, score, both maps (250 m squares + 50 m close-up), year history, 30-day weather
replay, rain memory and first-rain date, the mushroom clock line, the About page "Weather update used" date,
the safety check before every publish, code updates (the robot takes the newest code itself).
Made automatic now (was by hand):
- **Burned forest outlines** (EFFIS fires): were downloaded by hand (last 13 Nov, live the same). Now refreshed every
  Monday; if EFFIS is down, the saved outlines stay in use.
- **Old weather files**: kept growing (~0.4 MB a day). Now only the last 14 days are kept.
Fixed on purpose (do not change by themselves): tree map, heights, terrain shade, weather points, soil normals,
roads, nature reserves. They only change when we decide.
Needs the Mac: the robot runs on this Mac. Asleep: the update runs when it wakes. Switched off: at the next of
the 4 daily times after it is on.

## 3. Launch checklist
| Check | Result |
|---|---|
| Safety banner exactly as live, English and Greek | YES (same text, checked on both sites) |
| 112 · 1401 button, English and Greek | YES |
| No exact find spots in the repo or the site | YES (check script + manual search) |
| All pages load, phone and computer, English and Greek, no errors | YES (map, card, replay, About; no console errors) |
| Daily robot runs on its own weather | YES (published 30 Nov 12:32 with "own" weather) |

At switch time, REMOVE: the purple "STAGING – test copy" label (`VITE_STAGING=1`), noindex (`VITE_NOINDEX=1`),
the counter-off flag (`VITE_COUNTER=off`).
ADD: the domain file `CNAME` = `shroomymap.cy`, the visit counter (on by default when the flag is removed),
search indexing (no noindex, like live), `VITE_SITE_URL=https://shroomymap.cy/` (share picture).

## 4. Switch plan
### How the domain moves: it does not need to
Live is the GitHub Pages site of repo `Realexis/shroomy` (branch `gh-pages`) with the domain `shroomymap.cy` and HTTPS
set there. We publish the new site **into that same repo and branch**. Domain, HTTPS certificate and DNS stay
exactly as they are: no waiting, no certificate warning.

### Steps (about 15 minutes)
1. **Tag live** (the undo point): tag `live-before-switch-<date>` on the current `gh-pages` commit of
   `Realexis/shroomy` (today `4e29cad`) and on the live source; push the tags.
2. **Stop the old live robot**: `launchctl bootout gui/$(id -u)/local.shroomy.lab-daily` (its files stay, for undo).
3. **Turn on the live step** in the staging robot: after the staging publish, a second build without the staging
   flags, with CNAME, checked in "live mode" (safety line, banned words, no find spots, CNAME present, no noindex,
   no label), then a normal push (no force) to `Realexis/shroomy` `gh-pages`, the same way live's robot does it
   (keeps README.md and .nojekyll). The push guard gets this one extra address.
4. **Check** https://shroomymap.cy on phone and computer, English and Greek.

### Which robot runs after the switch
Only the staging robot (`local.shroomy.staging-daily`): one weather download, two publishes (live + staging test copy).
The old live robot is stopped in step 2, so nothing runs twice. Shroomy Lite's robot and the rain-station job are not
touched.

### Undo (back to the old site): about 5 minutes, no force-push
1. Turn the live step off again (one line) so the staging robot publishes only staging.
2. Put the old site back as a new commit: in a copy of the `gh-pages` branch, replace all files with the tagged ones
   (`git rm -rq . && git checkout live-before-switch-<date> -- . && git commit && git push`). GitHub Pages
   republishes in 1–2 minutes; domain and HTTPS never changed.
3. Start the old robot again: `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/local.shroomy.lab-daily.plist`.
   Its next run updates live as before.

### Not recommended: moving the domain to the staging repo
Possible, but GitHub must issue a new HTTPS certificate: up to about an hour of certificate warnings, and the same wait
on undo.
