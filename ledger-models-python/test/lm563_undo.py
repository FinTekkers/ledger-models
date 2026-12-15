"""Undo LM-563 for earlier items' freeze tests.

LM-563 rewrites the TIPS wording of the CURRENT_YIELD comment in
measure.proto and of the CURRENT_YIELD formula and model assumption in every
measures.json: coupon and price on one real basis. Earlier items freeze
measure.proto and the catalogs; lm551_undo applies this first, so their
tests run their own check unchanged. Each swap is made only when the LM-563
text is present: a repeat call, or a single other block, is a no-op.
test_lm563_tips_current_yield.py checks that the undo gives back main's
measure.proto and catalogs byte for byte.

LM-560's later BOND_EQUIVALENT_YIELD text is swapped back first
(lm560_undo), so these helpers still give the text as LM-563 left it.
"""
import lm560_undo

# (as LM-563 left it, as main had it at e6a4e1ec), in file order.
PROTO_SWAPS = (
    (
        "  //   CurrentYield = (coupon_rate * face_value) / (price * face_value / 100)\n"
        "  //   For TIPS, coupon and price are both on the real (unadjusted) basis: face_value,\n"
        "  //   not the inflation-adjusted principal, and the quoted real price. This equals the\n"
        "  //   adjusted coupon over the adjusted price (the index ratio cancels), so the same\n"
        "  //   price gives the same current yield at any index ratio.\n",
        "  //   CurrentYield = (coupon_rate * principal) / (price * face_value / 100)\n"
        "  //   Where principal = face_value for nominal bonds, or inflation-adjusted principal for TIPS.\n",
    ),
    (
        "  //   For TIPS, coupon and price are on one real (unadjusted) basis, so CPI does not move it.\n",
        "  //   For TIPS, uses the inflation-adjusted principal for the annual coupon calculation.\n",
    ),
)

ZERO_COUPON = "For zero-coupon: (face_value / dollar_price)^(1 / years_to_maturity) - 1"
FORMULA = (
    "CurrentYield = (coupon_rate * face_value) / (price * face_value / 100). For TIPS, coupon and price "
    "are both on the real (unadjusted) basis; this equals the adjusted coupon over the adjusted price "
    "(the index ratio cancels), so the same price gives the same current yield at any index ratio. "
    + ZERO_COUPON,
    "CurrentYield = (coupon_rate * principal) / (price * face_value / 100). " + ZERO_COUPON,
)
ASSUMPTION = (
    "For TIPS, coupon and price are on one real (unadjusted) basis, so CPI does not move it",
    "For TIPS, uses the inflation-adjusted principal for the annual coupon calculation",
)


def undo_proto(text: str) -> str:
    """measure.proto text with LM-563's CURRENT_YIELD lines swapped back."""
    text = lm560_undo.undo_proto(text)
    for after, before in PROTO_SWAPS:
        if after in text:
            assert text.count(after) == 1, after
            text = text.replace(after, before)
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with LM-563's CURRENT_YIELD strings
    swapped back."""
    undone = lm560_undo.undo_catalog(catalog)
    for measure in undone["measures"]:
        if measure["name"] != "CURRENT_YIELD":
            continue
        if measure["formula"] == FORMULA[0]:
            measure["formula"] = FORMULA[1]
        measure["model_assumptions"] = [
            ASSUMPTION[1] if line == ASSUMPTION[0] else line for line in measure["model_assumptions"]
        ]
    return undone
