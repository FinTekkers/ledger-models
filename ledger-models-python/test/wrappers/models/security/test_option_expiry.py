"""LM-687: the option expiry rule and the trade-after-expiry transaction rule,
driven by the shared cases in test-fixtures/golden/lm-687.json (also read by
Java OptionExpiryTest, JS option_expiry.test.ts and Rust
tests/option_expiry_test.rs, so every language returns the same states).
A missing fixture fails collection; it is never skipped. No store or client
is built: the rule is pure.
"""
import json
from datetime import date
from decimal import Decimal
from pathlib import Path
from uuid import UUID

import pytest

from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import EquityDetailsProto, OptionDetailsProto, SecurityProto
from fintekkers.models.transaction.transaction_pb2 import TransactionProto
from fintekkers.models.transaction.transaction_type_pb2 import TransactionTypeProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.wrappers.models import transaction_rules
from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.security.option_expiry import (
    LotDirection,
    OptionExpiryState,
    classify,
)
from fintekkers.wrappers.models.util.decimal import encode_decimal

FIXTURE_PATH = Path(__file__).resolve().parents[5] / "test-fixtures" / "golden" / "lm-687.json"
FIXTURE = json.loads(FIXTURE_PATH.read_text())
CLASSIFY = FIXTURE["classify"]
CLASSIFY_ERRORS = FIXTURE["classify_errors"]
TRADE_AFTER_EXPIRY = FIXTURE["trade_after_expiry"]


def _date(text: str) -> LocalDateProto:
    year, month, day = (int(part) for part in text.split("-"))
    return LocalDateProto(year=year, month=month, day=day)


def _decimal(case_id: str, value) -> Decimal:
    """A fixture decimal: a JSON string, never a JSON number (json.loads makes a float of it)."""
    assert isinstance(value, str), f"{case_id}: decimal must be a JSON string, got {value!r}"
    return Decimal(value)


def _option(case: dict) -> OptionDetailsProto:
    spec = {**FIXTURE["base_option"], **case.get("option", {})}
    option = OptionDetailsProto(
        option_type=OptionDetailsProto.OptionType.Value(spec["option_type"]),
        exercise_style=OptionDetailsProto.ExerciseStyle.Value(spec["exercise_style"]),
        settlement_type=OptionDetailsProto.SettlementType.Value(spec["settlement_type"]),
        underlier_product_type=ProductTypeProto.Value(spec["underlier_product_type"]),
        root_symbol=spec["root_symbol"],
    )
    option.underlier.is_link = True
    option.underlier.uuid.CopyFrom(UUIDProto(raw_uuid=UUID(spec["underlier"]).bytes))
    if spec["strike"] is not None:
        option.strike.CopyFrom(encode_decimal(_decimal(case["id"], spec["strike"])))
    if spec["multiplier"] is not None:
        option.multiplier.CopyFrom(encode_decimal(_decimal(case["id"], spec["multiplier"])))
    if spec["expiry_date"] is not None:
        option.expiry_date.CopyFrom(_date(spec["expiry_date"]))
    return option


def _classify(case: dict):
    close = None if case["close"] is None else _decimal(case["id"], case["close"])
    return classify(_option(case), LotDirection[case["direction"]], close, case["event_recorded"])


def test_case_counts():
    assert len(CLASSIFY) == FIXTURE["classify_case_count"] > 0
    assert len(CLASSIFY_ERRORS) == FIXTURE["classify_error_case_count"] > 0
    assert len(TRADE_AFTER_EXPIRY) == FIXTURE["trade_after_expiry_case_count"] > 0


@pytest.mark.parametrize("case", CLASSIFY, ids=[c["id"] for c in CLASSIFY])
def test_classify(case):
    # A state name this language does not define raises KeyError.
    state = OptionExpiryState[case["expected"]["state"]]
    expiry = _date(case["expected"]["expiry_date"])
    result = _classify(case)
    assert result.state is state
    assert (result.expiry_date.year, result.expiry_date.month, result.expiry_date.day) == (
        expiry.year, expiry.month, expiry.day)


@pytest.mark.parametrize("case", CLASSIFY_ERRORS, ids=[c["id"] for c in CLASSIFY_ERRORS])
def test_classify_errors_are_typed_and_name_the_field(case):
    with pytest.raises(ModelValidationError) as error:
        _classify(case)
    assert error.value.field == case["field"]


def test_every_state_has_a_shared_case():
    assert {c["expected"]["state"] for c in CLASSIFY} == {s.name for s in OptionExpiryState}


def test_result_expiry_is_a_calendar_date():
    assert _classify(CLASSIFY[0]).expiry_date == date(2026, 10, 16)


@pytest.mark.parametrize("close", [265.0, 1.1, 265])
def test_non_decimal_close_is_refused(close):
    case = CLASSIFY[0]
    with pytest.raises(ModelValidationError) as error:
        classify(_option(case), LotDirection.LONG, close, False)
    assert error.value.field == "raw_close"


def _security(case: dict) -> SecurityProto:
    security = SecurityProto()
    security.uuid.CopyFrom(UUIDProto(raw_uuid=UUID(FIXTURE["security_uuid"]).bytes))
    kind = case["security"]
    if kind == "option":
        security.product_type = ProductTypeProto.EQUITY_VANILLA
        security.option_details.CopyFrom(_option(case))
    elif kind == "link":
        security.is_link = True
    elif kind == "equity":
        security.product_type = ProductTypeProto.COMMON_STOCK
        security.equity_details.CopyFrom(EquityDetailsProto())
    else:
        raise AssertionError(f"unknown security kind {kind}")
    return security


def _transaction(case: dict) -> TransactionProto:
    proto = TransactionProto(transaction_type=TransactionTypeProto.BUY)
    proto.uuid.CopyFrom(UUIDProto(raw_uuid=UUID(FIXTURE["transaction_uuid"]).bytes))
    proto.security.CopyFrom(_security(case))
    if case["trade_date"] is not None:
        proto.trade_date.CopyFrom(_date(case["trade_date"]))
    return TransactionProto.FromString(proto.SerializeToString())


@pytest.mark.parametrize("case", TRADE_AFTER_EXPIRY, ids=[c["id"] for c in TRADE_AFTER_EXPIRY])
def test_trade_after_expiry(case):
    actual = [
        (v.field, str(UUID(bytes=v.object_id.raw_uuid)) if v.HasField("object_id") else None, v.message, v.code)
        for v in transaction_rules.validate(_transaction(case))
    ]
    expected = [(v["field"], v["object_id"], v["message"], v["code"]) for v in case["violations"]]
    assert actual == expected


def test_shared_constants():
    assert transaction_rules.TRADE_DATE == "trade_date"
    assert transaction_rules.TRADE_AFTER_EXPIRY == "trade_date is after the option's expiry_date"
    assert transaction_rules.OPTION_TRADE_AFTER_EXPIRY == "OPTION_TRADE_AFTER_EXPIRY"
