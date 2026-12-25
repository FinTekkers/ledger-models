"""wire-diff.py rule lm686 allows exactly message OptionInput (security = 1,
unit_price = 2), ProductInput.option = 16 and PriceProto.source_reference
= 19. A renumber, a rename, a retype, an unlisted field or any change to an
existing key is rejected.

The guardrails, against the generated descriptors: the changes are additive
only (ProductInput, PriceProto, PriceSourceProto and MeasureProto keep every
number and name main had, and PriceProto 18 stays reserved), OptionInput is
the only option input type, and its comment saves numbers for later fields.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-686.json.
"""
import importlib.util
import json
import re
from pathlib import Path

from google.protobuf.descriptor import FieldDescriptor

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.price.price_source_pb2 import PriceSourceProto
from fintekkers.requests.valuation.product_inputs_pb2 import OptionInput, ProductInput

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-686.json").read_text())
PROTOS = REPO_ROOT / "ledger-models-protos" / "fintekkers"
PRODUCT_INPUTS = PROTOS / "requests" / "valuation" / "product_inputs.proto"
PRICE_PROTO = PROTOS / "models" / "price" / "price.proto"
MEASURE_PROTO = PROTOS / "models" / "position" / "measure.proto"
PRODUCT_INPUT = ".fintekkers.requests.valuation.ProductInput"
OPTION_INPUT = ".fintekkers.requests.valuation.OptionInput"
PRICE = ".fintekkers.models.price.PriceProto"
SECURITY = ".fintekkers.models.security.SecurityProto"
DECIMAL = ".fintekkers.models.util.DecimalValueProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

ADDITIONS = {
    f"message {OPTION_INPUT}": "message",
    f"field {PRODUCT_INPUT} = 16": f"{OPTION_INPUT} option",
    f"field {OPTION_INPUT} = 1": f"{SECURITY} security",
    f"field {OPTION_INPUT} = 2": f"{DECIMAL} unit_price",
    f"field {PRICE} = 19": "string source_reference",
}


# ── wire-diff rule ──────────────────────────────────────────────────────────

def test_the_rule_is_exactly_the_additions():
    assert wire_diff.LM686 == ADDITIONS
    assert SPEC["item"] == "LM-686"


def test_the_additions_are_allowed():
    for key, new in ADDITIONS.items():
        assert wire_diff.lm686(key, None, new, {}), key


def test_a_renumber_is_rejected():
    assert not wire_diff.lm686(f"field {PRICE} = 18", None, "string source_reference", {})
    assert not wire_diff.lm686(f"field {PRICE} = 20", None, "string source_reference", {})
    assert not wire_diff.lm686(f"field {PRODUCT_INPUT} = 17", None, f"{OPTION_INPUT} option", {})
    assert not wire_diff.lm686(f"field {OPTION_INPUT} = 3", None, f"{DECIMAL} unit_price", {})


def test_a_rename_or_retype_is_rejected():
    assert not wire_diff.lm686(f"field {PRICE} = 19", None, "string source_ref", {})
    assert not wire_diff.lm686(f"field {PRICE} = 19", None, ".fintekkers.models.price.PriceSourceProto source_reference", {})
    assert not wire_diff.lm686(f"field {OPTION_INPUT} = 2", None, f"{DECIMAL} clean_price", {})
    assert not wire_diff.lm686(f"field {PRODUCT_INPUT} = 16", None, ".fintekkers.requests.valuation.EquityInput option", {})
    # An existing field renamed or removed.
    assert not wire_diff.lm686(f"field {PRODUCT_INPUT} = 14", ".fintekkers.requests.valuation.EquityInput equity", None, {})
    assert not wire_diff.lm686(f"reserved {PRICE} = 18", "reserved", None, {})


def test_an_unlisted_field_or_value_is_rejected():
    assert not wire_diff.lm686(f"field {OPTION_INPUT} = 20", None, ".fintekkers.requests.valuation.CostBasisInput cost_basis", {})
    assert not wire_diff.lm686("value .fintekkers.models.price.PriceSourceProto = 8", None, "HAND_QUOTE", {})
    assert not wire_diff.lm686("value .fintekkers.models.position.MeasureProto = 43", None, "OPTION_VALUE", {})


def test_a_change_to_an_existing_key_is_rejected():
    for key, new in ADDITIONS.items():
        assert not wire_diff.lm686(key, new, new, {}), key
        assert not wire_diff.lm686(key, new, None, {}), key


def test_lm686_is_in_allowed():
    assert wire_diff.lm686 in wire_diff.ALLOWED


# ── guardrail 1: additive only ──────────────────────────────────────────────

def _numbers_and_names(items) -> list:
    return [(x["number"], x["name"]) for x in items]


def test_product_input_types_are_main_s_plus_option():
    oneof = ProductInput.DESCRIPTOR.oneofs_by_name["input"]
    actual = [(f.number, f.name) for f in oneof.fields]
    assert sorted(n for n, _ in actual) == [1, 2, 8, 13, 14, 15, 16]
    assert sorted(actual) == sorted(_numbers_and_names(SPEC["unchanged_product_input_types"]) + [(16, "option")])


def test_price_proto_keeps_its_fields_and_reserved_18():
    fields = [(f.number, f.name) for f in PriceProto.DESCRIPTOR.fields]
    assert sorted(fields) == sorted(_numbers_and_names(SPEC["unchanged_price_fields"]) + [(19, "source_reference")])
    assert 18 not in PriceProto.DESCRIPTOR.fields_by_number
    text = PRICE_PROTO.read_text()
    for number in SPEC["unchanged_price_reserved"]:
        assert f"  reserved {number};" in text


def test_source_reference_is_a_proto3_optional_string():
    field = PriceProto.DESCRIPTOR.fields_by_name["source_reference"]
    assert field.number == 19
    assert field.type == FieldDescriptor.TYPE_STRING
    assert field.containing_oneof is not None and field.containing_oneof.name == "_source_reference"
    assert PriceProto().HasField("source_reference") is False


def test_measure_values_are_main_s():
    assert _numbers_and_names(SPEC["unchanged_measures"]) == [(v.number, v.name) for v in MeasureProto.DESCRIPTOR.values]


# ── guardrail 3: no new price sources ───────────────────────────────────────

def test_price_source_values_are_main_s():
    actual = [(v.number, v.name) for v in PriceSourceProto.DESCRIPTOR.values]
    assert actual == _numbers_and_names(SPEC["unchanged_price_sources"])


def test_source_reference_comment_names_quote_and_evaluated():
    text = " ".join(line.strip().lstrip("/").strip() for line in _comment_above(PRICE_PROTO, "source_reference = 19"))
    assert "hand quotes use QUOTE" in text
    assert "N-PORT values use EVALUATED" in text
    assert "Unset reads as unset" in text


# ── guardrail 4: OptionInput is the only option input type ──────────────────

def test_option_input_is_the_only_option_input_type():
    oneof = ProductInput.DESCRIPTOR.oneofs_by_name["input"]
    assert [f.name for f in oneof.fields if f.message_type is OptionInput.DESCRIPTOR] == ["option"]
    # LM-691 adds 3-5 (the numbers saved for VS-257); 1 and 2 are LM-686's, unchanged.
    assert {f.number: f.name for f in OptionInput.DESCRIPTOR.fields} == {
        1: "security", 2: "unit_price", 3: "underlier_price", 4: "rate_curve", 5: "dividends"}


def _comment_above(path: Path, declaration: str) -> list:
    """The `//` lines directly above the one line holding `declaration`."""
    lines = path.read_text().splitlines()
    matches = [i for i, line in enumerate(lines) if declaration in line.split("//")[0]]
    assert len(matches) == 1, (declaration, matches)
    start = matches[0]
    while lines[start - 1].strip().startswith("//"):
        start -= 1
    return lines[start:matches[0]]


def test_option_input_comment_saves_field_numbers():
    header = [line for line in _comment_above(PRODUCT_INPUTS, "message OptionInput {") if "═" not in line]
    text = " ".join(line.strip().lstrip("/").strip() for line in header)
    assert "Field numbers 3-19 are saved for later optional fields (VS-257)." in text
    assert "20 is saved for cost_basis" in text
    assert "The only option input type of ProductInput." in text
    assert "MarketValue = unit_price x quantity x multiplier" in text


def test_market_value_comment_has_the_option_formula():
    lines = MEASURE_PROTO.read_text().splitlines()
    end = next(i for i, line in enumerate(lines) if re.match(r"\s*MARKET_VALUE = 2;", line))
    start = end
    while lines[start - 1].strip().startswith("//"):
        start -= 1
    block = "\n".join(lines[start:end])
    assert "// Formula (Option, LM-686): MarketValue = unit_price x quantity x multiplier" in block
    assert "contractMultiplier(security)" in block
    assert "1.42 x 10 x 100 = 1,420" in block
    assert "Option (OptionInput.unit_price per share" in block
