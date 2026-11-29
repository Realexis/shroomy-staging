"""WHEN part of the forest x weather score (lab weather tournament winner, 29 Nov 2026). STAGING.

    when = (season x altitude + first-rain window) / 2                       (0..1)
    map  = 100 x WHERE x (0.5 + 0.5 x WHEN)

  season x altitude = the map's month x height table (scoring.yaml score.season_altitude)
  first-rain window = 0 before the season's first 3-day rain of 15 mm+ (counted from 1 September,
                      the 3 days must end on a wet day of 1 mm+). It starts to rise 1 week after
                      that rain, is full from 2 weeks to ~11 weeks (day 75), then fades to 0 over a month.

Same maths as the lab (shroomy-rnd experiments/weather-tournament/when.py: soak3, first_soak_age, bump).
All settings: scoring.yaml "when".
"""
from datetime import date

import numpy as np

NONE = -1


def soak3(precip, window=3, wet_mm=1.0):
    """window-day rain totals ending on each day, kept only when that day is wet (>= wet_mm), else 0.
    precip: (squares, days), NaN = no data (counts as 0)."""
    p = np.nan_to_num(np.asarray(precip, "float64"))
    c = np.concatenate([np.zeros((p.shape[0], 1)), np.cumsum(p, axis=1)], axis=1)
    out = np.zeros_like(p)
    for t in range(p.shape[1]):
        out[:, t] = c[:, t + 1] - c[:, max(0, t - window + 1)]
    return np.where(p >= wet_mm, out, 0.0)


def season_start(day: str, mmdd: str = "09-01") -> str:
    y = int(day[:4]) - (day[5:] < mmdd)
    return f"{y}-{mmdd}"


def first_rain_index(precip, dates, upto: int, C: dict):
    """Per square: index (into dates) of the season's first soaking rain on or before day `upto`
    (3-day total >= first_rain_mm, ending on a wet day), counted from the season start. NONE if none yet."""
    start = season_start(str(dates[upto]), C.get("season_starts", "09-01"))
    s = soak3(precip, C["window_days"], C["wet_day_mm"])
    out = np.full(s.shape[0], NONE)
    for t in range(upto + 1):
        if str(dates[t]) < start:
            continue
        new = (out == NONE) & (s[:, t] >= C["first_rain_mm"])
        out[new] = t
    return out


def ages(precip, dates, days_idx, C: dict):
    """Days since the season's first soaking rain, for each square and each day index in days_idx.
    (squares, len(days_idx)); NONE = no such rain yet on that day."""
    out = np.full((precip.shape[0], len(days_idx)), NONE, "int32")
    for k, t in enumerate(days_idx):
        f = first_rain_index(precip, dates, t, C)
        out[:, k] = np.where(f == NONE, NONE, t - f)
    return out


def window(age, C: dict):
    """the first-rain window (0..1) from the age in days (NONE = 0)"""
    a = np.asarray(age, "float64")
    up = np.clip((a - C["wait_days"]) / C["rise_days"], 0, 1)
    down = np.clip(1 - (a - C["full_to_day"]) / C["fade_days"], 0, 1)
    return np.where(a < 0, 0.0, np.minimum(up, down))


def when_score(season, first_rain):
    return (np.asarray(season) + np.asarray(first_rain)) / 2.0


def map_score(where, when, C: dict):
    """100 x WHERE x (floor + (1 - floor) x WHEN)"""
    f = C["strength_floor"]
    return 100.0 * np.asarray(where) * (f + (1 - f) * np.asarray(when))


def iso_plus(day: str, n: int) -> str:
    return date.fromordinal(date.fromisoformat(day).toordinal() + n).isoformat()
