"""LM-597: MbsInput psa_speed_override = 10 and model_yield = 11, and
ValuationResponseProto psa_speed_used = 90, all DecimalValueProto. WAL is
LM-595's WEIGHTED_AVERAGE_LIFE: MeasureProto has exactly one average-life
measure. The wrapper builder never sets the new inputs (no default speed).
Parity with Java MbsPrepaymentInputsRoundtripTest, Rust
mbs_prepayment_roundtrip_test.rs and JS mbs_prepayment.test.ts.

Expected numbers come from test-fixtures/field-changes/lm-597.json, the same
file wire-diff.py's lm597 rule reads.
"""
import json
from decimal import Decimal
from pathlib import Path

import pytest

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.security import product_type_pb2, security_pb2
from fintekkers.models.util.decimal_value_pb2 import DecimalValueProto
from fintekkers.requests.valuation.product_inputs_pb2 import MbsInput, ProductInput
from fintekkers.requests.valuation.valuation_response_pb2 import ValuationResponseProto
from fintekkers.wrappers.models.security.product_inputs import for_security
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-597.json").read_text())
DECIMAL = ".fintekkers.models.util.DecimalValueProto"


def _decimal(value: str) -> DecimalValueProto:
    return encode_decimal(Decimal(value))


def _text(d: DecimalValueProto) -> str:
    return str(decode_decimal(d))


def _mbs_security() -> security_pb2.SecurityProto:
    return security_pb2.SecurityProto(
        product_type=product_type_pb2.MORTGAGE_BACKED,
        mbs_extension=security_pb2.MbsExtensionProto(pool_number="FN AS1234", current_factor=_decimal("0.8125")),
    )


# ---------- metric 1: both inputs round-trip, numbered in 10-19 ----------

def test_mbs_inputs_round_trip_and_are_numbered_10_to_19():
    original = ProductInput(mbs=MbsInput(
        security=_mbs_security(),
        clean_price=_decimal("101.5"),
        psa_speed_override=_decimal("150"),
        model_yield=_decimal("0.045"),
    ))

    parsed = ProductInput.FromString(original.SerializeToString())

    assert _text(parsed.mbs.psa_speed_override) == "150"
    assert _text(parsed.mbs.model_yield) == "0.045"
    assert parsed == original
    fields = MbsInput.DESCRIPTOR.fields_by_name
    assert 10 <= fields["psa_speed_override"].number <= 19
    assert 10 <= fields["model_yield"].number <= 19


# ---------- R3: exact numbers and types; existing numbers unchanged ----------

@pytest.mark.parametrize("message,name,number", [
    (MbsInput, "psa_speed_override", 10),
    (MbsInput, "model_yield", 11),
    (ValuationResponseProto, "psa_speed_used", 90),
])
def test_new_field_number_and_type(message, name, number):
    field = message.DESCRIPTOR.fields_by_name[name]
    assert field.number == number
    assert f".{field.message_type.full_name}" == DECIMAL
    assert {"message": f".{message.DESCRIPTOR.full_name}", "number": number, "name": name,
            "type": DECIMAL} in SPEC["added"]


def test_existing_mbs_input_numbers_unchanged():
    by_name = {f.name: f.number for f in MbsInput.DESCRIPTOR.fields}
    assert by_name == {"security": 1, "clean_price": 2, "psa_speed_override": 10, "model_yield": 11,
                       "cost_basis": 20}


# ---------- metric 2: psa_speed_used round-trips unchanged ----------

def test_psa_speed_used_round_trips():
    original = ValuationResponseProto(psa_speed_used=_decimal("150"))

    parsed = ValuationResponseProto.FromString(original.SerializeToString())

    assert parsed.HasField("psa_speed_used")
    assert _text(parsed.psa_speed_used) == "150"
    assert parsed == original


# ---------- R4: unset stays unset (no default speed or yield) ----------

def test_mbs_builder_leaves_both_inputs_unset():
    out = for_security(_mbs_security(), PriceProto(price=_decimal("101.5")))

    parsed = ProductInput.FromString(out.SerializeToString())

    assert parsed.WhichOneof("input") == "mbs"
    assert _text(parsed.mbs.clean_price) == "101.5"
    assert not parsed.mbs.HasField("psa_speed_override")
    assert not parsed.mbs.HasField("model_yield")


def test_fresh_response_has_no_psa_speed_used():
    parsed = ValuationResponseProto.FromString(ValuationResponseProto().SerializeToString())

    assert not parsed.HasField("psa_speed_used")


# ---------- metric 3 + R5: WAL is LM-595's WEIGHTED_AVERAGE_LIFE ----------

def test_measure_proto_has_exactly_one_average_life_measure():
    names = [v.name for v in MeasureProto.DESCRIPTOR.values if "AVERAGE_LIFE" in v.name or "WAL" in v.name]
    assert names == ["WEIGHTED_AVERAGE_LIFE"]
