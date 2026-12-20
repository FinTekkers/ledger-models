"""With CostBasisInput.include_lot_breakdown unset (the default), requests and
responses serialize byte-identical to main before LM-574: a price-only
request, a price-plus-lots request and a response with measure_results and
call_yields. Setting the flag changes the request bytes, so the check can
fail (LM-574, guardrail 3).
"""
from decimal import Decimal

from fintekkers.models.position import measure_pb2, position_util_pb2, tax_lot_pb2
from fintekkers.models.util import local_date_pb2
from fintekkers.requests.valuation import product_inputs_pb2, valuation_request_pb2, valuation_response_pb2
from fintekkers.wrappers.models.util.decimal import encode_decimal

# Serialized on main at 2c95c0f3, before LM-574, from the builders below.
PRICE_ONLY_ON_MAIN = "b2040a0a0812065a0226f76002"
PRICE_PLUS_LOTS_ON_MAIN = (
    "b2043f0a3d12065a0226f76002a2013212170a0708e90f1001180a12045a0227101a065a0226ac600212170a0708e90f1006180f1204"
    "5a0213881a065a0227a66002"
)
RESPONSE_ON_MAIN = (
    "a20142b2043f0a3d12065a0226f76002a2013212170a0708e90f1001180a12045a0227101a065a0226ac600212170a0708e90f1006180f"
    "12045a0213881a065a0227a66002f2010b080412075a030f3bbd6004b204160a0708ee0f1006180f12035a016422065a02019c6004"
)


def _date(year: int, month: int, day: int) -> local_date_pb2.LocalDateProto:
    return local_date_pb2.LocalDateProto(year=year, month=month, day=day)


def _lot(year: int, month: int, day: int, quantity: str, price: str) -> tax_lot_pb2.TaxLotProto:
    return tax_lot_pb2.TaxLotProto(
        open_date=_date(year, month, day), open_quantity=encode_decimal(Decimal(quantity)),
        price=encode_decimal(Decimal(price)),
    )


def _request(cost_basis=None) -> valuation_request_pb2.ValuationRequestProto:
    bond = product_inputs_pb2.BondInput(clean_price=encode_decimal(Decimal("99.75")))
    if cost_basis is not None:
        bond.cost_basis.CopyFrom(cost_basis)
    return valuation_request_pb2.ValuationRequestProto(product_input=product_inputs_pb2.ProductInput(bond=bond))


def _price_only() -> valuation_request_pb2.ValuationRequestProto:
    return _request()


def _lots() -> product_inputs_pb2.CostBasisInput:
    return product_inputs_pb2.CostBasisInput(
        lots=[_lot(2025, 1, 10, "10000", "99.00"), _lot(2025, 6, 15, "5000", "101.50")])


def _price_plus_lots() -> valuation_request_pb2.ValuationRequestProto:
    return _request(_lots())


def _response() -> valuation_response_pb2.ValuationResponseProto:
    return valuation_response_pb2.ValuationResponseProto(
        valuation_request=_price_plus_lots(),
        measure_results=[position_util_pb2.MeasureMapEntry(
            measure=measure_pb2.ADJUSTED_COST_BASIS, measure_decimal_value=encode_decimal(Decimal("99.8333")))],
        call_yields=[valuation_response_pb2.CallYieldProto(
            redemption_date=_date(2030, 6, 15), price=encode_decimal(Decimal("100")),
            redemption_yield=encode_decimal(Decimal("0.0412")))],
    )


def test_price_only_request_is_byte_identical_to_main():
    assert _price_only().SerializeToString().hex() == PRICE_ONLY_ON_MAIN


def test_price_plus_lots_request_is_byte_identical_to_main():
    assert _price_plus_lots().SerializeToString().hex() == PRICE_PLUS_LOTS_ON_MAIN


def test_response_with_measures_and_call_yields_is_byte_identical_to_main():
    response = _response()
    assert response.SerializeToString().hex() == RESPONSE_ON_MAIN
    assert not response.lot_cost_basis


def test_setting_the_flag_changes_the_request_bytes():
    flagged = _lots()
    flagged.include_lot_breakdown = True
    assert _request(flagged).SerializeToString().hex() != PRICE_PLUS_LOTS_ON_MAIN
