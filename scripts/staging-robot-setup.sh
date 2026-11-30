#!/usr/bin/env bash
# One-off: set up the STAGING daily-update robot (same system as live and Lite). Safe to run again.
#
# Makes ~/Library/Application Support/shroomy-staging-robot/ (Real's one allowed place outside Claude_Code,
# 29 Nov 2026) with
#   repo/     the robot's own copy of the staging repo (branch main, from GitHub) + the private data it needs
#   run.log   the log of every run
# and the timed job ~/Library/LaunchAgents/local.shroomy.staging-daily.plist.
# Times: 07:20, 09:20, 13:20, 19:20 Cyprus time: 30 minutes after each of live's robot runs (06:50, 08:50,
# 12:50, 18:50), because staging reads live's published files. Once a day is published, later runs stop at once.
# Big files are copied as APFS clones (cp -c): no extra disk space until they change.
# It does not touch live, Lite or the lab, their robots or their timed jobs.
# Turn the timed job off:  launchctl bootout gui/$(id -u)/local.shroomy.staging-daily
set -euo pipefail
export PATH="$HOME/Library/pnpm/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
SRC="$(cd "$(dirname "$0")/.." && pwd)"
HOME_DIR="$HOME/Library/Application Support/shroomy-staging-robot"
REPO="$HOME_DIR/repo"
STAGING_REPO=https://github.com/Realexis/shroomy-staging.git
LABEL=local.shroomy.staging-daily
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
mkdir -p "$HOME_DIR"

[ "$(git -C "$SRC" remote get-url origin)" = "$STAGING_REPO" ] || { echo "this folder is not the staging repo"; exit 1; }
if [ ! -d "$REPO/.git" ]; then
  git clone -q --single-branch --branch main "$STAGING_REPO" "$REPO"
  git -C "$REPO" config user.name "$(git -C "$SRC" config user.name)"
  git -C "$REPO" config user.email "$(git -C "$SRC" config user.email)"
fi
[ "$(git -C "$REPO" remote get-url origin)" = "$STAGING_REPO" ] || { echo "robot copy points elsewhere"; exit 1; }

# Private data that is not in git (clones, not copies): tree map, rain memory, back-fill, the site clone.
mkdir -p "$REPO/data/processed" "$REPO/data/staging" "$REPO/web/public"
mkdir -p "$REPO/data/processed/weather" "$REPO/data/raw/roads"
for f in data/processed/trees_250m.tif data/processed/elev_250m.tif data/processed/shade_250m.tif data/processed/weather_points.npz \
         data/processed/weather/soil_climatology.npz data/raw/roads/roads.gpkg \
         data/staging/backfill_rain.npz data/staging/rain_live.npz data/staging/score_history.npz; do
  [ -e "$REPO/$f" ] || cp -c "$SRC/$f" "$REPO/$f"
done
[ -d "$REPO/data/staging/site/.git" ] || cp -cR "$SRC/data/staging/site" "$REPO/data/staging/site"
for d in tiles; do [ -d "$REPO/web/public/$d" ] || cp -cR "$SRC/web/public/$d" "$REPO/web/public/$d"; done
[ -d "$REPO/web/node_modules" ] || cp -cR "$SRC/web/node_modules" "$REPO/web/node_modules"
(cd "$REPO/pipeline" && uv sync -q)

cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key>
	<string>$LABEL</string>
	<key>ProgramArguments</key>
	<array>
		<string>/bin/bash</string>
		<string>$REPO/scripts/staging-daily.sh</string>
	</array>
	<key>StandardOutPath</key>
	<string>$HOME_DIR/run.log</string>
	<key>StandardErrorPath</key>
	<string>$HOME_DIR/run.log</string>
	<key>StartCalendarInterval</key>
	<array>
		<dict><key>Hour</key><integer>7</integer><key>Minute</key><integer>20</integer></dict>
		<dict><key>Hour</key><integer>9</integer><key>Minute</key><integer>20</integer></dict>
		<dict><key>Hour</key><integer>13</integer><key>Minute</key><integer>20</integer></dict>
		<dict><key>Hour</key><integer>19</integer><key>Minute</key><integer>20</integer></dict>
	</array>
</dict>
</plist>
PL
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "✓ staging robot ready in $HOME_DIR"
echo "  run it now:  launchctl kickstart gui/$(id -u)/$LABEL"
