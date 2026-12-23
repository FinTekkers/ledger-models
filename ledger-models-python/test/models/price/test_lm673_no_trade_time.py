"""LM-673 (owner ruling, 23 Dec 2026): LM-532's PriceProto.trade_time = 18 is
removed. A trade report's as_of is its execution time, so the field
duplicated it. Tag 18 and the name trade_time are reserved, so neither can be
reused. See docs/adr/price_kind_and_trade_reports.md, "No `trade_time`"."""
import importlib.util
from pathlib import Path

from google.protobuf import descriptor_pb2

from fintekkers.models.price.price_pb2 import PriceProto

REPO_ROOT = Path(__file__).resolve().parents[4]
_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

PRICE = ".fintekkers.models.price.PriceProto"
RESERVED_NUMBER = f"reserved {PRICE} = 18"
RESERVED_NAME = f"reserved-name {PRICE} trade_time"
HEAD = {RESERVED_NUMBER: "reserved", RESERVED_NAME: "reserved"}
REMOVED = f"field {PRICE} = 18"
OLD = ".fintekkers.models.util.LocalTimestampProto trade_time"


def test_trade_time_is_gone_and_reserved():
    descriptor = PriceProto.DESCRIPTOR
    assert "trade_time" not in descriptor.fields_by_name
    assert 18 not in descriptor.fields_by_number
    proto = descriptor_pb2.DescriptorProto()
    descriptor.CopyToProto(proto)
    assert [(r.start, r.end) for r in proto.reserved_range] == [(18, 19)]
    assert list(proto.reserved_name) == ["trade_time"]


def test_wire_diff_allows_exactly_this_removal():
    assert wire_diff.lm673(REMOVED, OLD, None, HEAD)
    assert wire_diff.lm673(RESERVED_NUMBER, None, "reserved", HEAD)
    assert wire_diff.lm673(RESERVED_NAME, None, "reserved", HEAD)
    # Not without both reservations: neither, only the number, only the name.
    assert not wire_diff.lm673(REMOVED, OLD, None, {})
    assert not wire_diff.lm673(REMOVED, OLD, None, {RESERVED_NUMBER: "reserved"})
    assert not wire_diff.lm673(REMOVED, OLD, None, {RESERVED_NAME: "reserved"})
    # Another PriceProto field's removal is not allowed by this rule.
    assert not wire_diff.lm673(
        f"field {PRICE} = 17", ".fintekkers.models.price.TradeSizeProto trade_size", None, HEAD)
    # Nor is reusing 18 for another field.
    assert not wire_diff.lm673(REMOVED, OLD, ".fintekkers.models.util.LocalTimestampProto execution_time", HEAD)
