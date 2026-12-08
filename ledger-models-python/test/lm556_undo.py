"""Undo LM-556 for earlier items' freeze tests.

LM-556 rewrites two bullets of the CallTypeProto comment in
call_schedule.proto: the ONE_TIME rule ("before" becomes "on or before") and
LM-550's open-window rule (the settlement date becomes the notice date).
test_lm551_call_yields.py freezes call_schedule.proto byte for byte; it swaps
the two bullets back with undo_call_schedule and then runs its own check
unchanged. LM-556's measure.proto and catalog edits are inside the LM-551
blocks and entries, which lm551_undo already drops.
"""

# (as LM-556 left it, as main had it at 3834df17), in file order.
SWAPS = (
    (
        "// - ONE_TIME is callable on start_date only. A ONE_TIME entry whose\n"
        "//   start_date is on or before settlement is ignored.\n",
        "// - ONE_TIME is callable on start_date only. A ONE_TIME entry whose\n"
        "//   start_date is before settlement is ignored.\n",
    ),
    (
        "// - Call exercisable at settlement (LM-556): a FROM_DATE or PAR_CALL window\n"
        "//   whose start_date is on or before settlement uses the notice date, at that\n"
        "//   entry's price. The notice date is settlement + 30 calendar days,\n"
        "//   unadjusted (never rolled to a business day). The window is ignored if the\n"
        "//   notice date is not before the window's end. A window opening after\n"
        "//   settlement uses its start_date, as before. The 30 days is a fixed\n"
        "//   convention: bond-specific notice periods are not modelled.\n",
        "// - Open window at settlement: when settlement falls inside an open FROM_DATE\n"
        "//   or PAR_CALL window, the candidate call date is the settlement date, at\n"
        "//   that entry's price. Notice periods are not modelled.\n",
    ),
)


def undo_call_schedule(text: str) -> str:
    """call_schedule.proto text with LM-556's two bullets swapped back. Each
    must appear exactly once: a changed bullet fails here, never silently."""
    for after, before in SWAPS:
        assert text.count(after) == 1, after
        text = text.replace(after, before)
    return text
