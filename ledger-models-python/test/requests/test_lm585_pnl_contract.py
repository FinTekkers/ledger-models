"""LM-585: WarningProto.position_warning, with each P&L ErrorCode, and
PositionProto.price_used round-trip equal through the wire (metrics 2 and 3).
Unset reads back unset: a warning with only a code has no position_warning,
and a position with no price has no price_used. A position_warning of all
zero values (position 0, UNKNOWN_MEASURE) still reads back as set, and so
does a price_used with only some fields set.

Measures and codes are named, never numbered.
"""
from decimal import Decimal

import pytest

from fintekkers.models.position import measure_pb2, position_pb2
from fintekkers.models.price import price_source_pb2
from fintekkers.models.util import local_date_pb2
from fintekkers.requests.util.errors import error_pb2
from fintekkers.wrappers.models.util.decimal import encode_decimal

ErrorCode = error_pb2.ErrorCode
CODES = ["STALE_PRICE", "NO_PRICE", "ZERO_COST", "UNSUPPORTED_IN_VIEW", "TIPS_NO_CPI"]


def _roundtrip(message):
    return type(message).FromString(message.SerializeToString())


def _warning(code: str, index: int, measure: str) -> error_pb2.WarningProto:
    return error_pb2.WarningProto(
        code=ErrorCode.Value(code),
        position_warning=error_pb2.PositionWarningProto(
            position_index=index, measure=measure_pb2.MeasureProto.Value(measure)),
    )


@pytest.mark.parametrize("code", CODES)
def test_position_warning_roundtrips_for_each_code(code):
    warning = _warning(code, 2, "PROFIT_LOSS")
    back = _roundtrip(warning)
    assert back == warning
    assert back.code == ErrorCode.Value(code)
    assert back.HasField("position_warning")
    assert back.position_warning.position_index == 2
    assert back.position_warning.measure == measure_pb2.MeasureProto.PROFIT_LOSS


def test_realized_in_tax_lot_view_warning_roundtrips():
    warning = _warning("UNSUPPORTED_IN_VIEW", 1, "REALIZED_PROFIT_LOSS")
    assert _roundtrip(warning) == warning


def test_zero_valued_position_warning_still_reads_as_set():
    # R3: proto3 writes no zero inner fields; only presence ties it to position 0.
    warning = _warning("NO_PRICE", 0, "UNKNOWN_MEASURE")
    back = _roundtrip(warning)
    assert back == warning
    assert back.HasField("position_warning")
    assert back.position_warning.position_index == 0
    assert back.position_warning.measure == measure_pb2.MeasureProto.UNKNOWN_MEASURE


def test_warning_with_only_a_code_has_no_position_warning():
    # R4: an old-shape warning is not given a subject.
    back = _roundtrip(error_pb2.WarningProto(code=ErrorCode.STALE_PRICE))
    assert back.code == ErrorCode.STALE_PRICE
    assert not back.HasField("position_warning")


def _price_used(**fields) -> position_pb2.PriceUsedProto:
    return position_pb2.PriceUsedProto(**fields)


def test_price_used_roundtrips_equal():
    position = position_pb2.PositionProto(price_used=_price_used(
        price=encode_decimal(Decimal("81.375")),
        business_date=local_date_pb2.LocalDateProto(year=2026, month=12, day=18),
        source=price_source_pb2.PriceSourceProto.EVALUATED,
    ))
    back = _roundtrip(position)
    assert back == position
    assert back.HasField("price_used")
    assert back.price_used.business_date == local_date_pb2.LocalDateProto(year=2026, month=12, day=18)
    assert back.price_used.source == price_source_pb2.PriceSourceProto.EVALUATED
    assert back.price_used.price == encode_decimal(Decimal("81.375"))


def test_price_used_unset_reads_back_unset():
    back = _roundtrip(position_pb2.PositionProto(position_type=position_pb2.PositionTypeProto.TRANSACTION))
    assert not back.HasField("price_used")


def test_price_used_with_only_business_date_roundtrips():
    # R5: partial content, and source at its zero value.
    position = position_pb2.PositionProto(price_used=_price_used(
        business_date=local_date_pb2.LocalDateProto(year=2026, month=12, day=17)))
    back = _roundtrip(position)
    assert back == position
    assert back.HasField("price_used")
    assert not back.price_used.HasField("price")
    assert back.price_used.source == price_source_pb2.PriceSourceProto.UNKNOWN_PRICE_SOURCE


def test_empty_price_used_still_reads_as_set():
    position = position_pb2.PositionProto(price_used=_price_used(
        source=price_source_pb2.PriceSourceProto.UNKNOWN_PRICE_SOURCE))
    back = _roundtrip(position)
    assert back == position
    assert back.HasField("price_used")
