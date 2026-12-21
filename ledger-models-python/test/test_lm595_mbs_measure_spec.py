"""LM-595 metrics 1-3: the measure.proto comments carry the WEIGHTED_AVERAGE_LIFE
month-grid formula and an MBS (effective) section on MODIFIED_DURATION,
CONVEXITY and DV01, and the catalog matches the proto. Guardrails: the same
sign convention as Bond, and no service named in the MBS sections.
"""
import json
import re
from pathlib import Path

import lm586_undo
import pytest

from fintekkers.models.position.measure_pb2 import MeasureProto

REPO_ROOT = Path(__file__).resolve().parents[2]
PROTOS = REPO_ROOT / "ledger-models-protos"
MEASURE_PROTO = PROTOS / "fintekkers" / "models" / "position" / "measure.proto"
CATALOG = PROTOS / "catalog" / "measures.json"
RISK = {
    "MODIFIED_DURATION": "ModifiedDuration = (P_down − P_up) / (2 × 0.0001 × P_base)",
    "CONVEXITY": "Convexity = (P_down + P_up − 2 × P_base) / (0.0001² × P_base)",
    "DV01": "DV01 = (P_down − P_up) / 2 × face / 100",
}
SECTION = "MBS (effective, LM-595):"


def _comment(name: str) -> str:
    """The `//` lines directly above `name = N;`, markers kept."""
    lines = MEASURE_PROTO.read_text().splitlines()
    (end,) = [i for i, line in enumerate(lines) if re.match(rf"^\s+{name} = \d+;", line)]
    start = end
    while lines[start - 1].lstrip().startswith("//"):
        start -= 1
    return "\n".join(lines[start:end])


def _prose(text: str) -> str:
    return " ".join(text.replace("//", " ").split())


def _mbs_section(name: str) -> str:
    comment = _comment(name)
    assert comment.count(SECTION) == 1, name
    section = comment[comment.index(SECTION):]
    return _prose(section[:section.index("// Applicability:")])


def _entry(name: str) -> dict:
    (entry,) = [m for m in json.loads(CATALOG.read_text())["measures"] if m["name"] == name]
    return entry


# ---------- metric 1 ----------

def test_wal_comment_states_the_month_grid_formula():
    text = _prose(_comment("WEIGHTED_AVERAGE_LIFE"))
    assert "Units: years." in text
    assert "t_k = (w + k − 1) / 12 years" in text
    assert "WAL = Σ_{k=1}^{N} t_k × P_k / Σ_{k=1}^{N} P_k" in text
    assert "Price-independent: no yield or price enters." in text
    assert "w is measured to the delayed first payment date" in text
    assert "MbsInput.payment_delay_days" in text
    assert "Applicability: MBS (MORTGAGE_BACKED)." in text
    assert "ACT/365" not in text


def test_wal_example_recomputes():
    text = _prose(_comment("WEIGHTED_AVERAGE_LIFE"))
    assert "principal 10, 20, 30, 15, 15, 10" in text and "w = 1" in text
    principal = [10, 20, 30, 15, 15, 10]
    wal = sum((1 + k - 1) / 12 * p for k, p in enumerate(principal, start=1)) / sum(principal)
    assert round(wal, 6) == 0.279167
    assert "= 335 / 1200 = 0.279167 years." in text


# ---------- metric 2 ----------

@pytest.mark.parametrize("name", sorted(RISK))
def test_mbs_section_states_the_central_difference(name):
    section = _mbs_section(name)
    assert RISK[name] in section
    assert "P_up = P(y + 0.0001), P_down = P(y − 0.0001)" in section
    assert "symmetric 1bp bump" in section
    assert "(1 + y/12)^(k − 1 + w)" in section
    assert "monthly (12 per year)" in section
    assert "the monthly-compounded yield that solves P(y) = the pool's full price" in section
    assert "full (dirty) prices per 100 face" in section
    assert "prepayment speed is held fixed (v1)" in section


@pytest.mark.parametrize("name", sorted(RISK))
def test_mbs_section_has_the_bond_sign_convention(name):
    assert "positive when price falls as yield rises, the same convention as Bond" in _mbs_section(name)


@pytest.mark.parametrize("name", sorted(RISK))
def test_mbs_section_names_no_service(name):
    section = _mbs_section(name).lower()
    for word in ("valuation", "ledger-service", "vs-"):
        assert word not in section, (name, word)


def test_units_in_each_section():
    assert "Units: years." in _mbs_section("MODIFIED_DURATION")
    assert "Units: years²." in _mbs_section("CONVEXITY")
    assert "Units: dollars per basis point." in _mbs_section("DV01")


def test_dv01_states_its_face_basis():
    section = _mbs_section("DV01")
    assert "face is the position's face" in section
    assert "At face 100 it is the per-100-face value" in section


@pytest.mark.parametrize("name", sorted(RISK))
def test_applicability_adds_mbs(name):
    assert "// Applicability: Bond, TIPS, FRN, MBS. UNIMPLEMENTED for Equity and Cash." in _comment(name)


# ---------- metric 3 ----------

def test_catalog_wal_matches_proto():
    entry = _entry("WEIGHTED_AVERAGE_LIFE")
    assert entry["enum_value"] == MeasureProto.Value("WEIGHTED_AVERAGE_LIFE") == 39
    assert entry["applies_to"] == ["MORTGAGE_BACKED"]
    assert entry["units"] == "Years"
    assert "t_k = (w + k − 1) / 12 years" in entry["formula"]
    assert any(line.startswith("Price-independent") for line in entry["model_assumptions"])


@pytest.mark.parametrize("name", sorted(RISK))
def test_catalog_lists_mbs_not_implemented(name):
    # LM-586 switches MBS on; this is the catalog as LM-595 left it.
    (entry,) = [m for m in lm586_undo.undo_catalog(json.loads(CATALOG.read_text()))["measures"]
                if m["name"] == name]
    assert entry["enum_value"] == MeasureProto.Value(name)
    assert "MORTGAGE_BACKED" in entry["applies_to"]
    assert entry["not_implemented_for"] == ["MORTGAGE_BACKED"]
    assert entry["implemented"] is True
    assert RISK[name] in entry["formula"]
