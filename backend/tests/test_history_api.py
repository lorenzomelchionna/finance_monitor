"""End-to-end coverage of GET /api/portfolio/history with a stubbed
history provider (no network)."""

from datetime import date

from fastapi.testclient import TestClient
from sqlmodel import Session, SQLModel, create_engine
from sqlmodel.pool import StaticPool

from app.db import get_session
from app.main import app
from app.models.instrument import Instrument
from app.providers import registry
from app.providers.base import HistoryPoint, InstrumentRef
from tests.helpers import buy


class FakeHistoryProvider:
    def __init__(self, by_ticker: dict[str, list[HistoryPoint]]) -> None:
        self._by_ticker = by_ticker

    def get_history(self, ref: InstrumentRef) -> list[HistoryPoint] | None:
        return self._by_ticker.get(ref.ticker)


def _client_with_fresh_db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    SQLModel.metadata.create_all(engine)

    def _get_session():
        with Session(engine) as s:
            yield s

    app.dependency_overrides[get_session] = _get_session
    return TestClient(app), engine


def test_portfolio_history_aggregates_and_reports_series(monkeypatch):
    client, engine = _client_with_fresh_db()
    try:
        with Session(engine) as s:
            a = Instrument(ticker="AAA", name="Alpha", currency="EUR")
            b = Instrument(ticker="BBB", name="Beta", currency="EUR")
            s.add_all([a, b])
            s.commit()
            s.refresh(a)
            s.refresh(b)
            s.add_all([
                buy(a, 2, 1.0, on=date(2020, 1, 1)),
                buy(b, 1, 1.0, on=date(2020, 1, 1)),
            ])
            s.commit()

        fake = FakeHistoryProvider({
            "AAA": [HistoryPoint("2020-01-01", 100.0), HistoryPoint("2020-01-02", 110.0)],
            "BBB": [HistoryPoint("2020-01-01", 50.0), HistoryPoint("2020-01-02", 60.0)],
        })
        monkeypatch.setitem(registry._HISTORY_PROVIDERS, "yfinance", fake)

        resp = client.get("/api/portfolio/history")
        assert resp.status_code == 200
        body = resp.json()

        assert body["base_currency"] == "EUR"
        assert len(body["series"]) == 2
        assert body["warnings"] == []

        portfolio = body["portfolio"]
        assert portfolio[0]["value"] == 2 * 100 + 1 * 50  # 250
        assert portfolio[1]["value"] == 2 * 110 + 1 * 60  # 280
    finally:
        app.dependency_overrides.clear()


def test_portfolio_history_warns_on_unresolved_and_non_base_currency(monkeypatch):
    client, engine = _client_with_fresh_db()
    try:
        with Session(engine) as s:
            eur = Instrument(ticker="EUR1", name="EurOk", currency="EUR")
            usd = Instrument(ticker="USD1", name="UsdAsset", currency="USD")
            broken = Instrument(ticker="NOPE", name="Unresolved", currency="EUR")
            s.add_all([eur, usd, broken])
            s.commit()
            for i in (eur, usd, broken):
                s.refresh(i)
            s.add_all([
                buy(eur, 1, 1.0, on=date(2020, 1, 1)),
                buy(usd, 1, 1.0, on=date(2020, 1, 1)),
                buy(broken, 1, 1.0, on=date(2020, 1, 1)),
            ])
            s.commit()

        fake = FakeHistoryProvider({
            "EUR1": [HistoryPoint("2020-01-01", 10.0)],
            "USD1": [HistoryPoint("2020-01-01", 20.0)],
            # NOPE returns None (unresolved ticker)
        })
        monkeypatch.setitem(registry._HISTORY_PROVIDERS, "yfinance", fake)

        body = client.get("/api/portfolio/history").json()

        # USD charted individually but excluded from aggregate; only EUR1 in it.
        assert len(body["series"]) == 2  # EUR1 + USD1 (NOPE has no series)
        assert body["portfolio"][0]["value"] == 10.0
        assert any("USD" in w for w in body["warnings"])
        assert any("Unresolved" in w for w in body["warnings"])
    finally:
        app.dependency_overrides.clear()


def test_portfolio_history_per_instrument_invested(monkeypatch):
    client, engine = _client_with_fresh_db()
    try:
        with Session(engine) as s:
            a = Instrument(ticker="AAA", name="Alpha", currency="EUR")
            s.add(a)
            s.commit()
            s.refresh(a)
            # First buy lands on the second history date, so the first
            # point has no capital invested yet (the 0.0-before-first-buy
            # case, not a divide-by-zero — cumulative_invested never
            # divides).
            s.add(buy(a, 1, 105.0, on=date(2020, 1, 2)))
            s.commit()

        fake = FakeHistoryProvider({
            "AAA": [
                HistoryPoint("2020-01-01", 100.0),
                HistoryPoint("2020-01-02", 105.0),
                HistoryPoint("2020-01-03", 110.0),
            ],
        })
        monkeypatch.setitem(registry._HISTORY_PROVIDERS, "yfinance", fake)

        body = client.get("/api/portfolio/history").json()

        points = body["series"][0]["points"]
        assert [p["invested"] for p in points] == [0.0, 105.0, 105.0]
        # position_value (qty held * close) is comparable to `invested` for
        # a gain %, unlike `close` itself. None before the first purchase
        # (actual_portfolio_value starts there by construction, not a
        # divide-by-zero guard), then qty(1) * close.
        assert [p["position_value"] for p in points] == [None, 105.0, 110.0]
    finally:
        app.dependency_overrides.clear()


def test_portfolio_history_index_is_flow_neutral_and_calibrates(monkeypatch):
    client, engine = _client_with_fresh_db()
    try:
        with Session(engine) as s:
            a = Instrument(ticker="AAA", name="Alpha", currency="EUR")
            s.add(a)
            s.commit()
            s.refresh(a)
            s.add_all([
                buy(a, 1, 100.0, on=date(2020, 1, 1)),
                buy(a, 9, 80.0, on=date(2020, 7, 1)),
            ])
            s.commit()

        fake = FakeHistoryProvider({
            "AAA": [
                HistoryPoint("2018-01-01", 50.0),
                HistoryPoint("2020-01-01", 100.0),
                HistoryPoint("2020-07-01", 80.0),
                HistoryPoint("2021-01-01", 88.0),
            ],
        })
        monkeypatch.setitem(registry._HISTORY_PROVIDERS, "yfinance", fake)

        body = client.get("/api/portfolio/history").json()

        # Value goes 100 -> 800 thanks to the second buy; index still falls.
        assert [round(p["index"], 6) for p in body["portfolio"]] == [1.0, 0.8, 0.88]
        cal = body["calibration"]
        # Calibration reaches back past the first purchase.
        assert cal["start_date"] == "2018-01-01"
        assert cal["late_instruments"] == []
        assert round(cal["max_drawdown"], 6) == 0.2
    finally:
        app.dependency_overrides.clear()


def test_portfolio_history_no_calibration_on_short_series(monkeypatch):
    client, engine = _client_with_fresh_db()
    try:
        with Session(engine) as s:
            a = Instrument(ticker="AAA", name="Alpha", currency="EUR")
            s.add(a)
            s.commit()
            s.refresh(a)
            s.add(buy(a, 1, 100.0, on=date(2020, 1, 1)))
            s.commit()
        fake = FakeHistoryProvider({
            "AAA": [HistoryPoint("2020-01-01", 100.0), HistoryPoint("2020-01-02", 110.0)],
        })
        monkeypatch.setitem(registry._HISTORY_PROVIDERS, "yfinance", fake)
        assert client.get("/api/portfolio/history").json()["calibration"] is None
    finally:
        app.dependency_overrides.clear()


def test_portfolio_history_discloses_what_it_leaves_out(monkeypatch):
    client, engine = _client_with_fresh_db()
    try:
        with Session(engine) as s:
            eur = Instrument(ticker="EUR1", name="EurOk", currency="EUR")
            usd = Instrument(ticker="USD1", name="UsdAsset", currency="USD")
            sold = Instrument(ticker="SOLD", name="Venduto", currency="EUR")
            s.add_all([eur, usd, sold])
            s.commit()
            for i in (eur, usd, sold):
                s.refresh(i)
            closing = buy(sold, 1, 10.0, on=date(2020, 2, 1))
            closing.sign = "V"
            s.add_all([
                buy(eur, 1, 10.0, on=date(2020, 1, 1)),
                buy(usd, 1, 10.0, on=date(2020, 1, 1)),
                buy(sold, 1, 10.0, on=date(2020, 1, 1)),
                closing,
            ])
            s.commit()
        points = [HistoryPoint("2020-01-01", 10.0), HistoryPoint("2020-07-01", 11.0), HistoryPoint("2021-06-01", 12.0)]
        fake = FakeHistoryProvider({"EUR1": points, "USD1": points, "SOLD": points})
        monkeypatch.setitem(registry._HISTORY_PROVIDERS, "yfinance", fake)

        body = client.get("/api/portfolio/history").json()
        assert body["calibration"]["missing_instruments"] == ["UsdAsset"]
        assert any("Venduto" in w and "chiusa" in w for w in body["warnings"])
        assert [round(p["index"], 6) for p in body["series"][0]["points"]] == [1.0, 1.1, 1.2]
    finally:
        app.dependency_overrides.clear()
