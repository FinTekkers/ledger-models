"""Option contract rules (LM-685, docs/adr/option_contract.md): Python
counterpart of Java's OptionRules. Pure: proto in, violations out, no calls.

`violations` runs only for an option: option_details set, or product_type a
descendant of OPTION in hierarchy.json. Every other security gets an empty
list. Each violation carries a stable `code`, the same in all four languages
(test-fixtures/golden/lm-685.json). `security_rules.validate` calls it.

`build_osi_symbol` builds the OCC OSI symbol from the contract fields:
root_symbol padded to 6, expiry YYMMDD, C or P, strike x 1000 in 8 digits,
e.g. "AMZN  261016C00265000". Decimal maths only, never a float.
"""

import re
from datetime import date
from decimal import Decimal
from typing import Optional
from uuid import UUID

from fintekkers.models.security.identifier.identifier_type_pb2 import IdentifierTypeProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import OptionDetailsProto, SecurityProto
from fintekkers.models.util.decimal_value_pb2 import DecimalValueProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.requests.util.errors.field_violation_pb2 import FieldViolationProto
from fintekkers.wrappers.models.errors import ModelValidationError, violation
from fintekkers.wrappers.models.security.product_hierarchy import is_descendant_of
from fintekkers.wrappers.models.util.decimal import decode_decimal, is_decimal_set

PRODUCT_TYPE = "product_type"
OPTION_DETAILS = "option_details"
OPTION_TYPE = "option_details.option_type"
STRIKE = "option_details.strike"
EXPIRY_DATE = "option_details.expiry_date"
MULTIPLIER = "option_details.multiplier"
ROOT_SYMBOL = "option_details.root_symbol"
UNDERLIER = "option_details.underlier"
UNDERLIER_PRODUCT_TYPE = "option_details.underlier_product_type"

OPTION_DETAILS_MISSING = "OPTION_DETAILS_MISSING"
OPTION_PRODUCT_TYPE_MISMATCH = "OPTION_PRODUCT_TYPE_MISMATCH"
OPTION_TYPE_MISSING = "OPTION_TYPE_MISSING"
OPTION_STRIKE_INVALID = "OPTION_STRIKE_INVALID"
OPTION_EXPIRY_MISSING = "OPTION_EXPIRY_MISSING"
OPTION_MULTIPLIER_MISSING = "OPTION_MULTIPLIER_MISSING"
OPTION_MULTIPLIER_NOT_100 = "OPTION_MULTIPLIER_NOT_100"
OPTION_ROOT_INVALID = "OPTION_ROOT_INVALID"
OPTION_ROOT_ADJUSTED = "OPTION_ROOT_ADJUSTED"
OPTION_UNDERLIER_MISSING = "OPTION_UNDERLIER_MISSING"
OPTION_UNDERLIER_TYPE_MISSING = "OPTION_UNDERLIER_TYPE_MISSING"
OPTION_UNDERLIER_INDEX = "OPTION_UNDERLIER_INDEX"
OPTION_UNDERLIER_FX = "OPTION_UNDERLIER_FX"
OPTION_UNDERLIER_UNSUPPORTED = "OPTION_UNDERLIER_UNSUPPORTED"
OPTION_OSI_MISMATCH = "OPTION_OSI_MISMATCH"

SUPPORTED_UNDERLIERS = ("COMMON_STOCK", "ADR", "ETF")
FX_UNDERLIERS = ("CURRENCY", "FX_SPOT")
# OCC root: 1 to 6 characters, letters then optional digits. A digit marks
# an adjusted contract (e.g. AMZN1).
_ROOT = re.compile(r"[A-Z]+[0-9]*")
_ROOT_MAX = 6
# strike x 1000 fills 8 OSI digits.
_STRIKE_MILLI_MAX = 99_999_999


def identifier_field(index: int) -> str:
    """The path of one identifier's value, e.g. `identifiers[0].identifier_value`."""
    return f"identifiers[{index}].identifier_value"


def is_option(proto: SecurityProto) -> bool:
    """True when option_details is set or product_type is under OPTION."""
    return proto.WhichOneof("non_bond_details") == "option_details" or is_descendant_of(
        _name_of(proto.product_type), "OPTION")


def violations(proto: SecurityProto, object_id: Optional[UUID]) -> list[FieldViolationProto]:
    """Every option rule violation, in rule order; empty for a non-option."""
    if not is_option(proto):
        return []
    if proto.WhichOneof("non_bond_details") != "option_details":
        return [violation(OPTION_DETAILS, object_id,
                          f"option_details is required for product_type {_name_of(proto.product_type)}",
                          OPTION_DETAILS_MISSING)]
    out: list[FieldViolationProto] = []
    option = proto.option_details

    product_type = _name_of(proto.product_type)
    if proto.product_type != ProductTypeProto.PRODUCT_TYPE_UNKNOWN and not is_descendant_of(product_type, "OPTION"):
        out.append(violation(PRODUCT_TYPE, object_id,
                             f"product_type must be an option type such as EQUITY_VANILLA when option_details "
                             f"is set: product_type={product_type}", OPTION_PRODUCT_TYPE_MISMATCH))

    osi_inputs_valid = True
    if _option_type_letter(option) is None:
        osi_inputs_valid = False
        out.append(violation(OPTION_TYPE, object_id, "option_type must be CALL or PUT", OPTION_TYPE_MISSING))
    if _strike_milli(option) is None:
        osi_inputs_valid = False
        out.append(violation(STRIKE, object_id,
                             "strike must be a price per share above 0 and below 100000 with at most 3 "
                             f"decimal places: strike={_decimal_text(option, 'strike')}", OPTION_STRIKE_INVALID))
    if _expiry(option) is None:
        osi_inputs_valid = False
        out.append(violation(EXPIRY_DATE, object_id, "expiry_date is required and must be a valid date",
                             OPTION_EXPIRY_MISSING))

    if not option.HasField("multiplier") or not is_decimal_set(option.multiplier):
        out.append(violation(MULTIPLIER, object_id,
                             "multiplier is required: shares per contract, 100 for a listed US equity option",
                             OPTION_MULTIPLIER_MISSING))
    elif _decimal_or_none(option.multiplier) != 100:
        out.append(violation(MULTIPLIER, object_id,
                             f"multiplier must be 100 shares per contract: multiplier="
                             f"{_decimal_text(option, 'multiplier')}", OPTION_MULTIPLIER_NOT_100))

    root = option.root_symbol
    if not _root_is_valid(root):
        osi_inputs_valid = False
        out.append(violation(ROOT_SYMBOL, object_id,
                             f"root_symbol must be 1 to 6 characters, A-Z then optional digits: root_symbol={root!r}",
                             OPTION_ROOT_INVALID))
    elif root[-1].isdigit():
        osi_inputs_valid = False
        out.append(violation(ROOT_SYMBOL, object_id,
                             f"root_symbol ends in a digit, which marks an adjusted contract; adjusted options "
                             f"are not supported: root_symbol={root}", OPTION_ROOT_ADJUSTED))

    if not option.HasField("underlier") or len(option.underlier.uuid.raw_uuid) != 16:
        out.append(violation(UNDERLIER, object_id, "underlier is required: a link with a 16-byte uuid",
                             OPTION_UNDERLIER_MISSING))
    underlier_type = _underlier_type_violation(option, object_id)
    if underlier_type is not None:
        out.append(underlier_type)

    # The OSI check runs only when every OSI input passed its own rule.
    symbol = build_osi_symbol(option) if osi_inputs_valid else None
    if symbol is not None:
        for i, identifier in enumerate(proto.identifiers):
            if identifier.identifier_type == IdentifierTypeProto.OSI and identifier.identifier_value != symbol:
                out.append(violation(identifier_field(i), object_id,
                                     f"OSI identifier must equal the symbol built from option_details: "
                                     f"identifier={identifier.identifier_value!r}, built={symbol!r}",
                                     OPTION_OSI_MISMATCH))
    return out


def build_osi_symbol(option: OptionDetailsProto) -> Optional[str]:
    """The OSI symbol, e.g. "AMZN  261016C00265000", or None when an input
    is missing or invalid (option_type, strike, expiry_date, root_symbol).
    An adjusted root (AMZN1) still builds. Never raises."""
    letter = _option_type_letter(option)
    milli = _strike_milli(option)
    expiry = _expiry(option)
    root = option.root_symbol
    if letter is None or milli is None or expiry is None or not _root_is_valid(root):
        return None
    return f"{root.ljust(_ROOT_MAX)}{expiry.year % 100:02d}{expiry.month:02d}{expiry.day:02d}{letter}{milli:08d}"


def _underlier_type_violation(option: OptionDetailsProto, object_id: Optional[UUID]) -> Optional[FieldViolationProto]:
    value = option.underlier_product_type
    if value == ProductTypeProto.PRODUCT_TYPE_UNKNOWN:
        return violation(UNDERLIER_PRODUCT_TYPE, object_id,
                         "underlier_product_type is required: COMMON_STOCK, ADR or ETF", OPTION_UNDERLIER_TYPE_MISSING)
    name = _name_of(value)
    if name in SUPPORTED_UNDERLIERS:
        return None
    if is_descendant_of(name, "INDEX"):
        return violation(UNDERLIER_PRODUCT_TYPE, object_id,
                         f"index options are not supported: underlier_product_type={name}", OPTION_UNDERLIER_INDEX)
    if name in FX_UNDERLIERS:
        return violation(UNDERLIER_PRODUCT_TYPE, object_id,
                         f"FX options are not supported: underlier_product_type={name}", OPTION_UNDERLIER_FX)
    return violation(UNDERLIER_PRODUCT_TYPE, object_id,
                     f"underlier_product_type must be COMMON_STOCK, ADR or ETF: underlier_product_type={name}",
                     OPTION_UNDERLIER_UNSUPPORTED)


def _option_type_letter(option: OptionDetailsProto) -> Optional[str]:
    if option.option_type == OptionDetailsProto.CALL:
        return "C"
    if option.option_type == OptionDetailsProto.PUT:
        return "P"
    return None


def _strike_milli(option: OptionDetailsProto) -> Optional[int]:
    """strike x 1000 as an exact int, or None when the strike is unset, not a
    valid decimal, not above 0, has more than 3 decimal places of value, or
    is 100000 or more."""
    if not option.HasField("strike"):
        return None
    strike = _decimal_or_none(option.strike)
    if strike is None or strike <= 0:
        return None
    # Integer maths on the digits: Decimal arithmetic would round at the
    # context precision.
    _, digits, exponent = strike.as_tuple()
    unscaled = int("".join(map(str, digits)))
    shift = exponent + 3
    if shift >= 0:
        if shift > 8:
            return None
        milli = unscaled * 10 ** shift
    else:
        divisor = 10 ** -shift
        if unscaled % divisor != 0:
            return None
        milli = unscaled // divisor
    return milli if milli <= _STRIKE_MILLI_MAX else None


def _expiry(option: OptionDetailsProto) -> Optional[date]:
    if not option.HasField("expiry_date"):
        return None
    return _date_of(option.expiry_date)


def _date_of(proto: LocalDateProto) -> Optional[date]:
    """The date, or None when it is invalid: a year outside 1-9999, or a
    month or day that does not exist."""
    if not 1 <= proto.year <= 9999:
        return None
    try:
        return date(proto.year, proto.month, proto.day)
    except ValueError:
        return None


def _root_is_valid(root: str) -> bool:
    return 1 <= len(root) <= _ROOT_MAX and _ROOT.fullmatch(root) is not None


def _decimal_or_none(proto: DecimalValueProto) -> Optional[Decimal]:
    if not is_decimal_set(proto):
        return None
    try:
        return decode_decimal(proto)
    except ModelValidationError:
        return None


def _decimal_text(option: OptionDetailsProto, field: str) -> str:
    if not option.HasField(field) or not is_decimal_set(getattr(option, field)):
        return "unset"
    value = _decimal_or_none(getattr(option, field))
    return "invalid" if value is None else f"{value:f}"


def _name_of(value: int) -> str:
    """The ProductTypeProto name, or the number as text when it has none."""
    try:
        return ProductTypeProto.Name(value)
    except ValueError:
        return str(value)
