"""Tests for the scoring factors, checked against the numbers in the brief."""
import numpy as np
import pytest

from shroomy import config
from shroomy.score import factors as F

S = config.load("scoring")["score"]


# ---------------------------------------------------------------- rain total
def test_rain_total_window_is_last_30_days_inclusive():
    p = np.zeros(40); p[10] = 100     # 29 days before day 39 -> inside
    p[9] = 50                          # 30 days before -> outside
    assert F.rain_total(p, 39, 30) == 100


# ---------------------------------------------------------------- rain pulse
def test_pulse_inside_window_counts():
    p = np.zeros(40); t = 39
    p[t - 12] = 10; p[t - 11] = 10; p[t - 10] = 10        # 30 mm, 10-12 days ago
    mm, end_ago = F.rain_pulse(p, t, 3, 7, 20)
    assert mm == 30 and end_ago == 10


def test_pulse_too_recent_is_ignored():
    p = np.zeros(40); t = 39
    p[t - 3] = 50                                         # 3 days ago: too fresh
    mm, _ = F.rain_pulse(p, t, 3, 7, 20)
    assert mm == 0


def test_pulse_too_old_is_ignored():
    p = np.zeros(40); t = 39
    p[t - 25] = 50
    mm, _ = F.rain_pulse(p, t, 3, 7, 20)
    assert mm == 0


# STAGING: the tuned 4-10 C band (0 at 1 C and 16 C), Tournament of Maps
@pytest.mark.parametrize("t,want", [(0, 0), (1, 0), (2.5, 0.5), (4, 1), (7, 1), (10, 1), (13, 0.5), (16, 0), (25, 0)])
def test_temperature_trapezoid_staging_band(t, want):
    c = S["temperature"]
    assert F.temperature_factor(t, 0, c) == pytest.approx(want)


def test_frost_lowers_temperature_factor():
    c = S["temperature"]
    assert F.temperature_factor(7, 2, c) == pytest.approx(1 - 2 * c["frost_penalty_per_day"])


def test_lapse_rate_round_trip():
    lapse = S["temperature"]["lapse_rate_c_per_km"]
    t0 = F.to_sea_level(10.0, 1000, lapse)
    assert t0 == pytest.approx(16.5)
    assert F.from_sea_level(t0, 1500, lapse) == pytest.approx(16.5 - 9.75)


# ---------------------------------------------------------------- soil
def test_percentile():
    hist = np.array([[0.1, 0.2, 0.3, 0.4, np.nan]])
    assert F.percentile_in([0.25], hist)[0] == pytest.approx(50)
    assert F.percentile_in([0.05], hist)[0] == 0
    assert F.percentile_in([0.9], hist)[0] == 100


# ---------------------------------------------------------------- season + combine
def test_season_lookup():
    tab = S["season_altitude"]
    got = F.season_factor(11, np.array([0, 1, 2, 3]), tab)
    assert got.tolist() == [0.0, tab["low"]["nov"], tab["mid"]["nov"], tab["high"]["nov"]]


def test_max_window_rain_only_inside_last_month():
    p = np.zeros((1, 40))
    p[0, 5:8] = 10          # 30 mm, 32-34 days before day 39: outside the 30 days
    p[0, 30:32] = 6         # 12 mm in 2 days, inside
    assert F.max_window_rain(p, 39, 30, 3)[0] == 12


def test_recent_soak_full_until_20_days_then_fades():
    p = np.zeros((1, 60))
    p[0, 8:11] = 10                              # 30 mm, ends on day 10 (a wet day)
    for t, want in ((30, 30), (35, 15), (39, 3), (40, 0)):   # ages 20, 25, 29, 30
        faded, raw, age = F.recent_soak(p, t, 30, 3, 1.0, 20)
        assert faded[0] == pytest.approx(want)
    faded, raw, age = F.recent_soak(p, 35, 30, 3, 1.0, 20)
    assert (raw[0], age[0]) == (30, 25)
    p[0, 25] = 12                                # a smaller, newer rain now sets the gate
    faded, raw, age = F.recent_soak(p, 35, 30, 3, 1.0, 20)
    assert (faded[0], raw[0], age[0]) == (15, 30, 25)       # 30 x 0.5 = 15 beats 12
    faded, raw, age = F.recent_soak(p, 37, 30, 3, 1.0, 20)
    assert (faded[0], raw[0], age[0]) == (12, 12, 12)       # 30 x 0.3 = 9 < 12


def test_recent_soak_needs_a_wet_last_day_like_the_clock():
    p = np.zeros((1, 40)); p[0, 30] = 25           # one storm on day 30
    faded, raw, age = F.recent_soak(p, 32, 30, 3, 1.0, 20)
    assert (raw[0], age[0]) == (25, 2)             # dated to the storm, not to the dry days after it
