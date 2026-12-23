"""LM-646: settlement status accessors and the LM-645 settlement rules. The
same fixture (test-fixtures/transaction-settlement/cases.json) runs in Java,
Rust and JS; Java's TransactionSettlementRulesTest checks it against the
reference first."""

import json
from datetime import date
from decimal import Decimal
from pathlib import Path
from uuid import UUID, uuid4

import pytest
from google.protobuf.timestamp_pb2 import Timestamp

from fintekkers.models.position.position_status_pb2 import PositionStatusProto
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.price.price_type_pb2 import PriceTypeProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.transaction.settlement_status_pb2 import SettlementStatusProto
from fintekkers.models.transaction.transaction_pb2 import TransactionProto
from fintekkers.models.transaction.transaction_type_pb2 import TransactionTypeProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.wrappers.models import transaction as transaction_module
from fintekkers.wrappers.models import transaction_rules
from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.transaction import SETTLEMENT_STATUS_ON_LINK, Transaction, set_transaction_fetcher
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil
from fintekkers.wrappers.util import link_cache


def _repo_root() -> Path:
    for parent in Path(__file__).resolve().parents:
        if (parent / "test-fixtures" / "transaction-settlement").exists():
            return parent
    raise FileNotFoundError("test-fixtures/transaction-settlement not found above this test")


ROOT = _repo_root()
FIXTURE = json.loads((ROOT / "test-fixtures" / "transaction-settlement" / "cases.json").read_text(encoding="utf-8"))
VALIDATE = {c["name"]: c for c in FIXTURE["validate"]}
TRANSITIONS = {c["name"]: c for c in FIXTURE["transitions"]}

# The same lists as Java TransactionSettlementRulesTest: a case deleted from the fixture fails here too.
VALIDATE_CASES = {
    "pending_without_settlement_date", "settled_without_settlement_date",
    "pending_with_settlement_date", "settled_with_settlement_date",
    "unset_status_without_settlement_date", "unspecified_without_settlement_date",
    "unrecognised_status_without_settlement_date", "fee_on_non_cash", "fee_on_cash", "fee_on_link_security",
    "unknown_price_and_pending_without_settlement_date", "fee_on_non_cash_settled_without_settlement_date",
    "pending_dividend_deposit_without_settlement_date", "settled_dividend_deposit_without_settlement_date",
    "pending_deposit_without_dividend_id_without_settlement_date",
}
TRANSITION_CASES = {
    "pending_date_change", "pending_to_settled", "settled_to_pending", "cancelled_settled_to_pending",
    "cancelled_pending_uncancel", "cancelled_pending_to_settled", "cancelled_unspecified_uncancel",
    "cancelled_uncancel_and_status_change", "pending_to_unspecified", "settled_to_unspecified",
    "pending_to_unrecognised", "unrecognised_to_settled", "unspecified_to_pending", "unspecified_to_settled",
    "settled_to_cancelled", "next_without_uuid_uses_prior_uuid", "no_uuid_settled_to_pending",
}


def _status(value) -> int:
    """A name goes through the generated enum, which raises on a name it does not have."""
    return value if isinstance(value, int) else SettlementStatusProto.Value(value)


def _local_date(text: str) -> LocalDateProto:
    d = date.fromisoformat(text)
    return LocalDateProto(year=d.year, month=d.month, day=d.day)


def _common(p: TransactionProto, t: dict) -> TransactionProto:
    if "uuid" in t:
        p.uuid.CopyFrom(UUIDProto(raw_uuid=UUID(t["uuid"]).bytes))
    if "settlement_status" in t:
        p.settlement_status = _status(t["settlement_status"])
    if "settlement_date" in t:
        p.settlement_date.CopyFrom(_local_date(t["settlement_date"]))
    return p


def _transaction(t: dict) -> TransactionProto:
    p = _common(TransactionProto(), t)
    if "transaction_type" in t:
        p.transaction_type = TransactionTypeProto.Value(t["transaction_type"])
    if "security" in t:
        s = t["security"]
        p.security.CopyFrom(SecurityProto(uuid=UUIDProto(raw_uuid=UUID(s["uuid"]).bytes), is_link=s.get("link", False)))
        if "product_type" in s:
            p.security.product_type = ProductTypeProto.Value(s["product_type"])
    if "price" in t:
        p.price.CopyFrom(PriceProto(uuid=UUIDProto(raw_uuid=UUID(t["price"]["uuid"]).bytes),
                                    price_type=PriceTypeProto.Value(t["price"]["price_type"])))
    if "dividend_id" in t:
        p.dividend_id.CopyFrom(UUIDProto(raw_uuid=UUID(t["dividend_id"]).bytes))
    return p


def _state(t: dict) -> TransactionProto:
    p = _common(TransactionProto(transaction_type=TransactionTypeProto.BUY), t)
    p.is_cancelled = t.get("is_cancelled", False)
    return p


def _assert_violations(want: list, actual: list) -> None:
    assert [v.field for v in actual] == [w["field"] for w in want]
    for w, got in zip(want, actual):
        assert got.message == w["message"]
        if w["object_id"] is None:
            assert not got.HasField("object_id")
        else:
            assert UUID(bytes=got.object_id.raw_uuid) == UUID(w["object_id"])


# ---- fixture integrity ----

def test_fixture_has_every_case():
    assert [c["name"] for c in FIXTURE["validate"]] == list(VALIDATE)
    assert [c["name"] for c in FIXTURE["transitions"]] == list(TRANSITIONS)
    assert set(VALIDATE) == VALIDATE_CASES
    assert set(TRANSITIONS) == TRANSITION_CASES


def test_unknown_status_name_fails_loudly():
    assert _status("SETTLED") == SettlementStatusProto.SETTLED
    with pytest.raises(ValueError):
        _status("SETLED")


# ---- metrics 3 and 4: the same violations as Java ----

@pytest.mark.parametrize("name", sorted(VALIDATE_CASES))
def test_validate_matches_java(name):
    case = VALIDATE[name]
    _assert_violations(case["violations"], transaction_rules.validate(_transaction(case["transaction"])))


@pytest.mark.parametrize("name", sorted(TRANSITION_CASES))
def test_validate_transition_matches_java(name):
    case = TRANSITIONS[name]
    _assert_violations(case["violations"],
                       transaction_rules.validate_transition(_state(case["prior"]), _state(case["next"])))


def test_require_valid_transition_raises_model_validation_error():
    case = TRANSITIONS["settled_to_pending"]
    with pytest.raises(ModelValidationError) as e:
        transaction_rules.require_valid_transition(_state(case["prior"]), _state(case["next"]))
    assert e.value.field == transaction_rules.SETTLEMENT_STATUS
    assert e.value.violations[0].message == transaction_rules.SETTLED_TO_PENDING
    ok = TRANSITIONS["pending_to_settled"]
    transaction_rules.require_valid_transition(_state(ok["prior"]), _state(ok["next"]))


# ---- metric 1: status getter and setter ----

def _as_of() -> LocalTimestampProto:
    return LocalTimestampProto(timestamp=Timestamp(seconds=1_700_000_000), time_zone="UTC")


def _new_transaction() -> Transaction:
    return Transaction(TransactionProto(uuid=UUIDProto(raw_uuid=uuid4().bytes), as_of=_as_of(),
                                        transaction_type=TransactionTypeProto.BUY))


def test_new_transaction_reads_unspecified_then_each_set_value():
    t = _new_transaction()
    assert t.get_settlement_status() == SettlementStatusProto.UNSPECIFIED
    t.set_settlement_status(SettlementStatusProto.PENDING)
    assert t.get_settlement_status() == SettlementStatusProto.PENDING
    t.set_settlement_status(SettlementStatusProto.SETTLED)
    assert t.get_settlement_status() == SettlementStatusProto.SETTLED


def test_set_settlement_status_updates_the_cash_child_only():
    t = _new_transaction()
    cash = t.proto.childTransactions.add(transaction_type=TransactionTypeProto.WITHDRAWAL)
    cash.security.product_type = ProductTypeProto.CURRENCY
    leg = t.proto.childTransactions.add(transaction_type=TransactionTypeProto.MATURATION)
    leg.security.product_type = ProductTypeProto.TREASURY_NOTE
    t.set_settlement_status(SettlementStatusProto.PENDING)
    assert t.proto.childTransactions[0].settlement_status == SettlementStatusProto.PENDING
    assert t.proto.childTransactions[1].settlement_status == SettlementStatusProto.UNSPECIFIED


def test_unrecognised_wire_number_reads_back_as_that_number():
    # Wrapper difference: Python returns the raw number; Rust reads Unspecified, Java UNRECOGNIZED.
    t = _new_transaction()
    t.proto.settlement_status = 99
    assert t.get_settlement_status() == 99


@pytest.fixture
def _isolated_link_cache():
    link_cache.TRANSACTION.clear()
    saved = transaction_module._transaction_fetcher
    yield
    set_transaction_fetcher(saved)
    link_cache.TRANSACTION.clear()


def test_setter_on_a_link_is_refused_and_other_wrappers_keep_their_status(_isolated_link_cache):
    uuid_obj = uuid4()
    full = TransactionProto(uuid=UUIDProto(raw_uuid=uuid_obj.bytes), as_of=_as_of(),
                            settlement_status=SettlementStatusProto.PENDING)
    link_cache.TRANSACTION.put(uuid_obj, full, ProtoSerializationUtil.deserialize(_as_of()))
    set_transaction_fetcher(None)

    def stub() -> Transaction:
        return Transaction(TransactionProto(uuid=UUIDProto(raw_uuid=uuid_obj.bytes), as_of=_as_of(), is_link=True))

    first, second = stub(), stub()
    assert first.get_settlement_status() == SettlementStatusProto.PENDING  # hydrated from the shared cache copy
    for wrapper in (first, stub()):  # hydrated, and still a stub
        with pytest.raises(ModelValidationError) as e:
            wrapper.set_settlement_status(SettlementStatusProto.SETTLED)
        assert e.value.field == transaction_rules.SETTLEMENT_STATUS
        assert e.value.object_id == uuid_obj
        assert e.value.violations[0].message == SETTLEMENT_STATUS_ON_LINK
    assert second.get_settlement_status() == SettlementStatusProto.PENDING
    assert first.get_settlement_status() == SettlementStatusProto.PENDING


# ---- metric 2: settlement date getter ----

def test_settlement_date_reads_back_as_a_date_and_unset_is_none():
    t = _new_transaction()
    assert t.get_settlement_date() is None
    t.proto.settlement_date.CopyFrom(LocalDateProto(year=2026, month=12, day=24))
    got = t.get_settlement_date()
    assert type(got) is date
    assert got == date(2026, 12, 24)


# ---- guardrails ----

def test_position_status_default_unchanged():
    t = Transaction.create_from(price_type=PriceTypeProto.ABSOLUTE, price=Decimal("1"))
    assert t.proto.position_status == PositionStatusProto.INTENDED
    assert _new_transaction().proto.position_status == PositionStatusProto.UNKNOWN


def test_pre_lm644_bytes_read_and_write_unchanged():
    raw = (ROOT / "test-fixtures" / "transaction-children" / "valid_buy.bin").read_bytes()
    t = Transaction(TransactionProto.FromString(raw))
    assert t.get_settlement_status() == SettlementStatusProto.UNSPECIFIED
    assert t.get_settlement_date() is None
    assert t.proto.SerializeToString(deterministic=True) == raw
