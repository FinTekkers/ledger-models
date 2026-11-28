"""The yield convention contract (LM-522).

ValuationRequestProto carries yield_convention (90), a YieldConventionProto
with COMPOUNDED = 0 (the default) and STREET = 1. STREET round-trips, request
bytes written by v1.1.62 (before LM-522) parse as COMPOUNDED, and the comment
on yield_convention is the spec: the STREET formula, when it applies, actual
days over 360 for CORP_BOND and AGENCY only, the MSRB Rule G-33(b)(ii)(B)(2)
citation, and that Treasuries ignore the option.

Comments are found by the name they document, never by line number.
"""
import re
from pathlib import Path

from fintekkers.requests.valuation import valuation_request_pb2
from fintekkers.requests.valuation.valuation_request_pb2 import ValuationRequestProto, YieldConventionProto

REPO_ROOT = Path(__file__).resolve().parents[3]
REQUEST = REPO_ROOT / "ledger-models-protos" / "fintekkers" / "requests" / "valuation" / "valuation_request.proto"
OLD_REQUEST_HEX = REPO_ROOT / "test-fixtures" / "wire" / "lm-509-request-v1.1.62.hex"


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


def _spec_gaps(comment: str) -> list:
    """Every metric line 3 element the comment is missing; empty when it has
    them all."""
    prose = _prose(comment)
    required = {
        "formula": "y = (redemption + final coupon) / dirty price − 1" in prose,
        "one cash flow left": "only to a fixed-coupon bond with exactly one cash flow left" in prose,
        "actual days over 360, CORP_BOND and AGENCY only": "actual days over 360, for CORP_BOND and AGENCY only" in prose,
        "MSRB citation": "MSRB Rule G-33(b)(ii)(B)(2)" in prose,
        "Treasuries ignore": "Treasuries ignore the option and stay COMPOUNDED" in prose,
        "Treasury types named": all(t in prose for t in ("TBILL", "TREASURY_NOTE", "TREASURY_BOND", "TIPS")),
        "fallback": ("Everything else falls back to COMPOUNDED" in prose
                     and "more than one cash flow left" in prose
                     and "every non-bond product" in prose),
    }
    return [name for name, ok in required.items() if not ok]


# --- Wire (metric lines 1 and 2) ----------------------------------------------

def test_enum_numbers():
    assert valuation_request_pb2.COMPOUNDED == YieldConventionProto.Value("COMPOUNDED") == 0
    assert valuation_request_pb2.STREET == YieldConventionProto.Value("STREET") == 1
    field = ValuationRequestProto.DESCRIPTOR.fields_by_name["yield_convention"]
    assert field.number == 90
    assert field.enum_type.full_name == "fintekkers.requests.valuation.YieldConventionProto"


def test_street_round_trips():
    request = ValuationRequestProto(yield_convention=valuation_request_pb2.STREET)
    parsed = ValuationRequestProto.FromString(request.SerializeToString())
    assert parsed.yield_convention == valuation_request_pb2.STREET == 1
    assert YieldConventionProto.Name(parsed.yield_convention) == "STREET"


def test_v1_1_62_request_bytes_read_compounded():
    parsed = ValuationRequestProto.FromString(bytes.fromhex(OLD_REQUEST_HEX.read_text().strip()))
    assert parsed.yield_convention == valuation_request_pb2.COMPOUNDED == 0
    assert YieldConventionProto.Name(parsed.yield_convention) == "COMPOUNDED"


# --- The comment is the spec (metric line 3) -------------------------------------

def test_yield_convention_comment_states_the_spec():
    comment = _block(REQUEST, "yield_convention")
    assert "YieldConventionProto yield_convention = 90;" in comment
    assert _spec_gaps(comment) == []


def test_spec_check_fails_without_the_msrb_citation():
    comment = _block(REQUEST, "yield_convention")
    without = "\n".join(line for line in comment.splitlines() if "MSRB" not in line)
    assert "MSRB citation" in _spec_gaps(without)


def test_spec_check_fails_without_the_treasury_line():
    comment = _block(REQUEST, "yield_convention")
    without = "\n".join(line for line in comment.splitlines() if "Treasuries ignore" not in line)
    assert "Treasuries ignore" in _spec_gaps(without)


def test_street_value_says_the_existing_stub_convention_is_compounded():
    street = _prose(_block(REQUEST, "STREET"))
    assert "MSRB Rule G-33(b)(ii)(B)(2)" in street
    assert '"Street/SIFMA stub convention" in measure.proto is COMPOUNDED, not this' in street
