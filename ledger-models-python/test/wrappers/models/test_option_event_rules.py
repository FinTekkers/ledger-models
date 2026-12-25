"""LM-688: the option event child shapes and the position_effect rule in
transaction_rules.validate, the same cases as Java OptionEventRulesTest, Rust
tests/option_event_rules_test.rs and JS option_event_rules.test.ts. See
docs/adr/option_events_and_position_effect.md."""
from decimal import Decimal
from typing import Optional
from uuid import UUID

import pytest

from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import OptionDetailsProto, SecurityProto
from fintekkers.models.transaction.position_effect_pb2 import PositionEffectProto
from fintekkers.models.transaction.transaction_pb2 import TransactionProto
from fintekkers.models.transaction.transaction_type_pb2 import TransactionTypeProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.wrappers.models import transaction_rules
from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.transaction_type import transaction_direction
from fintekkers.wrappers.models.util.decimal import encode_decimal

EVENT_ID = UUID("68800000-0000-4000-8000-000000000001")
STOCK_ID = UUID("68800000-0000-4000-8000-000000000002")
CASH_ID = UUID("68800000-0000-4000-8000-000000000003")
EXTRA_ID = UUID("68800000-0000-4000-8000-000000000004")
EVENT_TYPES = [TransactionTypeProto.OPTION_EXERCISE, TransactionTypeProto.OPTION_ASSIGNMENT]


def _uuid(value: UUID) -> UUIDProto:
    return UUIDProto(raw_uuid=value.bytes)


def _equity() -> SecurityProto:
    return SecurityProto(uuid=_uuid(UUID("68800000-0000-4000-8000-0000000000e1")),
                         product_type=ProductTypeProto.COMMON_STOCK)


def _usd() -> SecurityProto:
    return SecurityProto(uuid=_uuid(UUID("68800000-0000-4000-8000-0000000000c1")),
                         product_type=ProductTypeProto.CURRENCY)


def _amazon_call() -> SecurityProto:
    """The LM-686 Amazon 265 call expiring 2026-10-16, multiplier 100."""
    option = OptionDetailsProto(
        option_type=OptionDetailsProto.OptionType.CALL,
        exercise_style=OptionDetailsProto.ExerciseStyle.AMERICAN,
        settlement_type=OptionDetailsProto.SettlementType.PHYSICAL,
        underlier_product_type=ProductTypeProto.COMMON_STOCK,
        root_symbol="AMZN",
        expiry_date=LocalDateProto(year=2026, month=10, day=16),
    )
    option.strike.CopyFrom(encode_decimal(Decimal("265")))
    option.multiplier.CopyFrom(encode_decimal(Decimal("100")))
    option.underlier.is_link = True
    option.underlier.uuid.CopyFrom(_uuid(UUID("68800000-0000-4000-8000-0000000000a1")))
    return SecurityProto(uuid=_uuid(UUID("68800000-0000-4000-8000-0000000000f1")),
                         product_type=ProductTypeProto.EQUITY_VANILLA,
                         issuer_name="AMZN 261016C00265000",
                         option_details=option)


def _leg(leg_id: UUID, security: SecurityProto, transaction_type: int) -> TransactionProto:
    return TransactionProto(uuid=_uuid(leg_id), security=security, transaction_type=transaction_type)


def _stock_leg(leg_id: UUID) -> TransactionProto:
    """An underlier leg carries premium_basis_adjustment (LM-690); zero is allowed."""
    leg = _leg(leg_id, _equity(), TransactionTypeProto.BUY)
    leg.premium_basis_adjustment.CopyFrom(encode_decimal(Decimal("0")))
    return leg


def _cash_leg(leg_id: UUID) -> TransactionProto:
    return _leg(leg_id, _usd(), TransactionTypeProto.WITHDRAWAL)


def _event(transaction_type: int, *children: TransactionProto) -> TransactionProto:
    event = TransactionProto(uuid=_uuid(EVENT_ID), security=_amazon_call(), transaction_type=transaction_type)
    event.childTransactions.extend(children)
    return event


def _assert_violation(v, field: str, message_prefix: str) -> None:
    assert v.field == field
    assert v.message.startswith(message_prefix + ": "), v.message
    assert UUID(bytes=v.object_id.raw_uuid) == EVENT_ID


# ── Metric 1: exercise and assignment ───────────────────────────────────────

@pytest.mark.parametrize("event_type", EVENT_TYPES)
def test_stock_and_cash_legs_in_either_order_pass(event_type):
    assert transaction_rules.validate(_event(event_type, _stock_leg(STOCK_ID), _cash_leg(CASH_ID))) == []
    assert transaction_rules.validate(_event(event_type, _cash_leg(CASH_ID), _stock_leg(STOCK_ID))) == []


@pytest.mark.parametrize("event_type", EVENT_TYPES)
def test_no_children_violates_both_missing_legs(event_type):
    out = transaction_rules.validate(_event(event_type))
    assert len(out) == 2, out
    _assert_violation(out[0], "child_transactions", transaction_rules.OPTION_EVENT_LEG_MISSING)
    assert out[0].message.endswith("no underlier leg")
    _assert_violation(out[1], "child_transactions", transaction_rules.OPTION_EVENT_LEG_MISSING)
    assert out[1].message.endswith("no cash leg")


@pytest.mark.parametrize("event_type", EVENT_TYPES)
def test_lone_cash_leg_violates_missing_underlier(event_type):
    out = transaction_rules.validate(_event(event_type, _cash_leg(CASH_ID)))
    assert len(out) == 1, out
    _assert_violation(out[0], "child_transactions", transaction_rules.OPTION_EVENT_LEG_MISSING)
    assert out[0].message.endswith("no underlier leg")


@pytest.mark.parametrize("event_type", EVENT_TYPES)
def test_lone_stock_leg_violates_missing_cash(event_type):
    out = transaction_rules.validate(_event(event_type, _stock_leg(STOCK_ID)))
    assert len(out) == 1, out
    _assert_violation(out[0], "child_transactions", transaction_rules.OPTION_EVENT_LEG_MISSING)
    assert out[0].message.endswith("no cash leg")


@pytest.mark.parametrize("event_type", EVENT_TYPES)
def test_two_stock_legs_violates_the_second_and_missing_cash(event_type):
    out = transaction_rules.validate(_event(event_type, _stock_leg(STOCK_ID), _stock_leg(EXTRA_ID)))
    assert len(out) == 2, out
    _assert_violation(out[0], "child_transactions[1]", transaction_rules.OPTION_EVENT_EXTRA_LEG)
    _assert_violation(out[1], "child_transactions", transaction_rules.OPTION_EVENT_LEG_MISSING)


@pytest.mark.parametrize("event_type", EVENT_TYPES)
def test_third_child_violates_the_third(event_type):
    out = transaction_rules.validate(
        _event(event_type, _stock_leg(STOCK_ID), _cash_leg(CASH_ID), _stock_leg(EXTRA_ID)))
    assert len(out) == 1, out
    _assert_violation(out[0], "child_transactions[2]", transaction_rules.OPTION_EVENT_EXTRA_LEG)


# ── Metric 2: expiry ────────────────────────────────────────────────────────

def test_expiry_no_children_passes_any_child_violates():
    assert transaction_rules.validate(_event(TransactionTypeProto.OPTION_EXPIRY)) == []

    out = transaction_rules.validate(_event(TransactionTypeProto.OPTION_EXPIRY, _cash_leg(CASH_ID)))
    assert len(out) == 1, out
    _assert_violation(out[0], "child_transactions[0]", transaction_rules.OPTION_EXPIRY_HAS_CHILD)


# ── Metric 3: position_effect ───────────────────────────────────────────────

def _trade(security: SecurityProto, effect: Optional[int]) -> TransactionProto:
    trade = TransactionProto(uuid=_uuid(EVENT_ID), security=security, transaction_type=TransactionTypeProto.SELL)
    if effect is not None:
        trade.position_effect = effect
    return trade


def test_open_on_equity_violates_position_effect():
    out = transaction_rules.validate(_trade(_equity(), PositionEffectProto.OPEN))
    assert len(out) == 1, out
    _assert_violation(out[0], "position_effect", transaction_rules.POSITION_EFFECT_OPEN_NOT_OPTION)


def test_open_on_option_close_on_equity_and_unset_pass():
    assert transaction_rules.validate(_trade(_amazon_call(), PositionEffectProto.OPEN)) == []
    assert transaction_rules.validate(_trade(_equity(), PositionEffectProto.CLOSE)) == []
    assert transaction_rules.validate(_trade(_equity(), None)) == []


def test_open_on_child_equity_leg_violates_the_childs_position_effect():
    """Owner ruling: OPEN is checked on every level, so a non-option child leg is refused too."""
    stock = _stock_leg(STOCK_ID)
    stock.position_effect = PositionEffectProto.OPEN
    out = transaction_rules.validate(_event(TransactionTypeProto.OPTION_EXERCISE, stock, _cash_leg(CASH_ID)))
    assert len(out) == 1, out
    _assert_violation(out[0], "child_transactions[0].position_effect",
                      transaction_rules.POSITION_EFFECT_OPEN_NOT_OPTION)


def test_require_valid_open_on_equity_raises_the_typed_input_error():
    with pytest.raises(ModelValidationError) as raised:
        transaction_rules.require_valid(_trade(_equity(), PositionEffectProto.OPEN))
    assert type(raised.value) is ModelValidationError
    assert raised.value.field == "position_effect"


@pytest.mark.parametrize("effect", [None, PositionEffectProto.OPEN, PositionEffectProto.CLOSE])
def test_position_effect_round_trips_and_unset_stays_unset(effect):
    read = TransactionProto.FromString(_trade(_amazon_call(), effect).SerializeToString())
    expected = PositionEffectProto.POSITION_EFFECT_UNSPECIFIED if effect is None else effect
    assert read.position_effect == expected
    written = [f.name for f, _ in read.ListFields()]
    assert ("position_effect" in written) == (effect is not None)


# ── Directions ──────────────────────────────────────────────────────────────

def test_directions_exercise_minus_assignment_plus_expiry_minus_for_a_long_lot():
    assert transaction_direction(TransactionTypeProto.OPTION_EXERCISE) == -1
    assert transaction_direction(TransactionTypeProto.OPTION_ASSIGNMENT) == 1
    # Pinned: -1 even for a short lot; the ledger takes the short side from the lots it closes (LS-331).
    assert transaction_direction(TransactionTypeProto.OPTION_EXPIRY) == -1


# ---- LM-690: premium_basis_adjustment (tag 33); Python only validates it ----

@pytest.mark.parametrize("event_type", EVENT_TYPES)
def test_premium_adjustment_zero_on_the_stock_leg_passes(event_type):
    assert transaction_rules.validate(_event(event_type, _stock_leg(STOCK_ID), _cash_leg(CASH_ID))) == []


@pytest.mark.parametrize("event_type", EVENT_TYPES)
def test_premium_adjustment_missing_on_the_stock_leg_violates(event_type):
    stock = _stock_leg(STOCK_ID)
    stock.ClearField("premium_basis_adjustment")
    out = transaction_rules.validate(_event(event_type, stock, _cash_leg(CASH_ID)))
    assert len(out) == 1, out
    _assert_violation(out[0], "child_transactions[0].premium_basis_adjustment",
                      transaction_rules.PREMIUM_ADJUSTMENT_MISSING)


def test_premium_adjustment_on_a_plain_buy_violates():
    buy = _leg(EVENT_ID, _equity(), TransactionTypeProto.BUY)
    buy.premium_basis_adjustment.CopyFrom(encode_decimal(Decimal("142")))
    out = transaction_rules.validate(buy)
    assert len(out) == 1, out
    _assert_violation(out[0], "premium_basis_adjustment", transaction_rules.PREMIUM_ADJUSTMENT_NOT_ALLOWED)


def test_premium_adjustment_on_the_cash_leg_violates():
    cash = _cash_leg(CASH_ID)
    cash.premium_basis_adjustment.CopyFrom(encode_decimal(Decimal("0")))
    out = transaction_rules.validate(_event(TransactionTypeProto.OPTION_ASSIGNMENT, _stock_leg(STOCK_ID), cash))
    assert len(out) == 1, out
    _assert_violation(out[0], "child_transactions[1].premium_basis_adjustment",
                      transaction_rules.PREMIUM_ADJUSTMENT_NOT_ALLOWED)
