"""LM-465: a bond carries callable and its first call_date. The call date is
never the maturity date: maturity_date and get_field(MATURITY_DATE) stay the
legal final maturity.

LM-550: call_schedule carries every call provision; call_date is deprecated
but still stored and read unchanged."""

from datetime import date
from decimal import Decimal
from uuid import uuid4

import pytest

from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.security.bond.call_schedule_pb2 import CallTypeProto
from fintekkers.models.security.identifier.identifier_pb2 import IdentifierProto
from fintekkers.models.security.identifier.identifier_type_pb2 import IdentifierTypeProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto

from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.security.bond_security import BondSecurity
from fintekkers.wrappers.models.security.call_schedule import CallScheduleEntry
from fintekkers.wrappers.models.security.index_security import IndexSecurity
from fintekkers.wrappers.models.security.security import Security

# 912810CK2, 10 3/8% Bonds of 2004-2009: called 2004-11-15, legal maturity 2009-11-15.
_CALL_DATE = date(2004, 11, 15)
_MATURITY = date(2009, 11, 15)
_EPOCH = date(1970, 1, 1)


def _local_date(d: date) -> LocalDateProto:
    return LocalDateProto(year=d.year, month=d.month, day=d.day)


def _bond(callable_: bool) -> SecurityProto:
    proto = SecurityProto(product_type=ProductTypeProto.TREASURY_BOND, issuer_name="US Treasury")
    proto.identifiers.append(
        IdentifierProto(identifier_type=IdentifierTypeProto.CUSIP, identifier_value="912810CK2"))
    proto.bond_details.maturity_date.CopyFrom(_local_date(_MATURITY))
    if callable_:
        proto.bond_details.callable = True
        proto.bond_details.call_date.CopyFrom(_local_date(_CALL_DATE))
    return proto


def _rewrap(security: Security) -> BondSecurity:
    """Serializes the wrapper's proto, parses the bytes and wraps them again."""
    return BondSecurity(SecurityProto.FromString(security.proto.SerializeToString()))


def test_callable_bond_wire_round_trip_keeps_all_three_values():
    decoded = SecurityProto.FromString(_bond(True).SerializeToString())
    assert decoded.bond_details.callable is True
    assert decoded.bond_details.HasField("call_date")

    bond = BondSecurity(decoded)
    assert bond.is_callable() is True
    assert bond.get_call_date() == _CALL_DATE
    assert bond.get_maturity_date() == _MATURITY


def test_callable_bond_resaved_through_wrapper_keeps_all_three_values():
    bond = _rewrap(BondSecurity(_bond(True)))
    assert bond.is_callable() is True
    assert bond.get_call_date() == _CALL_DATE
    assert bond.get_maturity_date() == _MATURITY


def test_get_field_maturity_date_is_the_legal_maturity_not_the_call_date():
    bond = _rewrap(BondSecurity(_bond(True)))
    assert bond.get_field(FieldProto.MATURITY_DATE) == _MATURITY
    assert bond.get_field(FieldProto.MATURITY_DATE) != _CALL_DATE


def test_non_callable_bond_round_trip_call_date_unset():
    decoded = SecurityProto.FromString(_bond(False).SerializeToString())
    assert decoded.bond_details.callable is False
    assert not decoded.bond_details.HasField("call_date")

    bond = _rewrap(BondSecurity(decoded))
    assert bond.is_callable() is False
    assert bond.get_call_date() is None
    assert bond.get_call_date() != _EPOCH
    assert bond.get_maturity_date() == _MATURITY


@pytest.mark.parametrize(
    "cls,product_type",
    [
        (Security, ProductTypeProto.COMMON_STOCK),
        (Security, ProductTypeProto.CURRENCY),
        (IndexSecurity, ProductTypeProto.EQUITY_INDEX),
    ],
)
def test_non_bond_security_is_not_callable_and_has_no_call_date(cls, product_type):
    security = cls(SecurityProto.FromString(SecurityProto(product_type=product_type).SerializeToString()))
    assert security.is_callable() is False
    assert security.get_call_date() is None


# ---- LM-550: call_schedule --------------------------------------------------

def _coreweave_schedule() -> list[CallScheduleEntry]:
    """CoreWeave 9.25% notes due 2030: make-whole at T+50, then 104.625,
    102.313 and par."""
    return [
        CallScheduleEntry(date(2025, 5, 27), Decimal("100"), CallTypeProto.MAKE_WHOLE, Decimal("50")),
        CallScheduleEntry(date(2027, 6, 1), Decimal("104.625"), CallTypeProto.FROM_DATE),
        CallScheduleEntry(date(2028, 6, 1), Decimal("102.313"), CallTypeProto.FROM_DATE),
        CallScheduleEntry(date(2029, 6, 1), Decimal("100"), CallTypeProto.PAR_CALL),
    ]


def test_call_schedule_round_trip():
    bond = BondSecurity(_bond(False))
    bond.set_call_schedule(_coreweave_schedule())

    decoded = _rewrap(bond)
    read = decoded.get_call_schedule()
    expected = [
        (date(2025, 5, 27), "100", CallTypeProto.MAKE_WHOLE, "50"),
        (date(2027, 6, 1), "104.625", CallTypeProto.FROM_DATE, None),
        (date(2028, 6, 1), "102.313", CallTypeProto.FROM_DATE, None),
        (date(2029, 6, 1), "100", CallTypeProto.PAR_CALL, None),
    ]
    assert len(read) == 4
    for i, (start, price, call_type, spread) in enumerate(expected):
        assert read[i].start_date == start
        # Exact decimal, scale kept.
        assert str(read[i].price) == price
        assert read[i].type == call_type
        if spread is None:
            # Unset stays None, never 0.
            assert read[i].make_whole_spread_bps is None
            assert not decoded.proto.bond_details.call_schedule[i].HasField("make_whole_spread_bps")
        else:
            assert read[i].make_whole_spread_bps == Decimal(spread)
    assert read == _coreweave_schedule()


def test_call_schedule_entry_with_no_start_date_or_price_round_trips_unset():
    bond = BondSecurity(_bond(False))
    bond.set_call_schedule([CallScheduleEntry(None, None, CallTypeProto.ONE_TIME)])

    decoded = _rewrap(bond)
    raw = decoded.proto.bond_details.call_schedule[0]
    assert not raw.HasField("start_date")
    assert not raw.HasField("price")
    assert not raw.HasField("make_whole_spread_bps")
    assert decoded.get_call_schedule() == [CallScheduleEntry(None, None, CallTypeProto.ONE_TIME, None)]


def test_set_call_schedule_on_unhydrated_link_is_a_typed_input_error():
    link = Security(Security.link_of_latest(uuid4()))
    with pytest.raises(ModelValidationError) as err:
        link.set_call_schedule(_coreweave_schedule())
    assert err.value.field == "bond_details.call_schedule"
    # Nothing was written to the link.
    assert not link.proto.HasField("bond_details")


def test_legacy_call_date_only():
    original = _bond(True).SerializeToString()

    bond = BondSecurity(SecurityProto.FromString(original))
    assert bond.get_call_date() == _CALL_DATE
    assert bond.get_call_schedule() == []
    # Stored bonds read back unchanged: the getters write nothing.
    assert bond.proto.SerializeToString() == original


def test_call_date_and_call_schedule_never_derive_from_each_other():
    proto = _bond(True)
    proto.bond_details.call_date.CopyFrom(_local_date(date(2027, 1, 1)))
    bond = BondSecurity(proto)
    bond.set_call_schedule([CallScheduleEntry(date(2028, 6, 1), Decimal("100"), CallTypeProto.PAR_CALL)])

    decoded = _rewrap(bond)
    assert decoded.get_call_date() == date(2027, 1, 1)
    schedule = decoded.get_call_schedule()
    assert len(schedule) == 1
    assert schedule[0].type == CallTypeProto.PAR_CALL
    assert schedule[0].start_date == date(2028, 6, 1)
