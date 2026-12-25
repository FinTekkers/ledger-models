"""Which ProductInput input type values a security, and which market data that
input type needs. Backed by the valuation_input_types section of
ledger-models-protos/hierarchy.json; there is no mapping table in code. Same
rule in Java / Rust / Python / JS-TS. See docs/adr/valuation_input_types.md.

Resolution walks from the security's product_type up its parent chain. At each
node a coupon_types entry matching bond_details.coupon_type wins, then the
node's plain entry, then an unpriced listing. The first node with any match
decides. No match, or an unpriced match, raises UnmappedProductTypeError:
there is no default input type. A broken section raises InvalidRegistryError.

for_security builds the ProductInput for that input type from a security, its
price and its market data; check_product_input checks a ProductInput against the
same rule (LM-410). See docs/adr/product_input_builders.md. for_security_mbs
does the same for an MBS with its pool history, prepayment assumption and
MbsTerms (LM-590, docs/adr/mbs_pool_history_and_prepayment.md).

measures_for_input_type lists the measures valuation-service computes for an
input type, read from the packaged catalog/measures.json through the same lookup (LM-427).
There is no measure list in code.

LM-418 renamed "arm" to "input type". arm_for and measures_for_arm stay one
release as deprecated aliases, and hierarchy.json still loads with the legacy
valuation_arms / arm keys.
"""

from __future__ import annotations

import json
import warnings
from dataclasses import dataclass
from enum import Enum
from functools import lru_cache
from importlib import resources
from typing import Any, Dict, FrozenSet, Iterable, List, NamedTuple, Optional, Sequence, Set, Tuple
from uuid import UUID

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.security.coupon_type_pb2 import CouponTypeProto
from fintekkers.models.security.mbs_program_pb2 import MbsProgramProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.util.decimal_value_pb2 import DecimalValueProto
from fintekkers.requests.valuation.product_inputs_pb2 import (
    BondInput,
    CashInput,
    EquityInput,
    FrnInput,
    InflationIndexInput,
    MbsInput,
    OptionInput,
    PoolMonthProto,
    PrepaymentAssumptionProto,
    PrepaymentConventionProto,
    PrepaymentSourceProto,
    ProductInput,
    ReferenceRateFixingProto,
    TipsInput,
    YieldCurveInput,
)
from fintekkers.wrappers.models.errors import (
    InvalidRegistryError,
    MissingMarketDataError,
    MissingPriceSideError,
    ModelValidationError,
    UnmappedProductTypeError,
    violation,
)
from fintekkers.wrappers.models.security import product_hierarchy
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal, is_decimal_set, midpoint

_UNKNOWN_COUPON = CouponTypeProto.Name(CouponTypeProto.UNKNOWN_COUPON_TYPE)

_SECTION = "valuation_input_types"
_ENTRY_KEY = "input_type"
# Legacy names, still read for one release (LM-418).
_LEGACY_SECTION = "valuation_arms"
_LEGACY_ENTRY_KEY = "arm"


class MarketDataKind(str, Enum):
    """The closed requires vocabulary: market data an input type needs beyond the
    price, or takes without requiring it (an entry's accepts list, LM-691)."""

    CPI_U = "CPI_U"
    FRN_FIXINGS = "FRN_FIXINGS"
    FRN_CURVE = "FRN_CURVE"
    # LM-590: MbsInput.history and MbsInput.prepayment. Supplied through
    # for_security_mbs, not MarketData.
    MBS_POOL_HISTORY = "MBS_POOL_HISTORY"
    PREPAYMENT_ASSUMPTION = "PREPAYMENT_ASSUMPTION"
    # LM-691: OptionInput.underlier_price, rate_curve and dividends. Listed in
    # the option entry's accepts, never requires.
    UNDERLIER_PRICE = "UNDERLIER_PRICE"
    RATE_CURVE = "RATE_CURVE"
    DIVIDENDS = "DIVIDENDS"


class _InputTypeEntry(NamedTuple):
    input_type: str
    requires: Tuple[MarketDataKind, ...]
    # LM-691: taken but never required; empty when the entry has no accepts.
    accepts: Tuple[MarketDataKind, ...] = ()


class _ValuationInputTypes:
    """A parsed, checked valuation_input_types section."""

    def __init__(self, entries: Dict[str, Dict[Optional[str], _InputTypeEntry]], unpriced: FrozenSet[str]):
        # node -> coupon type name (None for the plain entry) -> input type
        self._entries = entries
        self._unpriced = unpriced

    def resolve(self, product_type: str, coupon_type: str) -> Optional[_InputTypeEntry]:
        """The deepest matching node's input type, or None when unmapped or unpriced."""
        node: Optional[str] = product_type
        while node is not None:
            by_coupon = self._entries.get(node)
            if by_coupon is not None:
                entry = by_coupon.get(coupon_type) or by_coupon.get(None)
                if entry is not None:
                    return entry
            if node in self._unpriced:
                return None
            node = product_hierarchy.parent_of(node)
        return None

    def require(self, product_type: str, coupon_type: str) -> _InputTypeEntry:
        entry = self.resolve(product_type, coupon_type)
        if entry is None:
            raise UnmappedProductTypeError(product_type, coupon_type)
        return entry

    def _covers(self, product_type: str) -> bool:
        node: Optional[str] = product_type
        while node is not None:
            if node in self._entries or node in self._unpriced:
                return True
            node = product_hierarchy.parent_of(node)
        return False

    def uncovered_leaves(self) -> List[str]:
        """Leaf product types (active and planned) with neither an entry nor an
        unpriced listing."""
        return [
            n for n in product_hierarchy.all_product_types()
            if not product_hierarchy.descendants_of(n) and not self._covers(n)
        ]

    def __eq__(self, other: object) -> bool:
        """Same entries (every node, coupon type, input type and requires list)
        and same unpriced nodes."""
        if not isinstance(other, _ValuationInputTypes):
            return NotImplemented
        return self._entries == other._entries and self._unpriced == other._unpriced

    __hash__ = None  # type: ignore[assignment]

    @staticmethod
    def from_hierarchy(root: Dict[str, Any]) -> "_ValuationInputTypes":
        """Parses and checks the valuation_input_types section of a whole
        hierarchy.json `root`. For one release a root with the legacy
        valuation_arms key instead loads the same way (LM-418); a root with
        both keys, or neither, raises InvalidRegistryError."""
        if not isinstance(root, dict):
            raise _bad("hierarchy.json root must be an object")
        current = _SECTION in root
        legacy = _LEGACY_SECTION in root
        if current and legacy:
            raise _bad(f"both {_SECTION} and {_LEGACY_SECTION} present")
        if not current and not legacy:
            raise InvalidRegistryError(f"hierarchy.json has no {_SECTION} section")
        return _parse_valuation_input_types(root[_SECTION if current else _LEGACY_SECTION])


def input_type_for(security: SecurityProto) -> str:
    """Name of the ProductInput.input oneof field that values `security`, e.g. "tips"."""
    return _shipped().require(_product_type_of(security), _coupon_type_of(security)).input_type


def arm_for(security: SecurityProto) -> str:
    """Deprecated: use input_type_for. Removed in a later release (LM-418)."""
    warnings.warn("arm_for is deprecated; use input_type_for", DeprecationWarning, stacklevel=2)
    return input_type_for(security)


def required_market_data(security: SecurityProto) -> List[MarketDataKind]:
    """Market data the security's input type needs, in file order. A fresh list; empty when none."""
    return list(_shipped().require(_product_type_of(security), _coupon_type_of(security)).requires)


def market_data_for(security: SecurityProto) -> List[MarketDataKind]:
    """LM-691: every kind of market data the security's input type can take:
    its requires list, then its accepts list, each in file order. Only requires
    is enforced: check_product_input and for_security never fail for a missing
    accepts kind. For an option this is UNDERLIER_PRICE, RATE_CURVE and
    DIVIDENDS. A fresh list. Raises UnmappedProductTypeError when the
    security's type has no input type."""
    entry = _shipped().require(_product_type_of(security), _coupon_type_of(security))
    return list(entry.requires) + list(entry.accepts)


def measures_for_input_type(input_type: str) -> List[int]:
    """The MeasureProto values valuation-service computes for `input_type` (e.g.
    "frn"), in catalog order: entries of the packaged catalog/measures.json
    with computed_by valuation-service and implemented true whose applies_to
    names a leaf product type the input type values, or an ancestor of one, and
    whose not_implemented_for names none of them (LM-595). Raises
    UnmappedProductTypeError(input_type, "UNKNOWN_COUPON_TYPE") when no leaf maps
    to `input_type`. A fresh list."""
    return _measures_for_input_type_in(_shipped_measures(), input_type)


def measures_for_arm(arm: str) -> List[int]:
    """Deprecated: use measures_for_input_type. Removed in a later release (LM-418)."""
    warnings.warn("measures_for_arm is deprecated; use measures_for_input_type", DeprecationWarning, stacklevel=2)
    return measures_for_input_type(arm)


def _measures_for_input_type_in(measures: List[Dict[str, Any]], input_type: str) -> List[int]:
    """measures_for_input_type over a given `measures` list."""
    input_types = _shipped()
    # Leaves resolve with no coupon type, as input_type_for does with no bond_details:
    # the BOND + FLOAT entry is ignored on purpose (docs/adr/valuation_input_types.md).
    leaves = [
        n for n in product_hierarchy.all_product_types()
        if not product_hierarchy.descendants_of(n) and n in ProductTypeProto.keys()
    ]
    lineage: Set[str] = set()
    for leaf in leaves:
        resolved = input_types.resolve(leaf, _UNKNOWN_COUPON)
        if resolved is None or resolved.input_type != input_type:
            continue
        node: Optional[str] = leaf
        while node is not None:
            lineage.add(node)
            node = product_hierarchy.parent_of(node)
    if not lineage:
        raise UnmappedProductTypeError(input_type, _UNKNOWN_COUPON)
    out: List[int] = []
    for m in measures:
        # Checked for every entry, so a malformed not_implemented_for fails here.
        not_implemented = _not_implemented_for_any(m, lineage)
        if m.get("computed_by") != "valuation-service" or m.get("implemented") is not True:
            continue
        if not _applies_to_any(m, lineage) or not_implemented:
            continue
        name = m.get("name")
        if name not in MeasureProto.keys():
            raise InvalidRegistryError(f"catalog/measures.json: '{name}' is not a MeasureProto name")
        value = MeasureProto.Value(name)
        if value not in out:
            out.append(value)
    return out


def _applies_to_any(m: Dict[str, Any], nodes: Set[str]) -> bool:
    """True when the catalog entry `m`'s applies_to names any of `nodes`.
    Raises InvalidRegistryError when applies_to is not a list."""
    applies_to = m.get("applies_to")
    if not isinstance(applies_to, list):
        raise InvalidRegistryError(f"catalog/measures.json: 'applies_to' must be a list in {m!r}")
    return any(node in nodes for node in applies_to)


def _not_implemented_for_any(m: Dict[str, Any], nodes: Set[str]) -> bool:
    """True when the catalog entry `m`'s optional not_implemented_for names any
    of `nodes` (LM-595). False when the key is absent. Raises
    InvalidRegistryError when it is not a list of names, or names one that
    applies_to does not cover (the name, or an ancestor of it)."""
    if "not_implemented_for" not in m:
        return False
    listed = m["not_implemented_for"]
    if not isinstance(listed, list) or not all(isinstance(n, str) for n in listed):
        raise InvalidRegistryError(f"catalog/measures.json: 'not_implemented_for' must be a list in {m!r}")
    for name in listed:
        if not _applies_to_any(m, _lineage(name)):
            raise InvalidRegistryError(
                f"catalog/measures.json: not_implemented_for names {name}, which applies_to does not cover, in {m!r}")
    return any(node in nodes for node in listed)


def _lineage(node: str) -> Set[str]:
    """`node` and its ancestors in hierarchy.json."""
    lineage: Set[str] = set()
    current: Optional[str] = node
    while current is not None:
        lineage.add(current)
        current = product_hierarchy.parent_of(current)
    return lineage


@lru_cache(maxsize=1)
def _shipped_measures() -> List[Dict[str, Any]]:
    """The packaged catalog's measures list. Read from the package only, with
    no repo-path fallback."""
    with resources.files("fintekkers.catalog").joinpath("measures.json").open("r", encoding="utf-8") as f:
        measures = json.load(f).get("measures")
    if not isinstance(measures, list):
        raise InvalidRegistryError("catalog/measures.json has no measures list")
    return measures


@dataclass(frozen=True)
class MarketData:
    """Market data for for_security: CPI_U is `cpi`, FRN_FIXINGS is
    `fixings`, FRN_CURVE is `curve`. Each is copied to the input type field of
    the same name (TipsInput.cpi, FrnInput.fixings, FrnInput.curve) when the
    input type has one; the others are ignored. The MBS kinds
    (MBS_POOL_HISTORY, PREPAYMENT_ASSUMPTION) are not here: they are
    for_security_mbs's history and prepayment arguments (LM-590)."""

    cpi: Optional[InflationIndexInput] = None
    fixings: Tuple[ReferenceRateFixingProto, ...] = ()
    curve: Optional[YieldCurveInput] = None


class PriceSide(Enum):
    """LM-518: which side of a price for_security sends as the valuation price.
    What the caller asks for, unlike PriceKind, which says what get_price()
    resolved to. MID is the LM-508 resolution (price, else the bid/ask midpoint,
    else the one side set); BID and ASK send that raw side and never fall back.
    Wrapper only; re-exported from fintekkers.wrappers.models.price. See
    docs/adr/price_bid_ask_mid.md."""

    MID = "MID"
    BID = "BID"
    ASK = "ASK"


def _is_side_set(price: PriceProto, field: str) -> bool:
    """Whether `field` ("price", "bid" or "ask") is present and holds a decimal."""
    return price.HasField(field) and is_decimal_set(getattr(price, field))


def _side_price(price: PriceProto, side: PriceSide) -> DecimalValueProto:
    """LM-518: the raw bid or ask decimal, as is. Raises MissingPriceSideError
    when that side is unset or empty."""
    field = side.name.lower()
    if not _is_side_set(price, field):
        raw = price.uuid.raw_uuid
        raise MissingPriceSideError(side.name, UUID(bytes=raw) if len(raw) == 16 else None)
    return getattr(price, field)


def _resolved_price(price: PriceProto) -> Optional[DecimalValueProto]:
    """LM-508: the resolved price decimal for for_security, or None when none is set."""
    has = {f: _is_side_set(price, f) for f in ("price", "bid", "ask")}
    if has["price"]:
        return price.price
    if has["bid"] and has["ask"]:
        return encode_decimal(midpoint(decode_decimal(price.bid), decode_decimal(price.ask)))
    if has["bid"]:
        return price.bid
    if has["ask"]:
        return price.ask
    return None


def for_security(security: SecurityProto, price: PriceProto,
                 market_data: Optional[MarketData] = None, *,
                 price_side: PriceSide = PriceSide.MID) -> ProductInput:
    """The ProductInput for `security`, in the input type input_type_for picks.

    Sets the input type's security and puts the price's resolved value into
    clean_price (bond, tips, frn, mbs) or unit_price (equity, cash, option). LM-508:
    the value is the PriceProto comment's order: price if set; else the bid/ask
    midpoint when both are set; else the one side that is set, so a bid-only
    quote is valued at its bid. Price, bid or ask is copied as is; only the
    midpoint is a new decimal. With none set the price field is left unset.
    LM-518: `price_side` BID or ASK sends that raw side instead, and raises
    MissingPriceSideError when the price lacks it (no fallback). `price` is
    only read. Raises TypeError when `price_side` is not a PriceSide.
    Never sets cost_basis. Raises UnmappedProductTypeError when the type has no input type and
    MissingMarketDataError when `market_data` lacks a kind the input type requires.
    """
    out = _build(security, price, market_data, price_side)
    check_product_input(out)
    return out


@dataclass(frozen=True)
class MbsTerms:
    """LM-590: the four scalar MbsInput terms for for_security_mbs, copied to
    MbsInput fields 12-15 as they are. None (or UNKNOWN_MBS_PROGRAM) leaves the
    field unset, and check_product_input then rejects it: there is no default.
    pass_through_rate and model_yield are PERCENTAGES like coupon_rate (4.5 =
    4.5%); payment_delay_days is days after the accrual month end (24 for UMBS
    30-year). model_yield is needed only when the price resolves to nothing.
    See docs/adr/mbs_pool_history_and_prepayment.md."""

    pass_through_rate: Optional[DecimalValueProto] = None
    payment_delay_days: Optional[int] = None
    program: int = MbsProgramProto.UNKNOWN_MBS_PROGRAM
    model_yield: Optional[DecimalValueProto] = None


@dataclass(frozen=True)
class MbsInputs:
    """LM-590: the MBS-only inputs of for_security_mbs in one value, for
    callers that pass them through (ValuationService.run_valuation's `mbs`)."""

    history: Tuple[PoolMonthProto, ...]
    prepayment: Optional[PrepaymentAssumptionProto]
    terms: MbsTerms


def for_security_mbs(security: SecurityProto, price: PriceProto, market_data: Optional[MarketData],
                     history: Sequence[PoolMonthProto], prepayment: Optional[PrepaymentAssumptionProto],
                     terms: MbsTerms, *, price_side: PriceSide = PriceSide.MID) -> ProductInput:
    """LM-590: the mbs ProductInput for an agency MBS, with its pool history,
    prepayment assumption and terms. for_security's other overload for MBS.

    Builds what for_security builds (security, the price per `price_side`),
    then copies `history` to MbsInput.history (10), `prepayment` to
    prepayment (11) and `terms` to fields 12-15, as they are: nothing is
    derived or defaulted. To derive a PSA speed from the history, call
    prepayment.derived_psa first. Then runs check_product_input. Raises
    ModelValidationError on product_input.mbs when `security` is not valued
    by the mbs input type; MissingMarketDataError when `history` is empty
    (MBS_POOL_HISTORY) or `prepayment` is None (PREPAYMENT_ASSUMPTION);
    ModelValidationError naming the field for a month with no month or
    factor, an UNKNOWN or speedless prepayment, a missing term, or no price
    and no model_yield (mbs.model_yield). The caller's protos are only read."""
    if not isinstance(terms, MbsTerms):
        raise TypeError(f"terms must be MbsTerms, got {terms!r}")
    input_type = input_type_for(security)
    if input_type != "mbs":
        raise ModelValidationError([violation(
            "product_input.mbs", _uuid_of(security),
            f"for_security_mbs needs a security the mbs input type values; product_type "
            f"{_product_type_of(security)} has input type {input_type}")])
    out = _build(security, price, market_data, price_side)
    mbs = out.mbs
    mbs.history.extend(history)
    if prepayment is not None:
        mbs.prepayment.CopyFrom(prepayment)
    if terms.pass_through_rate is not None:
        mbs.pass_through_rate.CopyFrom(terms.pass_through_rate)
    if terms.payment_delay_days is not None:
        mbs.payment_delay_days = terms.payment_delay_days
    mbs.program = terms.program
    if terms.model_yield is not None:
        mbs.model_yield.CopyFrom(terms.model_yield)
    check_product_input(out)
    return out


def _build(security: SecurityProto, price: PriceProto, market_data: Optional[MarketData],
           price_side: PriceSide) -> ProductInput:
    """The unchecked ProductInput for_security returns."""
    if not isinstance(price_side, PriceSide):
        raise TypeError(f"price_side must be a PriceSide, got {price_side!r}")
    md = market_data if market_data is not None else MarketData()
    input_type = input_type_for(security)
    p = _resolved_price(price) if price_side is PriceSide.MID else _side_price(price, price_side)
    out = ProductInput()
    if input_type == "bond":
        out.bond.CopyFrom(BondInput(security=security, clean_price=p))
    elif input_type == "tips":
        out.tips.CopyFrom(TipsInput(security=security, clean_price=p, cpi=md.cpi))
    elif input_type == "frn":
        out.frn.CopyFrom(FrnInput(security=security, clean_price=p, curve=md.curve, fixings=md.fixings))
    elif input_type == "mbs":
        out.mbs.CopyFrom(MbsInput(security=security, clean_price=p))
    elif input_type == "equity":
        out.equity.CopyFrom(EquityInput(security=security, unit_price=p))
    elif input_type == "cash":
        out.cash.CopyFrom(CashInput(security=security, unit_price=p))
    elif input_type == "option":
        # LM-686: unit_price per share; the multiplier stays on the security.
        out.option.CopyFrom(OptionInput(security=security, unit_price=p))
    else:
        raise InvalidRegistryError(f"for_security has no builder for input type {input_type}")
    return out


# LM-586 (owner ruling, 21 Dec): measures that use no price. An mbs input
# whose request asks only for these needs neither clean_price nor model_yield.
_PRICE_INDEPENDENT_MEASURES: FrozenSet[int] = frozenset({MeasureProto.WEIGHTED_AVERAGE_LIFE})


def check_product_input(product_input: ProductInput, measures: Optional[Iterable[int]] = None) -> None:
    """Checks `product_input` is the input type input_type_for picks for its security, and
    holds every market-data kind that input type requires. Raises ModelValidationError
    (no input type, the wrong input type, or a bond with both clean_price and
    yield_to_maturity set, LM-571), UnmappedProductTypeError or
    MissingMarketDataError. An mbs input must then also pass the LM-590 field
    rules (_mbs_violations): ModelValidationError with one violation per bad
    field. `measures` (LM-586) are the MeasureProto values the request asks
    for: when there is at least one and every one is WEIGHTED_AVERAGE_LIFE, an
    mbs input needs no clean_price or model_yield. None or empty keeps the
    price rule."""
    input_type = product_input.WhichOneof("input")
    if input_type is None:
        raise ModelValidationError([violation("product_input", None, "no ProductInput input type is set")])
    security = getattr(product_input, input_type).security
    resolved = _shipped().require(_product_type_of(security), _coupon_type_of(security))
    if resolved.input_type != input_type:
        raise ModelValidationError([violation(
            f"product_input.{input_type}", _uuid_of(security),
            f"input type {input_type} does not match input type {resolved.input_type}"
            f" for product_type {_product_type_of(security)}")])
    # LM-571: a price or a yield, never both; presence, not value, decides.
    if input_type == "bond" and product_input.bond.HasField("clean_price") \
            and product_input.bond.HasField("yield_to_maturity"):
        raise ModelValidationError([violation(
            "product_input.bond.yield_to_maturity", _uuid_of(security),
            "clean_price and yield_to_maturity are both set; send one")])
    for kind in resolved.requires:
        if not _has(product_input, kind):
            raise MissingMarketDataError(input_type, kind.value, f"{input_type}.{_FIELD_OF[kind]}", _uuid_of(security))
    if input_type == "mbs":
        requested = set(measures) if measures is not None else set()
        price_needed = not requested or not requested <= _PRICE_INDEPENDENT_MEASURES
        bad = _mbs_violations(product_input.mbs, _uuid_of(security), price_needed)
        if bad:
            raise ModelValidationError(bad)


def _decimal_set(message: Any, field: str) -> bool:
    return message.HasField(field) and is_decimal_set(getattr(message, field))


def _mbs_violations(mbs: MbsInput, object_id: Optional[UUID], price_needed: bool) -> List[Any]:
    """LM-590: no hidden defaults on MbsInput. One violation per bad field, in
    field order: a history month with no month or factor, an UNKNOWN
    convention or unset speed (both on mbs.prepayment.speed: a speed has no
    unit without its convention), an UNKNOWN source, a missing
    pass_through_rate, payment_delay_days (or a negative one) or program, and
    neither clean_price nor model_yield (mbs.model_yield) when `price_needed`."""
    out = []
    for i, month in enumerate(mbs.history):
        if not month.HasField("month"):
            out.append(violation(f"mbs.history[{i}].month", object_id, "month is required"))
        if not _decimal_set(month, "factor"):
            out.append(violation(f"mbs.history[{i}].factor", object_id, "factor is required"))
    prepayment = mbs.prepayment
    if prepayment.convention == PrepaymentConventionProto.UNKNOWN_PREPAYMENT_CONVENTION:
        out.append(violation("mbs.prepayment.speed", object_id,
                             "convention is UNKNOWN_PREPAYMENT_CONVENTION: send PSA or CPR"))
    if not _decimal_set(prepayment, "speed"):
        out.append(violation("mbs.prepayment.speed", object_id, "speed is required"))
    if prepayment.source == PrepaymentSourceProto.UNKNOWN_PREPAYMENT_SOURCE:
        out.append(violation("mbs.prepayment.source", object_id,
                             "source is UNKNOWN_PREPAYMENT_SOURCE: send DERIVED or USER"))
    if not _decimal_set(mbs, "pass_through_rate"):
        out.append(violation("mbs.pass_through_rate", object_id, "pass_through_rate is required"))
    if not mbs.HasField("payment_delay_days"):
        out.append(violation("mbs.payment_delay_days", object_id, "payment_delay_days is required"))
    elif mbs.payment_delay_days < 0:
        out.append(violation("mbs.payment_delay_days", object_id,
                             f"payment_delay_days must not be negative, got {mbs.payment_delay_days}"))
    if mbs.program == MbsProgramProto.UNKNOWN_MBS_PROGRAM:
        out.append(violation("mbs.program", object_id, "program is required: UNKNOWN_MBS_PROGRAM is invalid"))
    if price_needed and not _decimal_set(mbs, "clean_price") and not _decimal_set(mbs, "model_yield"):
        out.append(violation("mbs.model_yield", object_id, "a clean_price or a model_yield is required"))
    return out


# The ProductInput input type field (and MarketData field) that holds each kind.
_FIELD_OF = {
    MarketDataKind.CPI_U: "cpi",
    MarketDataKind.FRN_FIXINGS: "fixings",
    MarketDataKind.FRN_CURVE: "curve",
    MarketDataKind.MBS_POOL_HISTORY: "history",
    MarketDataKind.PREPAYMENT_ASSUMPTION: "prepayment",
    MarketDataKind.UNDERLIER_PRICE: "underlier_price",
    MarketDataKind.RATE_CURVE: "rate_curve",
    MarketDataKind.DIVIDENDS: "dividends",
}


def _has(product_input: ProductInput, kind: MarketDataKind) -> bool:
    """Whether `product_input` holds `kind`. A cpi with neither readings nor
    reference_cpi does not count. A set prepayment counts, valid or not:
    check_product_input then checks its fields (LM-590). A dividends wrapper
    with no entries counts: the caller expects none (LM-691)."""
    if kind == MarketDataKind.CPI_U:
        return product_input.HasField("tips") and product_input.tips.cpi.WhichOneof("cpi") is not None
    if kind == MarketDataKind.FRN_FIXINGS:
        return product_input.HasField("frn") and len(product_input.frn.fixings) > 0
    if kind == MarketDataKind.FRN_CURVE:
        return product_input.HasField("frn") and product_input.frn.HasField("curve")
    if kind == MarketDataKind.MBS_POOL_HISTORY:
        return product_input.HasField("mbs") and len(product_input.mbs.history) > 0
    if kind == MarketDataKind.PREPAYMENT_ASSUMPTION:
        return product_input.HasField("mbs") and product_input.mbs.HasField("prepayment")
    if kind in (MarketDataKind.UNDERLIER_PRICE, MarketDataKind.RATE_CURVE, MarketDataKind.DIVIDENDS):
        return product_input.HasField("option") and product_input.option.HasField(_FIELD_OF[kind])
    raise InvalidRegistryError(f"no presence rule for market data {kind}")


def _uuid_of(security: SecurityProto) -> Optional[UUID]:
    raw = security.uuid.raw_uuid
    return UUID(bytes=raw) if len(raw) == 16 else None


def _product_type_of(security: SecurityProto) -> str:
    return _enum_name(ProductTypeProto, security.product_type)


def _coupon_type_of(security: SecurityProto) -> str:
    """Read from the proto field only; unset bond_details reads as UNKNOWN_COUPON_TYPE."""
    if not security.HasField("bond_details"):
        return _UNKNOWN_COUPON
    return _enum_name(CouponTypeProto, security.bond_details.coupon_type)


def _enum_name(enum: Any, value: int) -> str:
    try:
        return enum.Name(value)
    except ValueError:
        return str(value)


@lru_cache(maxsize=1)
def _shipped() -> _ValuationInputTypes:
    root: Dict[str, Any] = {}
    for key in (_SECTION, _LEGACY_SECTION):
        section = product_hierarchy.registry_section(key)
        if section is not None:
            root[key] = section
    return _ValuationInputTypes.from_hierarchy(root)


def _bad(detail: str) -> InvalidRegistryError:
    return InvalidRegistryError(f"hierarchy.json {_SECTION}: {detail}")


def _strings(body: Dict[str, Any], key: str) -> List[str]:
    values = body.get(key)
    if not isinstance(values, list) or not all(isinstance(v, str) for v in values):
        raise _bad(f"'{key}' must be a list of strings in {body!r}")
    return values


def _string(body: Dict[str, Any], key: str) -> str:
    value = body.get(key)
    if not isinstance(value, str):
        raise _bad(f"'{key}' must be a string in {body!r}")
    return value


def _parse_valuation_input_types(section: Dict[str, Any]) -> _ValuationInputTypes:
    """Parses and checks a valuation_input_types section against the shipped
    product_types tree, the ProductInput oneof and the CouponTypeProto /
    MarketDataKind vocabularies. Raises InvalidRegistryError on any failure."""
    if not isinstance(section, dict):
        raise _bad("section must be an object")
    product_types = set(product_hierarchy.all_product_types())
    input_types = {f.name for f in ProductInput.DESCRIPTOR.oneofs_by_name["input"].fields}
    coupon_types = set(CouponTypeProto.keys())
    kinds = {k.value: k for k in MarketDataKind}

    entries_raw = section.get("entries")
    if not isinstance(entries_raw, list):
        raise _bad("'entries' must be a list")
    entries: Dict[str, Dict[Optional[str], _InputTypeEntry]] = {}
    for body in entries_raw:
        if not isinstance(body, dict):
            raise _bad(f"entry must be an object, got {body!r}")
        node = _string(body, "node")
        if node not in product_types:
            raise _bad(f"node '{node}' is not in product_types")
        input_type = _string(body, _input_type_key(body))
        if input_type not in input_types:
            raise _bad(f"input_type '{input_type}' is not a ProductInput.input field")
        requires = []
        for value in _strings(body, "requires"):
            if value not in kinds:
                raise _bad(f"requires value '{value}' is not one of {', '.join(kinds)}")
            requires.append(kinds[value])
        # LM-691: optional, never enforced; missing reads as empty.
        accepts = []
        for value in _strings(body, "accepts") if "accepts" in body else []:
            if value not in kinds:
                raise _bad(f"accepts value '{value}' is not one of {', '.join(kinds)}")
            if kinds[value] in requires:
                raise _bad(f"node {node} lists {value} in both requires and accepts")
            accepts.append(kinds[value])
        coupons: List[Optional[str]] = [None]
        if "coupon_types" in body:
            coupons = list(_strings(body, "coupon_types"))
            for c in coupons:
                if c not in coupon_types:
                    raise _bad(f"coupon_types value '{c}' is not a CouponTypeProto name")
        by_coupon = entries.setdefault(node, {})
        for c in coupons:
            if c in by_coupon:
                raise _bad(f"duplicate entry for node {node}" + (f", coupon_type {c}" if c else ""))
            by_coupon[c] = _InputTypeEntry(input_type, tuple(requires), tuple(accepts))

    unpriced: Set[str] = set()
    for node in _strings(section, "unpriced"):
        if node not in product_types:
            raise _bad(f"node '{node}' is not in product_types")
        if node in entries:
            raise _bad(f"node {node} is both mapped and unpriced")
        unpriced.add(node)
    return _ValuationInputTypes(entries, frozenset(unpriced))


def _input_type_key(body: Dict[str, Any]) -> str:
    """The key that names an entry's input type: input_type, or for one release
    the legacy arm (LM-418). An entry with both raises InvalidRegistryError."""
    if _ENTRY_KEY in body and _LEGACY_ENTRY_KEY in body:
        raise _bad(f"entry has both {_ENTRY_KEY} and {_LEGACY_ENTRY_KEY}: {body!r}")
    return _LEGACY_ENTRY_KEY if _LEGACY_ENTRY_KEY in body else _ENTRY_KEY
