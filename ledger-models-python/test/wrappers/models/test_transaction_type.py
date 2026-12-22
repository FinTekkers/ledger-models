"""LM-644: FEE is a cash payout, direction -1, as in Java TransactionType,
JS transaction_type.test.ts and Rust transaction_type_direction_test.rs."""
import pytest

from fintekkers.models.transaction.transaction_type_pb2 import TransactionTypeProto
from fintekkers.wrappers.models.transaction_type import transaction_direction


def test_fee_is_minus_one():
    assert transaction_direction(TransactionTypeProto.FEE) == -1


def test_deposit_is_plus_one_and_withdrawal_minus_one():
    assert transaction_direction(TransactionTypeProto.DEPOSIT) == 1
    assert transaction_direction(TransactionTypeProto.WITHDRAWAL) == -1


def test_every_known_type_has_a_direction():
    for name, number in TransactionTypeProto.items():
        if name != "UNKNOWN":
            assert transaction_direction(number) in (1, -1), name


def test_unknown_raises():
    with pytest.raises(ValueError):
        transaction_direction(TransactionTypeProto.UNKNOWN)
