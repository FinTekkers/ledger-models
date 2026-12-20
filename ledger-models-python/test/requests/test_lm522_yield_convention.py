"""The yield convention contract (LM-522, moved by LM-527).

BondInput carries yield_convention (30), a YieldConventionProto with
COMPOUNDED = 0 (the default) and STREET = 1. STREET round-trips, request bytes
written by v1.1.62 (before LM-522) parse with product_input.bond reading
COMPOUNDED, and ValuationRequestProto no longer has the field: it reserves 90
and the name yield_convention. The comment on BondInput.yield_convention, the
ADR and the release notes state the spec: the G-33 basis applies only to
CORP_BOND and AGENCY bonds with one cash flow left, MSRB Rule G-33(b)(ii)(B)(2)
on actual days / 360. LM-579 adds the Treasury basis; its test checks that.

Comments are found by the name they document, never by line number.
"""
import re
from pathlib import Path

from google.protobuf import descriptor_pb2

from fintekkers.requests.valuation import product_inputs_pb2
from fintekkers.requests.valuation.product_inputs_pb2 import BondInput, YieldConventionProto
from fintekkers.requests.valuation.valuation_request_pb2 import ValuationRequestProto

REPO_ROOT = Path(__file__).resolve().parents[3]
PRODUCT_INPUTS = REPO_ROOT / "ledger-models-protos" / "fintekkers" / "requests" / "valuation" / "product_inputs.proto"
ADR = REPO_ROOT / "docs" / "adr" / "yield_convention.md"
RELEASE_NOTES = REPO_ROOT / "docs" / "release-notes" / "lm-527.md"
OLD_REQUEST_HEX = REPO_ROOT / "test-fixtures" / "wire" / "lm-509-request-v1.1.62.hex"
CONVENTION = "fintekkers.requests.valuation.YieldConventionProto"


def _block(path: Path, declaration: str) -> str:
    """The `//` comment lines directly above the line that declares
    `declaration` (`name =`), plus that line."""
    lines = path.read_text().splitlines()
    pattern = re.compile(rf"(^|\s){re.escape(declaration)}\s*=")
    matches = [i for i, line in enumerate(lines) if pattern.search(line.split("//")[0])]
    assert len(matches) == 1, f"{declaration} in {path.name}: {matches}"
    end = start = matches[0]
    while start > 0 and lines[start - 1].strip().startswith("//"):
        start -= 1
    return "\n".join(lines[start:end + 1])


def _prose(text: str) -> str:
    """Comment markers dropped, whitespace collapsed."""
    return " ".join(text.replace("//", " ").split())


def _spec_gaps(text: str) -> list:
    """Every metric line 4 element the text is missing; empty when it has
    them all."""
    prose = _prose(text)
    required = {
        "CORP_BOND and AGENCY, one cash flow left":
            # LM-579 widened STREET to Treasuries on their own basis; the
            # G-33 basis still covers only these two.
            "the G-33 basis applies only to CORP_BOND and AGENCY bonds with one cash flow left" in prose,
        "MSRB citation": "G-33(b)(ii)(B)(2)" in prose,
        "actual days / 360": "actual days / 360" in prose,
        "other bond types ignore it": "Other bond types ignore it" in prose,
        "no non-bond list": "non-bond products ignore" not in prose.lower(),
    }
    return [name for name, ok in required.items() if not ok]


def _bond(convention: int) -> BondInput:
    return BondInput(yield_convention=convention)


# --- Wire (metric line 1) ------------------------------------------------------

def test_enum_numbers():
    assert product_inputs_pb2.COMPOUNDED == YieldConventionProto.Value("COMPOUNDED") == 0
    assert product_inputs_pb2.STREET == YieldConventionProto.Value("STREET") == 1
    assert YieldConventionProto.DESCRIPTOR.full_name == CONVENTION


def test_bond_input_field_is_30_and_typed():
    field = BondInput.DESCRIPTOR.fields_by_name["yield_convention"]
    assert field.number == 30
    assert field.enum_type.full_name == CONVENTION


def test_street_round_trips_on_bond_input():
    parsed = BondInput.FromString(_bond(product_inputs_pb2.STREET).SerializeToString())
    assert parsed.yield_convention == product_inputs_pb2.STREET == 1
    assert YieldConventionProto.Name(parsed.yield_convention) == "STREET"


def test_unset_reads_compounded():
    parsed = BondInput.FromString(BondInput().SerializeToString())
    assert parsed.yield_convention == product_inputs_pb2.COMPOUNDED == 0


def test_v1_1_62_request_bytes_read_compounded():
    parsed = ValuationRequestProto.FromString(bytes.fromhex(OLD_REQUEST_HEX.read_text().strip()))
    assert parsed.product_input.WhichOneof("input") == "bond"
    assert parsed.product_input.bond.yield_convention == product_inputs_pb2.COMPOUNDED == 0
    assert YieldConventionProto.Name(parsed.product_input.bond.yield_convention) == "COMPOUNDED"


# --- The request field is gone and reserved (metric line 2) ----------------------

def test_valuation_request_reserves_90_and_the_name():
    descriptor = ValuationRequestProto.DESCRIPTOR
    assert "yield_convention" not in descriptor.fields_by_name
    assert 90 not in descriptor.fields_by_number
    proto = descriptor_pb2.DescriptorProto()
    descriptor.CopyToProto(proto)
    # Ranges are half-open; 90 may share a range with a neighbour.
    assert any(r.start <= 90 < r.end for r in proto.reserved_range)
    assert "yield_convention" in proto.reserved_name


# --- Guardrails: BondInput only, other tags unchanged ----------------------------

def test_other_inputs_do_not_carry_the_field():
    for message in (product_inputs_pb2.TipsInput, product_inputs_pb2.FrnInput, product_inputs_pb2.MbsInput):
        assert "yield_convention" not in message.DESCRIPTOR.fields_by_name


def test_existing_bond_input_fields_are_unchanged():
    # LM-571 added yield_to_maturity = 3; test_lm571_bond_yield_input.py checks it and this dict.
    fields = {f.number: (f.name, f.message_type.full_name) for f in BondInput.DESCRIPTOR.fields
              if f.number not in (3, 30)}
    assert fields == {
        1: ("security", "fintekkers.models.security.SecurityProto"),
        2: ("clean_price", "fintekkers.models.util.DecimalValueProto"),
        10: ("benchmark_curve", "fintekkers.requests.valuation.SecurityBasedCurveInput"),
        20: ("cost_basis", "fintekkers.requests.valuation.CostBasisInput"),
    }


# --- The comment, ADR and release notes state the spec (metric line 4) -----------

def test_bond_input_comment_states_the_spec():
    comment = _block(PRODUCT_INPUTS, "yield_convention")
    assert "YieldConventionProto yield_convention = 30;" in comment
    assert "y = (redemption + final coupon) / dirty price − 1" in _prose(comment)
    assert _spec_gaps(comment) == []


def test_adr_states_the_spec():
    assert _spec_gaps(ADR.read_text()) == []
    assert "BondInput.yield_convention = 30" in ADR.read_text()


def test_spec_check_fails_without_the_msrb_citation_or_with_the_non_bond_list():
    comment = _block(PRODUCT_INPUTS, "yield_convention")
    without = "\n".join(line for line in comment.splitlines() if "G-33" not in line)
    assert "MSRB citation" in _spec_gaps(without)
    assert "no non-bond list" in _spec_gaps(comment + "\n// every non-bond product (non-bond products ignore the field)")


def test_release_notes_say_the_field_moved():
    notes = RELEASE_NOTES.read_text()
    assert "ValuationRequestProto.yield_convention" in notes
    assert "BondInput.yield_convention" in notes
    assert "moved" in notes


def test_street_value_says_the_existing_stub_convention_is_compounded():
    street = _prose(_block(PRODUCT_INPUTS, "STREET"))
    assert "MSRB Rule G-33(b)(ii)(B)(2)" in street
    assert '"Street/SIFMA stub convention" in measure.proto is COMPOUNDED, not this' in street
