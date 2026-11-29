# Archived: Shade replay layer (29 Nov 2026)

Built in a local copy (`shroomy-shade`, never online) by the "Shroomy Staging: Shade layer" chat, at Real's ask.
Real's verdict: "kinda lame" → archived; the copy folder and its data were deleted.

What it was: a 🌥 Shade button in the weather replay: shade on the forest floor, day by day for 30 days, 50 m squares,
from the sun's real angle, the hills (cast shadows), our tree map's tree cover and the daily cloud cover. Not in the score.
Details, maths and numbers: `NOTES-shade.md`. Still pictures (Troodos, summer/winter, sunny/cloudy): `preview_troodos.jpg`.

To bring it back:
1. Start from staging commit `384887a` (the patch applies cleanly there; on newer code, expect small conflicts).
2. `git apply docs/archive/shade-layer/shade-layer.patch`
3. Clouds are NOT in live's files: `pipeline/shroomy/staging/clouds.py` fetches Open-Meteo hourly cloud cover
   (first 30 days: ~300 calls; then ~140 calls a day). Ask Real first; never risk live's daily allowance.
4. Build: `pipeline/shroomy/staging/shade_build.py` (needs the 25 m DEM / terrain tiles; ~23 MB of map files).
