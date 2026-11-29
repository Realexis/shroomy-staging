#!/usr/bin/env bash
# STAGING daily update: live's weather + the change being tested -> realexis.github.io/shroomy-staging
#
# 1. pipeline/shroomy/staging/build.py: download live's published map files for today (no weather calls),
#    add the new score, write web/public/data.
# 2. scripts/lab-heat50.py: the 50 m close-up map from the new score.
# 3. Build the site twice (Greek in el/, then English), with noindex, no visit counter and the STAGING label.
# 4. scripts/staging-check.sh: banned words, noindex, label, safety line, no CNAME, no finds.
# 5. Publish the build to branch gh-pages of Realexis/shroomy-staging (never a force-push).
#
# Stops without publishing if live has not published today yet (run again later) or any step fails.
# Once today is published, later runs stop at once (FORCE=1 publishes again).
# It never writes to the live repos (Realexis/shroomy, cyprus-mushroom-finder) or the lab.
set -euo pipefail
export PATH="$HOME/Library/pnpm/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$ROOT/data/staging"
SITE_REPO=https://github.com/Realexis/shroomy-staging.git
SITE=https://realexis.github.io/shroomy-staging/
TODAY=$(TZ=Asia/Nicosia date +%F)
mkdir -p "$WORK"
say() { echo "$(date '+%F %T') $*"; }
fail() { say "✗ $*"; osascript -e "display notification \"$*\" with title \"Shroomy STAGING update failed\"" >/dev/null 2>&1 || true; exit 1; }

LOCK="$WORK/lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  if [ -n "$(find "$LOCK" -maxdepth 0 -mmin +120 2>/dev/null)" ]; then rm -rf "$LOCK"; mkdir "$LOCK"; else say "another run is busy"; exit 0; fi
fi
trap 'rm -rf "$LOCK"' EXIT
if [ -z "${FORCE:-}" ] && [ "$(cat "$WORK/last_ok" 2>/dev/null)" = "$TODAY" ]; then say "already published for $TODAY"; exit 0; fi
say "▶ Shroomy STAGING update for $TODAY"

# 1-2. data
(cd "$ROOT/pipeline" && uv run python -m shroomy.staging.build) || fail "staging build step failed (live not published yet?)"
(cd "$ROOT/pipeline" && uv run python ../scripts/lab-heat50.py) || fail "50 m map step failed"

# 3. build: Greek first (into el/, reads the English build's data with VITE_FILES_BASE=../), then English
DIST="$ROOT/web/dist"; EL="$WORK/dist-el"
export VITE_STAGING=1 VITE_NOINDEX=1 VITE_COUNTER=off VITE_SITE_URL="$SITE"
[ -d "$ROOT/web/node_modules" ] || (cd "$ROOT/web" && npm ci --no-audit --no-fund >"$WORK/npm.log" 2>&1) || fail "npm ci failed"
(cd "$ROOT/web" && VITE_LANG=el VITE_OTHER_LANG_URL=../ VITE_FILES_BASE=../ npm run build >"$WORK/build-el.log" 2>&1) || { tail -30 "$WORK/build-el.log"; fail "site build failed (Greek)"; }
rm -rf "$EL"; mkdir -p "$EL"
rsync -a --exclude=data --exclude=tiles --exclude=vendor --exclude=CNAME "$DIST/" "$EL/"
(cd "$ROOT/web" && VITE_OTHER_LANG_URL=el/ npm run build >"$WORK/build.log" 2>&1) || { tail -30 "$WORK/build.log"; fail "site build failed"; }
rsync -a "$EL/" "$DIST/el/"
rm -f "$DIST/CNAME"

# 4. check
bash "$ROOT/scripts/staging-check.sh" "$DIST" || fail "staging check failed"

# 5. publish (the site branch only; a local clone in data/staging/site)
CLONE="$WORK/site"
if [ ! -d "$CLONE/.git" ]; then rm -rf "$CLONE"; git clone -q --filter=blob:none --branch gh-pages "$SITE_REPO" "$CLONE"; fi
cd "$CLONE"
for try in 1 2 3; do
  git fetch -q origin gh-pages
  git reset -q --hard origin/gh-pages
  rsync -a --delete --exclude=.git --exclude=.nojekyll --exclude=README.md "$DIST/" ./
  [ -e CNAME ] && fail "CNAME in the site folder"
  git add -A
  if git diff --cached --quiet; then say "nothing new to publish"; break; fi
  git -c user.name="$(git -C "$ROOT" config user.name)" -c user.email="$(git -C "$ROOT" config user.email)" \
    commit -q -m "Staging: daily update $TODAY"
  if git push -q origin HEAD:gh-pages; then say "✓ published"; break; fi
  [ "$try" = 3 ] && fail "could not push to the staging site"
  sleep 20
done
echo "$TODAY" > "$WORK/last_ok"
say "✓ done: $SITE"
