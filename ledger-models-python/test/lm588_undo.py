"""Undo LM-588 for earlier items' freeze tests.

LM-588 adds MbsExtensionProto.program = 10 (with its comment) and the
mbs_program.proto import to security.proto. Earlier items freeze that file
by hash; lm569_undo.undo_security_proto applies this first, so their tests
still see security.proto as main had it before LM-588. Each removal is made
only when its text is present, and never more than once.
test_lm588_spec_comments.py checks the undo removes exactly these lines.
"""

SECURITY_PROTO_ADDITIONS = [
    'import "fintekkers/models/security/mbs_program.proto";\n',
    """
  // The agency MBS program of the pool (LM-588). It picks the payment delay,
  // record date and day count from hierarchy.json mbs_program_conventions.
  // Required: unset (UNKNOWN_MBS_PROGRAM) or a value with no table row is a
  // typed input error. agency is never a fallback: UMBS has two issuers, and
  // GNMA I and GNMA II have different delays. See
  // docs/adr/mbs_program_conventions.md.
  MbsProgramProto program = 10;
""",
]


def undo_security_proto(text: str) -> str:
    """security.proto text with LM-588's import and program field removed."""
    for added in SECURITY_PROTO_ADDITIONS:
        count = text.count(added)
        assert count <= 1, added
        if count:
            text = text.replace(added, "")
    return text
