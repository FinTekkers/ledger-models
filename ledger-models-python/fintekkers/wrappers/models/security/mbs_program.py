"""Agency MBS program conventions (LM-588): payment delay, record-date rule
and day count per MbsProgramProto, read from the mbs_program_conventions
section of ledger-models-protos/hierarchy.json. Same rules in Java / Rust /
Python / JS-TS. See docs/adr/mbs_program_conventions.md.

A broken section raises InvalidRegistryError on first use, like day_count. A
lookup for an unset, unknown or unlisted program raises ModelValidationError
on mbs_extension.program; nothing falls back to agency, bond conventions or
default_day_count.
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from types import MappingProxyType
from typing import Any, Mapping, Optional

from fintekkers.models.security.day_count_convention_pb2 import DayCountConventionProto
from fintekkers.models.security.mbs_program_pb2 import MbsProgramProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.wrappers.models.errors import InvalidRegistryError, ModelValidationError, violation
from fintekkers.wrappers.models.security import product_hierarchy

_SECTION = "mbs_program_conventions"
_FIELDS = frozenset({"payment_delay_days", "record_date_rule", "day_count"})
RECORD_DATE_RULES = frozenset({"LAST_BUSINESS_DAY_PRIOR_MONTH"})
_UNKNOWN_PROGRAM = MbsProgramProto.Name(MbsProgramProto.UNKNOWN_MBS_PROGRAM)
_UNKNOWN_DAY_COUNT = DayCountConventionProto.Name(DayCountConventionProto.UNKNOWN_DAY_COUNT)


@dataclass(frozen=True)
class MbsProgramConvention:
    """One program's conventions. payment_delay_days counts from the first day
    of the pool month to the payment date; day_count is a
    DayCountConventionProto value."""

    payment_delay_days: int
    record_date_rule: str
    day_count: int


def parse_mbs_program_conventions(section: Any) -> Mapping[int, MbsProgramConvention]:
    """Parses and checks an mbs_program_conventions section: MbsProgramProto
    value -> convention, read-only. Raises InvalidRegistryError when the
    section is missing (None) or not an object, a key is not an
    MbsProgramProto name or is UNKNOWN_MBS_PROGRAM, or a row is not exactly
    payment_delay_days (a positive integer), record_date_rule (a known rule)
    and day_count (a DayCountConventionProto name other than
    UNKNOWN_DAY_COUNT). A missing row is not an error here: its lookup is."""
    if section is None:
        raise _bad("section missing from hierarchy.json")
    if not isinstance(section, dict):
        raise _bad("section must be an object")
    table = {}
    for name, row in section.items():
        if name not in MbsProgramProto.keys() or name == _UNKNOWN_PROGRAM:
            raise _bad(f"key '{name}' is not an MbsProgramProto program")
        table[MbsProgramProto.Value(name)] = _row(name, row)
    return MappingProxyType(table)


def _row(name: str, row: Any) -> MbsProgramConvention:
    if not isinstance(row, dict):
        raise _bad(f"row {name} must be an object")
    if set(row) != _FIELDS:
        raise _bad(f"row {name} must have exactly the fields {sorted(_FIELDS)}, got {sorted(row)}")
    delay = row["payment_delay_days"]
    if isinstance(delay, bool) or not isinstance(delay, int) or delay <= 0:
        raise _bad(f"row {name} payment_delay_days {delay!r} is not a positive whole number")
    rule = row["record_date_rule"]
    if not isinstance(rule, str) or rule not in RECORD_DATE_RULES:
        raise _bad(f"row {name} record_date_rule {rule!r} is not one of {sorted(RECORD_DATE_RULES)}")
    day_count = row["day_count"]
    if not isinstance(day_count, str) or day_count not in DayCountConventionProto.keys() \
            or day_count == _UNKNOWN_DAY_COUNT:
        raise _bad(f"row {name} day_count {day_count!r} is not a DayCountConventionProto name "
                   f"other than {_UNKNOWN_DAY_COUNT}")
    return MbsProgramConvention(delay, rule, DayCountConventionProto.Value(day_count))


@lru_cache(maxsize=1)
def shipped() -> Mapping[int, MbsProgramConvention]:
    """The shipped mbs_program_conventions section, parsed and checked on first use."""
    return parse_mbs_program_conventions(product_hierarchy.registry_section(_SECTION))


def convention_for(program: int, table: Optional[Mapping[int, MbsProgramConvention]] = None) -> MbsProgramConvention:
    """The conventions for an MbsProgramProto value, from `table` or the
    shipped section. Raises ModelValidationError on mbs_extension.program when
    the program is UNKNOWN_MBS_PROGRAM (unset), a number this build does not
    know, or has no row."""
    table = shipped() if table is None else table
    if program == MbsProgramProto.UNKNOWN_MBS_PROGRAM:
        raise _invalid("mbs_extension.program", "program is required (got UNKNOWN_MBS_PROGRAM)")
    if program not in MbsProgramProto.values():
        raise _invalid("mbs_extension.program", f"program {program} is a value this build does not know")
    if program not in table:
        raise _invalid("mbs_extension.program",
                       f"program {MbsProgramProto.Name(program)} has no row in hierarchy.json {_SECTION}")
    return table[program]


def convention_for_security(security: Optional[SecurityProto],
                            table: Optional[Mapping[int, MbsProgramConvention]] = None) -> MbsProgramConvention:
    """The conventions for the security's mbs_extension.program. Raises
    ModelValidationError on mbs_extension when the security is missing, is
    not MORTGAGE_BACKED or has no mbs_extension, else as convention_for."""
    if security is None:
        raise _invalid("mbs_extension", "security is required")
    if security.product_type != ProductTypeProto.MORTGAGE_BACKED:
        raise _invalid("mbs_extension", f"product_type {security.product_type} is not MORTGAGE_BACKED")
    if not security.HasField("mbs_extension"):
        raise _invalid("mbs_extension", "mbs_extension is required")
    return convention_for(security.mbs_extension.program, table)


def _bad(detail: str) -> InvalidRegistryError:
    return InvalidRegistryError(f"hierarchy.json {_SECTION}: {detail}")


def _invalid(field: str, message: str) -> ModelValidationError:
    return ModelValidationError([violation(field, None, message)])
