"""LM-632: market_price_decimal beside the resolved price (Price.get_price).
Driven by test-fixtures/price/lm-632-market-cases.json, which the Java, JS and
Rust tests share. Values compare as canonical plain strings (format(d, 'f')),
so float rounding or a precision drift fails.
"""
import json
from decimal import Decimal
from pathlib import Path
from typing import Optional

import pytest
from google.protobuf.timestamp_pb2 import Timestamp

from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.price.price_type_pb2 import PriceTypeProto
from fintekkers.models.util.decimal_value_pb2 import DecimalValueProto
from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.price import Price, market_price_decimal
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal

REPO_ROOT = Path(__file__).resolve().parents[4]
CASES = json.loads((REPO_ROOT / "test-fixtures" / "price" / "lm-632-market-cases.json").read_text())["cases"]
EXPECTED_NAMES = {"mid_exact", "beyond_float_precision", "bid_only", "ask_only", "price_only", "none_set",
                  "price_and_quotes"}
AS_OF = Timestamp(seconds=1700000000)


def _side(case: dict, key: str) -> Optional[Decimal]:
    return Decimal(case[key]) if key in case else None


def _proto(case: dict) -> PriceProto:
    sides = {k: encode_decimal(Decimal(case[k])) for k in ("price", "bid", "ask") if k in case}
    return PriceProto(**sides)


def _plain(proto: Optional[DecimalValueProto]) -> Optional[str]:
    return None if proto is None else format(decode_decimal(proto), "f")


def test_fixture_loads_every_expected_case():
    assert sorted(c["name"] for c in CASES) == sorted(EXPECTED_NAMES)


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_market_and_resolved_readers_follow_each_case(case):
    assert _plain(market_price_decimal(_proto(case))) == case.get("market")

    price = Price.create_quote(None, AS_OF, price=_side(case, "price"), bid=_side(case, "bid"), ask=_side(case, "ask"),
                               price_type=PriceTypeProto.PERCENTAGE)
    if "resolved" in case:
        assert format(price.get_price(), "f") == case["resolved"]
    else:
        with pytest.raises(ModelValidationError):
            price.get_price()


def test_nothing_set_is_none_never_zero_or_100():
    assert market_price_decimal(PriceProto()) is None
