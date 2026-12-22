"""LM-637: every service test starts with no API key and, unless it is an
integration test, no service address, so a key or address exported in the
developer's shell (or set by the repo's .env) never reaches a test. A test
that needs either sets it with monkeypatch."""
import pytest

from fintekkers.wrappers.services.util.Environment import API_KEY_ENV_VAR

LOOKUP_VARS = ["BROKER_HOST", "API_URL"] + [
    f"{prefix}_SERVICE_{part}"
    for prefix in ("BROKER", "LEDGER", "VALUATION", "PRICE")
    for part in ("HOST", "PORT")
]


@pytest.fixture(autouse=True)
def hermetic_env(request, monkeypatch):
    monkeypatch.delenv(API_KEY_ENV_VAR, raising=False)
    # Integration tests (opt-in only) are pointed at a test ledger by the
    # caller's BROKER_HOST, so they keep it.
    if request.node.get_closest_marker("integration") is None:
        for var in LOOKUP_VARS:
            monkeypatch.delenv(var, raising=False)
