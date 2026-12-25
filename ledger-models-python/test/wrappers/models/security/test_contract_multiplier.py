"""LM-686: contract_multiplier is 1 for every non-option and the option's
multiplier for an option; an option with no usable multiplier is the typed
input error. Also: PriceProto.source_reference and ProductInput.option
round-trip through bytes. Parity with Java's ContractMultiplierTest."""
from decimal import Decimal
from uuid import UUID

import pytest

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.price.price_source_pb2 import PriceSourceProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import (
    BondDetailsProto,
    CashDetailsProto,
    EquityDetailsProto,
    OptionDetailsProto,
    SecurityProto,
)
from fintekkers.models.util.decimal_value_pb2 import DecimalValueProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.requests.valuation.product_inputs_pb2 import OptionInput, ProductInput
from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.security.contract_multiplier import OPTION_MULTIPLIER_INVALID, contract_multiplier
from fintekkers.wrappers.models.security.measure_support import MeasureSupport, measure_support
from fintekkers.wrappers.models.security.option_rules import OPTION_MULTIPLIER_MISSING
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal

OPTION_ID = UUID("68600000-0000-4000-8000-000000000001")


def _dec(value: str) -> DecimalValueProto:
    return encode_decimal(Decimal(value))


def _amazon_call(multiplier) -> SecurityProto:
    """The AMZN 265 call expiring 2026-10-16, with `multiplier` (None: unset)."""
    details = OptionDetailsProto(
        option_type=OptionDetailsProto.CALL,
        strike=_dec("265"),
        expiry_date=LocalDateProto(year=2026, month=10, day=16),
        exercise_style=OptionDetailsProto.AMERICAN,
        settlement_type=OptionDetailsProto.PHYSICAL,
        underlier=SecurityProto(is_link=True, uuid=UUIDProto(raw_uuid=bytes(range(16)))),
        root_symbol="AMZN",
        underlier_product_type=ProductTypeProto.COMMON_STOCK,
    )
    if multiplier is not None:
        details.multiplier.CopyFrom(multiplier)
    return SecurityProto(uuid=UUIDProto(raw_uuid=OPTION_ID.bytes), product_type=ProductTypeProto.EQUITY_VANILLA,
                         option_details=details)


@pytest.mark.parametrize("security", [
    SecurityProto(product_type=ProductTypeProto.COMMON_STOCK, equity_details=EquityDetailsProto()),
    SecurityProto(product_type=ProductTypeProto.TREASURY_NOTE, bond_details=BondDetailsProto(face_value=_dec("1000"))),
    SecurityProto(product_type=ProductTypeProto.CURRENCY, cash_details=CashDetailsProto()),
], ids=["equity", "bond", "cash"])
def test_non_option_returns_exactly_one(security):
    m = contract_multiplier(security)
    assert m == 1 and str(m) == "1"


def test_option_returns_its_multiplier():
    assert contract_multiplier(_amazon_call(_dec("100"))) == Decimal("100")
    assert contract_multiplier(_amazon_call(_dec("102"))) == Decimal("102")


def _only_violation_code(security: SecurityProto) -> str:
    # The typed input error, never a state error or an AttributeError.
    with pytest.raises(ModelValidationError) as e:
        contract_multiplier(security)
    assert type(e.value) is ModelValidationError
    assert len(e.value.violations) == 1
    assert e.value.field == "option_details.multiplier"
    assert e.value.object_id == OPTION_ID
    assert e.value.violations[0].message
    return e.value.violations[0].code


def test_option_with_no_multiplier_raises_the_typed_input_error():
    assert _only_violation_code(_amazon_call(None)) == OPTION_MULTIPLIER_MISSING
    assert _only_violation_code(_amazon_call(DecimalValueProto())) == OPTION_MULTIPLIER_MISSING
    # An option product type with no option_details.
    no_details = _amazon_call(_dec("100"))
    no_details.ClearField("option_details")
    assert _only_violation_code(no_details) == OPTION_MULTIPLIER_MISSING


@pytest.mark.parametrize("value", ["0", "0.00", "-100"])
def test_zero_or_negative_multiplier_raises_the_same_typed_input_error(value):
    assert _only_violation_code(_amazon_call(_dec(value))) == OPTION_MULTIPLIER_INVALID


def test_source_reference_round_trips():
    price = PriceProto(price=_dec("1.42"), price_source=PriceSourceProto.QUOTE, source_reference="broker ticket 4417")
    back = PriceProto.FromString(price.SerializeToString())
    assert back.HasField("source_reference")
    assert back.source_reference == "broker ticket 4417"
    assert back == price


def test_no_source_reference_reads_as_unset():
    back = PriceProto.FromString(PriceProto(price=_dec("1.42")).SerializeToString())
    assert not back.HasField("source_reference")


def test_option_input_round_trips():
    product_input = ProductInput(option=OptionInput(security=_amazon_call(_dec("100")), unit_price=_dec("1.42")))
    back = ProductInput.FromString(product_input.SerializeToString())
    assert back.WhichOneof("input") == "option"
    assert str(decode_decimal(back.option.unit_price)) == "1.42"
    assert back == product_input


def test_equity_vanilla_supports_market_value_only():
    # LM-686: MARKET_VALUE applies to OPTION (valuation-service VS-258).
    assert measure_support(MeasureProto.MARKET_VALUE, ProductTypeProto.EQUITY_VANILLA) is MeasureSupport.SUPPORTED
    assert measure_support(MeasureProto.YIELD_TO_MATURITY,
                           ProductTypeProto.EQUITY_VANILLA) is MeasureSupport.NOT_APPLICABLE
