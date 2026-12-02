"""wire-diff.py rule lm532 allows exactly the LM-532 additions: three
PriceSourceProto values, PriceKindProto, TradeSizeProto, PriceProto 16-18
and QueryPriceRequestProto 28-29. Any other change,
including to PriceProto field 10, is rejected.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-532.json.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-532.json").read_text())
PKG = ".fintekkers.models.price"
PRICE = f"{PKG}.PriceProto"
SOURCE = f"{PKG}.PriceSourceProto"
QUERY = ".fintekkers.requests.price.QueryPriceRequestProto"
DECIMAL = ".fintekkers.models.util.DecimalValueProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def test_every_listed_addition_is_allowed():
    for key, value in wire_diff.LM532.items():
        assert wire_diff.lm532(key, None, value, {}), key


def test_the_spec_lists_the_owner_values():
    assert [(v["number"], v["name"]) for v in SPEC["added_values"]] == [
        (3, "QUOTE"), (4, "TRADE_REPORT"), (5, "EVALUATED")]
    added = {(f["message"], f["number"]): f["name"] for f in SPEC["added"]}
    assert added[(PRICE, 16)] == "price_kind"
    assert added[(PRICE, 17)] == "trade_size"
    assert added[(PRICE, 18)] == "trade_time"
    assert (PRICE, 19) not in added
    assert added[(QUERY, 28)] == "price_sources"
    assert added[(QUERY, 29)] == "price_kinds"
    assert not any(f["message"] == PRICE and f["number"] == 10 for f in SPEC["added"])


def test_a_change_to_field_10_is_rejected():
    assert not wire_diff.lm532(f"field {PRICE} = 10", f"{DECIMAL} price", f"{DECIMAL} mid", {})
    assert not wire_diff.lm532(f"field {PRICE} = 10", f"{DECIMAL} price", None, {})
    assert not wire_diff.lm532(f"field {PRICE} = 10", None, f"{DECIMAL} price", {})


def test_existing_values_and_fields_are_untouched():
    assert not wire_diff.lm532(f"value {SOURCE} = 1", "MARKET", "UNSPECIFIED_MARKET", {})
    assert not wire_diff.lm532(f"value {SOURCE} = 2", "TRADE", None, {})
    assert not wire_diff.lm532(f"field {PRICE} = 13", f"{SOURCE} price_source", None, {})


def test_other_numbers_names_or_types_are_rejected():
    assert not wire_diff.lm532(f"value {SOURCE} = 6", None, "QUOTE", {})
    assert not wire_diff.lm532(f"field {PRICE} = 20", None, f"{PKG}.PriceKindProto price_kind", {})
    assert not wire_diff.lm532(f"field {PRICE} = 19", None, f"{PKG}.TradeSideProto trade_side", {})
    assert not wire_diff.lm532(f"field {PRICE} = 16", None, f"{PKG}.PriceKindProto kind", {})
    assert not wire_diff.lm532(f"field {QUERY} = 28", None, f"{SOURCE} price_sources", {})
    assert not wire_diff.lm532(f"field {PRICE} = 16", f"{PKG}.PriceKindProto price_kind", None, {})


def test_lm532_is_in_allowed():
    assert wire_diff.lm532 in wire_diff.ALLOWED
