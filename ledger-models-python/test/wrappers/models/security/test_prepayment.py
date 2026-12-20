"""LM-590: cpr_to_psa and derived_psa, driven by the shared golden fixture
test-fixtures/prepayment/cpr-to-psa.json. Parity with Java PrepaymentTest,
JS prepayment.test.ts and Rust prepayment_test.rs: every language runs every
case.

Expected values are the fixture's, never the code under test.
"""
import json
from decimal import Decimal
from pathlib import Path

import pytest

from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.requests.valuation.product_inputs_pb2 import (
    PoolMonthProto,
    PrepaymentConventionProto,
    PrepaymentSourceProto,
)
from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.security.prepayment import cpr_to_psa, derived_psa
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal

REPO = next(p for p in Path(__file__).resolve().parents if (p / "test-fixtures").is_dir())
FIXTURE = json.loads((REPO / "test-fixtures" / "prepayment" / "cpr-to-psa.json").read_text())
CASES = FIXTURE["cases"]


def _month(m: dict) -> PoolMonthProto:
    year, month, day = (int(x) for x in m["month"].split("-"))
    out = PoolMonthProto(month=LocalDateProto(year=year, month=month, day=day),
                         factor=encode_decimal(Decimal(m["factor"])), wala=m["wala"])
    if "cpr" in m:
        out.cpr.CopyFrom(encode_decimal(Decimal(m["cpr"])))
    return out


def _history(case: dict) -> list:
    return [_month(m) for m in case["history"]]


def _kind(case: dict) -> str:
    kinds = [k for k in ("psa", "error") if k in case]
    assert len(kinds) == 1, f"{case['name']}: want exactly one of psa or error, got {kinds}"
    return kinds[0]


def test_every_golden_case():
    """Every case runs, in one loop: none can be skipped or deselected."""
    ran = 0
    for case in CASES:
        if _kind(case) == "psa":
            assert decode_decimal(cpr_to_psa(_history(case))) == Decimal(case["psa"]), case["name"]
        else:
            with pytest.raises(ModelValidationError) as raised:
                cpr_to_psa(_history(case))
            assert [v.field for v in raised.value.violations] == [case["error"]], case["name"]
        ran += 1
    assert ran == len(CASES) >= 10


def test_result_drops_trailing_zeros():
    """100, not 100.000000: the same bytes in every language."""
    case = next(c for c in CASES if c.get("psa") == "100")
    out = cpr_to_psa(_history(case))
    assert (out.unscaled_value, out.scale) == (encode_decimal(100).unscaled_value, 0)


def test_derived_psa_is_psa_speed_derived():
    case = CASES[0]
    out = derived_psa(_history(case))
    assert out.convention == PrepaymentConventionProto.PSA
    assert out.source == PrepaymentSourceProto.DERIVED
    assert decode_decimal(out.speed) == Decimal("100")


def test_derived_psa_raises_as_cpr_to_psa():
    case = next(c for c in CASES if "error" in c)
    with pytest.raises(ModelValidationError) as raised:
        derived_psa(_history(case))
    assert raised.value.field == "history"


def test_history_is_only_read():
    case = CASES[0]
    history = _history(case)
    before = [m.SerializeToString() for m in history]
    cpr_to_psa(history)
    assert [m.SerializeToString() for m in history] == before
