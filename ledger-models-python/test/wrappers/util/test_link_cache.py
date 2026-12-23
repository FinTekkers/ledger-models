"""Unit tests for LinkCache (Python mirror of Java common.util.LinkCacheTest).

Validates asOf-keyed get, TTL bounding for null-asOf reads, newest-wins
put merge, evict/clear, singleton isolation.
"""

from __future__ import annotations

import time
from datetime import datetime, timezone, timedelta
from uuid import uuid4

import pytest

from fintekkers.wrappers.util import link_cache as lc


# ---------- Fresh-cache fixture: clear the four shared singletons. ----------

@pytest.fixture(autouse=True)
def _clear_caches():
    lc.SECURITY.clear()
    lc.PORTFOLIO.clear()
    lc.PRICE.clear()
    lc.TRANSACTION.clear()
    yield
    lc.SECURITY.clear()
    lc.PORTFOLIO.clear()
    lc.PRICE.clear()
    lc.TRANSACTION.clear()


def _ts(seconds_offset: float = 0.0) -> datetime:
    return datetime(2026, 1, 1, tzinfo=timezone.utc) + timedelta(seconds=seconds_offset)


# ---------- A. Basic get/put ----------

def test_get_on_empty_cache_returns_none():
    assert lc.SECURITY.get(uuid4(), _ts()) is None


def test_put_then_get_with_matching_asof_returns_value():
    uuid = uuid4()
    as_of = _ts()
    lc.SECURITY.put(uuid, "sentinel", as_of)
    assert lc.SECURITY.get(uuid, as_of) == "sentinel"


def test_get_with_different_asof_returns_none():
    uuid = uuid4()
    lc.SECURITY.put(uuid, "v1", _ts(0))
    assert lc.SECURITY.get(uuid, _ts(10)) is None


# ---------- B. Null as_of semantics ----------

def test_null_asof_within_ttl_returns_value():
    cache = lc.LinkCache(ttl_for_latest_seconds=60.0)
    uuid = uuid4()
    cache.put(uuid, "v1", _ts())
    assert cache.get(uuid, None) == "v1"


def test_null_asof_past_ttl_returns_none():
    cache = lc.LinkCache(ttl_for_latest_seconds=0.05)
    uuid = uuid4()
    cache.put(uuid, "v1", _ts())
    time.sleep(0.1)
    assert cache.get(uuid, None) is None


def test_non_null_asof_is_not_subject_to_ttl():
    cache = lc.LinkCache(ttl_for_latest_seconds=0.05)
    uuid = uuid4()
    as_of = _ts()
    cache.put(uuid, "v1", as_of)
    time.sleep(0.1)
    # Bitemporal: history doesn't change, exact-asOf reads never expire.
    assert cache.get(uuid, as_of) == "v1"


# ---------- C. Newest-wins put merge ----------

def test_put_with_older_asof_does_not_overwrite_newer():
    uuid = uuid4()
    lc.SECURITY.put(uuid, "newer", _ts(100))
    lc.SECURITY.put(uuid, "older", _ts(50))
    assert lc.SECURITY.get(uuid, _ts(100)) == "newer"
    # The older put didn't displace; reading at the older as_of is a miss.
    assert lc.SECURITY.get(uuid, _ts(50)) is None


def test_put_with_newer_asof_replaces_older():
    uuid = uuid4()
    lc.SECURITY.put(uuid, "older", _ts(50))
    lc.SECURITY.put(uuid, "newer", _ts(100))
    assert lc.SECURITY.get(uuid, _ts(100)) == "newer"


# ---------- D. Evict & clear ----------

def test_evict_removes_entry():
    uuid = uuid4()
    lc.SECURITY.put(uuid, "v1", _ts())
    lc.SECURITY.evict(uuid)
    assert lc.SECURITY.get(uuid, _ts()) is None


def test_clear_empties_cache():
    lc.SECURITY.put(uuid4(), "a", _ts())
    lc.SECURITY.put(uuid4(), "b", _ts())
    lc.SECURITY.clear()
    assert lc.SECURITY.size() == 0


# ---------- E. Singleton isolation ----------

def test_singletons_have_independent_state():
    uuid = uuid4()
    lc.SECURITY.put(uuid, "sec", _ts())
    assert lc.PORTFOLIO.get(uuid, _ts()) is None
    assert lc.PRICE.get(uuid, _ts()) is None
    assert lc.TRANSACTION.get(uuid, _ts()) is None


# ---- F. LRU bound ----

def test_lru_capacity_evicts_least_recently_used():
    cache = lc.LinkCache(ttl_for_latest_seconds=60.0, max_entries=3)
    u1, u2, u3, u4 = uuid4(), uuid4(), uuid4(), uuid4()
    as_of = _ts()
    cache.put(u1, "v1", as_of)
    cache.put(u2, "v2", as_of)
    cache.put(u3, "v3", as_of)
    assert cache.size() == 3

    # Touch u1 to make it MRU again.
    assert cache.get(u1, as_of) == "v1"

    # u4 forces eviction of u2 (now LRU since u1 was touched, u3 was last put).
    cache.put(u4, "v4", as_of)
    assert cache.size() == 3
    assert cache.get(u1, as_of) == "v1"
    assert cache.get(u2, as_of) is None, "u2 should have been evicted"
    assert cache.get(u3, as_of) == "v3"
    assert cache.get(u4, as_of) == "v4"


def test_invalid_max_entries_raises():
    import pytest as _pt
    with _pt.raises(ValueError, match="max_entries"):
        lc.LinkCache(max_entries=0)
    with _pt.raises(ValueError, match="max_entries"):
        lc.LinkCache(max_entries=-5)


# ---------- get_exact (bulk LinkResolver shortcut, LM-680) ----------

def test_get_exact_hits_on_matching_asof():
    uuid = uuid4()
    lc.SECURITY.put(uuid, "v1", _ts(0))
    assert lc.SECURITY.get_exact(uuid, _ts(0)) == "v1"


def test_get_exact_misses_on_different_asof():
    uuid = uuid4()
    lc.SECURITY.put(uuid, "v1", _ts(0))
    assert lc.SECURITY.get_exact(uuid, _ts(10)) is None


def test_get_exact_null_read_misses_dated_entry():
    uuid = uuid4()
    lc.SECURITY.put(uuid, "v1", _ts(0))
    assert lc.SECURITY.get(uuid, None) == "v1"  # `get` stays "latest acceptable"
    assert lc.SECURITY.get_exact(uuid, None) is None


def test_get_exact_dated_read_misses_null_entry():
    uuid = uuid4()
    lc.SECURITY.put(uuid, "v1", None)
    assert lc.SECURITY.get_exact(uuid, _ts(0)) is None


def test_get_exact_null_on_null_hits_within_ttl():
    cache = lc.LinkCache(ttl_for_latest_seconds=60.0)
    uuid = uuid4()
    cache.put(uuid, "v1", None)
    assert cache.get_exact(uuid, None) == "v1"


def test_get_exact_null_on_null_respects_ttl():
    cache = lc.LinkCache(ttl_for_latest_seconds=-1.0)  # every entry already past TTL
    uuid = uuid4()
    cache.put(uuid, "v1", None)
    assert cache.get_exact(uuid, None) is None
