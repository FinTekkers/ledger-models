"""LM-637: PositionService.search sends the portfolio, view and TRADE_DATE
filter the /free positions page sends, built by requests/position.py."""
from datetime import datetime

import pytest

from api_key_fake import RecordingServer, reset_wrappers
from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.position.position_pb2 import PositionProto, PositionViewProto
from fintekkers.models.position.position_util_pb2 import PositionFilterOperator
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.requests.position.query_position_request_pb2 import QueryPositionRequestProto
from fintekkers.wrappers.models.portfolio import Portfolio
from fintekkers.wrappers.models.position import Position
from fintekkers.wrappers.services.position import PositionService

AS_OF = datetime(2026, 12, 18, 16, 0)


@pytest.fixture
def server(monkeypatch):
    fake = RecordingServer()
    monkeypatch.setenv("BROKER_HOST", fake.target)
    reset_wrappers()
    yield fake
    reset_wrappers()
    fake.stop()


@pytest.fixture
def portfolio() -> Portfolio:
    return Portfolio.create_portfolio("Federal Reserve SOMA Holdings")


def _filters(request: QueryPositionRequestProto) -> dict:
    return {entry.field: entry for entry in request.filter_fields.filters}


def test_search_request(server, portfolio):
    server.positions = [PositionProto(position_view=PositionViewProto.STRATEGY_VIEW)]

    positions = list(PositionService().search(portfolio, PositionViewProto.STRATEGY_VIEW, AS_OF))

    assert [type(p) for p in positions] == [Position]
    [request] = server.requests("Position/Search", QueryPositionRequestProto)
    assert request.position_view == PositionViewProto.STRATEGY_VIEW
    filters = _filters(request)
    assert set(filters) == {FieldProto.PORTFOLIO_ID, FieldProto.TRADE_DATE}

    portfolio_filter = filters[FieldProto.PORTFOLIO_ID]
    assert portfolio_filter.operator == PositionFilterOperator.EQUALS
    uuid = UUIDProto()
    assert portfolio_filter.field_value_packed.Unpack(uuid)
    assert uuid.raw_uuid == portfolio.get_uuid().bytes

    date_filter = filters[FieldProto.TRADE_DATE]
    assert date_filter.operator == PositionFilterOperator.LESS_THAN_OR_EQUALS
    trade_date = LocalDateProto()
    assert date_filter.field_value_packed.Unpack(trade_date)
    assert (trade_date.year, trade_date.month, trade_date.day) == (2026, 12, 18)

    assert list(request.fields) == [FieldProto.SECURITY, FieldProto.PORTFOLIO]
    assert list(request.measures) == [MeasureProto.DIRECTED_QUANTITY]
    assert request.object_type == ObjectTypeProto.OBJECT_TYPE_QUERY_POSITION_REQUEST
    assert request.filter_fields.object_type == ObjectTypeProto.OBJECT_TYPE_POSITION_FILTER


def test_settlement_date_filter(server, portfolio):
    list(PositionService().search(portfolio, PositionViewProto.DEFAULT_VIEW, AS_OF,
                                  date_type=FieldProto.SETTLEMENT_DATE))
    [request] = server.requests("Position/Search", QueryPositionRequestProto)
    assert set(_filters(request)) == {FieldProto.PORTFOLIO_ID, FieldProto.SETTLEMENT_DATE}


def test_bad_date_type_raises_and_sends_nothing(server, portfolio):
    with pytest.raises(ValueError) as raised:
        PositionService().search(portfolio, PositionViewProto.DEFAULT_VIEW, AS_OF, date_type=FieldProto.MATURITY_DATE)
    assert str(raised.value) == "date_type must be TRADE_DATE or SETTLEMENT_DATE"
    assert server.calls == []
