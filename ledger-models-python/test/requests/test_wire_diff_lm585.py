"""wire-diff.py rule lm585 allows exactly LM-585's additions: message
PriceUsedProto (price = 1, business_date = 2, source = 3),
PositionProto.price_used = 23, message PositionWarningProto
(position_index = 1, measure = 2), WarningProto.position_warning = 3,
ErrorCode 4 to 8, and MeasureProto.REALIZED_PROFIT_LOSS at a number that is
free and not reserved. Any change to an existing key (a renumber, rename,
retype or removal) is rejected. A pure rule test: no git access.
scripts/checks/test.sh runs wire-diff.py against the latest v* release tag.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-585.json. REALIZED_PROFIT_LOSS's number is read
from the compiled descriptor, never written here.
"""
import importlib.util
import json
from pathlib import Path

from google.protobuf import descriptor_pb2

from fintekkers.models.position import measure_pb2

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-585.json").read_text())
POSITION = ".fintekkers.models.position"
ERRORS = ".fintekkers.requests.util.errors"
MEASURE = f"{POSITION}.MeasureProto"
PRICE_USED = f"{POSITION}.PriceUsedProto"
POSITION_PROTO = f"{POSITION}.PositionProto"
POSITION_WARNING = f"{ERRORS}.PositionWarningProto"
WARNING = f"{ERRORS}.WarningProto"
ERROR_CODE = f"{ERRORS}.ErrorCode"
DECIMAL = ".fintekkers.models.util.DecimalValueProto"
LOCAL_DATE = ".fintekkers.models.util.LocalDateProto"
SOURCE = ".fintekkers.models.price.PriceSourceProto"
DESCRIPTOR = measure_pb2.MeasureProto.DESCRIPTOR
REALIZED = DESCRIPTOR.values_by_name["REALIZED_PROFIT_LOSS"].number

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _field(message: str, number: int) -> str:
    return f"field {message} = {number}"


def _value(enum: str, number: int) -> str:
    return f"value {enum} = {number}"


ADDITIONS = {
    f"message {PRICE_USED}": "message",
    f"message {POSITION_WARNING}": "message",
    _field(PRICE_USED, 1): f"{DECIMAL} price",
    _field(PRICE_USED, 2): f"{LOCAL_DATE} business_date",
    _field(PRICE_USED, 3): f"{SOURCE} source",
    _field(POSITION_PROTO, 23): f"{PRICE_USED} price_used",
    _field(POSITION_WARNING, 1): "int32 position_index",
    _field(POSITION_WARNING, 2): f"{MEASURE} measure",
    _field(WARNING, 3): f"{POSITION_WARNING} position_warning",
    _value(ERROR_CODE, 4): "STALE_PRICE",
    _value(ERROR_CODE, 5): "NO_PRICE",
    _value(ERROR_CODE, 6): "ZERO_COST",
    _value(ERROR_CODE, 7): "UNSUPPORTED_IN_VIEW",
    _value(ERROR_CODE, 8): "TIPS_NO_CPI",
}
# The head shape's MeasureProto reservations, as wire-diff writes them.
HEAD = {f"reserved {MEASURE} = 31": "reserved"}


def test_the_rule_is_exactly_the_listed_additions():
    assert wire_diff.LM585 == ADDITIONS
    assert wire_diff.LM585_MEASURE == {"enum": MEASURE, "name": "REALIZED_PROFIT_LOSS"}
    assert SPEC["item"] == "LM-585"


def test_the_additions_are_allowed():
    for key, new in ADDITIONS.items():
        assert wire_diff.lm585(key, None, new, HEAD), key
    assert wire_diff.lm585(_value(MEASURE, REALIZED), None, "REALIZED_PROFIT_LOSS", HEAD)


def test_realized_number_is_used_once_and_not_reserved():
    # R2: read from the compiled descriptor.
    assert [v.name for v in DESCRIPTOR.values if v.number == REALIZED] == ["REALIZED_PROFIT_LOSS"]
    file_proto = descriptor_pb2.FileDescriptorProto()
    DESCRIPTOR.file.CopyToProto(file_proto)
    enum = next(e for e in file_proto.enum_type if e.name == "MeasureProto")
    ranges = [(r.start, r.end) for r in enum.reserved_range]
    assert (31, 31) in ranges
    assert not any(start <= REALIZED <= end for start, end in ranges)
    assert REALIZED not in (31, measure_pb2.MeasureProto.TAX_PROFIT_LOSS)


def test_realized_at_a_reserved_number_is_rejected():
    assert not wire_diff.lm585(_value(MEASURE, 31), None, "REALIZED_PROFIT_LOSS", HEAD)
    head = {f"reserved {MEASURE} = 40 to 45": "reserved"}
    assert not wire_diff.lm585(_value(MEASURE, 42), None, "REALIZED_PROFIT_LOSS", head)
    assert wire_diff.lm585(_value(MEASURE, 46), None, "REALIZED_PROFIT_LOSS", head)


def test_realized_at_a_number_used_at_the_base_is_rejected():
    # A value at the base gives old: a rename of TAX_PROFIT_LOSS, never an addition.
    assert not wire_diff.lm585(_value(MEASURE, 32), "TAX_PROFIT_LOSS", "REALIZED_PROFIT_LOSS", HEAD)
    assert not wire_diff.lm585(_value(MEASURE, REALIZED), "REALIZED_PROFIT_LOSS", None, HEAD)


def test_another_measure_name_is_rejected():
    assert not wire_diff.lm585(_value(MEASURE, REALIZED), None, "REALISED_PROFIT_LOSS", HEAD)
    assert not wire_diff.lm585(_value(ERROR_CODE, REALIZED), None, "REALIZED_PROFIT_LOSS", HEAD)


def test_another_number_or_type_is_rejected():
    assert not wire_diff.lm585(_field(POSITION_PROTO, 24), None, f"{PRICE_USED} price_used", HEAD)
    assert not wire_diff.lm585(_field(POSITION_PROTO, 23), None, ".fintekkers.models.price.PriceProto price_used", HEAD)
    assert not wire_diff.lm585(_field(POSITION_WARNING, 1), None, "uint32 position_index", HEAD)
    assert not wire_diff.lm585(_field(WARNING, 3), None, f"repeated {POSITION_WARNING} position_warning", HEAD)
    assert not wire_diff.lm585(_value(ERROR_CODE, 9), None, "TIPS_NO_CPI", HEAD)


def test_a_change_to_an_existing_key_is_rejected():
    # Any old value means the key existed before: a renumber, rename, retype or removal.
    for key, new in ADDITIONS.items():
        assert not wire_diff.lm585(key, new, new, HEAD), key
        assert not wire_diff.lm585(key, new, None, HEAD), key
    assert not wire_diff.lm585(_value(ERROR_CODE, 3), "NO_CALL_AFTER_SETTLEMENT", None, HEAD)
    assert not wire_diff.lm585(_value(ERROR_CODE, 3), "NO_CALL_AFTER_SETTLEMENT", "STALE_PRICE", HEAD)


def test_lm585_is_in_allowed():
    assert wire_diff.lm585 in wire_diff.ALLOWED
