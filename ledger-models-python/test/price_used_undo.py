"""Undo the 21 Dec price_used removal for earlier items' freeze tests.

LM-585's PositionProto.price_used = 23 and PriceUsedProto were removed before
anything wrote them (owner ruling, LS-131): the price behind a position's
measures is the PRICE entry in PositionProto.fields. Two measure.proto comment
lines and the matching catalog description lines changed wording. This puts
LM-585's wording back. lm595_undo applies undo_proto and undo_catalog
first, so every earlier undo reaches them; each swap runs only when its new text is present, so either can run
twice on one text. The later position-warnings move is undone first
(position_warnings_undo), so callers pass the shipped text.
"""
import position_warnings_undo

PROTO_SWAPS = [
    ("  //   the measure absent; STALE_PRICE keeps the value, computed at the price\n"
     "  //   in the position's PRICE field. Each WarningProto names the position and\n",
     "  //   the measure absent; STALE_PRICE keeps the value, computed at the price\n"
     "  //   in PositionProto.price_used. Each WarningProto names the position and\n"),
    ("  //   cost is zero) make the measure absent; STALE_PRICE keeps the value,\n"
     "  //   computed at the price in the position's PRICE field. Each WarningProto\n",
     "  //   cost is zero) make the measure absent; STALE_PRICE keeps the value,\n"
     "  //   computed at the price in PositionProto.price_used. Each WarningProto\n"),
]
CATALOG_NEW = "computed at the price in the position's PRICE field."
CATALOG_OLD = "computed at the price in PositionProto.price_used."


def undo_proto(text: str) -> str:
    """measure.proto text with LM-585's price_used wording back."""
    text = position_warnings_undo.undo_proto(text)
    for after, before in PROTO_SWAPS:
        count = text.count(after)
        assert count <= 1, after
        if count:
            text = text.replace(after, before)
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with LM-585's price_used wording back
    in the PROFIT_LOSS and PROFIT_LOSS_PERCENT descriptions."""
    undone = position_warnings_undo.undo_catalog(catalog)
    for m in undone["measures"]:
        if m["name"] not in ("PROFIT_LOSS", "PROFIT_LOSS_PERCENT"):
            continue
        for key, value in m.items():
            if isinstance(value, list):
                m[key] = [v.replace(CATALOG_NEW, CATALOG_OLD) if isinstance(v, str) else v for v in value]
            elif isinstance(value, str):
                m[key] = value.replace(CATALOG_NEW, CATALOG_OLD)
    return undone
