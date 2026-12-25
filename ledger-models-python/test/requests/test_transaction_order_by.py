"""QueryTransactionRequestProto.order_by = 25 (LM-699). See
docs/adr/transaction_order_by.md.

Field 25 is a single TransactionOrderByProto enum with exactly three values;
it round-trips with `limit`; a request without it is byte-for-byte the request
before LM-699; no other field changed; the order_by comment states the spec;
and create_query_request sets order_by only when asked.
"""
import re
from pathlib import Path

from google.protobuf.descriptor import FieldDescriptor
from google.protobuf.timestamp_pb2 import Timestamp

from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.position.position_filter_pb2 import PositionFilterProto
from fintekkers.models.position.position_util_pb2 import FieldMapEntry, PositionFilterOperator
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.models.util.version_pb2 import VersionProto
from fintekkers.requests.transaction.query_transaction_request_pb2 import QueryTransactionRequestProto
from fintekkers.requests.transaction.transaction_order_by_pb2 import (
    TRADE_DATE_NEWEST_FIRST,
    TRADE_DATE_OLDEST_FIRST,
    TRANSACTION_ORDER_BY_UNSET,
    TransactionOrderByProto,
)
from fintekkers.wrappers.requests.transaction import QueryTransactionRequest

REPO_ROOT = Path(__file__).resolve().parents[3]
REQUEST_PROTO = (REPO_ROOT / "ledger-models-protos" / "fintekkers" / "requests" / "transaction"
                 / "query_transaction_request.proto")

# Field 25's tag on the wire: (25 << 3) | varint = 200, as a varint.
ORDER_BY_TAG = bytes([0xC8, 0x01])

# Every QueryTransactionRequestProto field on main before LM-699 (750d75a0):
# (number, name, type, label, message or enum type).
FIELDS_BEFORE = [
    (1, "object_type", FieldDescriptor.TYPE_ENUM, FieldDescriptor.LABEL_OPTIONAL,
     "fintekkers.models.util.ObjectTypeProto"),
    (2, "version", FieldDescriptor.TYPE_MESSAGE, FieldDescriptor.LABEL_OPTIONAL,
     "fintekkers.models.util.VersionProto"),
    (21, "uuIds", FieldDescriptor.TYPE_MESSAGE, FieldDescriptor.LABEL_REPEATED,
     "fintekkers.models.util.UUIDProto"),
    (22, "search_transaction_input", FieldDescriptor.TYPE_MESSAGE, FieldDescriptor.LABEL_OPTIONAL,
     "fintekkers.models.position.PositionFilterProto"),
    (23, "as_of", FieldDescriptor.TYPE_MESSAGE, FieldDescriptor.LABEL_OPTIONAL,
     "fintekkers.models.util.LocalTimestampProto"),
    (24, "limit", FieldDescriptor.TYPE_INT32, FieldDescriptor.LABEL_OPTIONAL, None),
    (51, "page_token", FieldDescriptor.TYPE_STRING, FieldDescriptor.LABEL_OPTIONAL, None),
]
ORDER_BY_FIELD = (25, "order_by", FieldDescriptor.TYPE_ENUM, FieldDescriptor.LABEL_OPTIONAL,
                  "fintekkers.requests.transaction.TransactionOrderByProto")

# golden_request() serialized by main at 750d75a0, before LM-699 added field 25.
GOLDEN_HEX = (
    "081012021801aa01120a100123456789abcdef0123456789abcdefb20129080aaa0124083c321d"
    "4665646572616c205265736572766520534f4d4120486f6c64696e6773a00101ba011a0a060880"
    "fdb1ca061210416d65726963612f4e65775f596f726bc0010a9a030d6f70617175652d706167652d32"
)


def golden_request() -> QueryTransactionRequestProto:
    """Every field but order_by set, from literal values only."""
    return QueryTransactionRequestProto(
        object_type=ObjectTypeProto.OBJECT_TYPE_TRANSACTION,
        version=VersionProto(major=0, minor=0, patch=1),
        uuIds=[UUIDProto(raw_uuid=bytes.fromhex("0123456789abcdef0123456789abcdef"))],
        search_transaction_input=PositionFilterProto(
            object_type=ObjectTypeProto.OBJECT_TYPE_POSITION_FILTER,
            filters=[FieldMapEntry(field=FieldProto.PORTFOLIO_NAME, string_value="Federal Reserve SOMA Holdings",
                                   operator=PositionFilterOperator.EQUALS)]),
        as_of=LocalTimestampProto(timestamp=Timestamp(seconds=1766620800, nanos=0), time_zone="America/New_York"),
        limit=10,
        page_token="opaque-page-2",
    )


def _fields():
    out = []
    for f in sorted(QueryTransactionRequestProto.DESCRIPTOR.fields, key=lambda f: f.number):
        kind = f.message_type or f.enum_type
        out.append((f.number, f.name, f.type, f.label, kind.full_name if kind else None))
    return out


# Metric 1: field 25 is a single order_by enum with exactly three values.

def test_field_25_is_a_single_order_by_enum():
    field = QueryTransactionRequestProto.DESCRIPTOR.fields_by_number[25]
    assert field.name == "order_by"
    assert field.type == FieldDescriptor.TYPE_ENUM
    assert field.label != FieldDescriptor.LABEL_REPEATED
    assert field.enum_type.full_name == "fintekkers.requests.transaction.TransactionOrderByProto"


def test_the_enum_has_exactly_the_three_values():
    values = {v.number: v.name for v in TransactionOrderByProto.DESCRIPTOR.values}
    assert values == {
        0: "TRANSACTION_ORDER_BY_UNSET",
        1: "TRADE_DATE_NEWEST_FIRST",
        2: "TRADE_DATE_OLDEST_FIRST",
    }


# Metric 2: newest first with limit survives serialize and parse.

def test_newest_first_with_limit_round_trips():
    request = QueryTransactionRequestProto(order_by=TRADE_DATE_NEWEST_FIRST, limit=10)
    parsed = QueryTransactionRequestProto.FromString(request.SerializeToString())
    assert parsed.order_by == TRADE_DATE_NEWEST_FIRST
    assert parsed.limit == 10


def test_oldest_first_round_trips():
    request = QueryTransactionRequestProto(order_by=TRADE_DATE_OLDEST_FIRST)
    parsed = QueryTransactionRequestProto.FromString(request.SerializeToString())
    assert parsed.order_by == TRADE_DATE_OLDEST_FIRST


# Metric 3: a request without order_by is today's bytes and parses as unset.

def test_a_request_without_order_by_is_the_bytes_from_before():
    data = golden_request().SerializeToString()
    assert data.hex() == GOLDEN_HEX
    assert ORDER_BY_TAG not in data
    parsed = QueryTransactionRequestProto.FromString(data)
    assert parsed.order_by == TRANSACTION_ORDER_BY_UNSET
    assert parsed == golden_request()


def test_setting_order_by_adds_only_field_25():
    request = golden_request()
    request.order_by = TRADE_DATE_NEWEST_FIRST
    data = request.SerializeToString()
    assert ORDER_BY_TAG + bytes([TRADE_DATE_NEWEST_FIRST]) in data
    assert len(data) == len(bytes.fromhex(GOLDEN_HEX)) + 3


# Guardrails 2 and 3: no other field changed; field 25 is the only new one.

def test_every_other_field_is_as_before():
    assert _fields() == sorted(FIELDS_BEFORE + [ORDER_BY_FIELD])


# Metric 4: the order_by comment states the spec.

def _comment(declaration: str) -> str:
    """The `//` comment lines directly above `declaration`, as prose: comment
    markers dropped, whitespace collapsed, lower case."""
    lines = REQUEST_PROTO.read_text().splitlines()
    pattern = re.compile(rf"(^|\s){re.escape(declaration)}\s*=")
    matches = [i for i, line in enumerate(lines) if pattern.search(line.split("//")[0])]
    assert len(matches) == 1, f"{declaration}: {matches}"
    start = matches[0]
    while start > 0 and lines[start - 1].strip().startswith("//"):
        start -= 1
    text = "\n".join(lines[start:matches[0]])
    return " ".join(text.replace("//", " ").split()).lower()


def test_the_order_by_comment_states_the_spec():
    comment = _comment("order_by")
    for phrase in [
        "the sort key is the transaction's trade date",
        "trade_date_newest_first returns the latest trade date first",
        "trade_date_oldest_first returns the earliest trade date first",
        "unset (transaction_order_by_unset) = the server keeps today's order",
        "clients must not rely on that order",
        "rows with the same trade date come back in a fixed order",
        "the same order on every call and across pages",
        "trade_date_newest_first and `limit` = n returns the latest n transactions",
        "send the same `order_by` on every page, as the `page_token` comment asks",
        "ls-335",
        "docs/adr/transaction_order_by.md",
    ]:
        assert phrase in comment, phrase


# Guardrail 1: the Python helper sets order_by only when asked.

def test_create_query_request_without_order_by_leaves_it_unset():
    request = QueryTransactionRequest.create_query_request({})
    assert request.order_by == TRANSACTION_ORDER_BY_UNSET
    assert ORDER_BY_TAG not in request.SerializeToString()


def test_create_query_request_with_order_by_round_trips():
    request = QueryTransactionRequest.create_query_request({}, order_by=TRADE_DATE_NEWEST_FIRST)
    parsed = QueryTransactionRequestProto.FromString(request.SerializeToString())
    assert parsed.order_by == TRADE_DATE_NEWEST_FIRST
