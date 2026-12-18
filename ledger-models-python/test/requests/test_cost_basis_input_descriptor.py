"""TaxLotProto has exactly open_date, open_quantity and price, CostBasisInput
carries the elections and repeated lots, and cost_basis = 20 sits on BondInput,
TipsInput and FrnInput (LM-364). Nothing is added to the root of
ValuationRequestProto, and its 24 and 25 stay reserved. A TipsInput with
non-default elections and two lots round-trips unchanged. A TIPS
ADJUSTED_COST_BASIS request with two lots and the valuation date's m-3 and m-2
CPI readings round-trips unchanged (LM-378).

LM-574 adds CostBasisInput.include_lot_breakdown = 3 (bool), message
LotCostBasisProto (uint32 lot_index = 1, DecimalValueProto
adjusted_cost_basis = 2 and unadjusted_cost_basis = 3) and
ValuationResponseProto.lot_cost_basis = 80 (repeated); TaxLotProto keeps
exactly three fields.
"""
import json
from decimal import Decimal
from pathlib import Path

from google.protobuf import descriptor_pb2, timestamp_pb2
from google.protobuf.descriptor import FieldDescriptor

from fintekkers.models.portfolio import amortisation_elections_pb2
from fintekkers.models.position import tax_lot_pb2
from fintekkers.models.util import decimal_value_pb2, local_date_pb2, local_timestamp_pb2
from fintekkers.requests.valuation import product_inputs_pb2, valuation_request_pb2, valuation_response_pb2
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal

REPO_ROOT = Path(__file__).resolve().parents[3]
# The names of 24 and 25 come from the LM-344 fixture, never spelled here.
REMOVED = [
    f for f in json.loads((REPO_ROOT / "test-fixtures" / "removed-fields" / "lm-344.json").read_text())["fields"]
    if f["message"] == ".fintekkers.requests.valuation.ValuationRequestProto"
]
# ValuationRequestProto's field numbers on main (caa1b3db), before LM-364,
# less 20 and 22, which LM-411 removed and reserved.
REQUEST_FIELDS_ON_MAIN = {1, 2, 10, 21, 23, 30, 70}
# LM-509 adds settlement_convention = 80, and nothing else.
LM509_REQUEST_FIELDS = {80}
# LM-522 added yield_convention = 90; LM-527 moved it to BondInput (30) and
# reserves 90, so the request gains nothing.
LM522_REQUEST_FIELDS = set()
TAX_LOT = tax_lot_pb2.TaxLotProto
COST_BASIS = product_inputs_pb2.CostBasisInput
LOT_COST_BASIS = valuation_response_pb2.LotCostBasisProto
RESPONSE = valuation_response_pb2.ValuationResponseProto


def _decimal(value: str) -> decimal_value_pb2.DecimalValueProto:
    return encode_decimal(Decimal(value))


def _text(d: decimal_value_pb2.DecimalValueProto) -> str:
    return str(decode_decimal(d))


def _fields(message) -> dict:
    """{number: (name, message type's full name or scalar FieldDescriptor type, repeated)}."""
    return {
        f.number: (f.name, f.message_type.full_name if f.message_type else f.type,
                   f.label == FieldDescriptor.LABEL_REPEATED)
        for f in message.DESCRIPTOR.fields
    }


def test_tax_lot_has_exactly_three_fields():
    assert TAX_LOT.DESCRIPTOR.full_name == "fintekkers.models.position.TaxLotProto"
    assert TAX_LOT.DESCRIPTOR.file.name == "fintekkers/models/position/tax_lot.proto"
    assert _fields(TAX_LOT) == {
        1: ("open_date", "fintekkers.models.util.LocalDateProto", False),
        2: ("open_quantity", "fintekkers.models.util.DecimalValueProto", False),
        3: ("price", "fintekkers.models.util.DecimalValueProto", False),
    }


def test_cost_basis_input_has_elections_and_repeated_lots():
    assert _fields(COST_BASIS) == {
        1: ("elections", "fintekkers.models.portfolio.AmortisationElectionsProto", False),
        2: ("lots", "fintekkers.models.position.TaxLotProto", True),
        3: ("include_lot_breakdown", FieldDescriptor.TYPE_BOOL, False),
    }
    assert not COST_BASIS.DESCRIPTOR.fields_by_number[2].message_type.GetOptions().map_entry


def test_include_lot_breakdown_defaults_to_false():
    assert COST_BASIS().include_lot_breakdown is False
    assert COST_BASIS().SerializeToString() == b""


def test_lot_cost_basis_has_exactly_index_and_two_bases():
    assert LOT_COST_BASIS.DESCRIPTOR.full_name == "fintekkers.requests.valuation.LotCostBasisProto"
    assert LOT_COST_BASIS.DESCRIPTOR.file.name == "fintekkers/requests/valuation/valuation_response.proto"
    assert _fields(LOT_COST_BASIS) == {
        1: ("lot_index", FieldDescriptor.TYPE_UINT32, False),
        2: ("adjusted_cost_basis", "fintekkers.models.util.DecimalValueProto", False),
        3: ("unadjusted_cost_basis", "fintekkers.models.util.DecimalValueProto", False),
    }


def test_response_lot_cost_basis_is_repeated_80():
    field = RESPONSE.DESCRIPTOR.fields_by_number[80]
    assert field.name == "lot_cost_basis"
    assert field.label == FieldDescriptor.LABEL_REPEATED
    assert field.message_type is LOT_COST_BASIS.DESCRIPTOR
    assert RESPONSE.DESCRIPTOR.fields_by_name["lot_cost_basis"].number == 80


def test_lot_cost_basis_breakdown_round_trips_unchanged():
    response = RESPONSE(lot_cost_basis=[
        LOT_COST_BASIS(lot_index=0, adjusted_cost_basis=_decimal("99.12"), unadjusted_cost_basis=_decimal("99.00")),
        LOT_COST_BASIS(lot_index=2, adjusted_cost_basis=_decimal("101.31"), unadjusted_cost_basis=_decimal("101.50")),
    ])

    parsed = RESPONSE.FromString(response.SerializeToString())

    assert parsed == response
    assert [(e.lot_index, _text(e.adjusted_cost_basis), _text(e.unadjusted_cost_basis))
            for e in parsed.lot_cost_basis] == [(0, "99.12", "99.00"), (2, "101.31", "101.50")]


def test_cost_basis_is_20_on_bond_tips_and_frn():
    for message in (product_inputs_pb2.BondInput, product_inputs_pb2.TipsInput, product_inputs_pb2.FrnInput):
        field = message.DESCRIPTOR.fields_by_number[20]
        assert field.name == "cost_basis", message.DESCRIPTOR.name
        assert field.message_type is COST_BASIS.DESCRIPTOR, message.DESCRIPTOR.name
        assert field.label == FieldDescriptor.LABEL_OPTIONAL, message.DESCRIPTOR.name


def test_valuation_request_has_no_new_fields():
    fields = set(valuation_request_pb2.ValuationRequestProto.DESCRIPTOR.fields_by_number)
    assert fields == REQUEST_FIELDS_ON_MAIN | LM509_REQUEST_FIELDS | LM522_REQUEST_FIELDS


def test_24_and_25_stay_reserved():
    proto = descriptor_pb2.DescriptorProto()
    valuation_request_pb2.ValuationRequestProto.DESCRIPTOR.CopyToProto(proto)
    reserved = {n for r in proto.reserved_range for n in range(r.start, r.end)}
    assert sorted(f["number"] for f in REMOVED) == [24, 25]
    assert {24, 25} <= reserved
    assert {f["name"] for f in REMOVED} <= set(proto.reserved_name)


def _lot(year: int, month: int, day: int, quantity: str, price: str) -> tax_lot_pb2.TaxLotProto:
    return TAX_LOT(
        open_date=local_date_pb2.LocalDateProto(year=year, month=month, day=day),
        open_quantity=_decimal(quantity),
        price=_decimal(price),
    )


def test_tips_input_cost_basis_round_trips_unchanged():
    original = product_inputs_pb2.TipsInput(
        clean_price=_decimal("97.50"),
        cost_basis=COST_BASIS(
            elections=amortisation_elections_pb2.AmortisationElectionsProto(
                bond_premium=amortisation_elections_pb2.PREMIUM_NOT_ELECTED,
                market_discount_inclusion=amortisation_elections_pb2.INCLUDE_CURRENTLY,
                market_discount_accrual=amortisation_elections_pb2.CONSTANT_YIELD,
            ),
            lots=[_lot(2024, 1, 15, "10000", "98.25"), _lot(2025, 6, 2, "5000", "101.50")],
        ),
    )
    request = valuation_request_pb2.ValuationRequestProto(
        product_input=product_inputs_pb2.ProductInput(tips=original),
    )

    parsed = valuation_request_pb2.ValuationRequestProto.FromString(request.SerializeToString())

    tips = parsed.product_input.tips
    assert tips == original
    assert tips.HasField("cost_basis")
    assert tips.cost_basis.HasField("elections")
    elections = tips.cost_basis.elections
    assert elections.bond_premium == amortisation_elections_pb2.PREMIUM_NOT_ELECTED
    assert elections.market_discount_inclusion == amortisation_elections_pb2.INCLUDE_CURRENTLY
    assert elections.market_discount_accrual == amortisation_elections_pb2.CONSTANT_YIELD
    lots = [
        ((lot.open_date.year, lot.open_date.month, lot.open_date.day), _text(lot.open_quantity), _text(lot.price))
        for lot in tips.cost_basis.lots
    ]
    assert lots == [((2024, 1, 15), "10000", "98.25"), ((2025, 6, 2), "5000", "101.50")]


def test_tips_acb_request_with_cpi_readings_round_trips_unchanged():
    # 2026-10-23T14:30:00Z: settlement month 2026-10, so m-3 and m-2 are 2026-07 and 2026-08.
    asof = local_timestamp_pb2.LocalTimestampProto(timestamp=timestamp_pb2.Timestamp(seconds=1792765800))
    original = product_inputs_pb2.TipsInput(
        clean_price=_decimal("97.50"),
        cpi=product_inputs_pb2.InflationIndexInput(
            readings=product_inputs_pb2.MonthlyIndexReadings(readings=[
                product_inputs_pb2.MonthlyIndexReading(year=2026, month=7, value=_decimal("322.100")),
                product_inputs_pb2.MonthlyIndexReading(year=2026, month=8, value=_decimal("322.900")),
            ]),
        ),
        cost_basis=COST_BASIS(lots=[_lot(2024, 1, 15, "10000", "98.25"), _lot(2025, 6, 2, "5000", "101.50")]),
    )
    request = valuation_request_pb2.ValuationRequestProto(
        asof_datetime=asof,
        product_input=product_inputs_pb2.ProductInput(tips=original),
    )

    parsed = valuation_request_pb2.ValuationRequestProto.FromString(request.SerializeToString())

    assert parsed.asof_datetime == asof
    assert parsed.asof_datetime.timestamp.ToJsonString() == "2026-10-23T14:30:00Z"
    tips = parsed.product_input.tips
    assert tips == original
    assert tips.cpi.WhichOneof("cpi") == "readings"
    assert [(r.year, r.month, _text(r.value)) for r in tips.cpi.readings.readings] == [
        (2026, 7, "322.100"), (2026, 8, "322.900"),
    ]
    lots = [
        ((lot.open_date.year, lot.open_date.month, lot.open_date.day), _text(lot.open_quantity), _text(lot.price))
        for lot in tips.cost_basis.lots
    ]
    assert lots == [((2024, 1, 15), "10000", "98.25"), ((2025, 6, 2), "5000", "101.50")]
