"""LM-518: ValuationService.run_valuation takes an optional settlement_convention
(sent unchanged) and price_side (MID / BID / ASK). BID and ASK send that raw
side and never fall back; a missing side raises MissingPriceSideError before any
request. With neither argument the request is byte for byte today's.
"""
import json
from datetime import datetime
from decimal import Decimal
from pathlib import Path

import pytest
from google.protobuf.timestamp_pb2 import Timestamp

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.position.position_pb2 import PositionProto
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.util.decimal_value_pb2 import DecimalValueProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.models.util.version_pb2 import VersionProto
from fintekkers.requests.valuation.product_inputs_pb2 import BondInput, ProductInput
from fintekkers.requests.valuation.valuation_request_pb2 import ValuationRequestProto
from fintekkers.wrappers.models.errors import MissingPriceSideError, ModelValidationError
from fintekkers.wrappers.models.position import Position
from fintekkers.wrappers.models.price import Price, PriceSide
from fintekkers.wrappers.models.security.security import Security
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil
from fintekkers.wrappers.requests.valuation import ValuationRequests
from fintekkers.wrappers.services.valuation import ValuationService

FIXTURES = Path(__file__).resolve().parents[4] / "test-fixtures" / "product-inputs"
AS_OF = datetime(2026, 11, 25, 9, 30)
MEASURES = [MeasureProto.MARKET_VALUE]


class _RecordingStub:
    def __init__(self):
        self.requests = []

    def RunValuation(self, request):
        self.requests.append(request)


def _service() -> ValuationService:
    service = object.__new__(ValuationService)
    service.stub = _RecordingStub()
    return service


def _security(name: str) -> Security:
    case = json.loads((FIXTURES / f"{name}.json").read_text())
    return Security(SecurityProto.FromString(bytes.fromhex(case["security_hex"])))


def _quote(**sides) -> Price:
    return Price.create_quote(None, Timestamp(seconds=1_790_000_000),
                              **{k: Decimal(v) for k, v in sides.items()})


def _run(service: ValuationService, security: Security, price: Price, **kwargs) -> None:
    service.run_valuation(security=security, position=Position(PositionProto()), price=price,
                          measures=MEASURES, asOf=AS_OF, **kwargs)


def _sent_price(request: ValuationRequestProto) -> Decimal:
    chosen = getattr(request.product_input, request.product_input.WhichOneof("input"))
    return decode_decimal(chosen.clean_price if hasattr(chosen, "clean_price") else chosen.unit_price)


def _convention():
    return ValuationRequests.settlement_convention(LocalDateProto(year=2026, month=11, day=25), 1, "US_SIFMA")


def test_settlement_convention_passed_through_unchanged():
    convention = _convention()
    before = convention.SerializeToString(deterministic=True)
    service = _service()
    _run(service, _security("bond"), _quote(price="99.40"), settlement_convention=convention)
    [request] = service.stub.requests
    sent = request.settlement_convention
    assert (sent.trade_date.year, sent.trade_date.month, sent.trade_date.day) == (2026, 11, 25)
    assert sent.settlement_lag_business_days == 1
    assert sent.calendar_id == "US_SIFMA"
    assert sent == convention
    assert convention.SerializeToString(deterministic=True) == before


@pytest.mark.parametrize("kwargs, expected", [
    ({"price_side": PriceSide.BID}, "99.25"),
    ({"price_side": PriceSide.ASK}, "99.75"),
    ({"price_side": PriceSide.MID}, "99.40"),
    ({}, "99.40"),
])
def test_price_side_selects_value(kwargs, expected):
    # price 99.40 differs from the bid/ask midpoint 99.50, so MID can't be the midpoint.
    price = _quote(price="99.40", bid="99.25", ask="99.75")
    before = price.proto.SerializeToString(deterministic=True)
    service = _service()
    _run(service, _security("bond"), price, **kwargs)
    [request] = service.stub.requests
    assert request.product_input.WhichOneof("input") == "bond"
    assert _sent_price(request) == Decimal(expected)
    assert price.proto.SerializeToString(deterministic=True) == before


def test_mid_on_bid_ask_only_price_sends_midpoint():
    service = _service()
    _run(service, _security("bond"), _quote(bid="99.25", ask="99.75"), price_side=PriceSide.MID)
    [request] = service.stub.requests
    assert _sent_price(request) == Decimal("99.50")


def test_bid_on_equity_sends_unit_price():
    service = _service()
    _run(service, _security("equity"), _quote(price="10.40", bid="10.25", ask="10.75"), price_side=PriceSide.BID)
    [request] = service.stub.requests
    assert request.product_input.WhichOneof("input") == "equity"
    assert decode_decimal(request.product_input.equity.unit_price) == Decimal("10.25")


@pytest.mark.parametrize("side, sides", [
    (PriceSide.BID, {"price": "99.40"}),
    (PriceSide.ASK, {"price": "99.40", "bid": "99.25"}),
    (PriceSide.BID, {"price": "99.40", "ask": "99.75"}),
])
def test_missing_side_raises_and_sends_nothing(side, sides):
    price = _quote(**sides)
    before = price.proto.SerializeToString(deterministic=True)
    service = _service()
    with pytest.raises(MissingPriceSideError) as raised:
        _run(service, _security("bond"), price, price_side=side)
    err = raised.value
    assert isinstance(err, ModelValidationError)
    assert err.side == side.name
    assert side.name in str(err)
    assert err.field == side.name.lower()
    assert err.object_id == price.get_uuid()
    assert service.stub.requests == []
    assert price.proto.SerializeToString(deterministic=True) == before


def test_empty_but_present_bid_raises_and_sends_nothing():
    proto = PriceProto()
    proto.CopyFrom(_quote(price="99.40", ask="99.75").proto)
    proto.bid.CopyFrom(DecimalValueProto())
    assert proto.HasField("bid")
    service = _service()
    with pytest.raises(MissingPriceSideError):
        _run(service, _security("bond"), Price(proto), price_side=PriceSide.BID)
    assert service.stub.requests == []


def test_default_request_matches_todays_build():
    security, price = _security("bond"), _quote(price="99.40", bid="99.25", ask="99.75")
    position = PositionProto()
    service = _service()
    _run(service, security, price)
    [request] = service.stub.requests
    # Built from the proto constructors alone, never the builders LM-518 changed.
    expected = ValuationRequestProto(
        object_type=ObjectTypeProto.OBJECT_TYPE_VALUATION_REQUEST,
        version=VersionProto(major=0, minor=0, patch=1),
        measures=MEASURES,
        asof_datetime=ProtoSerializationUtil.serialize(AS_OF),
        position_input=position,
        product_input=ProductInput(bond=BondInput(security=security.proto, clean_price=encode_decimal(Decimal("99.40")))),
    )
    assert request.SerializeToString(deterministic=True) == expected.SerializeToString(deterministic=True)
    assert not request.HasField("settlement_convention")


def test_positional_call_binds_as_today():
    service = _service()
    service.run_valuation(_security("bond"), Position(PositionProto()), _quote(price="99.40"), MEASURES, AS_OF)
    [request] = service.stub.requests
    assert _sent_price(request) == Decimal("99.40")
    assert request.asof_datetime == ProtoSerializationUtil.serialize(AS_OF)
    assert list(request.measures) == MEASURES


def test_new_arguments_are_keyword_only():
    with pytest.raises(TypeError):
        _service().run_valuation(_security("bond"), Position(PositionProto()), _quote(price="99.40"),
                                 MEASURES, AS_OF, None, _convention())


def test_string_price_side_raises_type_error():
    service = _service()
    with pytest.raises(TypeError):
        _run(service, _security("bond"), _quote(price="99.40", bid="99.25"), price_side="BID")
    assert service.stub.requests == []
