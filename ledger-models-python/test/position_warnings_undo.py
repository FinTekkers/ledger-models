"""Undo the 21 Dec position-warnings move for earlier items' freeze tests.

LM-585's WarningProto.position_warning = 3 and PositionWarningProto were
removed before anything wrote them (owner ruling, LS-131): a P&L warning is a
WarningProto in PositionProto.warnings of the position it is about, with
WarningProto.measure = 4 set to the measure. Three measure.proto comment
blocks (PROFIT_LOSS, PROFIT_LOSS_PERCENT, REALIZED_PROFIT_LOSS) and the
matching catalog description lines changed wording. This puts the earlier
wording back. price_used_undo applies undo_proto and undo_catalog first, so
every earlier undo reaches them; each swap runs only when its new text is
present, at most once, so either can run twice on one text. The later LM-623
closed-position wording is undone first (lm623_undo), so callers pass the
shipped text.
"""
import copy

import lm623_undo

PROTO_SWAPS = [
    ("  //   in the position's PRICE field. Each warning is a WarningProto in the\n"
     "  //   position's warnings, with measure set to this measure. See\n"
     "  //   docs/adr/pnl_contract.md.\n",
     "  //   in the position's PRICE field. Each WarningProto names the position and\n"
     "  //   this measure (position_warning). See docs/adr/pnl_contract.md.\n"),
    ("  //   computed at the price in the position's PRICE field. Each warning is a\n"
     "  //   WarningProto in the position's warnings, with measure set to this\n"
     "  //   measure. See docs/adr/pnl_contract.md.\n",
     "  //   computed at the price in the position's PRICE field. Each WarningProto\n"
     "  //   names the position and this measure (position_warning). See\n"
     "  //   docs/adr/pnl_contract.md.\n"),
    ("  // TAX_LOT view: absent, with a WarningProto in the position's warnings\n"
     "  //   whose code is UNSUPPORTED_IN_VIEW and whose measure is this measure.\n"
     "  //   Defined in the TRANSACTION view only.\n",
     "  // TAX_LOT view: absent, with a WarningProto whose code is\n"
     "  //   UNSUPPORTED_IN_VIEW and whose position_warning names the position and\n"
     "  //   this measure. Defined in the TRANSACTION view only.\n"),
]
# (measure name, new text, old text) in the catalog descriptions.
CATALOG_SWAPS = [
    ("PROFIT_LOSS",
     "Each warning is a WarningProto in the position's warnings, with measure set to this measure",
     "Each WarningProto names the position and this measure (position_warning)"),
    ("PROFIT_LOSS_PERCENT",
     "Each warning is a WarningProto in the position's warnings, with measure set to this measure",
     "Each WarningProto names the position and this measure (position_warning)"),
    ("REALIZED_PROFIT_LOSS",
     "with the warning UNSUPPORTED_IN_VIEW in the position's warnings, with measure set to this measure.",
     "with the warning UNSUPPORTED_IN_VIEW naming the position and this measure."),
]


def undo_proto(text: str) -> str:
    """measure.proto text with the position_warning wording back."""
    text = lm623_undo.undo_proto(text)
    for after, before in PROTO_SWAPS:
        count = text.count(after)
        assert count <= 1, after
        if count:
            text = text.replace(after, before)
    return text


def _swap(value, new: str, old: str):
    if isinstance(value, str):
        assert value.count(new) <= 1, new
        return value.replace(new, old)
    if isinstance(value, list):
        return [_swap(v, new, old) for v in value]
    return value


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with the position_warning wording back
    in the PROFIT_LOSS, PROFIT_LOSS_PERCENT and REALIZED_PROFIT_LOSS
    descriptions."""
    undone = lm623_undo.undo_catalog(catalog)
    for m in undone["measures"]:
        for name, new, old in CATALOG_SWAPS:
            if m["name"] != name:
                continue
            for key, value in m.items():
                m[key] = _swap(value, new, old)
    return undone
