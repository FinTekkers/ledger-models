"""Price selection (LM-532): which stored price a caller gets back. Pure:
protos in, the chosen price out. PriceService.get_price and get_close_price
use these after fetching; the same rules run in Java, Rust and JS against
test-fixtures/price/lm-532-cases.json.

Sources: with none named, every source except TRADE_REPORT; with some named,
only those. UNKNOWN_PRICE_SOURCE (0) and MARKET are the same source on both
sides. An unrecognised number matches only itself. Latest: greatest as_of
(seconds, then nanos); on an exact tie, the smallest UUID string. Close: the
latest CLOSE price that is not a TRADE_REPORT, else the latest price that is
not a TRADE_REPORT with a warning. See docs/adr/price_kind_and_trade_reports.md.
"""

from dataclasses import dataclass
from datetime import date, datetime, timezone
from typing import Iterable, Optional
from uuid import UUID

from fintekkers.models.price.price_kind_pb2 import PriceKindProto
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.price.price_source_pb2 import PriceSourceProto
from fintekkers.wrappers.models.price import Price


@dataclass(frozen=True)
class ClosePrice:
    """The close for a day: the price, or None when the day has none; and the
    warning, set only when the price is not a CLOSE."""
    price: Optional[Price] = None
    warning: Optional[str] = None


def matches_sources(proto: PriceProto, sources: Iterable[int]) -> bool:
    """True when this price's source is one of ``sources``, or, with no
    sources, when it is not a TRADE_REPORT."""
    source = _canonical(proto.price_source)
    wanted = {_canonical(s) for s in sources}
    if not wanted:
        return source != PriceSourceProto.TRADE_REPORT
    return source in wanted


def latest(protos: Iterable[PriceProto]) -> Optional[PriceProto]:
    """The price with the greatest as_of; on a tie, the smallest UUID string.
    None when there are none."""
    best: Optional[PriceProto] = None
    for proto in protos:
        if best is None or _later(proto, best):
            best = proto
    return best


def select_close(protos: Iterable[PriceProto], on: date) -> ClosePrice:
    """The close among ``protos``, which the caller has already limited to the
    UTC day ``on`` (used only for the warning). TRADE_REPORT prices are never
    returned."""
    candidates = [p for p in protos if matches_sources(p, ())]
    close = latest(p for p in candidates if p.price_kind == PriceKindProto.CLOSE)
    if close is not None:
        return ClosePrice(Price(close))
    fallback = latest(candidates)
    if fallback is None:
        return ClosePrice()
    return ClosePrice(Price(fallback), close_warning(fallback, on))


def close_warning(proto: PriceProto, on: date) -> str:
    """The warning for returning ``proto`` as the close on ``on`` when it is not
    a CLOSE."""
    seconds, _nanos = as_of_instant(proto)
    at = datetime.fromtimestamp(seconds, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    kind = _name(PriceKindProto, proto.price_kind)
    source = _name(PriceSourceProto, _canonical(proto.price_source))
    return f"No CLOSE price on {on.isoformat()}; returned the latest {kind} {source} price at {at}"


def as_of_instant(proto: PriceProto) -> tuple[int, int]:
    """as_of as (seconds, nanos) since the epoch, for exact ordering; (0, 0)
    when unset."""
    timestamp = proto.as_of.timestamp
    return timestamp.seconds, timestamp.nanos


def _later(proto: PriceProto, than: PriceProto) -> bool:
    a, b = as_of_instant(proto), as_of_instant(than)
    if a != b:
        return a > b
    return _uuid_text(proto) < _uuid_text(than)


def _uuid_text(proto: PriceProto) -> str:
    raw = proto.uuid.raw_uuid
    return str(UUID(bytes=raw)) if len(raw) == 16 else raw.hex()


def _canonical(source: int) -> int:
    """0 reads as MARKET."""
    return PriceSourceProto.MARKET if source == PriceSourceProto.UNKNOWN_PRICE_SOURCE else source


def _name(enum, value: int) -> str:
    """The enum value's name, or the number when it is unrecognised."""
    descriptor = enum.DESCRIPTOR.values_by_number.get(value)
    return descriptor.name if descriptor is not None else str(value)
