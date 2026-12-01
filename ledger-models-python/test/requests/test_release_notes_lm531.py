"""LM-531: docs/release-notes/lm-531.md flags the PriceProto `mid` -> `price`
rename as source-breaking with no wire change, warns that JSON readers must
rename the key too and names every consumer repo that must update.
"""
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
NOTES = (REPO_ROOT / "docs" / "release-notes" / "lm-531.md").read_text()


def test_rename_is_called_source_breaking_with_no_wire_change():
    assert "source-breaking" in NOTES
    assert "no wire change" in NOTES
    assert "`mid` → `price`" in NOTES


def test_names_every_consumer_repo():
    for repo in ("price-service-rust", "valuation-service", "ledger-service", "ui-service",
                 "broker-service", "market-data-inputs"):
        assert f"- `{repo}`" in NOTES, repo


def test_json_readers_must_rename():
    assert "JSON readers must rename the key `mid` → `price`" in NOTES
    assert "toObject()" in NOTES


def test_names_the_new_wrapper_getters_and_kind():
    for name in ("getRawPrice()", "get_raw_price()", "try_raw_price()", "`PRICE`", "PriceKind::Price"):
        assert name in NOTES, name
