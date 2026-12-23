from pydantic import BaseModel


class HistoryPointOut(BaseModel):
    date: str
    close: float
    invested: float | None = None  # cumulative invested for this instrument, None if no txns
    # Actual position value (held qty * close) — comparable to `invested`
    # for a gain/loss %, unlike `close` which is a per-unit price. None
    # before the first purchase or when there's no ledger for this
    # instrument.
    position_value: float | None = None
    # Flow-neutral growth index, see PortfolioValuePointOut.index.
    index: float | None = None


class InstrumentHistoryOut(BaseModel):
    instrument_id: int
    name: str
    ticker: str | None
    currency: str
    points: list[HistoryPointOut]


class PortfolioValuePointOut(BaseModel):
    date: str
    value: float
    invested: float  # cumulative capital invested as of this date
    # Time-weighted growth index (1.0 at the first purchase). `value`
    # moves with every contribution; this moves only with the market, so
    # drawdown and volatility must be computed on it.
    index: float | None = None


class CalibrationOut(BaseModel):
    """Historical statistics of today's mix, for seeding the simulation.
    See domain/risk.py for why `cagr` and `expected_annual_return`
    differ."""

    start_date: str
    end_date: str
    years: float
    cagr: float
    expected_annual_return: float
    annual_volatility: float
    return_std_error: float
    max_drawdown: float
    coverage_at_start: float
    late_instruments: list[str]  # names, listed after start_date
    # Held but left out: no price history, or not in the base currency.
    # `coverage_at_start` is a share of the instruments that *are* covered.
    missing_instruments: list[str]


class PortfolioHistoryOut(BaseModel):
    base_currency: str
    series: list[InstrumentHistoryOut]
    portfolio: list[PortfolioValuePointOut]
    calibration: CalibrationOut | None = None  # None: under a year of data
    warnings: list[str]
