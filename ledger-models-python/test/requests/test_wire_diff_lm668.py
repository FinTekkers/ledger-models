"""wire-diff.py rule lm668 allows exactly four wire changes: MeasureProto
MATURITY_PROFIT_LOSS = 40 and COUPON_INCOME = 41, and ErrorCode
LOT_INCOMPLETE = 10 and SECURITY_TERMS_INCOMPLETE = 11, as
test-fixtures/field-changes/lm-668.json lists them. A renumber of an existing
value, reuse of the MeasureProto gap at 6 or of reserved 31, and any other
addition are rejected by lm668 and by every rule in ALLOWED together. A pure
rule test: no git access.

Keys use wire-diff's shape() form, with the leading dot.
"""
import importlib.util
import json
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[3]
_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

rule = wire_diff.lm668
MEASURE = ".fintekkers.models.position.MeasureProto"
ERROR_CODE = ".fintekkers.requests.util.errors.ErrorCode"
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-668.json").read_text())


def _value(enum: str, number: int) -> str:
    return f"value {enum} = {number}"


def _allowed(key: str, old, new) -> bool:
    return any(r(key, old, new, {}) for r in wire_diff.ALLOWED)


def test_spec_lists_the_four_values():
    assert [(v["enum"], v["number"], v["name"]) for v in SPEC["added_values"]] == [
        (MEASURE, 40, "MATURITY_PROFIT_LOSS"),
        (MEASURE, 41, "COUPON_INCOME"),
        (ERROR_CODE, 10, "LOT_INCOMPLETE"),
        (ERROR_CODE, 11, "SECURITY_TERMS_INCOMPLETE"),
    ]
    assert SPEC["added"] == [] and SPEC["added_enums"] == []


@pytest.mark.parametrize("value", SPEC["added_values"], ids=[v["name"] for v in SPEC["added_values"]])
def test_the_listed_additions_pass(value):
    key = _value(value["enum"], value["number"])
    assert rule(key, None, value["name"], {})
    assert _allowed(key, None, value["name"])


def test_renumbering_an_existing_value_fails():
    # A renumber is a removal at the old number plus an addition at the new.
    for key, old, new in [
        (_value(MEASURE, 18), "PROFIT_LOSS", None),
        (_value(MEASURE, 40), None, "PROFIT_LOSS"),
        (_value(MEASURE, 35), "REALIZED_PROFIT_LOSS", None),
        (_value(MEASURE, 18), "PROFIT_LOSS", "MATURITY_PROFIT_LOSS"),
        (_value(ERROR_CODE, 9), "FRN_NO_FIXING", None),
        (_value(ERROR_CODE, 10), None, "FRN_NO_FIXING"),
    ]:
        assert not rule(key, old, new, {})
        assert not _allowed(key, old, new)
    # lm585 matches REALIZED_PROFIT_LOSS by name at any free number, so only
    # lm668 itself is checked for that addition; the removal at 35 above
    # still fails every rule.
    assert not rule(_value(MEASURE, 41), None, "REALIZED_PROFIT_LOSS", {})


@pytest.mark.parametrize("number", [6, 31])
@pytest.mark.parametrize("name", ["MATURITY_PROFIT_LOSS", "COUPON_INCOME"])
def test_reusing_the_gap_or_reserved_number_fails(number, name):
    assert not rule(_value(MEASURE, number), None, name, {})
    assert not _allowed(_value(MEASURE, number), None, name)


def test_any_other_addition_fails():
    for key, new in [
        (_value(MEASURE, 42), "COUPON_INCOME_PERIOD"),
        (_value(MEASURE, 40), "COUPON_INCOME"),
        (_value(ERROR_CODE, 12), "LOT_INCOMPLETE"),
        (_value(ERROR_CODE, 10), "NO_LOTS"),
        ("field .fintekkers.models.position.PositionProto = 99", "double coupon_income"),
    ]:
        assert not rule(key, None, new, {})
        assert not _allowed(key, None, new)


def test_lm667_rule_still_passes():
    # Rebased on LM-667: its additions are still allowed.
    price_source = ".fintekkers.models.price.PriceSourceProto"
    assert _allowed(_value(price_source, 6), None, "PLACEHOLDER")
    assert _allowed(_value(price_source, 7), None, "NYFED_OPERATION")
    assert not rule(_value(price_source, 6), None, "PLACEHOLDER", {})
