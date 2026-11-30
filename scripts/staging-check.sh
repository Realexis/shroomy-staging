#!/usr/bin/env bash
# STAGING: safety and privacy check. Run before EVERY push (staging-daily.sh runs it itself).
#   bash scripts/staging-check.sh [built site folder, default web/dist]
#   LIVE=1 bash scripts/staging-check.sh <folder>   (the LIVE build for shroomymap.cy, since 30 Nov 2026: NO noindex,
#        NO label, the domain file CNAME = shroomymap.cy, the visit counter on; everything else the same)
#   UX=1 bash scripts/staging-check.sh <folder>   (UX TEST copy: also checks the label says UX TEST)
# Fails (exit 1) when:
#   - the banned-words check fails (edible / safe to eat / "mushroom map" ..., English and Greek)
#   - a page has no noindex, no STAGING label, or not the safety line
#   - the build has a CNAME file (it would try to take shroomymap.cy)
#   - anything looks like a find: files named finds/private/static_key, Point features in map files,
#     links to single iNaturalist / GBIF records, or private folders tracked by git
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST="${1:-$ROOT/web/dist}"
bad=0
no() { echo "✗ $*"; bad=1; }

(cd "$ROOT/web" && node scripts/check-words.mjs) || no "banned words"

if [ -d "$DIST" ]; then
  if [ -n "${LIVE:-}" ]; then
    [ "$(cat "$DIST/CNAME" 2>/dev/null)" = "shroomymap.cy" ] || no "LIVE: CNAME is not shroomymap.cy"
    grep -rqs "goatcounter.com/count" "$DIST/assets" || no "LIVE: visit counter missing"
  else
    [ -e "$DIST/CNAME" ] && no "CNAME in the build"
  fi
  for p in index.html about.html el/index.html el/about.html; do
    f="$DIST/$p"
    [ -f "$f" ] || { no "missing page $p"; continue; }
    if [ -n "${LIVE:-}" ]; then
      grep -q 'name="robots" content="noindex' "$f" && no "LIVE $p: has noindex"
      grep -q 'class="staging-strip"' "$f" && no "LIVE $p: has the STAGING label"
      case "$p" in *index.html) grep -q 'https://shroomymap.cy/' "$f" || no "LIVE $p: share picture not on shroomymap.cy" ;; esac
    else
      grep -q 'name="robots" content="noindex' "$f" || no "$p: no noindex"
      grep -q 'class="staging-strip"' "$f" || no "$p: no STAGING label"
    fi
    # UX TEST copy (UX=1): the label must say UX TEST, in the page's language.
    if [ -n "${UX:-}" ]; then
      case "$p" in el/*) want="UX TEST – δοκιμαστικό αντίγραφο" ;; *) want="UX TEST – test copy" ;; esac
      grep -q "$want" "$f" || no "$p: label is not '$want'"
    fi
  done
  grep -q "Never eat a wild mushroom based on this map, an app or an AI" "$DIST/index.html" || no "English safety line missing"
  grep -q "Ποτέ μην φάτε άγριο μανιτάρι" "$DIST/el/index.html" || no "Greek safety line missing"
  ls "$DIST"/tiles/shade50* >/dev/null 2>&1 && no "the 50 m shade file is in the build (it should stay on the Mac)"
  find "$DIST" \( -iname "*finds*" -o -iname "*private*" -o -iname "static_key*" \) | grep -q . && no "find/private files in the build"
  if grep -rlE '"type":\s*"(Multi)?Point"' "$DIST/data" 2>/dev/null | grep -q .; then no "point features in the map data"; fi
  if grep -rlE 'inaturalist\.org/observations/[0-9]|gbif\.org/occurrence/[0-9]' "$DIST" 2>/dev/null | grep -q .; then no "links to single find records"; fi
fi

# git: never data/, private/, previews/ or finds
if git -C "$ROOT" rev-parse >/dev/null 2>&1; then
  git -C "$ROOT" ls-files | grep -E '^(data|private|previews)/|finds|static_key|web/public/(data|tiles)/' | grep -q . && no "private files tracked by git"
fi

[ $bad = 0 ] && echo "✓ staging check passed ($DIST)" || { echo "STAGING CHECK FAILED: nothing published"; exit 1; }
