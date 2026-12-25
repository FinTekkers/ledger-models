"""The contract multiplier (LM-686, docs/adr/option_contract.md): Python
counterpart of Java's ContractMultiplier, the same in all four languages.

`contract_multiplier` is the only code that reads
OptionDetailsProto.multiplier for maths; callers (the cash leg, realised P&L
and valuation) multiply by what it returns, and no other code multiplies by
the multiplier.

- Not an option (`option_rules.is_option` false): exactly Decimal(1).
- An option: option_details.multiplier, shares per contract, e.g. 100.
- An option whose multiplier is unset: ModelValidationError with one
  violation on option_details.multiplier, code OPTION_MULTIPLIER_MISSING.
  Zero, negative or undecodable: the same, with code
  OPTION_MULTIPLIER_INVALID. Never a guessed 100.
"""

from decimal import Decimal
from typing import Optional
from uuid import UUID

from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.wrappers.models.errors import ModelValidationError, violation
from fintekkers.wrappers.models.security import option_rules
from fintekkers.wrappers.models.util.decimal import decode_decimal, is_decimal_set

OPTION_MULTIPLIER_INVALID = "OPTION_MULTIPLIER_INVALID"


def contract_multiplier(security: SecurityProto) -> Decimal:
    """The multiplier for `security`: 1 for a non-option, the option's
    multiplier for an option."""
    if not option_rules.is_option(security):
        return Decimal(1)
    object_id = _object_id_of(security)
    has_details = security.WhichOneof("non_bond_details") == "option_details"
    option = security.option_details
    if not has_details or not option.HasField("multiplier") or not is_decimal_set(option.multiplier):
        raise _invalid(object_id, "multiplier is required for an option: shares per contract, e.g. 100",
                       option_rules.OPTION_MULTIPLIER_MISSING)
    try:
        multiplier = decode_decimal(option.multiplier)
    except ModelValidationError as e:
        raise _invalid(object_id, f"multiplier is not a valid decimal: {e}", OPTION_MULTIPLIER_INVALID) from e
    if multiplier <= 0:
        raise _invalid(object_id, f"multiplier must be positive: multiplier={multiplier}", OPTION_MULTIPLIER_INVALID)
    return multiplier


def _invalid(object_id: Optional[UUID], message: str, code: str) -> ModelValidationError:
    return ModelValidationError([violation(option_rules.MULTIPLIER, object_id, message, code)])


def _object_id_of(security: SecurityProto) -> Optional[UUID]:
    """The security's UUID, or None when it has none or it is not 16 bytes."""
    if not security.HasField("uuid") or len(security.uuid.raw_uuid) != 16:
        return None
    return UUID(bytes=security.uuid.raw_uuid)
