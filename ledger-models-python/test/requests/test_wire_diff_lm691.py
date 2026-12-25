"""wire-diff.py rule lm691 allows exactly OptionInput.underlier_price = 3,
rate_curve = 4 and dividends = 5, messages OptionDividendsInput,
OptionDividendInput and OptionInputsUsedProto, and
ValuationResponseProto.option_inputs_used = 100, each with exactly its type:
SecurityBasedCurveInput and DividendProto are reused, never copied. A new
ProductInput.input case, a DividendProto field, another type, a renumber or a
change to an existing key is rejected, and no service or RPC changes.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-691.json.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-691.json").read_text())
V = ".fintekkers.requests.valuation"
DIVIDEND = ".fintekkers.models.security.corporate_action.DividendProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

ADDITIONS = {
    f"message {V}.OptionDividendsInput": "message",
    f"message {V}.OptionDividendInput": "message",
    f"message {V}.OptionInputsUsedProto": "message",
    f"field {V}.OptionInput = 3": ".fintekkers.models.util.DecimalValueProto underlier_price",
    f"field {V}.OptionInput = 4": f"{V}.SecurityBasedCurveInput rate_curve",
    f"field {V}.OptionInput = 5": f"{V}.OptionDividendsInput dividends",
    f"field {V}.OptionDividendsInput = 1": f"repeated {V}.OptionDividendInput dividends",
    f"field {V}.OptionDividendInput = 1": f"{DIVIDEND} dividend",
    f"field {V}.OptionDividendInput = 2": "bool projected",
    f"field {V}.OptionInputsUsedProto = 1": f"repeated {V}.OptionDividendInput dividends",
    f"field {V}.OptionInputsUsedProto = 2": ".fintekkers.models.util.LocalDateProto price_date",
    f"field {V}.ValuationResponseProto = 100": f"{V}.OptionInputsUsedProto option_inputs_used",
}


def test_the_rule_is_exactly_the_additions():
    assert wire_diff.LM691 == ADDITIONS
    assert SPEC["item"] == "LM-691"


def test_the_additions_are_allowed():
    for key, new in ADDITIONS.items():
        assert wire_diff.lm691(key, None, new, {}), key


def test_a_parallel_type_is_rejected():
    # Guardrail 3: SecurityBasedCurveInput and DividendProto, never a copy.
    assert not wire_diff.lm691(f"field {V}.OptionInput = 4", None, f"{V}.YieldCurveInput rate_curve", {})
    assert not wire_diff.lm691(f"field {V}.OptionInput = 4", None, f"{V}.OptionRateCurveInput rate_curve", {})
    assert not wire_diff.lm691(f"field {V}.OptionDividendInput = 1", None, f"{V}.OptionDividendProto dividend", {})
    assert not wire_diff.lm691(f"message {V}.OptionDividendProto", None, "message", {})


def test_a_second_option_input_type_is_rejected():
    # Guardrail 1: no new ProductInput.input case.
    assert not wire_diff.lm691(f"field {V}.ProductInput = 17", None, f"{V}.OptionModelInput option_model", {})
    assert not wire_diff.lm691(f"message {V}.OptionModelInput", None, "message", {})


def test_a_dividend_proto_field_is_rejected():
    assert not wire_diff.lm691(f"field {DIVIDEND} = 18", None, "bool projected", {})


def test_a_renumber_or_unlisted_field_is_rejected():
    assert not wire_diff.lm691(f"field {V}.OptionInput = 6", None, ".fintekkers.models.util.DecimalValueProto underlier_price", {})
    assert not wire_diff.lm691(f"field {V}.ValuationResponseProto = 91", None,
                               f"{V}.OptionInputsUsedProto option_inputs_used", {})
    assert not wire_diff.lm691(f"field {V}.OptionInput = 6", None, ".fintekkers.models.util.DecimalValueProto volatility", {})


def test_a_change_to_an_existing_key_is_rejected():
    for key, new in ADDITIONS.items():
        assert not wire_diff.lm691(key, new, new, {}), key
        assert not wire_diff.lm691(key, new, None, {}), key
    assert not wire_diff.lm691(f"field {V}.OptionInput = 2", ".fintekkers.models.util.DecimalValueProto unit_price",
                               ".fintekkers.models.util.DecimalValueProto underlier_price", {})


def test_lm691_is_in_allowed():
    assert wire_diff.lm691 in wire_diff.ALLOWED


def _services(fds):
    """{service.method: (input, output, streaming)} for every RPC."""
    return {
        f"{f.package}.{s.name}.{m.name}": (m.input_type, m.output_type, m.client_streaming, m.server_streaming)
        for f in fds.file for s in f.service for m in s.method
    }


def test_no_service_or_rpc_changes(tmp_path):
    # Guardrail 4: callers supply the data in the request; no new lookup RPC.
    # wire-diff's shape() has no services, so compare them with main here.
    import tarfile
    from io import BytesIO

    base = wire_diff.default_base()
    with tarfile.open(fileobj=BytesIO(wire_diff.git("archive", "--format=tar", base, wire_diff.PROTOS))) as tar:
        tar.extractall(tmp_path, filter="data")
    before = _services(wire_diff.compile_set(tmp_path / wire_diff.PROTOS))
    after = _services(wire_diff.compile_set(REPO_ROOT / wire_diff.PROTOS))
    assert before and {**before, **LATER_RPCS} == after


# RPCs added by later items, exactly as they ship; each item's own tests
# check them. Every other RPC must equal main's.
LATER_RPCS = {
    # LM-704: Security.GetValuation (test_lm704_security_valuation.py).
    "fintekkers.services.security_service.Security.GetValuation": (
        ".fintekkers.requests.security.SecurityValuationRequestProto",
        ".fintekkers.requests.security.SecurityValuationResponseProto", False, False),
}
