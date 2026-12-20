"""LM-571: an optional yield input on BondInput (price from yield).

BondInput gains yield_to_maturity = 3, an optional DecimalValueProto in the
units of the YIELD_TO_MATURITY measure. A yield with no clean_price gets the
solved clean price; both set is INVALID_ARGUMENT, which the shared validator
reports on product_input.bond.yield_to_maturity. yield_convention (30)
governs both directions. TipsInput, FrnInput and MbsInput accept no
yield_to_maturity, by design. The BondInput comment, the CLEAN_PRICE text in measure.proto and every
measures.json copy (amending LM-400) and docs/adr/bond_yield_input.md say so.

Blocks and entries are found by name, never by line number.
"""
import hashlib
import json
import re
from decimal import Decimal
from pathlib import Path
from uuid import UUID

import lm571_undo
import pytest
from google.protobuf.descriptor import FieldDescriptor

from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.security.coupon_frequency_pb2 import CouponFrequencyProto
from fintekkers.models.security.coupon_type_pb2 import CouponTypeProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import BondDetailsProto, SecurityProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.models.position.tax_lot_pb2 import TaxLotProto
from fintekkers.requests.valuation import product_inputs_pb2
from fintekkers.requests.valuation.product_inputs_pb2 import BondInput, CostBasisInput, ProductInput
from fintekkers.wrappers.models.errors import MissingMarketDataError, ModelValidationError
from fintekkers.wrappers.models.security.product_inputs import check_product_input, for_security
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal

REPO_ROOT = Path(__file__).resolve().parents[3]
PROTOS = REPO_ROOT / "ledger-models-protos"
PRODUCT_INPUTS = PROTOS / "fintekkers" / "requests" / "valuation" / "product_inputs.proto"
MEASURE_PROTO = PROTOS / "fintekkers" / "models" / "position" / "measure.proto"
ADR = REPO_ROOT / "docs" / "adr" / "bond_yield_input.md"
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    PROTOS / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
CATALOG_IDS = [str(p.relative_to(REPO_ROOT)) for p in CATALOGS]
BEFORE = lm571_undo.BEFORE

SECURITY_UUID = UUID(int=571)
FIELD = "product_input.bond.yield_to_maturity"
RISK = ("MACAULAY_DURATION", "MODIFIED_DURATION", "DV01", "CONVEXITY")
BY_DESIGN = {
    "TipsInput": "By design, accepts no yield input (LM-571): price this from clean_price only.",
    "FrnInput": "By design, accepts no yield input (LM-571): price this from clean_price only.",
    # LM-590's model_yield (15) is not a YIELD_TO_MATURITY input.
    "MbsInput": ("By design, accepts no yield_to_maturity input (LM-571): BondInput.yield_to_maturity "
                 "has no counterpart here. model_yield (15, LM-590) is a different input"),
}


def _prose(lines) -> str:
    """Comment lines on one line, so wrapping doesn't matter."""
    return " ".join(line.strip().lstrip("/").strip() for line in lines if line.strip().startswith("//"))


def _field_comment(declaration: str) -> str:
    """The `//` comment lines directly above a field declaration in product_inputs.proto."""
    lines = PRODUCT_INPUTS.read_text().splitlines()
    matches = [i for i, line in enumerate(lines) if line.strip() == declaration]
    assert len(matches) == 1, (declaration, matches)
    first = matches[0]
    while lines[first - 1].strip().startswith("//"):
        first -= 1
    return _prose(lines[first:matches[0]])


def _header(message: str) -> str:
    """The banner comment directly above `message <name> {`."""
    lines = PRODUCT_INPUTS.read_text().splitlines()
    end = lines.index(f"message {message} {{")
    first = end
    while lines[first - 1].startswith("//"):
        first -= 1
    return _prose(lines[first:end])


def _measure_block(name: str) -> str:
    lines = MEASURE_PROTO.read_text().splitlines()
    matches = [i for i, line in enumerate(lines) if re.match(rf"^\s+{name} = \d+;", line)]
    assert len(matches) == 1, (name, matches)
    first = matches[0]
    while lines[first - 1].strip().startswith("//"):
        first -= 1
    return _prose(lines[first:matches[0]])


def _entry(path: Path, name: str) -> dict:
    entries = [m for m in json.loads(path.read_text())["measures"] if m["name"] == name]
    assert len(entries) == 1, (path, name)
    return entries[0]


def _dec(value: str):
    return encode_decimal(Decimal(value))


def _security() -> SecurityProto:
    return SecurityProto(
        uuid=UUIDProto(raw_uuid=SECURITY_UUID.bytes), product_type=ProductTypeProto.TREASURY_NOTE,
        issuer_name="LM-571",
        bond_details=BondDetailsProto(coupon_rate=_dec("9.25"), coupon_type=CouponTypeProto.FIXED,
                                      coupon_frequency=CouponFrequencyProto.SEMIANNUALLY, face_value=_dec("100"),
                                      issue_date=LocalDateProto(year=2025, month=6, day=1),
                                      maturity_date=LocalDateProto(year=2030, month=6, day=1)))


def _lots() -> CostBasisInput:
    return CostBasisInput(lots=[TaxLotProto()])


# ---------- metric 1: the field exists and has presence ----------

def test_field_3_is_an_optional_decimal():
    field = BondInput.DESCRIPTOR.fields_by_name["yield_to_maturity"]
    assert field.number == 3
    assert field.type == FieldDescriptor.TYPE_MESSAGE
    assert field.message_type.full_name == "fintekkers.models.util.DecimalValueProto"
    assert field.label != FieldDescriptor.LABEL_REPEATED
    assert field.has_presence
    # `optional` gives the synthetic oneof; no real oneof holds clean_price.
    assert field.containing_oneof is not None and field.containing_oneof.name == "_yield_to_maturity"
    assert BondInput.DESCRIPTOR.fields_by_name["clean_price"].containing_oneof is None


def test_unset_is_distinct_from_zero():
    unset = BondInput()
    assert not unset.HasField("yield_to_maturity")
    zero = BondInput(yield_to_maturity=_dec("0"))
    assert zero.HasField("yield_to_maturity")
    assert decode_decimal(zero.yield_to_maturity) == 0


def test_zero_yield_survives_the_wire():
    # R1: presence and value survive a binary round trip; unset decodes as absent.
    zero = ProductInput(bond=BondInput(security=_security(), yield_to_maturity=_dec("0")))
    back = ProductInput.FromString(zero.SerializeToString())
    assert back.bond.HasField("yield_to_maturity")
    assert decode_decimal(back.bond.yield_to_maturity) == 0
    unset = ProductInput(bond=BondInput(security=_security(), clean_price=_dec("85")))
    assert not ProductInput.FromString(unset.SerializeToString()).bond.HasField("yield_to_maturity")


# ---------- guardrail 4: TIPS, FRN and MBS gain no yield field ----------

@pytest.mark.parametrize("message", ["TipsInput", "FrnInput", "MbsInput"])
def test_other_inputs_have_no_yield_field(message):
    fields = getattr(product_inputs_pb2, message).DESCRIPTOR.fields_by_name
    # MbsInput.model_yield (15) is LM-590's, not this item's.
    existing = {"MbsInput": ["model_yield"]}.get(message, [])
    assert [name for name in fields if "yield" in name] == existing


# ---------- guardrail 1: the validator, both directions ----------

@pytest.mark.parametrize("lots", [False, True], ids=["no-lots", "lots"])
def test_yield_only_request_passes(lots):
    # R2: the newly accepted path.
    bond = BondInput(security=_security(), yield_to_maturity=_dec("0.152529"))
    if lots:
        bond.cost_basis.CopyFrom(_lots())
    check_product_input(ProductInput(bond=bond))


@pytest.mark.parametrize("price, yld", [("85", "0.152529"), ("0", "0")], ids=["values", "zeros"])
def test_both_set_is_one_validation_violation(price, yld):
    # R3: a validation error, never a market-data error; presence decides, not value.
    bond = BondInput(security=_security(), clean_price=_dec(price), yield_to_maturity=_dec(yld))
    with pytest.raises(ModelValidationError) as raised:
        check_product_input(ProductInput(bond=bond))
    assert not isinstance(raised.value, MissingMarketDataError)
    assert len(raised.value.violations) == 1
    violation = raised.value.violations[0]
    assert violation.field == FIELD
    assert UUID(bytes=violation.object_id.raw_uuid) == SECURITY_UUID
    assert "clean_price and yield_to_maturity are both set" in violation.message


@pytest.mark.parametrize("lots", [False, True], ids=["price-only", "price-plus-lots"])
def test_price_requests_keep_their_meaning(lots):
    # Guardrail 3: the builder sets the price only, and the result still passes.
    built = for_security(_security(), PriceProto(price=_dec("85")))
    assert built.bond.HasField("clean_price")
    assert not built.bond.HasField("yield_to_maturity")
    if lots:
        built.bond.cost_basis.CopyFrom(_lots())
    check_product_input(built)


# ---------- guardrail 3: existing fields unchanged ----------

def test_existing_bond_input_fields_are_unchanged():
    fields = {f.number: (f.name, f.message_type.full_name if f.message_type else f.enum_type.full_name)
              for f in BondInput.DESCRIPTOR.fields}
    assert fields == {
        1: ("security", "fintekkers.models.security.SecurityProto"),
        2: ("clean_price", "fintekkers.models.util.DecimalValueProto"),
        3: ("yield_to_maturity", "fintekkers.models.util.DecimalValueProto"),
        10: ("benchmark_curve", "fintekkers.requests.valuation.SecurityBasedCurveInput"),
        20: ("cost_basis", "fintekkers.requests.valuation.CostBasisInput"),
        30: ("yield_convention", "fintekkers.requests.valuation.YieldConventionProto"),
    }


# ---------- guardrail 2: one convention field, both directions ----------

def test_yield_convention_governs_both_directions():
    conventions = [f for f in BondInput.DESCRIPTOR.fields
                   if f.enum_type is not None and f.enum_type.name == "YieldConventionProto"]
    assert [(f.name, f.number) for f in conventions] == [("yield_convention", 30)]
    prose = _field_comment("optional fintekkers.models.util.DecimalValueProto yield_to_maturity = 3;")
    assert "yield_convention (30) governs both directions; there is no second convention field." in prose
    assert "COMPOUNDED inverts the MeasureProto YIELD_TO_MATURITY equation (w = DSC/E)" in prose
    assert "STREET inverts the MSRB Rule G-33 final-period formula" in prose


# ---------- metric 3: the BondInput, CLEAN_PRICE and catalog text ----------

def test_bond_input_comment_states_the_spec():
    prose = _field_comment("optional fintekkers.models.util.DecimalValueProto yield_to_maturity = 3;")
    assert "amends LM-400" in prose
    assert "Units: decimal, 0-1 scale (e.g. 0.06 = 6.00% annual), the units of MeasureProto.YIELD_TO_MATURITY" in prose
    # The TipsInput.clean_price optional-price wording, reused.
    assert ("A price or a yield is required only for price-dependent measures: those whose catalog depends_on "
            "reaches CLEAN_PRICE, directly or through another measure") in prose
    assert "A yield with no clean_price: the server solves the clean price from the yield" in prose
    for measure in ("CLEAN_PRICE", "DIRTY_PRICE", "ACCRUED_INTEREST") + RISK:
        assert measure in prose
    assert "ACCRUED_INTEREST is computed as before; it does not depend on price." in prose
    assert "Both clean_price and yield_to_maturity set: INVALID_ARGUMENT. Neither one wins." in prose
    assert "Unset is not 0: a zero yield is a real input." in prose
    assert "valuation-service" not in prose  # the contract names the server, not a deployment
    assert "clean_price (2) or yield_to_maturity (3), never both (LM-571)." in _header("BondInput")


def test_clean_price_comment_points_at_the_yield():
    lines = PRODUCT_INPUTS.read_text().splitlines()
    bond = lines.index("message BondInput {")
    decl = next(i for i in range(bond, len(lines))
                if lines[i].strip() == "fintekkers.models.util.DecimalValueProto clean_price = 2;")
    first = decl
    while lines[first - 1].strip().startswith("//"):
        first -= 1
    prose = _prose(lines[first:decl])
    assert prose.startswith("Market clean price as a percentage of face value (e.g. 99.75 = 99.75% of par).")
    assert "Instead of a price, a client may send yield_to_maturity (3); sending both is INVALID_ARGUMENT (LM-571)." in prose


@pytest.mark.parametrize("message", ["TipsInput", "FrnInput", "MbsInput"])
def test_by_design_text_on_other_inputs(message):
    assert BY_DESIGN[message] in _header(message)


def test_clean_price_measure_proto_states_the_amendment():
    prose = _measure_block("CLEAN_PRICE")
    assert "LM-571 amends LM-400 for BondInput only" in prose
    assert "With clean_price, unchanged: an input, and UNIMPLEMENTED as above." in prose
    assert "With BondInput.yield_to_maturity and no clean_price: the solved clean price" in prose
    assert "same units as YIELD_TO_MATURITY" in prose
    assert "BondInput.yield_convention (30), which governs both directions" in prose
    assert ("CLEAN_PRICE, DIRTY_PRICE, ACCRUED_INTEREST and the risk measures (MACAULAY_DURATION, "
            "MODIFIED_DURATION, DV01, CONVEXITY) use that solved price") in prose
    assert "Both clean_price and yield_to_maturity set: INVALID_ARGUMENT. Neither one wins." in prose
    assert "TipsInput, FrnInput and MbsInput accept no yield_to_maturity (by design)." in prose
    assert MeasureProto.Value("CLEAN_PRICE") == 23


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_catalog_states_the_amendment(path):
    entry = _entry(path, "CLEAN_PRICE")
    text = entry["description"]
    assert "LM-571 amends LM-400 for BondInput only" in text
    assert "same units as YIELD_TO_MATURITY: decimal, 0-1 scale" in text
    assert ("CLEAN_PRICE, DIRTY_PRICE, ACCRUED_INTEREST and the risk measures (MACAULAY_DURATION, "
            "MODIFIED_DURATION, DV01, CONVEXITY) use that solved price") in text
    assert "BondInput.yield_convention (30), which governs both directions" in text
    assert "Both clean_price and yield_to_maturity set: INVALID_ARGUMENT, neither one wins." in text
    assert "TipsInput, FrnInput and MbsInput accept no yield_to_maturity (by design)." in text
    # Still an input until the solver ships (VS-217).
    assert (entry["computed_by"], entry["depends_on"], entry["implemented"]) == ("input", [], False)


def test_catalog_copies_are_byte_identical():
    # R5.
    assert len({path.read_bytes() for path in CATALOGS}) == 1


# ---------- metric 2: the ADR ----------

def test_adr_states_the_decision():
    text = ADR.read_text()
    assert "`optional fintekkers.models.util.DecimalValueProto yield_to_maturity = 3`" in text
    assert "decimal, 0-1 scale (`0.06` = 6.00% annual): the units of the `YIELD_TO_MATURITY` measure" in text
    assert "### `yield_convention` (30) governs both directions" in text
    assert "There is no second convention field." in text
    assert "`INVALID_ARGUMENT`. Neither one wins." in text
    assert "## Options rejected" in text
    for rejected in ("The rule enforced only in the valuation service", "A typed `BondYieldInput` message",
                     "A `oneof` of `clean_price` and the yield", "The name `yield`"):
        assert rejected in text
    assert "test-fixtures/golden/lm-571.json" in text
    assert "VS-217" in text


# ---------- frozen text: lm571_undo gives main back ----------

def test_undo_gives_main_measure_proto():
    undone = lm571_undo.undo_proto(MEASURE_PROTO.read_text())
    assert hashlib.sha256(undone.encode()).hexdigest() == BEFORE["main_measure_proto_sha256"]


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm571_undo.undo_catalog(json.loads(path.read_text()))
    canonical = json.dumps(undone, sort_keys=True, ensure_ascii=False)
    assert hashlib.sha256(canonical.encode()).hexdigest() == BEFORE["main_catalog_canonical_sha256"]


def test_undo_swaps_comment_lines_only():
    assert BEFORE["proto_swaps"]
    for swap in BEFORE["proto_swaps"]:
        for text in (swap["after"], swap["before"]):
            for line in text.splitlines():
                assert line.strip().startswith("//"), line
    assert [(s["measure"], s["key"]) for s in BEFORE["catalog_swaps"]] == [("CLEAN_PRICE", "description")]


def test_undo_leaves_text_without_lm571_unchanged():
    undone = lm571_undo.undo_proto(MEASURE_PROTO.read_text())
    assert lm571_undo.undo_proto(undone) == undone
