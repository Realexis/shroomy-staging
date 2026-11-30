#!/usr/bin/env bash
# STAGING daily update: live's weather + the change being tested -> realexis.github.io/shroomy-staging
#
# 1. pipeline/shroomy/daily.py: our own weather download; pipeline/shroomy/staging/build.py: the score and the
#    site's data files in web/public/data.
# 2. scripts/lab-heat50.py: the 50 m close-up map from the new score.
# 3. Build the site twice (Greek in el/, then English), with noindex, no visit counter and the STAGING label.
# 4. scripts/staging-check.sh: banned words, noindex, label, safety line, no CNAME, no finds.
# 5. Publish the build to branch gh-pages of Realexis/shroomy-staging (never a force-push).
#
# 6. LIVE (Real, 30 Nov 2026: "GO LIVE"): only while the switch file $ROBOT/live-on exists and only from the
#    robot's copy: the same data built again WITHOUT the staging label / noindex / counter-off, WITH the domain file
#    CNAME = shroomymap.cy, checked in live mode, then a normal push (never force) to Realexis/shroomy gh-pages.
#    Undo: delete the switch file (see GO-LIVE.md).
#
# Stops without publishing if the weather download or any step fails (a later run tries again).
# Once today is published, later runs stop at once (FORCE=1 publishes again).
# It never writes to cyprus-mushroom-finder or the lab, and to Realexis/shroomy only in step 6.
set -euo pipefail
export PATH="$HOME/Library/pnpm/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
main() {
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$ROOT/data/staging"
ROBOT="$HOME/Library/Application Support/shroomy-staging-robot"
# The ONLY place this script may ever push. Anything else stops it (Real, 29 Nov 2026).
SITE_REPO=https://github.com/Realexis/shroomy-staging.git
SITE=https://realexis.github.io/shroomy-staging/
TODAY=$(TZ=Asia/Nicosia date +%F)
# LIVE: the second and last allowed push address, used only by step 6 (publish_live).
LIVE_REPO=https://github.com/Realexis/shroomy.git
LIVE_SITE=https://shroomymap.cy/
LIVE_SWITCH="$ROBOT/live-on"
live_on() { [ -f "$LIVE_SWITCH" ] && case "$ROOT" in "$ROBOT"/*) true ;; *) false ;; esac; }
mkdir -p "$WORK"
say() { echo "$(date '+%F %T') $*"; }
fail() { say "✗ $*"; osascript -e "display notification \"$*\" with title \"Shroomy STAGING update failed\"" >/dev/null 2>&1 || true; exit 1; }

# Runs from the robot's own copy (the timed job). A run from the Desktop folder needs MANUAL=1, so the two
# copies never publish against each other by accident.
case "$ROOT" in "$ROBOT"/*) ;; *) [ -n "${MANUAL:-}" ] || fail "run the robot's copy ($ROBOT/repo), or set MANUAL=1" ;; esac

# Push guard: this copy's code must come from the staging repo, and the site clone must point at it.
only_staging() { only_repo "$1" "$SITE_REPO"; }
only_repo() {   # $1 = a git folder, $2 = the one allowed address; fails unless EVERY push address is $2
  local urls; urls=$(git -C "$1" remote -v | awk '{print $2}' | sort -u)
  [ "$urls" = "$2" ] || fail "push guard: $1 points at '$urls', not $2. Stopped."
}
only_staging "$ROOT"

LOCK="$WORK/lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  if [ -n "$(find "$LOCK" -maxdepth 0 -mmin +120 2>/dev/null)" ]; then rm -rf "$LOCK"; mkdir "$LOCK"; else say "another run is busy"; exit 0; fi
fi
trap 'rm -rf "$LOCK"' EXIT
if [ -z "${FORCE:-}" ] && [ "$(cat "$WORK/last_ok" 2>/dev/null)" = "$TODAY" ] \
   && { ! live_on || [ "$(cat "$WORK/last_ok_live" 2>/dev/null)" = "$TODAY" ]; }; then say "already published for $TODAY"; exit 0; fi
say "▶ Shroomy STAGING update for $TODAY"

# Newest saved code from the staging repo (branch main). If GitHub can't be reached, use the code already here.
if [ -n "${ROBOT_RUN:-1}" ] && case "$ROOT" in "$ROBOT"/*) true ;; *) false ;; esac; then
  WAS=$(git -C "$ROOT" rev-parse HEAD)
  if git -C "$ROOT" fetch -q origin main 2>/dev/null; then
    git -C "$ROOT" merge -q --ff-only FETCH_HEAD || fail "the robot's copy has its own changes, cannot take the new code"
    if [ "$WAS" != "$(git -C "$ROOT" rev-parse HEAD)" ] && [ -z "${STAGING_RESTARTED:-}" ]; then
      say "new code, starting again with it"; rm -rf "$LOCK"; trap - EXIT
      STAGING_RESTARTED=1 exec /bin/bash "$0" "$@"
    fi
  else
    say "could not reach GitHub for new code, using the code already here"
  fi
  only_staging "$ROOT"
fi
say "code: $(git -C "$ROOT" log -1 --format='%h %s')"
(cd "$ROOT/pipeline" && uv sync -q) || fail "could not set up the Python tools"

# 1. our own weather (Open-Meteo, same model and points as live; ~1,160 calls a day, a full 31-day fetch only when the
#    history has a gap). If the weather source is down, stop: the site keeps yesterday and the next run tries again.
if [ -f "$ROOT/data/processed/weather/run_$TODAY.npz" ] && [ -z "${REFETCH:-}" ]; then
  say "today's weather is already downloaded (a re-run costs no calls; REFETCH=1 downloads again)"
else
  (cd "$ROOT/pipeline" && uv run python -m shroomy.daily) || fail "weather download failed (Open-Meteo down?)"
fi
# Tidy: keep the last 14 days of downloaded weather runs (history.npz and the rain memory keep everything needed).
find "$ROOT/data/processed/weather" -maxdepth 1 \( -name 'run_*.npz' -o -name 'fetch_*.npz' \) -mtime +14 -delete 2>/dev/null || true
# Burned forest: download the EFFIS fire outlines again once a week (Mondays, or when never done). Not fatal:
# if EFFIS is down, yesterday's file stays in use.
FIRES="$ROOT/data/processed/effis_burned_areas.geojson"
if [ "$(TZ=Asia/Nicosia date +%u)" = 1 ] && [ -z "$(find "$FIRES" -mtime -2 2>/dev/null)" ] || [ ! -f "$FIRES" ]; then
  (cd "$ROOT/pipeline" && uv run python -m shroomy.habitat.burns) && say "burned forest outlines refreshed" \
    || say "⚠ burned forest download failed, using the saved outlines"
fi
# 2. data
(cd "$ROOT/pipeline" && uv run python -m shroomy.staging.build) || fail "staging build step failed"
# The 50 m close-up is a nice-to-have: if it fails (e.g. the disk is full), publish without it. The site then shows the
# plain 50 m shade squares close up (main.ts uses heat50 only when it matches today's update).
(cd "$ROOT/pipeline" && uv run python ../scripts/lab-heat50.py) || {
  say "⚠ 50 m close-up map failed (disk full?): publishing without it today"
  osascript -e 'display notification "50 m close-up skipped today (disk full?)" with title "Shroomy STAGING"' >/dev/null 2>&1 || true
}

# 3. build: Greek first (into el/, reads the English build's data with VITE_FILES_BASE=../), then English
DIST="$ROOT/web/dist"; EL="$WORK/dist-el"
export VITE_STAGING=1 VITE_NOINDEX=1 VITE_COUNTER=off VITE_SITE_URL="$SITE"
[ -d "$ROOT/web/node_modules" ] || (cd "$ROOT/web" && npm ci --no-audit --no-fund >"$WORK/npm.log" 2>&1) || fail "npm ci failed"
(cd "$ROOT/web" && VITE_LANG=el VITE_OTHER_LANG_URL=../ VITE_FILES_BASE=../ npm run build >"$WORK/build-el.log" 2>&1) || { tail -30 "$WORK/build-el.log"; fail "site build failed (Greek)"; }
rm -rf "$EL"; mkdir -p "$EL"
rsync -a --exclude=data --exclude=tiles --exclude=vendor --exclude=brand --exclude=site.webmanifest --exclude=CNAME "$DIST/" "$EL/"
(cd "$ROOT/web" && VITE_OTHER_LANG_URL=el/ npm run build >"$WORK/build.log" 2>&1) || { tail -30 "$WORK/build.log"; fail "site build failed"; }
rsync -a "$EL/" "$DIST/el/"
rm -f "$DIST/CNAME"
# The 50 m shade squares stay on this Mac (the 50 m map is made from them); the site reads taps from the 50 m map.
rm -f "$DIST/tiles/shade50.pmtiles" "$DIST/tiles/shade50.pmtiles.zip"

# 4. check
bash "$ROOT/scripts/staging-check.sh" "$DIST" || fail "staging check failed"

# 5. publish (the site branch only; a local clone in data/staging/site)
CLONE="$WORK/site"
if [ ! -d "$CLONE/.git" ]; then rm -rf "$CLONE"; git clone -q --filter=blob:none --branch gh-pages "$SITE_REPO" "$CLONE"; fi
only_staging "$CLONE"
cd "$CLONE"
# Weekly (Mondays, or once the site branch has 8+ updates): start the site branch afresh with one commit, so the
# staging repo does not grow ~25 MB a day (Real, 29 Nov 2026). Only ever the staging site branch; code and tags stay.
WHO=(-c user.name="$(git -C "$ROOT" config user.name)" -c user.email="$(git -C "$ROOT" config user.email)")
for try in 1 2 3; do
  git fetch -q origin gh-pages
  git reset -q --hard origin/gh-pages
  rsync -a --delete --exclude=.git --exclude=.nojekyll --exclude=README.md "$DIST/" ./
  [ -e CNAME ] && fail "CNAME in the site folder"
  RESET=""
  if [ "$(TZ=Asia/Nicosia date +%u)" = 1 ] || [ "$(git rev-list --count origin/gh-pages)" -ge 8 ] || [ -n "${RESET_HISTORY:-}" ]; then RESET=1; fi
  git add -A
  if [ -z "$RESET" ] && git diff --cached --quiet; then say "nothing new to publish"; break; fi
  only_staging "$CLONE"
  if [ -n "$RESET" ]; then
    git checkout -q --orphan "fresh-$TODAY"
    git add -A
    git "${WHO[@]}" commit -q -m "Staging site, $TODAY (history reset weekly: only the latest site is kept)"
    if git push -q --force "$SITE_REPO" HEAD:gh-pages; then
      say "✓ published (site history reset to one commit)"
      # drop the old history from this Mac's copy too
      git fetch -q origin gh-pages && git checkout -q -B gh-pages origin/gh-pages
      git for-each-ref --format='%(refname:short)' refs/heads | grep -v '^gh-pages$' | xargs -n1 git branch -q -D 2>/dev/null || true
      git reflog expire --expire=now --all && git gc -q --prune=now || true
      break
    fi
  else
    git "${WHO[@]}" commit -q -m "Staging: daily update $TODAY"
    if git push -q "$SITE_REPO" HEAD:gh-pages; then say "✓ published"; break; fi
  fi
  [ "$try" = 3 ] && fail "could not push to the staging site"
  sleep 20
done
echo "$TODAY" > "$WORK/last_ok"
say "✓ done: $SITE"

# 6. LIVE site (shroomymap.cy), only while the switch file exists
if live_on; then
  publish_live
else
  say "live step is off (no $LIVE_SWITCH)"
fi
# The finished build is no longer needed (Real: save disk); the next run makes it again.
rm -rf "$DIST" "$EL"
}

publish_live() {
  say "▶ LIVE build for $LIVE_SITE"
  cd "$ROOT"
  # the same data, built without the staging flags; the visit counter is on (no VITE_COUNTER), search engines welcome
  (unset VITE_STAGING VITE_NOINDEX VITE_COUNTER VITE_UX; export VITE_SITE_URL="$LIVE_SITE"; cd "$ROOT/web" &&
    VITE_LANG=el VITE_OTHER_LANG_URL=../ VITE_FILES_BASE=../ npm run build >"$WORK/build-live-el.log" 2>&1) \
    || { tail -30 "$WORK/build-live-el.log"; fail "LIVE site build failed (Greek)"; }
  rm -rf "$EL"; mkdir -p "$EL"
  rsync -a --exclude=data --exclude=tiles --exclude=vendor --exclude=brand --exclude=site.webmanifest --exclude=CNAME "$DIST/" "$EL/"
  (unset VITE_STAGING VITE_NOINDEX VITE_COUNTER VITE_UX; export VITE_SITE_URL="$LIVE_SITE"; cd "$ROOT/web" &&
    VITE_OTHER_LANG_URL=el/ npm run build >"$WORK/build-live.log" 2>&1) \
    || { tail -30 "$WORK/build-live.log"; fail "LIVE site build failed"; }
  rsync -a "$EL/" "$DIST/el/"
  rm -f "$DIST/tiles/shade50.pmtiles" "$DIST/tiles/shade50.pmtiles.zip"
  echo "shroomymap.cy" > "$DIST/CNAME"
  LIVE=1 bash "$ROOT/scripts/staging-check.sh" "$DIST" || fail "LIVE check failed: live not updated"

  local LC="$WORK/live-site"
  if [ ! -d "$LC/.git" ]; then rm -rf "$LC"; git clone -q --filter=blob:none --branch gh-pages "$LIVE_REPO" "$LC"; fi
  only_repo "$LC" "$LIVE_REPO"
  cd "$LC"
  for try in 1 2 3; do
    git fetch -q origin gh-pages
    git reset -q --hard origin/gh-pages          # local copy only: start from what is online now
    rsync -a --delete --exclude=.git --exclude=.nojekyll --exclude=README.md "$DIST/" ./
    [ "$(cat CNAME 2>/dev/null)" = "shroomymap.cy" ] || fail "LIVE: domain file missing, not publishing"
    git add -A
    if git diff --cached --name-only | grep -i "private\|finds\|static_key" | grep -q .; then fail "LIVE: private files staged, not publishing"; fi
    if git diff --cached --quiet; then say "live: nothing new to publish"; break; fi
    only_repo "$LC" "$LIVE_REPO"
    git "${WHO[@]}" commit -q -m "Shroomy: daily update $TODAY"
    if git push -q "$LIVE_REPO" HEAD:gh-pages; then say "✓ LIVE published"; break; fi      # never --force
    [ "$try" = 3 ] && fail "could not push to the live site"
    say "live push refused, trying again"; sleep 20
  done
  echo "$TODAY" > "$WORK/last_ok_live"
  say "✓ done: $LIVE_SITE"
}
main "$@"
