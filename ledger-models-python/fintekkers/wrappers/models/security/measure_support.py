"""Whether the catalog supports a measure for a leaf product type (LM-521).
Read from the packaged catalog/measures.json alone: each entry's applies_to,
implemented and not_implemented_for fields. There is no measure list in code.
Same rule in Java / Rust / Python / JS-TS. See docs/adr/measure_support.md.

- applies_to names neither the product type nor one of its ancestors in
  hierarchy.json: NOT_APPLICABLE, even when the entry is also implemented false.
- Otherwise implemented false: NOT_IMPLEMENTED.
- Otherwise not_implemented_for names the product type or one of its
  ancestors: NOT_IMPLEMENTED (LM-595). applies_to alone does not mean
  supported.
- Otherwise SUPPORTED.

computed_by is ignored: an input measure such as DIRECTED_QUANTITY is
SUPPORTED. SUPPORTED means the catalog lists the measure as implemented for the
product type, not that valuation-service computes it.
"""

from __future__ import annotations

from enum import Enum
from typing import Any, Dict, List, Optional

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.wrappers.models.errors import InvalidRegistryError, ModelValidationError, violation
from fintekkers.wrappers.models.security import product_hierarchy
from fintekkers.wrappers.models.security.product_inputs import (
    _applies_to_any,
    _lineage,
    _not_implemented_for_any,
    _shipped_measures,
)

REASON_NOT_IMPLEMENTED = "not implemented"
REASON_NOT_APPLICABLE = "not applicable"


class MeasureSupport(Enum):
    """What the catalog says about a measure for a leaf product type."""

    SUPPORTED = "SUPPORTED"
    NOT_IMPLEMENTED = "NOT_IMPLEMENTED"
    NOT_APPLICABLE = "NOT_APPLICABLE"

    @property
    def reason(self) -> Optional[str]:
        """REASON_NOT_IMPLEMENTED or REASON_NOT_APPLICABLE; None for SUPPORTED."""
        if self is MeasureSupport.NOT_IMPLEMENTED:
            return REASON_NOT_IMPLEMENTED
        if self is MeasureSupport.NOT_APPLICABLE:
            return REASON_NOT_APPLICABLE
        return None

    def __str__(self) -> str:
        """The reason text, or "supported" for SUPPORTED (as Rust Display)."""
        return self.reason or "supported"


def measure_support(measure: int, product_type: int) -> MeasureSupport:
    """The catalog's status of the MeasureProto `measure` for the leaf
    ProductTypeProto `product_type`. Raises ModelValidationError with one
    violation on `product_type` when it is not a leaf of hierarchy.json, or on
    `measure` when it is not a MeasureProto value. Raises InvalidRegistryError
    when the measure has no catalog entry or the entry is malformed."""
    return _measure_support_in(_shipped_measures(), measure, product_type)


def _measure_support_in(measures: List[Dict[str, Any]], measure: int, product_type: int) -> MeasureSupport:
    """measure_support over a given `measures` list."""
    leaf = _name(ProductTypeProto, product_type)
    if leaf is None or leaf not in product_hierarchy.all_product_types() or product_hierarchy.descendants_of(leaf):
        raise ModelValidationError([violation(
            "product_type", None, f"{leaf or product_type} is not a leaf product type in hierarchy.json")])
    name = _name(MeasureProto, measure)
    if name is None:
        raise ModelValidationError([violation("measure", None, f"{measure} is not a MeasureProto value")])
    entry = next((m for m in measures if m.get("name") == name), None)
    if entry is None:
        raise InvalidRegistryError(f"catalog/measures.json has no entry for {name}")
    lineage = _lineage(leaf)
    # Checked before applies_to, so a malformed not_implemented_for always fails.
    not_implemented = _not_implemented_for_any(entry, lineage)
    if not _applies_to_any(entry, lineage):
        return MeasureSupport.NOT_APPLICABLE
    implemented = entry.get("implemented")
    if implemented is True:
        return MeasureSupport.NOT_IMPLEMENTED if not_implemented else MeasureSupport.SUPPORTED
    if implemented is False:
        return MeasureSupport.NOT_IMPLEMENTED
    raise InvalidRegistryError(f"catalog/measures.json: 'implemented' must be a boolean in {name}")


def _name(enum: Any, value: int) -> Optional[str]:
    try:
        return enum.Name(value)
    except ValueError:
        return None
