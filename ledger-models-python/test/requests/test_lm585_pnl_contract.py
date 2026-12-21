"""LM-585: P&L warnings on PositionProto.warnings round-trip equal through the
wire (metric 2). Since the 21 Dec owner ruling (LS-131) each warning is a
WarningProto in the warnings of the position it is about, with measure set to
the measure it is about, or unset when it is about the whole position.
(WarningProto.position_warning and PositionProto.price_used were removed on
21 Dec; test_position_warnings_on_position.py and test_price_used_removed.py
cover that.)

Measures and codes are named, never numbered.
"""

import pytest

from fintekkers.models.position import measure_pb2, position_pb2
from fintekkers.requests.util.errors import error_pb2

ErrorCode = error_pb2.ErrorCode
MeasureProto = measure_pb2.MeasureProto
CODES = ["STALE_PRICE", "NO_PRICE", "ZERO_COST", "UNSUPPORTED_IN_VIEW", "TIPS_NO_CPI", "FRN_NO_FIXING"]


def _roundtrip(message):
    return type(message).FromString(message.SerializeToString())


def _warning(code: str, measure: str = None) -> error_pb2.WarningProto:
    warning = error_pb2.WarningProto(code=ErrorCode.Value(code))
    if measure is not None:
        warning.measure = MeasureProto.Value(measure)
    return warning


@pytest.mark.parametrize("code", CODES)
def test_position_warnings_roundtrip_for_each_code(code):
    position = position_pb2.PositionProto(warnings=[_warning(code, "PROFIT_LOSS")])
    back = _roundtrip(position)
    assert back == position
    assert len(back.warnings) == 1
    assert back.warnings[0].code == ErrorCode.Value(code)
    assert back.warnings[0].measure == MeasureProto.PROFIT_LOSS


def test_warning_with_and_without_a_measure_roundtrip():
    position = position_pb2.PositionProto(warnings=[
        _warning("UNSUPPORTED_IN_VIEW", "REALIZED_PROFIT_LOSS"),
        _warning("NO_PRICE"),
    ])
    back = _roundtrip(position)
    assert back == position
    assert [w.code for w in back.warnings] == [ErrorCode.UNSUPPORTED_IN_VIEW, ErrorCode.NO_PRICE]
    assert back.warnings[0].measure == MeasureProto.REALIZED_PROFIT_LOSS
    # Unset: about the whole position.
    assert back.warnings[1].measure == MeasureProto.UNKNOWN_MEASURE


def test_no_warnings_reads_back_empty():
    back = _roundtrip(position_pb2.PositionProto())
    assert list(back.warnings) == []
