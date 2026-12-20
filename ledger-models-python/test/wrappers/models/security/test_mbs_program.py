"""LM-588: MBS pool-month metrics and program conventions. MbsProgramProto,
MbsExtensionProto.program, hierarchy.json mbs_program_conventions and the
mbs_program loader. Parity with Java MbsProgramsTest, JS mbs_program.test.ts
and Rust mbs_program_test.rs.

Expected values are the LM-588 metric's literals and
ledger-models-protos/fixtures/mbs_program_cases.json, never the code under
test.
"""
import json
from pathlib import Path

import pytest

from fintekkers.models.security.bond.agency_pb2 import AgencyProto
from fintekkers.models.security.day_count_convention_pb2 import DayCountConventionProto
from fintekkers.models.security.mbs_program_pb2 import MbsProgramProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_metric_type_pb2 import SecurityMetricTypeProto
from fintekkers.models.security.security_pb2 import MbsExtensionProto, SecurityProto
from fintekkers.wrappers.models.errors import InvalidRegistryError, ModelValidationError
from fintekkers.wrappers.models.security import day_count as DC
from fintekkers.wrappers.models.security import mbs_program as MP
from fintekkers.wrappers.models.security.mortgage_backed_security import MortgageBackedSecurity

PROTOS = next(p for p in Path(__file__).resolve().parents
              if (p / "ledger-models-protos" / "hierarchy.json").exists()) / "ledger-models-protos"


def _read(path: Path):
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def _mbs(**ext) -> SecurityProto:
    return SecurityProto(product_type=ProductTypeProto.MORTGAGE_BACKED, mbs_extension=MbsExtensionProto(**ext))


def _row(delay: int, day_count: str = "THIRTY_360_US") -> dict:
    return {"payment_delay_days": delay, "record_date_rule": "LAST_BUSINESS_DAY_PRIOR_MONTH", "day_count": day_count}


def _assert_input_error(lookup, field: str):
    with pytest.raises(ModelValidationError) as e:
        lookup()
    assert e.value.field == field


# ---------- metric 2: delays, record rule and 30/360 for all five ----------

@pytest.mark.parametrize("program,delay", [
    ("UMBS", 55), ("FNMA", 55), ("FHLMC_GOLD", 45), ("GNMA_I", 45), ("GNMA_II", 50),
])
def test_shipped_table_has_the_metric_literals(program, delay):
    c = MP.convention_for(MbsProgramProto.Value(program))
    assert c.payment_delay_days == delay
    assert c.record_date_rule == "LAST_BUSINESS_DAY_PRIOR_MONTH"
    assert c.day_count == DayCountConventionProto.THIRTY_360_US


def test_shipped_table_matches_the_golden_cases():
    cases = _read(PROTOS / "fixtures" / "mbs_program_cases.json")["cases"]
    assert len(cases) == 5
    for case in cases:
        c = MP.convention_for(MbsProgramProto.Value(case["program"]))
        assert (c.payment_delay_days, c.record_date_rule, c.day_count) == (
            case["payment_delay_days"], case["record_date_rule"], DayCountConventionProto.Value(case["day_count"]))


def test_every_program_has_a_row_and_there_are_exactly_five():
    table = MP.shipped()
    for name in MbsProgramProto.keys():
        if name != "UNKNOWN_MBS_PROGRAM":
            assert MbsProgramProto.Value(name) in table, name
    assert len(table) == 5


# ---------- metric 3: MORTGAGE_BACKED default day count ----------

def test_mortgage_backed_default_is_thirty_360_and_agrees_with_every_row():
    assert _read(PROTOS / "hierarchy.json")["default_day_count"]["MORTGAGE_BACKED"] == "THIRTY_360_US"
    generic = DC.default_day_count_for(SecurityProto(product_type=ProductTypeProto.MORTGAGE_BACKED))
    assert generic == DayCountConventionProto.THIRTY_360_US
    assert {c.day_count for c in MP.shipped().values()} == {generic}


# ---------- metric 4: no program is the typed input error ----------

def test_unset_unknown_and_unrecognised_program_raise_the_input_error():
    # Unset and an explicit UNKNOWN_MBS_PROGRAM are the same wire value in Python.
    _assert_input_error(lambda: MP.convention_for_security(_mbs()), "mbs_extension.program")
    _assert_input_error(lambda: MP.convention_for_security(_mbs(program=MbsProgramProto.UNKNOWN_MBS_PROGRAM)),
                        "mbs_extension.program")
    _assert_input_error(lambda: MP.convention_for_security(_mbs(program=99)), "mbs_extension.program")


@pytest.mark.parametrize("agency", [AgencyProto.GNMA, AgencyProto.FNMA])
def test_agency_is_never_a_fallback(agency):
    security = _mbs(agency=agency)
    _assert_input_error(lambda: MP.convention_for_security(security), "mbs_extension.program")
    _assert_input_error(lambda: MortgageBackedSecurity(security).get_program_convention(), "mbs_extension.program")


def test_not_an_mbs_raises_the_input_error_on_mbs_extension():
    _assert_input_error(lambda: MP.convention_for_security(None), "mbs_extension")
    corp = SecurityProto(product_type=ProductTypeProto.CORP_BOND,
                         mbs_extension=MbsExtensionProto(program=MbsProgramProto.UMBS))
    _assert_input_error(lambda: MP.convention_for_security(corp), "mbs_extension")
    _assert_input_error(lambda: MP.convention_for_security(SecurityProto(product_type=ProductTypeProto.MORTGAGE_BACKED)),
                        "mbs_extension")


# ---------- metric 5: names resolve, and the consumer round trip ----------

def test_pool_metrics_and_programs_resolve_by_name():
    for name, number in {"POOL_FACTOR": 5, "POOL_WAC": 6, "POOL_WAM": 7, "POOL_WALA": 8, "POOL_CPR_1M": 9}.items():
        assert SecurityMetricTypeProto.Value(name) == number
    for name, number in {"UNKNOWN_MBS_PROGRAM": 0, "UMBS": 1, "FNMA": 2, "FHLMC_GOLD": 3, "GNMA_I": 4,
                         "GNMA_II": 5}.items():
        assert MbsProgramProto.Value(name) == number
    assert MbsExtensionProto.DESCRIPTOR.fields_by_name["program"].number == 10


def test_gnma_ii_round_trips_through_the_wire():
    sent = _mbs(agency=AgencyProto.GNMA, program=MbsProgramProto.GNMA_II)
    received = SecurityProto.FromString(sent.SerializeToString())
    c = MP.convention_for_security(received)
    assert c.payment_delay_days == 50
    assert c.day_count == DayCountConventionProto.THIRTY_360_US
    wrapper = MortgageBackedSecurity(received)
    assert wrapper.get_program() == MbsProgramProto.GNMA_II
    assert wrapper.get_program_convention() == c


# ---------- guardrails: data, not constants; a missing row ----------

def test_loader_reads_the_table_not_constants():
    table = MP.parse_mbs_program_conventions({"UMBS": _row(99, "ACT_360")})
    c = MP.convention_for_security(_mbs(program=MbsProgramProto.UMBS), table)
    assert c.payment_delay_days == 99
    assert c.day_count == DayCountConventionProto.ACT_360


def test_a_missing_row_parses_then_fails_on_lookup_as_an_input_error():
    table = MP.parse_mbs_program_conventions({p: _row(45) for p in ["UMBS", "FNMA", "FHLMC_GOLD", "GNMA_I"]})
    assert len(table) == 4
    with pytest.raises(ModelValidationError) as e:
        MP.convention_for_security(_mbs(program=MbsProgramProto.GNMA_II), table)
    assert e.value.field == "mbs_extension.program"
    assert not isinstance(e.value, InvalidRegistryError)


@pytest.mark.parametrize("section", [
    None,
    [],
    {"UNKNOWN_MBS_PROGRAM": _row(55)},
    {"TBA": _row(55)},
    {"UMBS": _row(0)},
    {"UMBS": _row(55, "UNKNOWN_DAY_COUNT")},
    {"UMBS": {**_row(55), "payment_delay_days": 55.5}},
    {"UMBS": {**_row(55), "payment_delay_days": True}},
    {"UMBS": {**_row(55), "record_date_rule": "LAST_DAY"}},
    {"UMBS": {**_row(55), "extra": 1}},
])
def test_a_broken_table_is_a_state_error(section):
    with pytest.raises(InvalidRegistryError):
        MP.parse_mbs_program_conventions(section)
