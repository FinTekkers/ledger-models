"""Integration tests (they write to whatever ledger the client reaches) are
skipped unless FINTEKKERS_INTEGRATION_TESTS=1, so a bare `pytest` on the
Horizon box never writes to the live ledger."""
import importlib.util
from pathlib import Path

_spec = importlib.util.spec_from_file_location(
    "root_conftest", Path(__file__).resolve().parent.parent / "conftest.py")
root_conftest = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(root_conftest)
reason = root_conftest.integration_skip_reason


def test_skipped_by_default():
    assert "FINTEKKERS_INTEGRATION_TESTS=1" in reason({})


def test_skipped_unless_opt_in_is_exactly_1():
    assert reason({"FINTEKKERS_INTEGRATION_TESTS": "true"}) is not None
    assert reason({"FINTEKKERS_INTEGRATION_TESTS": ""}) is not None


def test_runs_when_opted_in():
    assert reason({"FINTEKKERS_INTEGRATION_TESTS": "1"}) is None


def test_exclude_service_tests_still_wins():
    env = {"FINTEKKERS_INTEGRATION_TESTS": "1", "EXCLUDE_SERVICE_TESTS": "1"}
    assert reason(env) == "EXCLUDE_SERVICE_TESTS=1"
