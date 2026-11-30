# GO-LIVE PLAN: staging replaces the live site (shroomymap.cy)

**Status: prepared, NOT done. Nothing changes on live until Real says "go live".**

## How the switch works (recommended: no domain move)
Live is the GitHub Pages site of repo `Realexis/shroomy` (branch `gh-pages`), with the custom domain
`shroomymap.cy` and HTTPS set in that repo's Pages settings. DNS (A records → GitHub, `www` → realexis.github.io)
already points at GitHub.

So we do NOT move the domain. We publish the new site **into the same repo and branch**. The domain, HTTPS
certificate, DNS and Pages settings stay exactly as they are: nothing to wait for, no certificate gap.

### Switch steps (about 15 minutes, all on this Mac)
1. **Tag live first** (undo point), in the live repo `Realexis/shroomy`:
   `live-before-switch-<date>` on the current `gh-pages` commit, and the same tag on the live source
   (`Realexis/cyprus-mushroom-finder`, branch `lab`). Push both tags. (Today's live site: gh-pages `948ffd2`.)
2. **Stop the old live robot** so nothing runs twice:
   `launchctl bootout gui/$(id -u)/local.shroomy.lab-daily` (it stays on disk, untouched, for the undo).
3. **Live build of staging's code** (the staging robot, one more publish step after the staging one):
   - build flags: NO `VITE_STAGING` (no purple label), NO `VITE_NOINDEX` (search engines may index it again, like
     live), NO `VITE_COUNTER=off` (the GoatCounter visit counter is on, like live), `VITE_SITE_URL=https://shroomymap.cy/`;
   - ADD the domain file `CNAME` = `shroomymap.cy` to the build (live has it; without it Pages drops the domain);
   - the check script in "live mode": safety line, banned words, no find spots, CNAME present, NO noindex, NO label;
   - publish to `Realexis/shroomy` `gh-pages` (normal push, not force). The push guard gets this one extra
     allowed address, for the live step only.
4. **Check** https://shroomymap.cy on phone and computer, English and Greek (map, card, 50 m close-up, replay, About).
5. The staging site keeps running as the test copy (same robot, its own publish step with label + noindex).

### Which robot runs after the switch
- **Only the staging robot** (`local.shroomy.staging-daily`, 07:20 / 09:20 / 13:20 / 19:20): one weather download,
  then two publishes (live site + staging site). The old live robot (`local.shroomy.lab-daily`) is stopped (step 2).
- Weather calls after the switch: ~1,160 a day (only one download), instead of ~2,320 while both run.
- Not affected: Shroomy Lite's robot (`local.shroomy.lite-daily`) and the rain-station job (`local.shroomy.dom-rain`).

## Undo (back to the old live site): about 5 minutes
1. Stop the new live publish: set the staging robot back to staging-only (one line) or `launchctl bootout` it.
2. Put the old site back: push the tagged commit to live's site branch:
   `git push --force https://github.com/Realexis/shroomy.git live-before-switch-<date>^{commit}:refs/heads/gh-pages`
   (GitHub Pages republishes in 1–2 minutes; the domain and HTTPS never changed).
3. Start the old robot again: `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/local.shroomy.lab-daily.plist`.
Next morning the old robot updates live as before.

## Not recommended: moving the domain to the staging repo
Possible (remove the domain from `Realexis/shroomy` Pages, add it to `Realexis/shroomy-staging` Pages + CNAME file),
but GitHub must issue a new HTTPS certificate: the site can show a certificate warning for up to about an hour,
and the undo has the same wait.
