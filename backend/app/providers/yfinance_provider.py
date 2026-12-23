"""yfinance-backed PriceProvider + FxProvider.

yfinance is an unofficial, unauthenticated API: it's rate-limited and
frequently lacks coverage for European UCITS ETFs (ISIN-only lookups,
exchange-suffixed tickers like .MI/.DE, funds in liquidation). Any
lookup failure or missing field returns None rather than raising, so
the registry can degrade to the manual provider without a crash.

`yfinance` (and the pandas it pulls in) is imported lazily inside the
methods rather than at module scope: it costs ~47 MB resident, and most
requests (dashboard, holdings, transactions) never touch a quote. The
registry instantiates this provider eagerly, so a module-level import
would pay that cost on every boot.
"""

import logging
from datetime import datetime, timezone

from app.providers.base import FxRate, HistoryPoint, InstrumentRef, PriceQuote

logger = logging.getLogger(__name__)


def _yf():
    import yfinance

    return yfinance


class YFinanceProvider:
    def get_price(self, ref: InstrumentRef) -> PriceQuote | None:
        if not ref.ticker:
            return None
        try:
            fast_info = _yf().Ticker(ref.ticker).fast_info
            price = fast_info.get("lastPrice")
            currency = fast_info.get("currency") or ref.currency
        except Exception:
            logger.warning("yfinance price lookup failed for %s", ref.ticker, exc_info=True)
            return None

        if price is None:
            return None
        return PriceQuote(price=float(price), currency=currency, as_of=datetime.now(timezone.utc))

    def get_history(self, ref: InstrumentRef) -> list[HistoryPoint] | None:
        if not ref.ticker:
            return None
        try:
            # period="max" = oldest available; auto_adjust folds in
            # splits/dividends so the series is comparable over time.
            frame = _yf().Ticker(ref.ticker).history(period="max", interval="1d", auto_adjust=True)
        except Exception:
            logger.warning("yfinance history lookup failed for %s", ref.ticker, exc_info=True)
            return None

        if frame is None or frame.empty or "Close" not in frame.columns:
            return []

        points: list[HistoryPoint] = []
        for ts, close in frame["Close"].items():
            if close is None:
                continue
            close_f = float(close)
            if not close_f > 0:  # NaN, or a zero bad tick
                continue
            points.append(HistoryPoint(date=ts.date().isoformat(), close=close_f))
        return points

    def get_rate(self, base: str, quote: str) -> FxRate | None:
        if base == quote:
            return FxRate(base=base, quote=quote, rate=1.0, as_of=datetime.now(timezone.utc))

        symbol = f"{base}{quote}=X"
        try:
            fast_info = _yf().Ticker(symbol).fast_info
            rate = fast_info.get("lastPrice")
        except Exception:
            logger.warning("yfinance FX lookup failed for %s", symbol, exc_info=True)
            return None

        if rate is None:
            return None
        return FxRate(base=base, quote=quote, rate=float(rate), as_of=datetime.now(timezone.utc))
