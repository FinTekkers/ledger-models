"""wire-diff.py rule lm592 allows exactly the price-series additions in
test-fixtures/field-changes/lm-592.json, and nothing else.

Keys use wire-diff's shape() form, with the leading dot. RPCs are not wire
keys; test_lm592_price_series.py guards the Valuation and Security methods.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-592.json").read_text())
ENUM_NUMBERS = REPO_ROOT / "test-fixtures" / "object-type" / "enum-numbers.json"

PRICE = ".fintekkers.models.price"
INPUT = ".fintekkers.requests.valuation.PriceSeriesInputProto"
REQUEST = ".fintekkers.requests.price.PriceSeriesRequestProto"
OBJECT_TYPE = ".fintekkers.models.util.ObjectTypeProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _field(f: dict) -> tuple:
    return f"field {f['message']} = {f['number']}", f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"


def test_every_fixture_addition_is_allowed():
    for m in SPEC["added_messages"]:
        assert wire_diff.lm592(f"message {m}", None, "message", {})
    for f in SPEC["added"]:
        key, value = _field(f)
        assert wire_diff.lm592(key, None, value, {}), key
    for e in SPEC["added_enums"]:
        assert wire_diff.lm592(f"enum {e['enum']}", None, "enum", {})
        for v in e["values"]:
            assert wire_diff.lm592(f"value {e['enum']} = {v['number']}", None, v["name"], {})
    for v in SPEC["added_values"]:
        assert wire_diff.lm592(f"value {v['enum']} = {v['number']}", None, v["name"], {})


def test_the_fixture_is_the_planned_shape():
    assert sorted(SPEC["added_messages"]) == sorted([
        f"{PRICE}.PriceSeriesProto", f"{PRICE}.PriceSeriesPointProto", REQUEST, INPUT,
        ".fintekkers.requests.price.PriceSeriesResponseProto"])
    assert [(v["number"], v["name"]) for v in SPEC["added_enums"][0]["values"]] == [
        (0, "UNKNOWN_PRICE_SERIES_BASIS"), (1, "RAW"), (2, "PRICE_RETURN"), (3, "TOTAL_RETURN")]
    assert [(v["number"], v["name"]) for v in SPEC["added_values"]] == [
        (144, "OBJECT_TYPE_PRICE_SERIES_REQUEST"), (145, "OBJECT_TYPE_PRICE_SERIES_INPUT"),
        (146, "OBJECT_TYPE_PRICE_SERIES_RESPONSE")]


def test_a_changed_tag_is_rejected():
    # bases moved from 13 to 15, and an existing ObjectTypeProto value renamed.
    assert not wire_diff.lm592(f"field {REQUEST} = 15", None, f"repeated {PRICE}.PriceSeriesBasisProto bases", {})
    assert not wire_diff.lm592(f"value {OBJECT_TYPE} = 143", "OBJECT_TYPE_QUERY_CORPORATE_ACTIONS_RESPONSE",
                               "OBJECT_TYPE_PRICE_SERIES_REQUEST", {})
    # A fixture field cannot be retyped or removed later.
    assert not wire_diff.lm592(f"field {INPUT} = 21", f"repeated .fintekkers.models.security.corporate_action."
                               "DividendProto dividends", None, {})


def test_an_extra_field_is_rejected():
    assert not wire_diff.lm592(f"field {INPUT} = 23", None, "repeated .fintekkers.models.price.PriceProto prices", {})
    assert not wire_diff.lm592(f"field {PRICE}.PriceSeriesPointProto = 3", None,
                               ".fintekkers.models.util.LocalTimestampProto as_of", {})
    assert not wire_diff.lm592(f"value {PRICE}.PriceSeriesBasisProto = 4", None, "EXCESS_RETURN", {})


def test_a_retyped_addition_is_rejected():
    assert not wire_diff.lm592(f"field {INPUT} = 20", None,
                               "repeated .fintekkers.models.security.SecurityMetricPointProto closes", {})


def test_lm591_and_lm592_are_both_in_allowed():
    assert wire_diff.lm591 in wire_diff.ALLOWED
    assert wire_diff.lm592 in wire_diff.ALLOWED


def test_enum_numbers_has_no_number_used_twice():
    numbers = json.loads(ENUM_NUMBERS.read_text())
    assert len(set(numbers.values())) == len(numbers)
    assert {k: numbers[k] for k in ("OBJECT_TYPE_PRICE_SERIES_REQUEST", "OBJECT_TYPE_PRICE_SERIES_INPUT",
                                    "OBJECT_TYPE_PRICE_SERIES_RESPONSE")} == {
        "OBJECT_TYPE_PRICE_SERIES_REQUEST": 144, "OBJECT_TYPE_PRICE_SERIES_INPUT": 145,
        "OBJECT_TYPE_PRICE_SERIES_RESPONSE": 146}
