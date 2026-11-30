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

