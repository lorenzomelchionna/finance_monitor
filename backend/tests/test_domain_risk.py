import math
from datetime import date, timedelta

import numpy as np
import pytest

from app.domain.risk import (
    MixReturns,
    calibrate,
    current_mix_returns,
    held_index,
    max_drawdown,
)
from app.domain.simulation import SimulationParams, run_montecarlo


def _days(n: int, start: date = date(2020, 1, 1)) -> list[str]:
    return [(start + timedelta(days=i)).isoformat() for i in range(n)]


def test_held_index_ignores_contributions():
    d = _days(3)
    # Price falls 10% then stays flat while the holding is quadrupled:
    # the € value soars, the index must still show the fall.
    idx = held_index(
        {1: [(d[0], 100.0), (d[1], 90.0), (d[2], 90.0)]},
        {1: [(d[0], 1.0), (d[1], 3.0)]},
    )
    assert list(idx.values()) == pytest.approx([1.0, 0.9, 0.9])


def test_held_index_weights_by_previous_holdings():
    d = _days(2)
    idx = held_index(
        {1: [(d[0], 100.0), (d[1], 110.0)], 2: [(d[0], 50.0), (d[1], 50.0)]},
        {1: [(d[0], 1.0)], 2: [(d[0], 2.0)]},
    )
    assert idx[d[1]] == pytest.approx(1.05)  # half in +10%, half flat


def test_held_index_new_instrument_and_missing_day_add_no_jump():
    d = _days(4)
    idx = held_index(
        # 2 is bought before its first price, and skips d[2].
        {
            1: [(x, 100.0) for x in d],
            2: [(d[1], 10.0), (d[3], 11.0)],
        },
        {1: [(d[0], 1.0)], 2: [(d[0], 10.0)]},
    )
    assert list(idx.values()) == pytest.approx([1.0, 1.0, 1.0, 1.05])


def test_held_index_survives_selling_everything():
    d = _days(4)
    idx = held_index(
        {1: [(d[0], 100.0), (d[1], 110.0), (d[2], 55.0), (d[3], 60.5)]},
        {1: [(d[0], 1.0), (d[1], -1.0), (d[2], 1.0)]},
    )
    # Flat while out of the market, then resumes.
    assert list(idx.values()) == pytest.approx([1.0, 1.1, 1.1, 1.21])


def test_held_index_empty():
    assert held_index({}, {}) == {}
    assert held_index({1: [("2020-01-01", 1.0)]}, {}) == {}


def test_mix_uses_todays_weights():
    d = _days(2)
    mix = current_mix_returns(
        {1: [(d[0], 100.0), (d[1], 110.0)], 2: [(d[0], 30.0), (d[1], 30.0)]},
        {1: 3.0, 2: 11.0},  # 330 and 330 at the last close
    )
    assert mix.returns == [(d[1], pytest.approx(0.05))]
    assert mix.coverage_at_start == pytest.approx(1.0)
    assert mix.late_instruments == []


def test_mix_small_late_instrument_does_not_shorten_window():
    d = _days(5)
    big = [(x, 100.0 * 1.01**i) for i, x in enumerate(d)]
    small = [(x, 10.0) for x in d[3:]]
    mix = current_mix_returns({1: big, 2: small}, {1: 1.0, 2: 1.0})
    assert mix.start == d[0]
    assert mix.late_instruments == [2]
    # Alone until instrument 2 has two prices, diluted afterwards.
    assert [r for _, r in mix.returns[:3]] == pytest.approx([0.01] * 3)
    assert mix.returns[3][1] == pytest.approx(0.01 * mix.coverage_at_start)


def test_mix_large_late_instrument_sets_the_window():
    d = _days(5)
    mix = current_mix_returns(
        {1: [(x, 10.0) for x in d], 2: [(x, 10.0) for x in d[2:]]}, {1: 1.0, 2: 1.0}
    )
    assert mix.start == d[2]
    assert len(mix.returns) == 2


def test_mix_none_without_holdings():
    assert current_mix_returns({}, {}) is None
    assert current_mix_returns({1: [("2020-01-01", 1.0)]}, {1: 0.0}) is None


def test_max_drawdown():
    assert max_drawdown([]) == 0.0
    assert max_drawdown([1, 2, 3]) == 0.0
    assert max_drawdown([100, 80, 120, 60, 130]) == pytest.approx(0.5)


def test_calibrate_none_under_a_year():
    d = _days(300)
    assert calibrate(MixReturns(d[0], [(x, 0.001) for x in d[1:]], 1.0, [])) is None


def test_calibrate_alternating_returns():
    d = _days(1462)  # 1461 daily returns over exactly 4 years
    rets = [(x, 0.02 if i % 2 else -0.02) for i, x in enumerate(d[1:])]
    c = calibrate(MixReturns(d[0], rets, 1.0, []))
    assert c.years == pytest.approx(4.0)
    assert c.annual_volatility == pytest.approx(0.02 * math.sqrt(365.25), rel=1e-3)
    assert c.return_std_error == pytest.approx(c.annual_volatility / 2)
    # Mean is ~zero, yet compounding loses ~sigma^2/2 a year.
    assert c.expected_annual_return == pytest.approx(0.0, abs=0.01)
    assert math.log1p(c.cagr) == pytest.approx(-c.annual_volatility**2 / 2, abs=0.01)


def test_calibration_round_trips_through_the_simulation():
    """Feeding the calibrated figures to the simulator must reproduce the
    history they came from: median path growth == historical CAGR."""
    rng = np.random.default_rng(1)
    d = _days(365 * 20)
    r = rng.normal(0.0003, 0.01, len(d) - 1)
    c = calibrate(MixReturns(d[0], list(zip(d[1:], r.tolist())), 1.0, []))
    sim = run_montecarlo(
        SimulationParams(
            seed_capital=1.0,
            monthly_contribution=0.0,
            years=20,
            expected_annual_return=c.expected_annual_return,
            annual_volatility=c.annual_volatility,
            n_paths=20_000,
            random_seed=2,
            distribution="normal",
        )
    )
    assert sim.final_median ** (1 / 20) - 1 == pytest.approx(c.cagr, abs=0.005)


def test_held_index_fractional_sale_leaves_no_ghost_position():
    d = _days(6)
    idx = held_index(
        {1: list(zip(d, [100.0, 100.0, 100.0, 50.0, 25.0, 50.0]))},
        {1: [(d[0], 0.1), (d[1], 0.2), (d[2], -0.3), (d[5], 1.0)]},
    )
    assert list(idx.values()) == [1.0] * 6


def test_calibrate_refuses_corrupt_prices():
    d = _days(500)
    closes = [100.0] * 500
    closes[250] = 0.01  # would overflow the annualisation
    mix = current_mix_returns({1: list(zip(d, closes))}, {1: 1.0})
    assert calibrate(mix) is None
