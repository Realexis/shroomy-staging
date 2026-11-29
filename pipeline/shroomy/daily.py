"""Our own daily weather download (for when staging goes live and runs on its own, without live's files).

1. Fetch weather: 3 past days + 8 forecast days (cheap). If the history has a gap, fetch the full 31 past days once.
2. Merge into the rolling history and assemble today's run (data/processed/weather/run_<day>.npz).
Budget-guarded (config/weather.yaml) and cached on the shared shelf (shelf.py).

NOT used by staging today: staging takes live's published weather (staging/build.py). Before going live, switch
staging/build.py to read this run instead (see README, "Before going live").
Run:  uv run python -m shroomy.daily [--full]
"""
import json
import sys
from datetime import datetime
from zoneinfo import ZoneInfo

from . import config
from .weather import history
from .weather.fetch import fetch_main


def main():
    cfg = config.load("weather")["open_meteo"]
    today = datetime.now(ZoneInfo(cfg["timezone"])).date()
    past, fc = cfg["past_days"], cfg["forecast_days"]
    recent = 3
    full = "--full" in sys.argv or not history.complete_for(today, past, skip_recent=recent)
    print(f"Weather for {today} · {'FULL 31-day' if full else 'incremental 3-day'} fetch")
    fetched = fetch_main(today, past_days=past if full else recent, out_name="fetch")
    history.merge(fetched)
    run = config.PROCESSED / "weather" / f"run_{today.isoformat()}.npz"
    history.assemble(today, past, fc, run)
    status = {"ok": True, "day": today.isoformat(), "full_fetch": full, "run": str(run)}
    (config.PROCESSED / "daily_status.json").write_text(json.dumps(status))
    print("Done:", status)


if __name__ == "__main__":
    main()
