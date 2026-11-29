"""wire-diff.py rule lm529 allows exactly ProductTypeProto.AGENCY = 11, and
undoing LM-529 (lm529_undo) gives back main's measure.proto and catalogs byte
for byte, so the earlier freeze tests that run on the undone text check
exactly what they checked before.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-529.json.
"""
import hashlib
import importlib.util
import json
from pathlib import Path

import lm529_undo

REPO_ROOT = Path(__file__).resolve().parents[3]
ADDED = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-529.json").read_text())["added_values"]
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-529-before.json").read_text())
PRODUCT_TYPE = ".fintekkers.models.security.ProductTypeProto"
MEASURE_PROTO = REPO_ROOT / "ledger-models-protos" / "fintekkers" / "models" / "position" / "measure.proto"
CATALOGS = [
    REPO_ROOT / "ledger-models-protos" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _key(number: int) -> str:
    return f"value {PRODUCT_TYPE} = {number}"


def test_the_addition_is_allowed():
    assert [(v["enum"], v["number"], v["name"]) for v in ADDED] == [(PRODUCT_TYPE, 11, "AGENCY")]
    assert wire_diff.lm529(_key(11), None, "AGENCY", {})


def test_another_number_name_or_enum_is_rejected():
    assert not wire_diff.lm529(_key(12), None, "AGENCY", {})
    assert not wire_diff.lm529(_key(11), None, "AGENCY_BOND", {})
    assert not wire_diff.lm529(".fintekkers.models.security.bond.AgencyProto = 11", None, "AGENCY", {})


def test_a_renamed_or_removed_value_is_rejected():
    assert not wire_diff.lm529(_key(8), "CORP_BOND", "AGENCY", {})
    assert not wire_diff.lm529(_key(11), "AGENCY", None, {})
    assert not wire_diff.lm529(_key(10), "MORTGAGE_BACKED", None, {})


def test_lm529_is_in_allowed():
    assert wire_diff.lm529 in wire_diff.ALLOWED


def test_undo_gives_main_measure_proto():
    undone = lm529_undo.undo_proto(MEASURE_PROTO.read_text())
    assert hashlib.sha256(undone.encode()).hexdigest() == BEFORE["main_measure_proto_sha256"]


def test_undo_gives_main_catalogs():
    for path in CATALOGS:
        undone = lm529_undo.undo_catalog(json.loads(path.read_text()))
        canonical = json.dumps(undone, sort_keys=True, ensure_ascii=False)
        assert hashlib.sha256(canonical.encode()).hexdigest() == BEFORE["main_catalog_canonical_sha256"], path
