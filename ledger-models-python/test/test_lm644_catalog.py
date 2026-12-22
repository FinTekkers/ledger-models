"""LM-644: catalog/fields.json matches the protos. POSITION_STATUS lists no
SETTLED, the SETTLEMENT_STATUS entry is FieldProto.SETTLEMENT_STATUS (33) on
transactions, TRANSACTION_TYPE lists FEE (TransactionTypeProto.FEE == 9), and
the four mirrors are byte-identical to the source.
"""
import json
from pathlib import Path

from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.transaction.transaction_type_pb2 import TransactionTypeProto

_PYTHON = Path(__file__).resolve().parents[1]
_REPO = _PYTHON.parent
SOURCE = _REPO / "ledger-models-protos" / "catalog" / "fields.json"
MIRRORS = {
    "python": _PYTHON / "fintekkers" / "catalog" / "fields.json",
    "java": _REPO / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "fields.json",
    "javascript": _REPO / "ledger-models-javascript" / "catalog" / "fields.json",
    "rust": _REPO / "ledger-models-rust" / "catalog" / "fields.json",
}
FIELDS = json.loads(SOURCE.read_text())["fields"]


def _entry(name: str) -> dict:
    matches = [f for f in FIELDS if f["name"] == name]
    assert len(matches) == 1, name
    return matches[0]


def test_position_status_lists_no_settled():
    assert "SETTLED" not in _entry("POSITION_STATUS")["description"]


def test_settlement_status_entry_matches_the_proto():
    entry = _entry("SETTLEMENT_STATUS")
    assert entry["enum_value"] == FieldProto.SETTLEMENT_STATUS == 33
    assert entry["category"] == "transaction"
    assert entry["applies_to"] == ["transaction"]


def test_enum_value_33_appears_once():
    assert [f["name"] for f in FIELDS if f["enum_value"] == 33] == ["SETTLEMENT_STATUS"]


def test_transaction_type_lists_fee():
    assert "FEE" in _entry("TRANSACTION_TYPE")["description"]
    assert TransactionTypeProto.FEE == 9


def test_mirrors_are_byte_identical():
    source = SOURCE.read_bytes()
    for language, mirror in MIRRORS.items():
        assert mirror.read_bytes() == source, language
