"""21 Dec owner ruling (LS-131): P&L warnings move onto the position.
PositionProto.warnings = 25 holds WarningProtos and WarningProto.measure = 4
names the measure. LM-585's WarningProto.position_warning = 3 and
PositionWarningProto are removed before anything wrote them; tag 3 and the
name position_warning are reserved, so neither can be reused. ErrorCode 4 to 8
are kept."""
import importlib.util
from pathlib import Path

from google.protobuf import descriptor_pb2

from fintekkers.models.position import position_pb2
from fintekkers.requests.util.errors import error_pb2

REPO_ROOT = Path(__file__).resolve().parents[3]
_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

rule = wire_diff.position_warnings_on_position
POSITION = ".fintekkers.models.position.PositionProto"
MEASURE = ".fintekkers.models.position.MeasureProto"
WARNING = ".fintekkers.requests.util.errors.WarningProto"
POSITION_WARNING = ".fintekkers.requests.util.errors.PositionWarningProto"
ERROR_CODE = ".fintekkers.requests.util.errors.ErrorCode"
HEAD = {f"reserved {WARNING} = 3": "reserved", f"reserved-name {WARNING} position_warning": "reserved"}


def test_position_warning_is_gone_and_reserved():
    descriptor = error_pb2.WarningProto.DESCRIPTOR
    assert "position_warning" not in descriptor.fields_by_name
    assert 3 not in descriptor.fields_by_number
    proto = descriptor_pb2.DescriptorProto()
    descriptor.CopyToProto(proto)
    assert [(r.start, r.end) for r in proto.reserved_range] == [(3, 4)]
    assert list(proto.reserved_name) == ["position_warning"]
    assert "PositionWarningProto" not in error_pb2.DESCRIPTOR.message_types_by_name


def test_new_fields():
    measure = error_pb2.WarningProto.DESCRIPTOR.fields_by_name["measure"]
    assert measure.number == 4
    assert measure.enum_type.full_name == "fintekkers.models.position.MeasureProto"
    warnings = position_pb2.PositionProto.DESCRIPTOR.fields_by_name["warnings"]
    assert warnings.number == 25
    assert warnings.label == warnings.LABEL_REPEATED
    assert warnings.message_type.full_name == "fintekkers.requests.util.errors.WarningProto"


def test_error_codes_kept():
    for name, number in [("STALE_PRICE", 4), ("NO_PRICE", 5), ("ZERO_COST", 6),
                         ("UNSUPPORTED_IN_VIEW", 7), ("TIPS_NO_CPI", 8), ("FRN_NO_FIXING", 9)]:
        assert error_pb2.ErrorCode.Value(name) == number


def test_wire_diff_allows_exactly_this_change():
    assert rule(f"field {POSITION} = 25", None, f"repeated {WARNING} warnings", HEAD)
    assert rule(f"field {WARNING} = 4", None, f"{MEASURE} measure", HEAD)
    assert rule(f"field {WARNING} = 3", f"{POSITION_WARNING} position_warning", None, HEAD)
    assert rule(f"reserved {WARNING} = 3", None, "reserved", HEAD)
    assert rule(f"reserved-name {WARNING} position_warning", None, "reserved", HEAD)
    assert rule(f"message {POSITION_WARNING}", "message", None, HEAD)
    assert rule(f"field {POSITION_WARNING} = 1", "int32 position_index", None, HEAD)
    assert rule(f"field {POSITION_WARNING} = 2", f"{MEASURE} measure", None, HEAD)


def test_wire_diff_refuses_anything_else():
    removed = f"field {WARNING} = 3"
    old = f"{POSITION_WARNING} position_warning"
    # Not without both reservations.
    assert not rule(removed, old, None, {})
    assert not rule(removed, old, None, {f"reserved {WARNING} = 3": "reserved"})
    assert not rule(removed, old, None, {f"reserved-name {WARNING} position_warning": "reserved"})
    # Not a different shape of the new fields.
    assert not rule(f"field {POSITION} = 25", None, f"{WARNING} warnings", HEAD)
    assert not rule(f"field {POSITION} = 26", None, f"repeated {WARNING} warnings", HEAD)
    assert not rule(f"field {WARNING} = 4", None, "int32 measure", HEAD)
    # Not a change to an existing field, or the removal of an ErrorCode value.
    assert not rule(f"field {WARNING} = 1", f"{ERROR_CODE} code", None, HEAD)
    assert not rule(f"value {ERROR_CODE} = 4", "STALE_PRICE", None, HEAD)
    assert not rule(f"field {POSITION} = 24", ".fintekkers.models.position.PositionLookthroughProto lookthrough",
                    None, HEAD)
