from pydantic import BaseModel, ConfigDict, Field

from app.models.instrument import AssetClass


class InstrumentUpdate(BaseModel):
    """Every field optional: the UI patches one thing at a time (rename,
    set a ticker, include/exclude)."""

    name: str | None = Field(default=None, min_length=1)
    ticker: str | None = None
    included: bool | None = None


class InstrumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    isin: str | None
    ticker: str | None
    name: str
    currency: str
    asset_class: AssetClass
    auto_price_enabled: bool
    included: bool
    target_weight: float | None


class TargetAllocationIn(BaseModel):
    """The whole target allocation: instrument id -> share (0..1].
    Instruments left out lose their target; an empty map clears it."""

    targets: dict[int, float]


class InstrumentPositionOut(BaseModel):
    """An instrument plus the position derived from its transactions."""

    instrument: InstrumentOut
    quantity: float
    avg_cost: float
    invested: float
    commissions: float
    transaction_count: int


class TickerResolveOut(BaseModel):
    # instrument name -> resolved ticker
    resolved: dict[str, str]
    # names the source couldn't resolve; these need a manual ticker
    unresolved: list[str]
