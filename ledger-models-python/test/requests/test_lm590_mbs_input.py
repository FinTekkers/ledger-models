"""LM-590: MbsInput pool history, prepayment assumption and WAL.

- Metric 1: exactly one MbsInput in the protos, in product_inputs.proto, with
  fields 10-15 named history, prepayment, pass_through_rate,
  payment_delay_days, program and model_yield; WEIGHTED_AVERAGE_LIFE in
  MeasureProto.
- Guardrail 1: typed fields only (no map, no string-keyed bag).
- Guardrail 3: WEIGHTED_AVERAGE_LIFE is listed for MORTGAGE_BACKED only, not
  implemented; ADJUSTED_COST_BASIS still omits MORTGAGE_BACKED.
- Guardrail 4: wire-diff's lm590 rule allows the additions only, never a
  change to MbsInput 1, 2 and 20 or to MbsExtensionProto.
- Metric 4: hierarchy.json's mbs row requires MBS_POOL_HISTORY and
  PREPAYMENT_ASSUMPTION, both MarketDataKind names.
- Metric 5 (gated here, a reviewer still reads the prose): the units in the
  ADR and the proto comments, and the CostBasisInput comment.

Expectations come from test-fixtures/field-changes/lm-590.json and the item's
literals, never the code under test.
"""
import importlib.util
import json
import re
from pathlib import Path

import lm586_undo
import pytest
from google.protobuf.descriptor import FieldDescriptor

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.requests.valuation import product_inputs_pb2
from fintekkers.wrappers.models.security.measure_support import MeasureSupport, _measure_support_in
from fintekkers.wrappers.models.security.product_inputs import MarketDataKind

REPO_ROOT = Path(__file__).resolve().parents[3]
PROTOS = REPO_ROOT / "ledger-models-protos"
PRODUCT_INPUTS = PROTOS / "fintekkers" / "requests" / "valuation" / "product_inputs.proto"
ADR = REPO_ROOT / "docs" / "adr" / "mbs_pool_history_and_prepayment.md"
ENGINE_ADR = REPO_ROOT / "docs" / "adr" / "product_input_engine_input_types.md"
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-590.json").read_text())
VALUATION = ".fintekkers.requests.valuation"
MBS_INPUT = f"{VALUATION}.MbsInput"
MBS_EXTENSION = ".fintekkers.models.security.MbsExtensionProto"
NEW_FIELDS = {10: "history", 11: "prepayment", 12: "pass_through_rate", 13: "payment_delay_days",
              14: "program", 15: "model_yield"}

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

MBS = product_inputs_pb2.MbsInput.DESCRIPTOR


# ---------- metric 1 ----------

def test_exactly_one_mbs_input_and_it_is_in_product_inputs_proto():
    declaring = [p.relative_to(PROTOS) for p in sorted(PROTOS.rglob("*.proto"))
                 if re.search(r"^\s*message\s+MbsInput\s*\{", p.read_text(), re.MULTILINE)]
    assert declaring == [PRODUCT_INPUTS.relative_to(PROTOS)]
    assert len(re.findall(r"^\s*message\s+MbsInput\s*\{", PRODUCT_INPUTS.read_text(), re.MULTILINE)) == 1
    assert MBS.file.name == "fintekkers/requests/valuation/product_inputs.proto"


def test_mbs_input_fields_10_to_15_by_name_and_number():
    assert {n: MBS.fields_by_number[n].name for n in range(10, 16)} == NEW_FIELDS
    expected = {(f["number"], f["name"]) for f in SPEC["added"] if f["message"] == MBS_INPUT}
    assert expected == set(NEW_FIELDS.items())


def test_weighted_average_life_is_a_measure():
    assert "WEIGHTED_AVERAGE_LIFE" in MeasureProto.keys()
    assert MeasureProto.Value("WEIGHTED_AVERAGE_LIFE") == 39


# ---------- guardrail 1: typed fields only, never a second MbsInput ----------

def test_history_and_prepayment_are_typed_messages():
    history, prepayment = MBS.fields_by_name["history"], MBS.fields_by_name["prepayment"]
    assert history.label == FieldDescriptor.LABEL_REPEATED
    assert history.message_type is product_inputs_pb2.PoolMonthProto.DESCRIPTOR
    assert prepayment.message_type is product_inputs_pb2.PrepaymentAssumptionProto.DESCRIPTOR


def test_no_new_field_is_a_map_or_a_bag():
    for number in range(10, 16):
        field = MBS.fields_by_number[number]
        assert field.type not in (FieldDescriptor.TYPE_STRING, FieldDescriptor.TYPE_BYTES), field.name
        if field.message_type is not None:
            assert not field.message_type.GetOptions().map_entry, field.name
    for message in (product_inputs_pb2.PoolMonthProto, product_inputs_pb2.PrepaymentAssumptionProto):
        for field in message.DESCRIPTOR.fields:
            assert field.type not in (FieldDescriptor.TYPE_STRING, FieldDescriptor.TYPE_BYTES), field.full_name
            assert field.message_type is None or not field.message_type.GetOptions().map_entry, field.full_name


def test_payment_delay_days_tracks_presence():
    """Unset is not 0 (no hidden default)."""
    assert MBS.fields_by_name["payment_delay_days"].has_presence


def test_fields_16_to_19_stay_free():
    assert not set(MBS.fields_by_number) & set(range(16, 20))


# ---------- guardrail 3: WAL is listed, not implemented; no bullet fallback ----------

def _catalog_entry(name: str) -> dict:
    catalog = json.loads((PROTOS / "catalog" / "measures.json").read_text())
    (entry,) = [m for m in catalog["measures"] if m["name"] == name]
    return entry


def _pre_lm586_measures() -> list:
    """The catalog as LM-590 left it: LM-586 switches WEIGHTED_AVERAGE_LIFE on."""
    return lm586_undo.undo_catalog(json.loads((PROTOS / "catalog" / "measures.json").read_text()))["measures"]


def test_wal_catalog_entry_is_mbs_only_and_not_implemented():
    (entry,) = [m for m in _pre_lm586_measures() if m["name"] == "WEIGHTED_AVERAGE_LIFE"]
    assert entry["enum_value"] == 39
    assert entry["applies_to"] == ["MORTGAGE_BACKED"]
    assert entry["implemented"] is False
    assert entry["computed_by"] == "valuation-service"
    assert entry["units"] == "Years"
    assert {"MBS_POOL_HISTORY", "PREPAYMENT_ASSUMPTION"} <= set(entry["depends_on"])


def test_adjusted_cost_basis_still_omits_mortgage_backed():
    # As LM-590 left it: VS-232 later adds MORTGAGE_BACKED (undone by the chain).
    (entry,) = [m for m in _pre_lm586_measures() if m["name"] == "ADJUSTED_COST_BASIS"]
    assert "MORTGAGE_BACKED" not in entry["applies_to"]
    assert "MORTGAGE_BACKED" in _catalog_entry("ADJUSTED_COST_BASIS")["applies_to"]


def test_wal_support_is_not_implemented_for_mbs_and_not_applicable_elsewhere():
    wal = MeasureProto.WEIGHTED_AVERAGE_LIFE
    measures = _pre_lm586_measures()
    assert _measure_support_in(measures, wal, ProductTypeProto.MORTGAGE_BACKED) is MeasureSupport.NOT_IMPLEMENTED
    for other in (ProductTypeProto.TREASURY_NOTE, ProductTypeProto.CORP_BOND, ProductTypeProto.COMMON_STOCK):
        assert _measure_support_in(measures, wal, other) is MeasureSupport.NOT_APPLICABLE


def test_catalog_doc_names_the_two_new_inputs():
    doc = json.loads((PROTOS / "catalog" / "measures.json").read_text())["_doc"]
    assert "MBS_POOL_HISTORY" in doc and "PREPAYMENT_ASSUMPTION" in doc


# ---------- metric 4: hierarchy.json requires ----------

def test_hierarchy_mbs_requires_both_market_data_kinds():
    root = json.loads((PROTOS / "hierarchy.json").read_text())
    (row,) = [e for e in root["valuation_input_types"]["entries"] if e["input_type"] == "mbs"]
    assert row["node"] == "MORTGAGE_BACKED"
    assert row["requires"] == ["MBS_POOL_HISTORY", "PREPAYMENT_ASSUMPTION"]
    assert {k.value for k in MarketDataKind} >= set(row["requires"])


# ---------- guardrail 4: wire-diff lm590 ----------

def _field(message: str, number: int) -> str:
    return f"field {message} = {number}"


@pytest.mark.parametrize("key", sorted(wire_diff.LM590))
def test_wire_diff_allows_each_addition(key):
    assert wire_diff.lm590(key, None, wire_diff.LM590[key], {})


def test_wire_diff_lm590_covers_the_spec():
    assert wire_diff.lm590 in wire_diff.ALLOWED
    assert wire_diff.LM590[_field(MBS_INPUT, 10)] == f"repeated {VALUATION}.PoolMonthProto history"
    assert wire_diff.LM590[_field(MBS_INPUT, 13)] == "int32 payment_delay_days"
    assert wire_diff.LM590["value .fintekkers.models.position.MeasureProto = 39"] == "WEIGHTED_AVERAGE_LIFE"


@pytest.mark.parametrize("number, old", [
    (1, ".fintekkers.models.security.SecurityProto security"),
    (2, ".fintekkers.models.util.DecimalValueProto clean_price"),
    (20, f"{VALUATION}.CostBasisInput cost_basis"),
])
def test_wire_diff_rejects_a_change_to_mbs_input_1_2_20(number, old):
    key = _field(MBS_INPUT, number)
    assert not wire_diff.lm590(key, old, None, {})
    assert not wire_diff.lm590(key, old, ".fintekkers.models.util.DecimalValueProto renamed", {})


@pytest.mark.parametrize("number, old", [
    (3, ".fintekkers.models.util.DecimalValueProto wac"),
    (5, ".fintekkers.models.util.DecimalValueProto pass_through_rate"),
    (9, ".fintekkers.models.util.DecimalValueProto psa_speed"),
])
def test_wire_diff_rejects_a_change_to_mbs_extension(number, old):
    key = _field(MBS_EXTENSION, number)
    assert not wire_diff.lm590(key, old, None, {})
    assert not wire_diff.lm590(key, old, "int32 wac_bps", {})
    assert not wire_diff.lm590(_field(MBS_EXTENSION, 11), None, "int32 wac_bps", {})


def test_wire_diff_rejects_other_numbers_types_and_removals():
    assert not wire_diff.lm590(_field(MBS_INPUT, 16), None, "int32 payment_delay_days", {})
    assert not wire_diff.lm590(_field(MBS_INPUT, 13), None, "int64 payment_delay_days", {})
    assert not wire_diff.lm590(_field(MBS_INPUT, 12), None, "string pass_through_rate", {})
    assert not wire_diff.lm590(_field(MBS_INPUT, 10), f"repeated {VALUATION}.PoolMonthProto history", None, {})
    assert not wire_diff.lm590("value .fintekkers.models.position.MeasureProto = 40", None, "WEIGHTED_AVERAGE_LIFE", {})


# ---------- metric 5: units and the CostBasisInput comment ----------

def _prose(text: str) -> str:
    return " ".join(text.replace("//", " ").replace("`", "").split()).lower()


def _field_comment(message: str, declaration: str) -> str:
    lines = PRODUCT_INPUTS.read_text().splitlines()
    begin = next(i for i, line in enumerate(lines) if re.match(rf"message {message}\s*\{{", line))
    end = next(i for i in range(begin, len(lines)) if lines[i].startswith("}"))
    (i,) = [j for j in range(begin, end) if re.search(rf"\s{declaration}\s*=\s*\d+;", lines[j])]
    start = i
    while lines[start - 1].strip().startswith("//"):
        start -= 1
    return _prose("\n".join(lines[start:i]))


def test_proto_no_longer_says_mbs_has_no_adjusted_cost_basis():
    assert "MBS has no ADJUSTED_COST_BASIS" not in PRODUCT_INPUTS.read_text()
    assert "mbsinput.cost_basis lots are accepted" in _field_comment("CostBasisInput", "include_lot_breakdown")


@pytest.mark.parametrize("field", ["pass_through_rate", "model_yield"])
def test_new_rate_fields_are_percentages_in_the_proto(field):
    text = _field_comment("MbsInput", field)
    assert "percentage like coupon_rate" in text, text


def test_adr_exists_and_is_linked():
    assert ADR.is_file()
    assert "(mbs_pool_history_and_prepayment.md)" in ENGINE_ADR.read_text()
    assert "(mbs_pool_history_and_prepayment.md)" in (REPO_ROOT / "docs" / "adr" / "valuation_input_types.md").read_text()


def test_adr_states_the_units():
    text = _prose(ADR.read_text())
    assert "the new rate fields are percentages, like coupon_rate" in text
    assert "mbsextensionproto.wac stays a decimal fraction" in text
    assert "mbsinput.pass_through_rate (12) | **percentage**" in text
    assert "documented, not converted" in text
