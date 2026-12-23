"""Pure risk/return math on *flow-neutral* series.

A PAC keeps adding cash, so the raw € value of the portfolio hides falls
(a -10% month topped up with fresh money looks flat) and invents gains.
Everything here therefore works on returns that ignore contributions.

Two different questions, two different series:

- `held_index` — what the portfolio *actually* did: each day's return on
  the quantities held at the previous close. Used for the drawdown,
  volatility and Sharpe of the real history.
- `current_mix_returns` — what *today's mix* would have done, over a much
  longer window than the ledger covers. Used to calibrate the simulation,
  which projects today's portfolio forward.

No DB / no I/O.
"""

import math
from dataclasses import dataclass
from datetime import date

Series = list[tuple[str, float]]  # [(iso_date, close), ...] ascending

# The calibration window opens as soon as instruments worth this share of
# today's portfolio have prices. Requiring 100% would let one small,
# recently listed ETF throw away years of history (and every past crash).
MIN_COVERAGE = 0.80

# Selling 0.1 + 0.2 as 0.3 leaves ~5e-17 units behind; below this a
# position is closed, not tiny.
QTY_EPSILON = 1e-9

# No diversified holding doubles in a day: a return above this is a bad
# tick or a unit error, and it would dominate every statistic.
MAX_PLAUSIBLE_DAILY_RETURN = 1.0

# Below a year, annualising is extrapolation rather than measurement.
MIN_CALIBRATION_YEARS = 1.0


def held_index(
    series_by_instrument: dict[int, Series],
    deltas_by_instrument: dict[int, list[tuple[str, float]]],
) -> dict[str, float]:
    """Time-weighted growth index ({iso_date: level}, 1.0 at the first
    purchase) on the same dates as `actual_portfolio_value`.

    Each day's return uses the quantities held at the *previous* close, so
    a trade never registers as performance. Consequence: a trade counts
    from its day's close, ignoring the gap to the executed price, and
    commissions are left out — this measures the market, not the broker."""
    included = {
        iid: series
        for iid, series in series_by_instrument.items()
        if series and deltas_by_instrument.get(iid)
    }
    if not included:
        return {}

    start = min(d for iid in included for d, _ in deltas_by_instrument[iid])
    closes = {iid: dict(series) for iid, series in included.items()}
    deltas = {iid: sorted(deltas_by_instrument[iid]) for iid in included}
    dates = sorted({d for s in included.values() for d, _ in s if d >= start})

    next_delta = dict.fromkeys(included, 0)
    qty = dict.fromkeys(included, 0.0)
    last_close: dict[int, float] = {}
    level = 1.0
    out: dict[str, float] = {}
    for d in dates:
        before = after = 0.0
        for iid in included:
            prev = last_close.get(iid)
            close = closes[iid].get(d, prev)
            # No previous close => no return to measure yet.
            if prev is not None and close is not None:
                before += qty[iid] * prev
                after += qty[iid] * close
            if close is not None:
                last_close[iid] = close
            ds = deltas[iid]
            while next_delta[iid] < len(ds) and ds[next_delta[iid]][0] <= d:
                qty[iid] += ds[next_delta[iid]][1]
                next_delta[iid] += 1
            if abs(qty[iid]) < QTY_EPSILON:
                qty[iid] = 0.0
        if before > 0:
            level *= after / before
        out[d] = level
    return out


@dataclass(frozen=True)
class MixReturns:
    start: str  # base date: the first return is measured from here
    returns: Series  # [(iso_date, simple daily return), ...]
    coverage_at_start: float  # share of today's value priced at `start`
    late_instruments: list[int]  # joined after `start`


def current_mix_returns(
    series_by_instrument: dict[int, Series],
    quantities: dict[int, float],
    min_coverage: float = MIN_COVERAGE,
) -> MixReturns | None:
    """Daily returns of today's allocation held at constant weights.

    Weights are today's market values. Until a late instrument has prices
    the others are scaled up to fill its place."""
    included = {
        iid: s for iid, s in series_by_instrument.items() if s and quantities.get(iid, 0.0) > 0
    }
    values = {iid: quantities[iid] * s[-1][1] for iid, s in included.items()}
    total = sum(values.values())
    if total <= 0:
        return None
    weights = {iid: v / total for iid, v in values.items()}

    start, coverage = "", 0.0
    for iid in sorted(included, key=lambda i: included[i][0][0]):
        # Past the threshold, still absorb ties on the same first date.
        if coverage >= min_coverage - 1e-9 and included[iid][0][0] > start:
            break
        start = included[iid][0][0]
        coverage += weights[iid]

    closes = {iid: dict(s) for iid, s in included.items()}
    last_close: dict[int, float] = {}
    for iid, s in included.items():
        prior = [c for d, c in s if d <= start]
        if prior:
            last_close[iid] = prior[-1]

    returns: Series = []
    for d in sorted({d for s in included.values() for d, _ in s if d > start}):
        weighted = weight = 0.0
        for iid in included:
            prev = last_close.get(iid)
            close = closes[iid].get(d, prev)
            if prev is not None and close is not None and prev > 0:
                weighted += weights[iid] * (close / prev - 1.0)
                weight += weights[iid]
            if close is not None:
                last_close[iid] = close
        if weight > 0:
            returns.append((d, weighted / weight))

    return MixReturns(
        start=start,
        returns=returns,
        coverage_at_start=coverage,
        late_instruments=[iid for iid, s in included.items() if s[0][0] > start],
    )


def max_drawdown(levels: list[float]) -> float:
    """Worst peak-to-trough fall as a positive fraction (0.2 = -20%)."""
    peak = worst = 0.0
    for v in levels:
        peak = max(peak, v)
        if peak > 0:
            worst = max(worst, 1.0 - v / peak)
    return worst


@dataclass(frozen=True)
class Calibration:
    start_date: str
    end_date: str
    years: float
    # Compound rate actually earned — the figure to *quote*.
    cagr: float
    # Mean return, annualised — the figure to *simulate with*. The
    # simulation's `expected_annual_return` is E[growth] over a year;
    # volatility drags the compound rate below it by roughly sigma^2/2,
    # and the simulation applies that drag itself. Feeding it the CAGR
    # would count the drag twice.
    expected_annual_return: float
    annual_volatility: float
    # One standard error on the annual return. It shrinks only with
    # *years*, not with more frequent data, and stays wide for decades.
    return_std_error: float
    max_drawdown: float
    coverage_at_start: float


def calibrate(mix: MixReturns) -> Calibration | None:
    """Annualised statistics of `mix`, or None when the window is too
    short to annualise honestly or the prices are visibly corrupt."""
    if len(mix.returns) < 2:
        return None
    end = mix.returns[-1][0]
    years = (date.fromisoformat(end) - date.fromisoformat(mix.start)).days / 365.25
    if years < MIN_CALIBRATION_YEARS:
        return None

    rets = [r for _, r in mix.returns]
    if max(rets) > MAX_PLAUSIBLE_DAILY_RETURN:
        return None
    n = len(rets)
    per_year = n / years  # measured, not assumed 252: calendars differ
    mean = math.fsum(rets) / n
    variance = math.fsum((r - mean) ** 2 for r in rets) / (n - 1)
    volatility = math.sqrt(variance * per_year)

    levels = [1.0]
    for r in rets:
        levels.append(levels[-1] * (1.0 + r))

    return Calibration(
        start_date=mix.start,
        end_date=end,
        years=years,
        cagr=levels[-1] ** (1.0 / years) - 1.0,
        expected_annual_return=(1.0 + mean) ** per_year - 1.0,
        annual_volatility=volatility,
        return_std_error=volatility / math.sqrt(years),
        max_drawdown=max_drawdown(levels),
        coverage_at_start=mix.coverage_at_start,
    )
