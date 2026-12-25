"""LM-691: OptionInput's caller-supplied market data (underlier_price,
rate_curve, dividends), OptionInputsUsedProto, and the option input type's
accepts kinds. Parity with Java's OptionMarketDataInputsTest. The .hex
fixtures are shared with Java, Rust and JS.
"""
import copy
import json
from decimal import Decimal
from pathlib import Path

import pytest

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.security.corporate_action.dividend_pb2 import DividendProto
from fintekkers.models.security.index.index_type_pb2 import IndexTypeProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import OptionDetailsProto, SecurityProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.requests.valuation.product_inputs_pb2 import (
    OptionDividendInput,
    OptionDividendsInput,
    OptionInput,
    ProductInput,
    SecurityBasedCurveInput,
)
from fintekkers.requests.valuation.valuation_response_pb2 import OptionInputsUsedProto, ValuationResponseProto
from fintekkers.wrappers.models.errors import InvalidRegistryError
from fintekkers.wrappers.models.security import product_inputs as PI
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal

REPO_ROOT = Path(__file__).resolve().parents[3]
WIRE = REPO_ROOT / "test-fixtures" / "wire" / "lm691-option-market-data"
CATALOG = REPO_ROOT / "ledger-models-protos" / "catalog" / "measures.json"
NEW_KINDS = {PI.MarketDataKind.UNDERLIER_PRICE, PI.MarketDataKind.RATE_CURVE, PI.MarketDataKind.DIVIDENDS}


def _fixture(name: str) -> bytes:
    return bytes.fromhex((WIRE / name).read_text().strip())


def _date(year: int, month: int, day: int) -> LocalDateProto:
    return LocalDateProto(year=year, month=month, day=day)


def _dividend(ex_date: LocalDateProto, amount: str, projected: bool) -> OptionDividendInput:
    return OptionDividendInput(
        dividend=DividendProto(ex_date=ex_date, amount=encode_decimal(Decimal(amount))), projected=projected)


def _two_dividends():
    """Announced 0.26 on 2027-02-09, then projected 0.26 on 2027-05-11."""
    return [_dividend(_date(2027, 2, 9), "0.26", False), _dividend(_date(2027, 5, 11), "0.26", True)]


def _amazon_call() -> SecurityProto:
    return SecurityProto(
        product_type=ProductTypeProto.EQUITY_VANILLA,
        option_details=OptionDetailsProto(option_type=OptionDetailsProto.CALL, strike=encode_decimal(Decimal("265")),
                                          expiry_date=_date(2026, 10, 16), multiplier=encode_decimal(Decimal("100"))),
    )


def _none_set() -> ProductInput:
    return ProductInput(option=OptionInput(security=_amazon_call(), unit_price=encode_decimal(Decimal("1.42"))))


def _all_set() -> ProductInput:
    out = _none_set()
    out.option.underlier_price.CopyFrom(encode_decimal(Decimal("187.42")))
    out.option.rate_curve.CopyFrom(
        SecurityBasedCurveInput(index=IndexTypeProto.US_TREASURY, reference_date=_date(2026, 12, 24)))
    out.option.dividends.dividends.extend(_two_dividends())
    return out


# ---------- metric 1: OptionInput round-trips, unset reads as unset ----------

def test_all_three_fields_round_trip():
    sent = _all_set()
    back = ProductInput.FromString(sent.SerializeToString()).option
    assert back.HasField("underlier_price")
    assert decode_decimal(back.underlier_price) == Decimal("187.42")
    assert back.HasField("rate_curve")
    assert back.rate_curve.index == IndexTypeProto.US_TREASURY
    assert back.HasField("dividends")
    assert list(back.dividends.dividends) == _two_dividends()
    assert back == sent.option


def test_none_set_reads_as_unset_not_zero_or_empty():
    back = ProductInput.FromString(_none_set().SerializeToString()).option
    assert not back.HasField("underlier_price")
    assert not back.HasField("rate_curve")
    assert not back.HasField("dividends")
    assert decode_decimal(back.unit_price) == Decimal("1.42")


def test_empty_dividends_wrapper_is_present_and_empty():
    sent = _none_set()
    sent.option.dividends.CopyFrom(OptionDividendsInput())
    back = ProductInput.FromString(sent.SerializeToString()).option
    assert back.HasField("dividends")
    assert len(back.dividends.dividends) == 0


# ---------- metric 2: the inputs-used block ----------

def test_inputs_used_round_trips_with_projected_false_and_true():
    sent = ValuationResponseProto(
        option_inputs_used=OptionInputsUsedProto(dividends=_two_dividends(), price_date=_date(2026, 12, 24)))
    back = ValuationResponseProto.FromString(sent.SerializeToString()).option_inputs_used
    assert len(back.dividends) == 2
    assert back.dividends[0].projected is False
    assert back.dividends[1].projected is True
    assert back.dividends[0].dividend.ex_date == _date(2027, 2, 9)
    assert back.dividends[1].dividend.ex_date == _date(2027, 5, 11)
    assert [decode_decimal(d.dividend.amount) for d in back.dividends] == [Decimal("0.26"), Decimal("0.26")]
    assert back.price_date == _date(2026, 12, 24)
    assert back == sent.option_inputs_used


# ---------- metrics 1 and 2: the shared fixtures ----------

def test_shared_fixtures_decode_and_reencode_to_the_same_bytes():
    all_bytes = _fixture("all-set.hex")
    option = ProductInput.FromString(all_bytes).option
    assert option.HasField("underlier_price") and option.HasField("rate_curve") and option.HasField("dividends")
    assert decode_decimal(option.underlier_price) == Decimal("187.42")
    assert len(option.rate_curve.points) == 2
    assert ProductInput.FromString(all_bytes).SerializeToString() == all_bytes

    used_bytes = _fixture("inputs-used.hex")
    used = ValuationResponseProto.FromString(used_bytes)
    assert list(used.option_inputs_used.dividends) == _two_dividends()
    assert used.option_inputs_used.price_date == _date(2026, 12, 24)
    assert used.SerializeToString() == used_bytes


def test_pre_lm691_bytes_decode_unset_and_none_set_encodes_to_them():
    """Guardrail 2: none-set.hex was encoded by the bindings before LM-691."""
    before = _fixture("none-set.hex")
    old = ProductInput.FromString(before)
    assert not old.option.HasField("underlier_price")
    assert not old.option.HasField("rate_curve")
    assert not old.option.HasField("dividends")
    rebuilt = ProductInput(option=OptionInput(security=SecurityProto(product_type=ProductTypeProto.EQUITY_VANILLA),
                                              unit_price=encode_decimal(Decimal("1.42"))))
    assert rebuilt.SerializeToString() == before
    PI.check_product_input(old)


def test_quoted_price_callers_are_unchanged():
    """Guardrail 2: an option with none of the new fields passes check_product_input and for_security."""
    PI.check_product_input(_none_set())
    built = PI.for_security(_amazon_call(), PriceProto(price=encode_decimal(Decimal("1.42"))))
    assert not built.option.HasField("underlier_price")
    assert not built.option.HasField("rate_curve")
    assert not built.option.HasField("dividends")


# ---------- metric 3: the option input type's market data ----------

def test_market_data_for_an_option_has_the_three_kinds():
    kinds = PI.market_data_for(_amazon_call())
    assert NEW_KINDS <= set(kinds)
    assert PI.required_market_data(_amazon_call()) == []


def test_every_kind_has_a_field_and_a_presence_rule():
    none, everything = _none_set(), _all_set()
    for kind in PI.MarketDataKind:
        assert PI._FIELD_OF[kind]
        assert PI._has(none, kind) is False, kind
    assert PI._FIELD_OF[PI.MarketDataKind.UNDERLIER_PRICE] == "underlier_price"
    assert PI._FIELD_OF[PI.MarketDataKind.RATE_CURVE] == "rate_curve"
    assert PI._FIELD_OF[PI.MarketDataKind.DIVIDENDS] == "dividends"
    for kind in NEW_KINDS:
        assert PI._has(everything, kind) is True, kind


def test_a_kind_in_both_requires_and_accepts_is_a_registry_error():
    section = {"entries": [{"node": "OPTION", "input_type": "option", "requires": ["DIVIDENDS"],
                            "accepts": ["DIVIDENDS"]}], "unpriced": []}
    with pytest.raises(InvalidRegistryError, match="DIVIDENDS"):
        PI._parse_valuation_input_types(section)


# ---------- metric 4: the option input type's measures ----------

# LM-689's option measures, written out (never read from the catalog).
LM689_MEASURES = [MeasureProto.MODEL_PRICE, MeasureProto.IMPLIED_VOLATILITY, MeasureProto.DELTA, MeasureProto.GAMMA,
                  MeasureProto.VEGA, MeasureProto.THETA, MeasureProto.RHO, MeasureProto.DELTA_SHARES]


def test_option_input_type_reaches_the_lm689_measures():
    """Once the catalog marks the LM-689 measures implemented (valuation-service
    VS-262), measures_for_input_type returns them for option. While they are
    implemented false it returns only MARKET_VALUE, the
    measures-for-input-type.json option row."""
    measures = json.loads(CATALOG.read_text())["measures"]
    assert PI._measures_for_input_type_in(measures, "option") == [MeasureProto.MARKET_VALUE]
    switched_on = copy.deepcopy(measures)
    for m in switched_on:
        if MeasureProto.Value(m["name"]) in LM689_MEASURES:
            m["implemented"] = True
    assert PI._measures_for_input_type_in(switched_on, "option") == [MeasureProto.MARKET_VALUE, *LM689_MEASURES]
