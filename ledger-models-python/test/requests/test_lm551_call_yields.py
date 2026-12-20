"""LM-551: yield to worst and yield to next call on a callable CREDIT_BOND.

MeasureProto YIELD_TO_WORST = 33 and YIELD_TO_NEXT_CALL = 34; CallYieldProto
(redemption_date = 1, price = 2, call_type = 3, redemption_yield = 4);
ValuationResponseProto call_yields = 70 and yield_to_worst_date = 71; ErrorCode
CALLABLE_WITHOUT_SCHEDULE = 2 and NO_CALL_AFTER_SETTLEMENT = 3.

ledger-models computes no yield and selects no call date (VS-199 does). The
golden-case tests prove the contract carries each approved value within its
tolerance: expected values and tolerances come only from
ledger-models-protos/fixtures/call_yields_golden_cases.json, percent on the
fixture and the 0-1 decimal on the wire.
"""
import hashlib
import importlib.util
import json
from decimal import Decimal
from pathlib import Path

import lm551_undo
import lm556_undo
import lm569_undo
import lm585_undo
import pytest
from google.protobuf.descriptor import FieldDescriptor

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.position.position_util_pb2 import MeasureMapEntry
from fintekkers.models.security.bond.call_schedule_pb2 import CallTypeProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.requests.util.errors.error_pb2 import ErrorCode, ErrorProto, WarningProto
from fintekkers.requests.util.errors.message_pb2 import Message
from fintekkers.requests.util.errors.summary_pb2 import SummaryProto
from fintekkers.requests.valuation.valuation_response_pb2 import CallYieldProto, ValuationResponseProto
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal

REPO_ROOT = Path(__file__).resolve().parents[3]
PROTOS = REPO_ROOT / "ledger-models-protos"
MEASURE_PROTO = PROTOS / "fintekkers" / "models" / "position" / "measure.proto"
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    PROTOS / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
CATALOG_IDS = [str(p.relative_to(REPO_ROOT)) for p in CATALOGS]
GOLDEN = json.loads((PROTOS / "fixtures" / "call_yields_golden_cases.json").read_text())["cases"]
BEFORE = lm551_undo.BEFORE

# The approved case ids (R2). A case dropped from, or added to, the fixture fails.
APPROVED_IDS = {
    "cb7-ytc-2027-12-15",
    "cb7-ytc-2028-12-15",
    "cb7-ytc-2029-12-15",
    "cb7-ytm-2030-06-15",
    "cb7-yield-to-next-call",
    "cb7-yield-to-worst",
    "cb7-yield-to-worst-date",
}
CASES = {case["id"]: case for case in GOLDEN}
MATURITY = "2030-06-15"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _date(iso: str) -> LocalDateProto:
    year, month, day = (int(part) for part in iso.split("-"))
    return LocalDateProto(year=year, month=month, day=day)


def _iso(date: LocalDateProto) -> str:
    return f"{date.year:04d}-{date.month:02d}-{date.day:02d}"


def _pct_to_decimal(pct) -> Decimal:
    """Fixture percent to the wire's 0-1 decimal, exactly."""
    return Decimal(str(pct)) / 100


def _abs_tolerance(case: dict) -> Decimal:
    # A missing tolerance fails here: never a default.
    return Decimal(str(case["tolerance"]["abs"]))


def _entry_cases():
    """The four call_yields[i] cases, in index order, from the fixture."""
    cases = [c for c in GOLDEN if c["measure"].startswith("call_yields[")]
    return sorted(cases, key=lambda c: int(c["measure"][len("call_yields["):].split("]")[0]))


def _cb7_response() -> ValuationResponseProto:
    """The golden cb7 response as VS-199 would write it, built from the
    fixture only."""
    response = ValuationResponseProto()
    for case in _entry_cases():
        inputs = case["inputs"]
        response.call_yields.append(CallYieldProto(
            redemption_date=_date(inputs["redemption_date"]),
            price=encode_decimal(Decimal(str(inputs["redemption_price"]))),
            call_type=CallTypeProto.Value(inputs.get("call_type", "UNKNOWN_CALL_TYPE")),
            redemption_yield=encode_decimal(_pct_to_decimal(case["expected"])),
        ))
    response.measure_results.append(MeasureMapEntry(
        measure=MeasureProto.YIELD_TO_WORST,
        measure_decimal_value=encode_decimal(_pct_to_decimal(CASES["cb7-yield-to-worst"]["expected"]))))
    response.measure_results.append(MeasureMapEntry(
        measure=MeasureProto.YIELD_TO_NEXT_CALL,
        measure_decimal_value=encode_decimal(_pct_to_decimal(CASES["cb7-yield-to-next-call"]["expected"]))))
    response.yield_to_worst_date.CopyFrom(_date(CASES["cb7-yield-to-worst-date"]["expected"]))
    return response


def _roundtrip(message):
    return type(message).FromString(message.SerializeToString())


def _measure(response: ValuationResponseProto, measure: int) -> Decimal:
    matches = [m for m in response.measure_results if m.measure == measure]
    assert len(matches) == 1, MeasureProto.Name(measure)
    return decode_decimal(matches[0].measure_decimal_value)


# ---------- guardrail 1: 31 reserved, 32 TAX_PROFIT_LOSS, new 33 and 34 ----------

def test_measure_numbers():
    assert MeasureProto.YIELD_TO_WORST == 33
    assert MeasureProto.YIELD_TO_NEXT_CALL == 34
    assert MeasureProto.Name(32) == "TAX_PROFIT_LOSS"
    assert 31 not in MeasureProto.values()
    assert "  reserved 31;\n" in MEASURE_PROTO.read_text()
    assert lm551_undo.added_values(".fintekkers.models.position.MeasureProto") == {
        (33, "YIELD_TO_WORST"), (34, "YIELD_TO_NEXT_CALL")}


def test_error_codes():
    assert ErrorCode.Value("CALLABLE_WITHOUT_SCHEDULE") == 2
    assert ErrorCode.Value("NO_CALL_AFTER_SETTLEMENT") == 3
    assert (ErrorCode.Value("UNKNOWN_ERROR"), ErrorCode.Value("WARNING")) == (0, 1)


# ---------- R1: field numbers, names and types are fixed ----------

def test_call_yield_proto_fields_are_1_to_4_and_nothing_else():
    fields = {f.number: (f.name, f.label) for f in CallYieldProto.DESCRIPTOR.fields}
    optional = FieldDescriptor.LABEL_OPTIONAL
    assert fields == {
        1: ("redemption_date", optional),
        2: ("price", optional),
        3: ("call_type", optional),
        4: ("redemption_yield", optional),
    }
    by_name = CallYieldProto.DESCRIPTOR.fields_by_name
    assert by_name["redemption_date"].message_type.full_name == "fintekkers.models.util.LocalDateProto"
    assert by_name["price"].message_type.full_name == "fintekkers.models.util.DecimalValueProto"
    assert by_name["redemption_yield"].message_type.full_name == "fintekkers.models.util.DecimalValueProto"


def test_call_type_reuses_lm550_call_type_proto():
    # Guardrail 3: LM-550's enum, not a copy.
    field = CallYieldProto.DESCRIPTOR.fields_by_name["call_type"]
    assert field.enum_type.full_name == "fintekkers.models.security.bond.CallTypeProto"
    assert field.enum_type is CallTypeProto.DESCRIPTOR


def test_response_fields_70_repeated_and_71():
    fields = ValuationResponseProto.DESCRIPTOR.fields_by_number
    assert fields[70].name == "call_yields"
    assert fields[70].label == FieldDescriptor.LABEL_REPEATED
    assert fields[70].message_type is CallYieldProto.DESCRIPTOR
    assert fields[71].name == "yield_to_worst_date"
    assert fields[71].label == FieldDescriptor.LABEL_OPTIONAL
    assert fields[71].message_type.full_name == "fintekkers.models.util.LocalDateProto"


# ---------- metric 2: the cb7 response round-trips ----------

def test_cb7_call_yields_round_trip_in_order_with_maturity_last():
    entries = _entry_cases()
    decoded = _roundtrip(_cb7_response())
    assert len(decoded.call_yields) == len(entries) >= 2
    for i, (entry, case) in enumerate(zip(decoded.call_yields, entries)):
        inputs = case["inputs"]
        assert _iso(entry.redemption_date) == inputs["redemption_date"], i
        assert decode_decimal(entry.price) == Decimal(str(inputs["redemption_price"])), i
        assert CallTypeProto.Name(entry.call_type) == inputs.get("call_type", "UNKNOWN_CALL_TYPE"), i
        assert decode_decimal(entry.redemption_yield) == _pct_to_decimal(case["expected"]), i
        assert entry.call_type != CallTypeProto.MAKE_WHOLE, i
    assert [_iso(e.redemption_date) for e in decoded.call_yields] == sorted(
        _iso(e.redemption_date) for e in decoded.call_yields)
    assert _iso(decoded.call_yields[-1].redemption_date) == MATURITY
    assert decoded.call_yields[-1].call_type == CallTypeProto.UNKNOWN_CALL_TYPE
    assert decoded.HasField("yield_to_worst_date")
    assert _iso(decoded.yield_to_worst_date) == "2029-12-15"


def test_codes_round_trip_on_error_and_warning():
    summary = SummaryProto(
        errors=[ErrorProto(code=ErrorCode.CALLABLE_WITHOUT_SCHEDULE)],
        warnings=[WarningProto(code=ErrorCode.NO_CALL_AFTER_SETTLEMENT)],
    )
    decoded = _roundtrip(summary)
    assert decoded.errors[0].code == ErrorCode.CALLABLE_WITHOUT_SCHEDULE
    assert decoded.warnings[0].code == ErrorCode.NO_CALL_AFTER_SETTLEMENT


# ---------- R5: the CALLABLE_WITHOUT_SCHEDULE response round-trips ----------

def test_callable_without_schedule_response_round_trips():
    response = ValuationResponseProto(summary=SummaryProto(errors=[ErrorProto(
        code=ErrorCode.CALLABLE_WITHOUT_SCHEDULE,
        detail=Message(message_for_developer="callable bond has no usable call schedule"))]))
    decoded = _roundtrip(response)
    assert [e.code for e in decoded.summary.errors] == [ErrorCode.CALLABLE_WITHOUT_SCHEDULE]
    assert decoded.summary.errors[0].detail.message_for_developer == "callable bond has no usable call schedule"
    assert len(decoded.call_yields) == 0
    assert len(decoded.measure_results) == 0
    assert not decoded.HasField("yield_to_worst_date")


# ---------- metric 4 and R2: every approved golden case at its tolerance ----------

def test_golden_case_ids_are_the_approved_set():
    assert len(GOLDEN) == len(CASES)
    assert set(CASES) == APPROVED_IDS
    for case in GOLDEN:
        assert set(case["tolerance"]) == {"abs"}, case["id"]
        assert isinstance(case["tolerance"]["abs"], (int, float)), case["id"]


@pytest.mark.parametrize("case_id", ["cb7-ytc-2027-12-15", "cb7-ytc-2028-12-15", "cb7-ytc-2029-12-15"])
def test_golden_call_entry_yield(case_id):
    case = CASES[case_id]
    index = int(case["measure"][len("call_yields["):].split("]")[0])
    entry = _roundtrip(_cb7_response()).call_yields[index]
    assert _iso(entry.redemption_date) == case["inputs"]["redemption_date"]
    assert entry.call_type == CallTypeProto.Value(case["inputs"]["call_type"])
    actual_pct = decode_decimal(entry.redemption_yield) * 100
    assert abs(actual_pct - Decimal(str(case["expected"]))) <= _abs_tolerance(case)


def test_golden_maturity_entry_yield_is_last():
    case = CASES["cb7-ytm-2030-06-15"]
    decoded = _roundtrip(_cb7_response())
    assert case["measure"] == f"call_yields[{len(decoded.call_yields) - 1}].yield_pct_semiannual_bey"
    entry = decoded.call_yields[-1]
    assert _iso(entry.redemption_date) == case["inputs"]["redemption_date"] == case["inputs"]["maturity"]
    actual_pct = decode_decimal(entry.redemption_yield) * 100
    assert abs(actual_pct - Decimal(str(case["expected"]))) <= _abs_tolerance(case)


def test_golden_yield_to_next_call():
    case = CASES["cb7-yield-to-next-call"]
    decoded = _roundtrip(_cb7_response())
    actual_pct = _measure(decoded, MeasureProto.YIELD_TO_NEXT_CALL) * 100
    assert abs(actual_pct - Decimal(str(case["expected"]))) <= _abs_tolerance(case)
    # The first call_yields entry is the next call (the fixture's MAKE_WHOLE
    # entry is never a candidate): index 0, no selection logic.
    first = decoded.call_yields[0]
    assert abs(decode_decimal(first.redemption_yield) * 100 - Decimal(str(case["expected"]))) <= _abs_tolerance(case)


def test_golden_yield_to_worst():
    case = CASES["cb7-yield-to-worst"]
    decoded = _roundtrip(_cb7_response())
    actual_pct = _measure(decoded, MeasureProto.YIELD_TO_WORST) * 100
    assert abs(actual_pct - Decimal(str(case["expected"]))) <= _abs_tolerance(case)
    assert Decimal(str(case["expected"])) == min(Decimal(str(p)) for p in case["inputs"]["call_yields_pct"])


def test_golden_yield_to_worst_date():
    case = CASES["cb7-yield-to-worst-date"]
    assert _abs_tolerance(case) == 0
    decoded = _roundtrip(_cb7_response())
    assert _iso(decoded.yield_to_worst_date) == case["expected"]
    lowest = min(range(len(case["inputs"]["call_yields_pct"])), key=lambda i: case["inputs"]["call_yields_pct"][i])
    assert case["inputs"]["redemption_dates"][lowest] == case["expected"]


# ---------- guardrail 2: YIELD_TO_MATURITY and every catalog entry unchanged ----------

def test_undo_gives_main_measure_proto():
    undone = lm551_undo.undo_proto(MEASURE_PROTO.read_text())
    assert hashlib.sha256(undone.encode()).hexdigest() == BEFORE["main_measure_proto_sha256"]


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm551_undo.undo_catalog(json.loads(path.read_text()))
    canonical = json.dumps(undone, sort_keys=True, ensure_ascii=False)
    assert hashlib.sha256(canonical.encode()).hexdigest() == BEFORE["main_catalog_canonical_sha256"]


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_catalog_entries_are_appended_for_credit_bond(path):
    # LM-585's later REALIZED_PROFIT_LOSS entry and edits are undone first.
    measures = lm585_undo.undo_catalog(json.loads(path.read_text()))["measures"]
    assert [(m["name"], m["enum_value"]) for m in measures[-2:]] == [("YIELD_TO_WORST", 33), ("YIELD_TO_NEXT_CALL", 34)]
    for entry in measures[-2:]:
        assert entry["applies_to"] == ["CREDIT_BOND"]
        assert entry["category"] == "yield"
        assert entry["implemented"] is True
        assert entry["computed_by"] == "valuation-service"
        assert "YIELD_TO_MATURITY" in entry["depends_on"]
    ytw = " ".join(measures[-2]["model_assumptions"])
    assert "MAKE_WHOLE is excluded from worst" in ytw


def test_undo_leaves_text_without_lm551_unchanged():
    undone = lm551_undo.undo_proto(MEASURE_PROTO.read_text())
    assert lm551_undo.undo_proto(undone) == undone


# ---------- R3: LM-550 and LM-552's files are untouched ----------

@pytest.mark.parametrize("relative, key", [
    ("fintekkers/models/security/bond/call_schedule.proto", "call_schedule_proto_sha256"),
    ("fintekkers/models/security/security.proto", "security_proto_sha256"),
])
def test_call_schedule_and_bond_details_files_unchanged(relative, key):
    text = (PROTOS / relative).read_text()
    if relative.endswith("call_schedule.proto"):
        # LM-556 rewrote two CallTypeProto bullets; swap them back first.
        text = lm556_undo.undo_call_schedule(text)
    else:
        # LM-569 states the coupon schedule rule on BondDetailsProto; swap it back first.
        text = lm569_undo.undo_security_proto(text)
    assert hashlib.sha256(text.encode()).hexdigest() == BEFORE[key]


# ---------- metric 5: wire-diff allows exactly the additions ----------

def test_wire_diff_allows_exactly_the_additions():
    assert wire_diff.lm551 in wire_diff.ALLOWED
    for key, value in wire_diff.LM551.items():
        assert wire_diff.lm551(key, None, value, {}), key
    assert len(wire_diff.LM551) == 11


def test_wire_diff_rejects_renumbering_removal_and_other_messages():
    measure = ".fintekkers.models.position.MeasureProto"
    assert not wire_diff.lm551(f"value {measure} = 32", None, "YIELD_TO_WORST", {})
    assert not wire_diff.lm551(f"value {measure} = 31", None, "YIELD_TO_WORST", {})
    assert not wire_diff.lm551(f"value {measure} = 33", "YIELD_TO_WORST", None, {})
    assert not wire_diff.lm551(f"value {measure} = 32", "TAX_PROFIT_LOSS", "YIELD_TO_WORST", {})
    assert not wire_diff.lm551(
        "field .fintekkers.requests.valuation.ValuationResponseProto = 70", None,
        ".fintekkers.requests.valuation.CallYieldProto call_yields", {})
    assert not wire_diff.lm551(
        "field .fintekkers.security.BondDetailsProto = 13", None, ".fintekkers.models.util.LocalDateProto x", {})
    assert not wire_diff.lm551(
        "field .fintekkers.models.security.bond.CallScheduleEntryProto = 5", None,
        ".fintekkers.models.util.DecimalValueProto redemption_yield", {})
