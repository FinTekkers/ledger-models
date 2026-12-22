"""LM-637: the README.rst API key example runs against the mock server with
$FINTEKKERS_API_KEY set and sends it; the README shows exactly the code run
here, names the variable and uses only the wrappers."""
import re
import textwrap
from pathlib import Path

import pytest

from api_key_fake import RecordingServer, reset_wrappers
from fintekkers.models.position.position_pb2 import PositionProto
from fintekkers.wrappers.models.portfolio import Portfolio

README = Path(__file__).resolve().parents[2] / "README.rst"
KEY = "lm637-readme-key-0b7d2e"


def _marked_example() -> str:
    source = Path(__file__).read_text()
    match = re.search(r"# README:start\n(.*?)\n\s*# README:end", source, re.S)
    assert match, "README markers missing"
    return textwrap.dedent(match.group(1)).strip()


def _readme_section() -> str:
    match = re.search(r"API key\n=+\n(.*?)\n\S[^\n]*\n=+\n", README.read_text(), re.S)
    assert match, "README.rst has no API key section"
    return match.group(1)


def _readme_example() -> str:
    match = re.search(r"\.\. code-block:: python\n\n(.*?)(?:\n\S|\Z)", _readme_section(), re.S)
    assert match, "README.rst API key section has no python block"
    return textwrap.dedent(match.group(1)).strip()


def test_readme_block_is_the_code_this_test_runs():
    assert _readme_example() == _marked_example()


def test_readme_names_the_key_and_uses_only_wrappers():
    section = _readme_section()
    assert "FINTEKKERS_API_KEY" in section
    assert "_pb2_grpc" not in section and "Stub(" not in section
    assert KEY not in section


@pytest.fixture
def server(monkeypatch):
    fake = RecordingServer()
    monkeypatch.setenv("BROKER_HOST", fake.target)
    monkeypatch.setenv("FINTEKKERS_API_KEY", KEY)
    reset_wrappers()
    yield fake
    reset_wrappers()
    fake.stop()


def test_readme_example_runs_against_the_mock(server):
    soma = Portfolio.create_portfolio("Federal Reserve SOMA Holdings")
    server.portfolios = [soma.proto]
    server.positions = [PositionProto()]

    # README:start
    # export FINTEKKERS_API_KEY=...  and BROKER_HOST=<broker host:port>
    from datetime import datetime

    from google.protobuf.wrappers_pb2 import StringValue

    from fintekkers.models.position.field_pb2 import FieldProto
    from fintekkers.models.position.position_pb2 import PositionViewProto
    from fintekkers.wrappers.requests.portfolio import QueryPortfolioRequest
    from fintekkers.wrappers.services.portfolio import PortfolioService
    from fintekkers.wrappers.services.position import PositionService

    query = QueryPortfolioRequest.create_query_request(
        {FieldProto.PORTFOLIO_NAME: StringValue(value="Federal Reserve SOMA Holdings")})
    portfolio = next(PortfolioService().search(query))

    positions = list(PositionService().search(portfolio, PositionViewProto.DEFAULT_VIEW, datetime.now()))
    for position in positions:
        print(position)
    # README:end

    assert portfolio.get_uuid() == soma.get_uuid()
    assert len(positions) == 1
    methods = [c.method.rsplit(".", 1)[-1] for c in server.calls]
    assert methods == ["Portfolio/Search", "Position/Search"]
    assert all(c.metadata.get("x-api-key") == KEY for c in server.calls)
