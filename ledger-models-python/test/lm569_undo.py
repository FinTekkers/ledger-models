"""Undo LM-569 for earlier items' freeze tests.

LM-569 states the coupon schedule rule: coupon dates are maturity_date minus
k regular periods, each computed from maturity_date, on the last day of the
month when maturity_date is a month end (the offering announcement and 31 CFR
356 Appendix B I.A.1). It is in the BondDetailsProto comment of
security.proto, and the ACCRUED_INTEREST and PRESENT_VALUE_CASHFLOWS text of
measure.proto and the catalogs. Earlier items freeze that text; their tests
swap it back to the snapshot in test-fixtures/catalog/lm-569-before.json
(main at 010cf478) and then run their own check unchanged. lm561_undo applies
this first. test_lm569_coupon_schedule.py checks the swap gives back main's
measure.proto, security.proto and catalogs byte for byte.

LM-572's UNADJUSTED_COST_BASIS text is swapped back first (lm572_undo), so
undo_proto and undo_catalog still give the text as LM-569 left it. LM-588's
MbsExtensionProto.program field is removed first (lm588_undo), and LM-633's
EquityDetailsProto.first_trade_date and issue_date comment before that
(lm633_undo), so undo_security_proto still gives the text as LM-569 left it.
"""
import copy
import json
from pathlib import Path

import lm572_undo
import lm588_undo
import lm633_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-569-before.json").read_text())


def _swap(text: str, swaps: list) -> str:
    for swap in swaps:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text


def undo_proto(text: str) -> str:
    """measure.proto text with LM-569's comment lines swapped back to main's.
    Earlier tests also pass a single block: each swap is applied only when
    its text is present, and never more than once."""
    return _swap(lm572_undo.undo_proto(text), BEFORE["proto_swaps"])


def undo_security_proto(text: str) -> str:
    """security.proto text with LM-569's BondDetailsProto comment lines
    swapped back to main's."""
    return _swap(lm588_undo.undo_security_proto(lm633_undo.undo_security_proto(text)), BEFORE["security_proto_swaps"])


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with LM-569's text set back to main's.
    Each changed key must hold LM-569's text: a drifted entry fails here."""
    undone = lm572_undo.undo_catalog(catalog)
    for swap in BEFORE["catalog_swaps"]:
        matches = [m for m in undone["measures"] if m["name"] == swap["measure"]]
        assert len(matches) == 1, (swap["measure"], len(matches))
        assert matches[0][swap["key"]] == swap["after"], (swap["measure"], swap["key"])
        matches[0][swap["key"]] = copy.deepcopy(swap["before"])
    return undone
