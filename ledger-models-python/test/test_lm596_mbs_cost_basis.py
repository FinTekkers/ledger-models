"""LM-596: the MBS lot and cost-basis semantics are comment lines only.
lm596_undo gives back main's measure.proto byte for byte (guardrail: only MBS
meaning changes), and LM-596 adds no wire field (owner ruling, 20 Dec: reuse
LM-590's MbsInput.history = 10).
"""
import hashlib
from pathlib import Path

import lm596_undo
from fintekkers.requests.valuation import product_inputs_pb2

REPO_ROOT = Path(__file__).resolve().parents[1].parent
MEASURE_PROTO = REPO_ROOT / "ledger-models-protos" / "fintekkers" / "models" / "position" / "measure.proto"
BEFORE = lm596_undo.BEFORE


def test_undo_gives_main_measure_proto():
    undone = lm596_undo.undo_proto(MEASURE_PROTO.read_text())
    assert hashlib.sha256(undone.encode()).hexdigest() == BEFORE["main_measure_proto_sha256"]
    assert lm596_undo.undo_proto(undone) == undone


def test_undo_swaps_comment_lines_only():
    assert BEFORE["proto_swaps"]
    for swap in BEFORE["proto_swaps"]:
        for text in (swap["after"], swap["before"]):
            for line in text.splitlines():
                assert line.strip().startswith("//"), line
        # Each swap only adds lines after its anchor line.
        assert swap["after"].startswith(swap["before"].splitlines(keepends=True)[0])


def test_mbs_input_history_is_lm590_field_10():
    fields = product_inputs_pb2.MbsInput.DESCRIPTOR.fields_by_number
    assert fields[10].name == "history"
    assert fields[10].message_type is product_inputs_pb2.PoolMonthProto.DESCRIPTOR
    assert not set(fields) & set(range(16, 20))
