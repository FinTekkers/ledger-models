"""LM-531: PriceProto field 10 is named `price` again, and its comment (the
spec) says what it holds for a quote, a trade and a close or end-of-day value.
"""
import re
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
PROTO = (REPO_ROOT / "ledger-models-protos" / "fintekkers" / "models" / "price" / "price.proto").read_text()


def _field_10_comment() -> str:
    lines = PROTO.splitlines()
    index = next(i for i, line in enumerate(lines) if re.search(r"\bprice = 10;", line))
    comment = []
    for line in reversed(lines[:index]):
        if not line.strip().startswith("//"):
            break
        comment.insert(0, line.strip()[2:].strip())
    return " ".join(comment)


def test_field_10_is_price_with_the_same_type():
    assert re.search(r"^\s*fintekkers\.models\.util\.DecimalValueProto price = 10;", PROTO, re.M)
    assert not re.search(r"\bmid\s*=\s*10\b", PROTO)


def test_comment_covers_quote_trade_and_close():
    comment = _field_10_comment()

    assert "For a quote: the mid (bid/ask midpoint) when published." in comment
    assert "For a trade (our own transaction" in comment
    assert "or a reported market trade): the executed price." in comment
    assert "For a close or end-of-day value: that value." in comment
