"""LM-633: EquityDetailsProto.first_trade_date (the IPO or first trade date).
An equity (equity_details set) reads its issue date from it, never from
bond_details.issue_date, and an unset date stays None, never 1970-01-01.
Parity with Java EquityFirstTradeDateTest, JS equity-first-trade-date.test.ts
and Rust equity_first_trade_date_test.rs.

The shared cases live in
ledger-models-protos/fixtures/equity_first_trade_date_golden_cases.json."""

import json
from datetime import date
from pathlib import Path

import pytest

from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import EquityDetailsProto, SecurityProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.wrappers.models.security.security import Security

import lm633_undo


def _repo_root() -> Path:
    for parent in Path(__file__).resolve().parents:
        if (parent / "ledger-models-protos" / "fixtures").exists():
            return parent
    raise FileNotFoundError("ledger-models-protos/ not found above this test")


def _fixture() -> dict:
    path = _repo_root() / "ledger-models-protos" / "fixtures" / "equity_first_trade_date_golden_cases.json"
    with path.open(encoding="utf-8") as f:
        return json.load(f)


CASES = _fixture()["cases"]


def _local_date(iso: str) -> LocalDateProto:
    d = date.fromisoformat(iso)
    return LocalDateProto(year=d.year, month=d.month, day=d.day)


def _security(case: dict) -> Security:
    proto = SecurityProto(product_type=ProductTypeProto.COMMON_STOCK, issuer_name=case["ticker"])
    proto.equity_details.SetInParent()
    if case["first_trade_date"] is not None:
        proto.equity_details.first_trade_date.CopyFrom(_local_date(case["first_trade_date"]))
    if case["bond_issue_date"] is not None:
        proto.bond_details.issue_date.CopyFrom(_local_date(case["bond_issue_date"]))
    return Security(proto)


def test_descriptor():
    field = EquityDetailsProto.DESCRIPTOR.fields_by_name["first_trade_date"]
    assert field.number == 1
    assert field.message_type.full_name == "fintekkers.models.util.LocalDateProto"


def test_fixture_has_three_cases_including_aapl():
    assert len(CASES) == 3
    assert [c["name"] for c in CASES if c["name"] == "aapl_ipo"] == ["aapl_ipo"]
    aapl = next(c for c in CASES if c["name"] == "aapl_ipo")
    assert aapl["first_trade_date"] == "1980-12-12"
    assert aapl["expected_issue_date"] == "1980-12-12"


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_equity_issue_date(case):
    security = _security(case)
    expected = None if case["expected_issue_date"] is None else date.fromisoformat(case["expected_issue_date"])

    for actual in (security.get_issue_date(), security.get_field(FieldProto.ISSUE_DATE)):
        assert actual == expected
        assert actual != date(1970, 1, 1)
        if expected is None:
            assert actual is None


def test_undo_swaps_back_exactly_lm633_text():
    # Earlier items' security.proto freeze tests apply lm633_undo first.
    text = (_repo_root() / "ledger-models-protos" / "fintekkers" / "models" / "security" / "security.proto").read_text()
    for swap in lm633_undo.SECURITY_PROTO_SWAPS:
        assert text.count(swap["after"]) == 1
    undone = lm633_undo.undo_security_proto(text)
    assert "first_trade_date" not in undone and "LM-633" not in undone
    assert lm633_undo.undo_security_proto(undone) == undone
