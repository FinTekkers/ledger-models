"""21 Dec owner ruling (LS-131): LM-585's PositionProto.price_used = 23 and
PriceUsedProto are removed before anything wrote them. Tag 23 and the name
price_used are reserved, so neither can be reused. The price behind a
position's measures is the PRICE entry in PositionProto.fields, returned when
the query asks for it."""
import importlib.util
from pathlib import Path

from google.protobuf import descriptor_pb2

from fintekkers.models.position import position_pb2

REPO_ROOT = Path(__file__).resolve().parents[3]
_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

POSITION = ".fintekkers.models.position.PositionProto"
PRICE_USED = ".fintekkers.models.position.PriceUsedProto"
HEAD = {f"reserved {POSITION} = 23": "reserved", f"reserved-name {POSITION} price_used": "reserved"}


def test_price_used_is_gone_and_reserved():
    descriptor = position_pb2.PositionProto.DESCRIPTOR
    assert "price_used" not in descriptor.fields_by_name
    assert 23 not in descriptor.fields_by_number
    proto = descriptor_pb2.DescriptorProto()
    descriptor.CopyToProto(proto)
    assert [(r.start, r.end) for r in proto.reserved_range] == [(23, 24)]
    assert list(proto.reserved_name) == ["price_used"]
    assert "PriceUsedProto" not in position_pb2.DESCRIPTOR.message_types_by_name


def test_wire_diff_allows_exactly_this_removal():
    removed = f"field {POSITION} = 23"
    assert wire_diff.price_used_removal(removed, f"{PRICE_USED} price_used", None, HEAD)
    # Not without both reservations.
    assert not wire_diff.price_used_removal(removed, f"{PRICE_USED} price_used", None, {})
    assert wire_diff.price_used_removal(f"message {PRICE_USED}", "message", None, HEAD)
    assert wire_diff.price_used_removal(
        f"field {PRICE_USED} = 1", ".fintekkers.models.util.DecimalValueProto price", None, HEAD)
    # Another field's removal is not allowed by this rule.
    assert not wire_diff.price_used_removal(
        f"field {POSITION} = 22", ".fintekkers.models.security.SecurityProto reporting_currency", None, HEAD)
