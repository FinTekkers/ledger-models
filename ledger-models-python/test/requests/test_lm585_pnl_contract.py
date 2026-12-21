"""LM-585: WarningProto.position_warning, with each P&L ErrorCode, round-trips
equal through the wire (metric 2). Unset reads back unset: a warning with only
a code has no position_warning. A position_warning of all zero values
(position 0, UNKNOWN_MEASURE) still reads back as set. (PositionProto.price_used
was removed on 21 Dec; test_price_used_removed.py covers that.)

Measures and codes are named, never numbered.
"""

import pytest

from fintekkers.models.position import measure_pb2
from fintekkers.requests.util.errors import error_pb2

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
