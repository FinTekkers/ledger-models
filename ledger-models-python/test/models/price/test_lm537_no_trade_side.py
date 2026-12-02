"""LM-537: PriceProto has no trade_side field and no trade-side enum.

LM-532 left trade_side out (owner ruling, 1 Dec 2026; see
docs/adr/price_kind_and_trade_reports.md, "No `trade_side`"). These tests keep
it out by accident while PSR-60 and the MDI TRACE loader build on the LM-532
fields. Delete this file in the same change that adds trade_side on a new
field number.
"""
from google.protobuf.descriptor import FieldDescriptor

from fintekkers.models.price.price_pb2 import DESCRIPTOR as PRICE_FILE
from fintekkers.models.price.price_pb2 import PriceProto

TRADE_SIDE_VALUES = {"CUSTOMER_BUY", "CUSTOMER_SELL", "INTER_DEALER"}


def _enums_in_message(message):
    yield from message.enum_types
    for nested in message.nested_types:
        yield from _enums_in_message(nested)


def _enums_reachable_from(file_descriptor):
    """Every enum declared in price.proto and in the files it imports, transitively."""
    seen, stack = set(), [file_descriptor]
    while stack:
        current = stack.pop()
        if current.name in seen:
            continue
        seen.add(current.name)
        yield from current.enum_types_by_name.values()
        for message in current.message_types_by_name.values():
            yield from _enums_in_message(message)
        stack.extend(current.dependencies)


def test_price_proto_has_no_trade_side_field():
    assert "trade_side" not in PriceProto.DESCRIPTOR.fields_by_name


def test_no_trade_side_enum_in_price_package():
    enums = list(_enums_reachable_from(PRICE_FILE))
    assert enums, "expected price.proto and its imports to declare enums"
    names = {enum.name for enum in enums}
    assert "TradeSideProto" not in names
    values = {value.name for enum in enums for value in enum.values}
    assert not values & TRADE_SIDE_VALUES


def test_lm532_fields_unchanged():
    fields = PriceProto.DESCRIPTOR.fields_by_number
    expected = {
        16: ("price_kind", FieldDescriptor.TYPE_ENUM, "fintekkers.models.price.PriceKindProto"),
        17: ("trade_size", FieldDescriptor.TYPE_MESSAGE, "fintekkers.models.price.TradeSizeProto"),
        18: ("trade_time", FieldDescriptor.TYPE_MESSAGE, "fintekkers.models.util.LocalTimestampProto"),
    }
    for number, (name, field_type, type_name) in expected.items():
        field = fields[number]
        assert field.name == name
        assert field.type == field_type
        referenced = field.enum_type if field_type == FieldDescriptor.TYPE_ENUM else field.message_type
        assert referenced.full_name == type_name
        assert field.label != FieldDescriptor.LABEL_REPEATED
