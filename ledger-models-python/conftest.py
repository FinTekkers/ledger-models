import os
import pytest

# Integration tests call the services a default client resolves to. On the
# Horizon box that is the live ledger (127.0.0.1:8082 / broker 8085), and
# test_portfolio_service writes "Test Portfolio 2" there on every run, so
# they run only when asked for: FINTEKKERS_INTEGRATION_TESTS=1, with
# BROKER_HOST (or <SERVICE>_SERVICE_HOST) pointing at a test ledger.
OPT_IN = "FINTEKKERS_INTEGRATION_TESTS"


def integration_skip_reason(env=None):
    """Why integration tests are skipped under `env`, or None to run them."""
    env = os.environ if env is None else env
    if env.get("EXCLUDE_SERVICE_TESTS") == "1":
        return "EXCLUDE_SERVICE_TESTS=1"
    if env.get(OPT_IN) != "1":
        return (f"integration tests write to the services they reach; set {OPT_IN}=1 "
                "and point BROKER_HOST at a test ledger to run them")
    return None


def pytest_collection_modifyitems(config, items):
    reason = integration_skip_reason()
    if reason is None:
        return
    skip = pytest.mark.skip(reason=reason)
    for item in items:
        if "integration" in item.keywords:
            item.add_marker(skip)
