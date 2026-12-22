"""LM-532: price source, price kind and the trade-report fields on the wire.
Bytes written before LM-532 (test-fixtures/price/lm-532-cases.json `pre`)
read with the new fields at their defaults, and every new value round-trips.
"""
import json
from decimal import Decimal
from pathlib import Path
from uuid import UUID

import pytest
from google.protobuf.timestamp_pb2 import Timestamp

from fintekkers.models.price.price_kind_pb2 import PriceKindProto
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.price.price_source_pb2 import PriceSourceProto
from fintekkers.models.price.price_type_pb2 import PriceTypeProto
from fintekkers.models.price.trade_size_pb2 import TradeSizeProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.requests.price.query_price_request_pb2 import PriceFrequencyProto, QueryPriceRequestProto
from fintekkers.wrappers.models import price_rules
from fintekkers.wrappers.models.price import Price
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal

REPO_ROOT = Path(__file__).resolve().parents[4]
PRE = json.loads((REPO_ROOT / "test-fixtures" / "price" / "lm-532-cases.json").read_text())["pre"]
TRADE_TIME = LocalTimestampProto(timestamp=Timestamp(seconds=1796137200, nanos=123456789), time_zone="UTC")


def test_pre_lm532_price_reads_as_market_with_new_fields_unset():
    proto = PriceProto.FromString(bytes.fromhex(PRE["price_hex"]))
    expected = PRE["price"]

    assert proto.price_source == PriceSourceProto.UNKNOWN_PRICE_SOURCE
    assert price_rules.is_market_price(proto)
    assert proto.price_kind == PriceKindProto.UNKNOWN_PRICE_KIND
    assert not proto.HasField("trade_size")
    assert not proto.HasField("trade_time")

    price = Price(proto)
    assert price.get_uuid() == UUID(expected["uuid"])
    assert proto.security.uuid.raw_uuid == UUID(expected["security_uuid"]).bytes
    assert proto.as_of.timestamp.seconds == expected["as_of_seconds"]
    assert proto.as_of.time_zone == expected["time_zone"]
    assert PriceTypeProto.Name(proto.price_type) == expected["price_type"]
    assert price.get_raw_price() == Decimal(expected["price"])
    assert price.get_bid() == Decimal(expected["bid"])
    assert price.get_ask() == Decimal(expected["ask"])
    assert price_rules.validate(proto) == []


def test_pre_lm532_query_reads_with_no_sources_or_kinds():
    proto = QueryPriceRequestProto.FromString(bytes.fromhex(PRE["query_hex"]))
    expected = PRE["query"]

    assert list(proto.price_sources) == []
    assert list(proto.price_kinds) == []
    assert proto.as_of.timestamp.seconds == expected["as_of_seconds"]
    assert PriceFrequencyProto.Name(proto.frequency) == expected["frequency"]
    assert proto.date_range.start.timestamp.seconds == expected["date_range_start_seconds"]
    assert proto.date_range.start.timestamp.nanos == 0
    assert proto.date_range.end.timestamp.seconds == expected["date_range_end_seconds"]
    assert proto.date_range.end.timestamp.nanos == expected["date_range_end_nanos"]
    assert proto.limit == expected["limit"]
    assert proto.page_token == expected["page_token"]


@pytest.mark.parametrize("source", [PriceSourceProto.QUOTE, PriceSourceProto.TRADE_REPORT, PriceSourceProto.EVALUATED],
                         ids=PriceSourceProto.Name)
@pytest.mark.parametrize("kind", [PriceKindProto.OPEN, PriceKindProto.CLOSE, PriceKindProto.INTRADAY],
                         ids=PriceKindProto.Name)
def test_price_source_and_kind_round_trip(source, kind):
    parsed = PriceProto.FromString(PriceProto(price_source=source, price_kind=kind).SerializeToString())
    assert parsed.price_source == source
    assert parsed.price_kind == kind


def test_trade_report_fields_round_trip():
    proto = PriceProto(
        price_source=PriceSourceProto.TRADE_REPORT,
        price_kind=PriceKindProto.INTRADAY,
        trade_size=TradeSizeProto(quantity=encode_decimal(Decimal("1000000")), is_capped=True),
        trade_time=TRADE_TIME,
    )
    parsed = PriceProto.FromString(proto.SerializeToString())
    assert parsed.price_source == PriceSourceProto.TRADE_REPORT
    assert parsed.price_kind == PriceKindProto.INTRADAY
    assert decode_decimal(parsed.trade_size.quantity) == Decimal("1000000")
    assert parsed.trade_size.is_capped
    assert parsed.trade_time == TRADE_TIME


def test_query_sources_and_kinds_round_trip():
    sources = [PriceSourceProto.QUOTE, PriceSourceProto.TRADE_REPORT, PriceSourceProto.EVALUATED]
    kinds = [PriceKindProto.OPEN, PriceKindProto.CLOSE, PriceKindProto.INTRADAY]
    proto = QueryPriceRequestProto(price_sources=sources, price_kinds=kinds)
    parsed = QueryPriceRequestProto.FromString(proto.SerializeToString())
    assert list(parsed.price_sources) == sources
    assert list(parsed.price_kinds) == kinds


# LM-667: PLACEHOLDER and NYFED_OPERATION are added without renumbering, and
# neither is a market price. An unset source still reads as MARKET.
LM667_SOURCES = [PriceSourceProto.PLACEHOLDER, PriceSourceProto.NYFED_OPERATION]


def test_lm667_source_numbers():
    assert PriceSourceProto.PLACEHOLDER == 6
    assert PriceSourceProto.NYFED_OPERATION == 7


@pytest.mark.parametrize("source", LM667_SOURCES, ids=PriceSourceProto.Name)
def test_lm667_source_round_trips_and_is_not_market(source):
    parsed = PriceProto.FromString(PriceProto(price_source=source).SerializeToString())
    assert parsed.price_source == source
    assert not price_rules.is_market_price(parsed)


def test_lm667_unset_source_still_reads_as_market():
    parsed = PriceProto.FromString(PriceProto().SerializeToString())
    assert parsed.price_source == PriceSourceProto.UNKNOWN_PRICE_SOURCE == 0
    assert price_rules.is_market_price(parsed)
