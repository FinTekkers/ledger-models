"""LM-604: docs/release-notes/lm-604.md says the mbs input type now lists only
MARKET_VALUE and YIELD_TO_MATURITY, that the 9 other measures answer
NOT_APPLICABLE for MORTGAGE_BACKED, and that there is no wire change.
"""
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
NOTES = (REPO_ROOT / "docs" / "release-notes" / "lm-604.md").read_text()
NARROWED = ("CURRENT_YIELD", "MACAULAY_DURATION", "PRESENT_VALUE", "PRESENT_VALUE_CASHFLOWS", "ACCRUED_INTEREST",
            "CONVEXITY", "DIRTY_PRICE", "MODIFIED_DURATION", "DV01")


def test_mbs_lists_only_the_two_measures():
    assert "The `mbs` input type now lists only `MARKET_VALUE` and `YIELD_TO_MATURITY`" in NOTES
    assert "**No wire change.**" in NOTES


def test_names_not_applicable_for_mortgage_backed():
    assert "`MORTGAGE_BACKED`" in NOTES
    assert "now answer `NOT_APPLICABLE` (was `SUPPORTED`)" in NOTES
    for name in NARROWED:
        assert f"`{name}`" in NOTES, name


def test_flags_service_error_codes_and_catalog_test_scope():
    assert "Service error codes may change." in NOTES
    assert "covers the catalog test only" in NOTES
