#!/usr/bin/env bash
# UX TEST copy: build this folder's site and publish it to https://realexis.github.io/shroomy-ux/
#
# The UX site has NO data or map files of its own: it reads staging's (realexis.github.io/shroomy-staging/),
# which the staging robot updates every day. Same address (realexis.github.io), so no extra setup.
#   English page  /shroomy-ux/     -> files from ../shroomy-staging/
#   Greek page    /shroomy-ux/el/  -> files from ../../shroomy-staging/
#
# 1. Build Greek (into el/) and English, with noindex, no visit counter and the "UX TEST" label.
# 2. scripts/staging-check.sh with UX=1 (banned words, noindex, UX TEST label, safety line, no CNAME, no finds).
# 3. Push the built site to branch gh-pages of Realexis/shroomy-ux. Nothing else, ever (push guard).
#
#   bash scripts/ux-publish.sh            build + check + publish
#   NOPUSH=1 bash scripts/ux-publish.sh   build + check only (site in web/dist)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$ROOT/data/ux"                       # data/ is never in git
# The ONLY place this script may ever push (Real, 29 Nov 2026).
SITE_REPO=https://github.com/Realexis/shroomy-ux.git
SITE=https://realexis.github.io/shroomy-ux/
say() { echo "$(date '+%F %T') $*"; }
fail() { say "✗ $*"; exit 1; }
mkdir -p "$WORK"

# 1. build: Greek first (into el/), then English
DIST="$ROOT/web/dist"; EL="$WORK/dist-el"
export VITE_STAGING=1 VITE_UX=1 VITE_NOINDEX=1 VITE_COUNTER=off VITE_SITE_URL="$SITE"
[ -d "$ROOT/web/node_modules" ] || (cd "$ROOT/web" && npm ci --no-audit --no-fund >"$WORK/npm.log" 2>&1) || fail "npm ci failed"
(cd "$ROOT/web" && VITE_LANG=el VITE_OTHER_LANG_URL=../ VITE_FILES_BASE=../../shroomy-staging/ npm run build >"$WORK/build-el.log" 2>&1) \
  || { tail -30 "$WORK/build-el.log"; fail "site build failed (Greek)"; }
rm -rf "$EL"; mkdir -p "$EL"
rsync -a --exclude=data --exclude=tiles --exclude=vendor --exclude=brand --exclude=site.webmanifest --exclude=CNAME "$DIST/" "$EL/"
(cd "$ROOT/web" && VITE_OTHER_LANG_URL=el/ VITE_FILES_BASE=../shroomy-staging/ npm run build >"$WORK/build.log" 2>&1) \
  || { tail -30 "$WORK/build.log"; fail "site build failed"; }
# Data, map tiles and the map worker come from staging: keep the UX site tiny.
rm -rf "$DIST/data" "$DIST/tiles" "$DIST/vendor" "$DIST/CNAME"
rsync -a "$EL/" "$DIST/el/"
rm -rf "$EL"

# 2. check
UX=1 bash "$ROOT/scripts/staging-check.sh" "$DIST" || fail "check failed: nothing published"
say "built: $(du -sh "$DIST" | cut -f1)"
[ -n "${NOPUSH:-}" ] && { say "NOPUSH=1: not published (site in web/dist)"; exit 0; }

# 3. publish (site branch of Realexis/shroomy-ux only; a local clone in data/ux/site)
CLONE="$WORK/site"
only_ux() {   # every address of the clone must be the UX repo
  local urls; urls=$(git -C "$CLONE" remote -v | awk '{print $2}' | sort -u)
  [ "$urls" = "$SITE_REPO" ] || fail "push guard: $CLONE points at '$urls', not $SITE_REPO. Stopped."
}
if [ ! -d "$CLONE/.git" ]; then
  rm -rf "$CLONE"
  git clone -q "$SITE_REPO" "$CLONE" || fail "could not clone $SITE_REPO"
fi
only_ux
cd "$CLONE"
git checkout -q gh-pages 2>/dev/null || git checkout -q --orphan gh-pages
if git ls-remote --exit-code -q origin gh-pages >/dev/null 2>&1; then git fetch -q origin gh-pages && git reset -q --hard origin/gh-pages; fi
rsync -a --delete --exclude=.git "$DIST/" ./
touch .nojekyll
[ -e CNAME ] && fail "CNAME in the site folder"
git add -A
if git diff --cached --quiet 2>/dev/null && git rev-parse -q --verify HEAD >/dev/null; then say "nothing new to publish"; exit 0; fi
git -c user.name="$(git -C "$ROOT" config user.name)" -c user.email="$(git -C "$ROOT" config user.email)" \
  commit -q -m "UX test site: $(git -C "$ROOT" log -1 --format='%h %s')"
only_ux
git push -q "$SITE_REPO" HEAD:refs/heads/gh-pages || fail "could not push to the UX site"
say "✓ published: $SITE (GitHub takes about a minute)"
