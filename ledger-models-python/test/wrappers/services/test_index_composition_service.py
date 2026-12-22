"""IndexCompositionService and its request builders (LM-638).

The service sends through a fake stub that stores each composition as bytes,
keyed by (index uuid, effective date), and answers a get from the index uuid
and date in the request it receives. `EnvConfig.get_channel` raises, so no
test can open a channel to a live ledger.
"""
from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

import pytest
from google.protobuf.timestamp_pb2 import Timestamp

from fintekkers.models.security.identifier.identifier_pb2 import IdentifierProto
from fintekkers.models.security.identifier.identifier_type_pb2 import IdentifierTypeProto
from fintekkers.models.security.index_composition_pb2 import IndexCompositionProto, IndexConstituentProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.requests.index_composition.create_index_composition_request_pb2 import (
    CreateIndexCompositionResponseProto,
)
from fintekkers.requests.index_composition.get_index_composition_request_pb2 import (
    GetIndexCompositionRequestProto,
    GetIndexCompositionResponseProto,
)
from fintekkers.wrappers.models.util.decimal import encode_decimal
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil
from fintekkers.wrappers.requests.index_composition import CreateIndexCompositionRequest
from fintekkers.wrappers.services.index_composition import IndexCompositionService
from fintekkers.wrappers.services.util.Environment import EnvConfig
from fintekkers.wrappers.util.object_types import SCHEMA_VERSION, read_version

_ETF_UUID = UUID(int=301)
_EFFECTIVE = date(2026, 12, 1)
# Whole, fractional and large share counts.
_HOLDINGS = ((UUID(int=311), Decimal(500)), (UUID(int=312), Decimal("1234.5678")),
             (UUID(int=313), Decimal("98765432.1")))


def _no_channel(*_args, **_kwargs):
    raise AssertionError("a real gRPC channel was requested: a call escaped the fake stub")


def _key(uuid: UUIDProto, day: LocalDateProto) -> tuple:
    return uuid.raw_uuid, day.year, day.month, day.day


class _FakeIndexCompositionStub:
    """Stores each composition's bytes under (index uuid, effective date);
    a get parses them back for the request's (index uuid, as_of_date)."""

    def __init__(self):
        self.store = {}
        self.requests = []

    def CreateOrUpdate(self, request):
        self.requests.append(request)
        composition = request.create_index_composition_input
        key = _key(composition.index_security.uuid, composition.effective_date)
        self.store[key] = composition.SerializeToString()
        return CreateIndexCompositionResponseProto()

    def GetIndexComposition(self, request):
        self.requests.append(request)
        stored = self.store.get(_key(request.index_uuid, request.as_of_date))
        if stored is None:
            return GetIndexCompositionResponseProto()
        composition = IndexCompositionProto.FromString(stored)
        return GetIndexCompositionResponseProto(composition=composition,
                                                resolved_effective_date=composition.effective_date)


@pytest.fixture(autouse=True)
def stub(monkeypatch):
    """IndexCompositionService() is an instance over a fake stub; no channel."""
    monkeypatch.setattr(EnvConfig, "get_channel", staticmethod(_no_channel))
    IndexCompositionService._reset_for_tests()
    # Bypass __new__: it would open a channel.
    instance = object.__new__(IndexCompositionService)
    instance.stub = _FakeIndexCompositionStub()
    IndexCompositionService._instance = instance
    yield instance.stub
    IndexCompositionService._reset_for_tests()


def _security(uuid: UUID, ticker: str, product_type=ProductTypeProto.COMMON_STOCK) -> SecurityProto:
    return SecurityProto(
        uuid=UUIDProto(raw_uuid=uuid.bytes), product_type=product_type, issuer_name=ticker,
        identifiers=[IdentifierProto(identifier_type=IdentifierTypeProto.EXCH_TICKER, identifier_value=ticker)],
    )


def _etf() -> SecurityProto:
    return _security(_ETF_UUID, "SPY", ProductTypeProto.ETF)


def _with_builder() -> tuple:
    request = CreateIndexCompositionRequest.create_or_update_request(
        _etf(), _EFFECTIVE,
        [(_security(uuid, f"H{n}"), shares) for n, (uuid, shares) in enumerate(_HOLDINGS)])
    return request, None


def _hand_built() -> tuple:
    """Built the way MDI's equity/ssga_composition.py builds it, then wrapped."""
    composition = IndexCompositionProto(
        uuid=UUIDProto(raw_uuid=UUID(int=320).bytes),
        as_of=LocalTimestampProto(timestamp=Timestamp(seconds=1_796_083_200), time_zone="UTC"),
        index_security=_etf(),
        effective_date=LocalDateProto(year=2026, month=12, day=1),
        constituents=[IndexConstituentProto(security=_security(uuid, f"H{n}"), shares_held=encode_decimal(shares))
                      for n, (uuid, shares) in enumerate(_HOLDINGS)],
    )
    return CreateIndexCompositionRequest.from_composition(composition), composition


@pytest.mark.parametrize("build", [_with_builder, _hand_built], ids=["create_or_update_request", "from_composition"])
def test_create_or_update_then_get_returns_every_shares_held(build, stub):
    request, hand_built = build()
    service = IndexCompositionService()

    service.create_or_update(request)
    result = service.get(_ETF_UUID, _EFFECTIVE)

    assert result is not None
    assert len(result.constituents) == len(_HOLDINGS)
    got = {UUID(bytes=c.security.uuid.raw_uuid): ProtoSerializationUtil.deserialize(c.shares_held)
           for c in result.constituents}
    assert got == dict(_HOLDINGS)
    for value in got.values():
        assert isinstance(value, Decimal)
    if hand_built is not None:
        # The caller's composition is sent as it is (LM-322).
        assert stub.requests[0].create_index_composition_input == hand_built


def test_get_request_holds_only_index_and_date(stub):
    IndexCompositionService().get(_ETF_UUID, _EFFECTIVE)

    assert len(stub.requests) == 1
    request = stub.requests[0]
    assert isinstance(request, GetIndexCompositionRequestProto)
    assert {f.name for f, _ in request.ListFields()} == {"object_type", "version", "index_uuid", "as_of_date"}
    assert UUID(bytes=request.index_uuid.raw_uuid) == _ETF_UUID
    assert ProtoSerializationUtil.deserialize(request.as_of_date) == _EFFECTIVE
    # The two stamp fields every message carries (LM-322).
    assert request.object_type == ObjectTypeProto.OBJECT_TYPE_GET_INDEX_COMPOSITION_REQUEST
    assert read_version(request) == SCHEMA_VERSION


def test_get_returns_none_when_no_composition():
    assert IndexCompositionService().get(_ETF_UUID, _EFFECTIVE) is None


def test_get_response_returns_resolved_effective_date():
    IndexCompositionService().create_or_update(_with_builder()[0])

    response = IndexCompositionService().get_response(_ETF_UUID, _EFFECTIVE)

    assert ProtoSerializationUtil.deserialize(response.resolved_effective_date) == _EFFECTIVE


def test_builder_leaves_weight_unset_and_as_of_utc():
    composition = CreateIndexCompositionRequest.create_or_update_request(
        _etf(), _EFFECTIVE, [(_security(UUID(int=311), "H0"), 10)],
        as_of=datetime(2026, 12, 1, 21, 0)).proto.create_index_composition_input

    constituent = composition.constituents[0]
    assert not constituent.HasField("weight")
    assert not constituent.HasField("shares_in_index")
    assert composition.as_of.time_zone == "UTC"
    assert composition.as_of.timestamp.seconds == 1_796_158_800
    assert composition.valid_from == composition.as_of


def test_float_shares_held_raises_type_error():
    with pytest.raises(TypeError):
        CreateIndexCompositionRequest.create_or_update_request(_etf(), _EFFECTIVE, [(_security(UUID(int=311), "H0"), 1.5)])
