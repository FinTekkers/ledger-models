"""The proto comments are the spec (LM-588). Each POOL_* metric's comment
states its unit and says it is a month-start reading; POOL_WAC's contrasts
its percent with MbsExtensionProto.wac's fraction. The ADR records the five
metrics and the five programs, why UMBS needs MbsProgramProto rather than
AgencyProto, and percent versus fraction. wire-diff.py's lm588 rule allows
exactly the additions, and lm588_undo removes exactly them.

Comments are found by the name they document, never by line number.
"""
import importlib.util
import re
from pathlib import Path

import pytest

import lm588_undo

REPO_ROOT = Path(__file__).resolve().parents[3]
PROTOS = REPO_ROOT / "ledger-models-protos" / "fintekkers"
METRIC_TYPE = PROTOS / "models" / "security" / "security_metric_type.proto"
SECURITY = PROTOS / "models" / "security" / "security.proto"
ADR = REPO_ROOT / "docs" / "adr" / "mbs_program_conventions.md"

POOL_METRICS = ["POOL_FACTOR", "POOL_WAC", "POOL_WAM", "POOL_WALA", "POOL_CPR_1M"]
PROGRAMS = ["UMBS", "FNMA", "FHLMC_GOLD", "GNMA_I", "GNMA_II"]

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _value(name: str) -> str:
    """The `//` comment lines directly above `name = n;`, as lower-case prose."""
    lines = METRIC_TYPE.read_text().splitlines()
    pattern = re.compile(rf"^\s*{name}\s*=")
    matches = [i for i, line in enumerate(lines) if pattern.search(line.split("//")[0])]
    assert len(matches) == 1, f"{name}: {matches}"
    end = start = matches[0]
    while start > 0 and lines[start - 1].strip().startswith("//"):
        start -= 1
    return " ".join(" ".join(lines[start:end]).replace("//", " ").split()).lower()


UNITS = {
    "POOL_FACTOR": ["units: a fraction from 0 to 1", "never a percentage"],
    "POOL_WAC": ["units: a percentage", "not a fraction"],
    "POOL_WAM": ["units: whole months"],
    "POOL_WALA": ["units: whole months"],
    "POOL_CPR_1M": ["units: a percentage", "not a fraction"],
}


@pytest.mark.parametrize("name", POOL_METRICS)
def test_pool_metric_comment_states_its_unit(name):
    comment = _value(name)
    for phrase in UNITS[name]:
        assert phrase in comment, (name, phrase)


@pytest.mark.parametrize("name", POOL_METRICS)
def test_pool_metric_comment_says_month_start(name):
    assert "month-start reading" in _value(name)


def test_pool_wac_contrasts_with_mbs_extension_wac():
    comment = _value("POOL_WAC")
    assert "mbsextensionproto.wac" in comment
    assert "which is a fraction" in comment


def test_mbs_extension_wac_is_unchanged():
    assert "fintekkers.models.util.DecimalValueProto wac = 3;                    " \
           "// Weighted-average coupon (decimal fraction; 0.045 = 4.5%)" in SECURITY.read_text()


# ---------- the ADR ----------

def test_adr_says_why_umbs_needs_a_program_not_an_agency():
    text = ADR.read_text()
    assert "**UMBS has two issuers.**" in text
    assert "`AgencyProto` names an issuer" in text
    assert "so it cannot name UMBS" in text


def test_adr_states_percent_versus_fraction():
    assert "**`POOL_WAC` is in percent, while `MbsExtensionProto.wac` is a fraction**" in ADR.read_text()


@pytest.mark.parametrize("name", POOL_METRICS + PROGRAMS)
def test_adr_names_every_metric_and_program(name):
    assert f"`{name}`" in ADR.read_text()


# ---------- wire-diff and the undo helper ----------

def test_wire_diff_allows_exactly_the_additions():
    assert wire_diff.lm588 in wire_diff.ALLOWED
    for key, value in wire_diff.LM588.items():
        assert wire_diff.lm588(key, None, value, {}), key
    # 5 metric values, the enum and its 6 values, and field 10.
    assert len(wire_diff.LM588) == 13


def test_wire_diff_rejects_renumbering_removal_and_redefinition():
    metric = ".fintekkers.models.security.SecurityMetricTypeProto"
    mbs = ".fintekkers.models.security.MbsExtensionProto"
    assert not wire_diff.lm588(f"value {metric} = 10", None, "POOL_FACTOR", {})
    assert not wire_diff.lm588(f"value {metric} = 5", "POOL_FACTOR", None, {})
    assert not wire_diff.lm588(f"value {metric} = 4", "EXPENSE_RATIO", "POOL_FACTOR", {})
    assert not wire_diff.lm588(f"field {mbs} = 3", ".fintekkers.models.util.DecimalValueProto wac",
                               ".fintekkers.models.util.DecimalValueProto pool_wac", {})
    assert not wire_diff.lm588(f"field {mbs} = 11", None, ".fintekkers.models.security.MbsProgramProto program", {})
    assert not wire_diff.lm588(".fintekkers.models.security.MbsProgramProto = 6", None, "TBA", {})


def test_undo_removes_exactly_the_additions():
    text = SECURITY.read_text()
    for added in lm588_undo.SECURITY_PROTO_ADDITIONS:
        assert text.count(added) == 1
    undone = lm588_undo.undo_security_proto(text)
    assert "MbsProgramProto" not in undone and "mbs_program.proto" not in undone
    assert len(text) - len(undone) == sum(len(a) for a in lm588_undo.SECURITY_PROTO_ADDITIONS)
    assert lm588_undo.undo_security_proto(undone) == undone
