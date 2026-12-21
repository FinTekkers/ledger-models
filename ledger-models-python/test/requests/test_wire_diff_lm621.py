"""wire-diff.py rule lm621 allows exactly one wire change: ErrorCode
FRN_NO_FIXING = 9 (metric 5). Every other change, including FRN_NO_FIXING at
another number, another ErrorCode value, a new PositionProto or WarningProto
field and a renumbered TIPS_NO_CPI, is rejected by lm621 and by every rule in
ALLOWED together. A pure rule test: no git access.

Keys use wire-diff's shape() form, with the leading dot.
"""
import importlib.util
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

rule = wire_diff.lm621
ERROR_CODE = ".fintekkers.requests.util.errors.ErrorCode"
WARNING = ".fintekkers.requests.util.errors.WarningProto"
POSITION = ".fintekkers.models.position.PositionProto"
MEASURE = ".fintekkers.models.position.MeasureProto"


def _value(number: int) -> str:
    return f"value {ERROR_CODE} = {number}"


def _allowed(key: str, old, new) -> bool:
    return any(r(key, old, new, {}) for r in wire_diff.ALLOWED)


def test_frn_no_fixing_at_9_passes():
    assert rule(_value(9), None, "FRN_NO_FIXING", {})
    assert _allowed(_value(9), None, "FRN_NO_FIXING")


def test_frn_no_fixing_at_another_number_fails():
    for number in (10, 0, 4):
        assert not rule(_value(number), None, "FRN_NO_FIXING", {})
        assert not _allowed(_value(number), None, "FRN_NO_FIXING")


def test_another_error_code_value_fails():
    assert not rule(_value(10), None, "FRN_NO_INDEX", {})
    assert not _allowed(_value(10), None, "FRN_NO_INDEX")
    assert not rule(_value(9), None, "FRN_MISSING_FIXING", {})
    assert not _allowed(_value(9), None, "FRN_MISSING_FIXING")
    # Nor a change to value 9 once it exists.
    assert not rule(_value(9), "FRN_NO_FIXING", None, {})
    assert not rule(_value(9), "FRN_NO_FIXING", "FRN_NO_INDEX", {})


def test_a_new_field_fails():
    for key, new in [
        (f"field {POSITION} = 26", f"repeated {WARNING} frn_warnings"),
        (f"field {WARNING} = 5", f"{MEASURE} second_measure"),
    ]:
        assert not rule(key, None, new, {})
        assert not _allowed(key, None, new)


def test_renumbering_tips_no_cpi_fails():
    # A renumber is a removal at 8 plus an addition at the new number.
    assert not rule(_value(8), "TIPS_NO_CPI", None, {})
    assert not _allowed(_value(8), "TIPS_NO_CPI", None)
    assert not rule(_value(10), None, "TIPS_NO_CPI", {})
    assert not _allowed(_value(10), None, "TIPS_NO_CPI")
    assert not rule(_value(9), None, "TIPS_NO_CPI", {})
    assert not _allowed(_value(9), None, "TIPS_NO_CPI")
