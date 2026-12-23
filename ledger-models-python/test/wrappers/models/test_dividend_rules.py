"""LM-676 metric 2: dividend_rules returns the exact field-level violations
of every case in ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json,
with exact decimal maths and the global decimal context untouched. Parity
with Java DividendRulesTest, Rust dividend_rules_test.rs and JS
dividend_rules.test.ts.
"""
import decimal
import json
from decimal import Decimal
from pathlib import Path
from uuid import UUID

import pytest

from fintekkers.models.security.corporate_action.dividend_pb2 import (
    DividendProto,
    DividendTaxSplitProto,
    DividendTaxTypeProto,
)
from fintekkers.models.util.decimal_value_pb2 import DecimalValueProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.wrappers.models import dividend_rules
from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.util.decimal import encode_decimal

REPO_ROOT = Path(__file__).resolve().parents[4]
CASES = json.loads(
    (REPO_ROOT / "ledger-models-protos" / "fixtures" / "dividend_tax_split_golden_cases.json").read_text())["cases"]
ID = UUID("00000000-0000-4000-8000-000000000676")


def _build(c: dict) -> DividendProto:
    proto = DividendProto(uuid=UUIDProto(raw_uuid=ID.bytes))
    if c["amount"] is not None:
        proto.amount.CopyFrom(encode_decimal(Decimal(c["amount"])))
    for s in c["splits"]:
        split = DividendTaxSplitProto(tax_type=DividendTaxTypeProto.ORDINARY)
        if s is not None:
            split.amount_per_share.CopyFrom(encode_decimal(Decimal(s)))
        proto.tax_splits.append(split)
    return proto


def test_every_golden_case_gives_its_exact_violations():
    ran = 0
    for c in CASES:
        violations = dividend_rules.validate(_build(c))
        assert [v.field for v in violations] == c["violations"], c["name"]
        assert all(UUID(bytes=v.object_id.raw_uuid) == ID for v in violations), c["name"]
        ran += 1
    assert ran == len(CASES) >= 10


@pytest.mark.parametrize("prec", [28, 5])
def test_the_global_decimal_context_is_untouched(prec):
    with decimal.localcontext() as ctx:
        ctx.prec = prec
        before = decimal.getcontext().prec
        for c in CASES:
            assert [v.field for v in dividend_rules.validate(_build(c))] == c["violations"], c["name"]
        assert decimal.getcontext().prec == before == prec


def test_none_and_empty_are_valid():
    assert dividend_rules.validate(None) == []
    assert dividend_rules.validate(DividendProto()) == []
    dividend_rules.require_valid(None)


def test_require_valid_raises_the_typed_input_error_with_every_violation():
    proto = DividendProto(tax_splits=[
        DividendTaxSplitProto(amount_per_share=encode_decimal(Decimal("0.30"))), DividendTaxSplitProto()])
    with pytest.raises(ModelValidationError) as e:
        dividend_rules.require_valid(proto)
    assert [v.field for v in e.value.violations] == [dividend_rules.AMOUNT, dividend_rules.amount_per_share(1)]


def test_an_unreadable_decimal_is_a_violation_never_a_raise():
    over_scale = DecimalValueProto(unscaled_value=b"\x01", scale=5000)
    proto = DividendProto(amount=over_scale, tax_splits=[DividendTaxSplitProto(amount_per_share=over_scale)],
                          uuid=UUIDProto(raw_uuid=b""))
    violations = dividend_rules.validate(proto)
    assert [v.field for v in violations] == [dividend_rules.AMOUNT, dividend_rules.amount_per_share(0)]
    assert not violations[0].HasField("object_id")
