"""wire-diff.py rule lm536 allows exactly ProductTypeProto.FED_FUNDS_SERIES = 37
and AmortisationElectionsProto.short_term_discount_accrual = 13
(MarketDiscountAccrualMethodProto). Any other number, name, type or message,
a field on EquityInput, or a renamed or removed value is rejected.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-536.json.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-536.json").read_text())
PRODUCT_TYPE = ".fintekkers.models.security.ProductTypeProto"
ELECTIONS = ".fintekkers.models.portfolio.AmortisationElectionsProto"
METHOD = ".fintekkers.models.portfolio.MarketDiscountAccrualMethodProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _value(number: int) -> str:
    return f"value {PRODUCT_TYPE} = {number}"


def _field(message: str, number: int) -> str:
    return f"field {message} = {number}"


def test_the_spec_is_exactly_the_two_additions():
    assert [(v["enum"], v["number"], v["name"]) for v in SPEC["added_values"]] == [
        (PRODUCT_TYPE, 37, "FED_FUNDS_SERIES")]
    assert [(f["message"], f["number"], f["name"], f["type"]) for f in SPEC["added"]] == [
        (ELECTIONS, 13, "short_term_discount_accrual", METHOD)]


def test_the_additions_are_allowed():
    assert wire_diff.lm536(_value(37), None, "FED_FUNDS_SERIES", {})
    assert wire_diff.lm536(_field(ELECTIONS, 13), None, f"{METHOD} short_term_discount_accrual", {})


def test_another_number_name_or_type_is_rejected():
    assert not wire_diff.lm536(_value(38), None, "FED_FUNDS_SERIES", {})
    assert not wire_diff.lm536(_value(37), None, "FED_FUNDS", {})
    assert not wire_diff.lm536(_field(ELECTIONS, 14), None, f"{METHOD} short_term_discount_accrual", {})
    assert not wire_diff.lm536(_field(ELECTIONS, 13), None,
                               ".fintekkers.models.portfolio.ShortTermDiscountAccrualMethodProto "
                               "short_term_discount_accrual", {})
    assert not wire_diff.lm536("enum .fintekkers.models.portfolio.ShortTermDiscountAccrualMethodProto",
                               None, "enum", {})


def test_no_equity_input_field_is_allowed():
    equity = ".fintekkers.requests.valuation.EquityInput"
    for number in (3, 20):
        assert not wire_diff.lm536(_field(equity, number), None, ".fintekkers.models.util.DecimalValueProto cost", {})


def test_a_renamed_or_removed_value_or_field_is_rejected():
    assert not wire_diff.lm536(_value(36), "T_BILL_13_WEEK_SERIES", "FED_FUNDS_SERIES", {})
    assert not wire_diff.lm536(_value(37), "FED_FUNDS_SERIES", None, {})
    assert not wire_diff.lm536(_field(ELECTIONS, 12), f"{METHOD} market_discount_accrual",
                               f"{METHOD} short_term_discount_accrual", {})
    assert not wire_diff.lm536(_field(ELECTIONS, 12), f"{METHOD} market_discount_accrual", None, {})


def test_lm536_is_in_allowed():
    assert wire_diff.lm536 in wire_diff.ALLOWED
