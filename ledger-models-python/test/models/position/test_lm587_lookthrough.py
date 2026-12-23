"""LM-587: ETF look-through contract. Parity with Java
EtfLookthroughContractTest, Rust etf_lookthrough_test.rs and JS
etf_lookthrough.test.ts.

- IndexConstituentProto keeps fields 1-3 and adds shares_held = 4; a
  composition with an ETF owner round-trips.
- QueryPositionRequestProto.lookthrough is bool 34 and PositionProto.lookthrough
  is message 24; LookthroughLineKindProto is 0-4.
- With look-through unset, a request, a response and an index composition
  serialize byte-identical to main before LM-587. Setting it changes the
  bytes, so the checks can fail.
- The golden cases in ledger-models-protos/fixtures/etf_lookthrough_golden_cases.json
  match the method in the lookthrough comment, computed here with Decimal.
- LM-647: every constituent with a price_type holds the shares_held unit rule:
  PERCENTAGE ones have shares_held = face_held ÷ 100, and shares_held × price
  = fund_mv with no extra divisor.
"""
import json
from decimal import ROUND_HALF_EVEN, Decimal
from pathlib import Path

import pytest
from google.protobuf import any_pb2, timestamp_pb2
from google.protobuf.descriptor import FieldDescriptor

from fintekkers.models.position import field_pb2, measure_pb2, position_filter_pb2, position_pb2, position_util_pb2
from fintekkers.models.security import index_composition_pb2, product_type_pb2, security_pb2
from fintekkers.models.security.identifier import identifier_pb2, identifier_type_pb2
from fintekkers.models.util import decimal_value_pb2, local_date_pb2, local_timestamp_pb2
from fintekkers.requests.position import query_position_request_pb2, query_position_response_pb2
from fintekkers.requests.util.errors import error_pb2, message_pb2, summary_pb2
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal

REPO_ROOT = Path(__file__).resolve().parents[4]
GOLDEN = json.loads(
    (REPO_ROOT / "ledger-models-protos" / "fixtures" / "etf_lookthrough_golden_cases.json").read_text())

# Serialized on main at 2072cdb7, before LM-587, from the builders below.
REQUEST_ON_MAIN = (
    "a00102a80101f201020c34fa01010282020daa010a08343203455446a001018a021a0a0608808e8cd2061210416d65726963612f"
    "4e65775f596f726b"
)
RESPONSE_ON_MAIN = (
    "f2017450015802a2010b080212075a0303d4786002aa0150080c224c0a3c747970652e676f6f676c65617069732e636f6d2f6669"
    "6e74656b6b6572732e6d6f64656c732e73656375726974792e536563757269747950726f746f120c5017d202072a035350593001"
    "b2010c5028d202072a035553443001f2017550015802a2010b080212075a030186a06002aa0151080c224d0a3c747970652e676f"
    "6f676c65617069732e636f6d2f66696e74656b6b6572732e6d6f64656c732e73656375726974792e536563757269747950726f74"
    "6f120d5014d202082a044141504c3001b2010c5028d202072a035553443001c2023312310801122d0a2b6e6f20686f6c64696e67"
    "7320666f7220515151206f6e206f72206265666f726520323032362d30362d3330"
)
COMPOSITION_ON_MAIN = (
    "520c501ed202072a0353505830015a0708ea0f1006181ea2011d0a0d5014d202082a044141504c300112065a0201f460041a045a"
    "02c350"
)

CENT = Decimal("0.01")
QTY_PLACES = Decimal("0.000000000001")


def _dec(unscaled_hex: str, scale: int) -> decimal_value_pb2.DecimalValueProto:
    return decimal_value_pb2.DecimalValueProto(unscaled_value=bytes.fromhex(unscaled_hex), scale=scale)


def _ticker(ticker: str, product_type: int) -> security_pb2.SecurityProto:
    return security_pb2.SecurityProto(product_type=product_type, identifiers=[identifier_pb2.IdentifierProto(
        identifier_value=ticker, identifier_type=identifier_type_pb2.EXCH_TICKER)])


def _request() -> query_position_request_pb2.QueryPositionRequestProto:
    return query_position_request_pb2.QueryPositionRequestProto(
        position_type=position_pb2.TAX_LOT, position_view=position_pb2.DEFAULT_VIEW,
        fields=[field_pb2.SECURITY, field_pb2.PRODUCT_TYPE], measures=[measure_pb2.MARKET_VALUE],
        filter_fields=position_filter_pb2.PositionFilterProto(filters=[position_util_pb2.FieldMapEntry(
            field=field_pb2.PRODUCT_TYPE, string_value="ETF", operator=position_util_pb2.EQUALS)]),
        as_of=local_timestamp_pb2.LocalTimestampProto(
            timestamp=timestamp_pb2.Timestamp(seconds=1782777600), time_zone="America/New_York"))


def _row(ticker: str, product_type: int, mv_hex: str) -> position_pb2.PositionProto:
    security = any_pb2.Any(type_url="type.googleapis.com/fintekkers.models.security.SecurityProto",
                           value=_ticker(ticker, product_type).SerializeToString())
    return position_pb2.PositionProto(
        position_view=position_pb2.DEFAULT_VIEW, position_type=position_pb2.TAX_LOT,
        measures=[position_util_pb2.MeasureMapEntry(measure=measure_pb2.MARKET_VALUE,
                                                    measure_decimal_value=_dec(mv_hex, 2))],
        fields=[position_util_pb2.FieldMapEntry(field=field_pb2.SECURITY, field_value_packed=security)],
        reporting_currency=_ticker("USD", product_type_pb2.CURRENCY))


def _response() -> query_position_response_pb2.QueryPositionResponseProto:
    return query_position_response_pb2.QueryPositionResponseProto(
        positions=[_row("SPY", product_type_pb2.ETF, "03d478"), _row("AAPL", product_type_pb2.COMMON_STOCK, "0186a0")],
        errors_or_warnings=summary_pb2.SummaryProto(warnings=[error_pb2.WarningProto(
            code=error_pb2.WARNING,
            detail=message_pb2.Message(message_for_user="no holdings for QQQ on or before 2026-06-30"))]))


def _composition(owner: security_pb2.SecurityProto, **constituent) -> index_composition_pb2.IndexCompositionProto:
    return index_composition_pb2.IndexCompositionProto(
        index_security=owner, effective_date=local_date_pb2.LocalDateProto(year=2026, month=6, day=30),
        constituents=[index_composition_pb2.IndexConstituentProto(
            security=_ticker("AAPL", product_type_pb2.COMMON_STOCK), **constituent)])


# Metric 1: IndexConstituentProto.

def test_constituent_fields_1_to_3_are_unchanged():
    fields = index_composition_pb2.IndexConstituentProto.DESCRIPTOR.fields_by_number
    assert (fields[1].name, fields[1].message_type.full_name) == ("security", "fintekkers.models.security.SecurityProto")
    assert (fields[2].name, fields[2].message_type.full_name) == ("weight", "fintekkers.models.util.DecimalValueProto")
    assert (fields[3].name, fields[3].message_type.full_name) == (
        "shares_in_index", "fintekkers.models.util.DecimalValueProto")


def test_shares_held_is_decimal_field_4():
    field = index_composition_pb2.IndexConstituentProto.DESCRIPTOR.fields_by_name["shares_held"]
    assert field.number == 4
    assert field.label == FieldDescriptor.LABEL_OPTIONAL
    assert field.message_type.full_name == "fintekkers.models.util.DecimalValueProto"
    assert sorted(index_composition_pb2.IndexConstituentProto.DESCRIPTOR.fields_by_number) == [1, 2, 3, 4]


def test_etf_owner_composition_round_trips():
    sent = _composition(_ticker("SPY", product_type_pb2.ETF), shares_held=encode_decimal(Decimal("50000")))
    back = index_composition_pb2.IndexCompositionProto.FromString(sent.SerializeToString())
    assert back == sent
    assert back.index_security.product_type == product_type_pb2.ETF
    assert decode_decimal(back.constituents[0].shares_held) == Decimal("50000")


def test_index_composition_without_shares_held_is_byte_identical_to_main():
    composition = _composition(_ticker("SPX", product_type_pb2.EQUITY_INDEX), weight=_dec("01f4", 4),
                               shares_in_index=_dec("c350", 0))
    assert composition.SerializeToString().hex() == COMPOSITION_ON_MAIN
    assert not composition.constituents[0].HasField("shares_held")


# Metric 2: the request flag.

def test_request_without_lookthrough_is_byte_identical_to_main():
    request = _request()
    assert request.SerializeToString().hex() == REQUEST_ON_MAIN
    assert request.lookthrough is False


def test_setting_lookthrough_changes_the_request_bytes():
    request = _request()
    request.lookthrough = True
    assert request.SerializeToString().hex() != REQUEST_ON_MAIN
    assert request.SerializeToString().hex() == REQUEST_ON_MAIN + "900201"


def test_lookthrough_is_bool_field_34():
    field = query_position_request_pb2.QueryPositionRequestProto.DESCRIPTOR.fields_by_name["lookthrough"]
    assert (field.number, field.type) == (34, FieldDescriptor.TYPE_BOOL)


def test_position_lookthrough_is_message_field_24():
    field = position_pb2.PositionProto.DESCRIPTOR.fields_by_name["lookthrough"]
    assert field.number == 24
    assert field.message_type.full_name == "fintekkers.models.position.PositionLookthroughProto"
    sub = position_pb2.PositionLookthroughProto.DESCRIPTOR.fields_by_number
    assert (sub[1].name, sub[1].message_type.full_name) == ("via_security", "fintekkers.models.security.SecurityProto")
    assert (sub[2].name, sub[2].enum_type.full_name) == ("line_kind", "fintekkers.models.position.LookthroughLineKindProto")


# Metric 3: line kinds and the response.

def test_line_kinds_are_0_to_4():
    values = {v.number: v.name for v in position_pb2.LookthroughLineKindProto.DESCRIPTOR.values}
    # LM-676 appends EXCLUDED = 5 (test_lm676_link_and_excluded.py); 0-4 are unchanged.
    assert {n: name for n, name in values.items() if n != 5} == {
        0: "UNKNOWN_LINE_KIND", 1: "DIRECT", 2: "DERIVED", 3: "CASH_AND_OTHER", 4: "PREMIUM_DISCOUNT"}
    assert values[5] == "EXCLUDED"


def test_response_on_main_reserialises_byte_identical_without_tag_24():
    assert _response().SerializeToString().hex() == RESPONSE_ON_MAIN
    parsed = query_position_response_pb2.QueryPositionResponseProto.FromString(bytes.fromhex(RESPONSE_ON_MAIN))
    assert parsed.SerializeToString().hex() == RESPONSE_ON_MAIN
    assert len(parsed.positions) == 2
    assert all(not p.HasField("lookthrough") for p in parsed.positions)
    assert parsed.errors_or_warnings.warnings[0].detail.message_for_user == "no holdings for QQQ on or before 2026-06-30"


def test_setting_position_lookthrough_changes_the_response_bytes():
    response = _response()
    response.positions[0].lookthrough.line_kind = position_pb2.DIRECT
    assert response.SerializeToString().hex() != RESPONSE_ON_MAIN


# Metric 4: the golden cases, computed from the inputs with Decimal.

def _cent(x: Decimal) -> Decimal:
    return x.quantize(CENT, ROUND_HALF_EVEN)


def _derived_qty(etf_qty: Decimal, shares_held: Decimal, shares_outstanding: Decimal) -> Decimal:
    return (etf_qty * shares_held / shares_outstanding).quantize(QTY_PLACES, ROUND_HALF_EVEN)


@pytest.mark.parametrize("case", GOLDEN["cases"], ids=[c["name"] for c in GOLDEN["cases"]])
def test_golden_case(case):
    qty, price, nav = Decimal(case["etf_qty"]), Decimal(case["etf_price"]), Decimal(case["nav"])
    outstanding = Decimal(case["shares_outstanding"])
    expected = case["expected"]
    assert case["etf"] in {"SPY", "BIL"}

    derived_mv = []
    assert [d["ticker"] for d in expected["derived"]] == [c["ticker"] for c in case["constituents"]]
    for constituent, want in zip(case["constituents"], expected["derived"]):
        derived = _derived_qty(qty, Decimal(constituent["shares_held"]), outstanding)
        assert derived == Decimal(want["qty"]), constituent["ticker"]
        mv = _cent(derived * Decimal(constituent["price"]))
        assert mv == Decimal(want["mv"]), constituent["ticker"]
        derived_mv.append(mv)

    etf_mv = _cent(qty * price)
    premium_discount = _cent(qty * (price - nav))
    cash_and_other = etf_mv - premium_discount - sum(derived_mv)
    assert etf_mv == Decimal(expected["etf_mv"])
    assert premium_discount == Decimal(expected["premium_discount"])
    assert cash_and_other == Decimal(expected["cash_and_other"])
    # Cash & other = ETF qty × NAV − Σ derived MV, to within a cent of the unrounded formula.
    assert abs(cash_and_other - (qty * nav - sum(derived_mv))) <= CENT
    # All lines sum to the ETF MV to the cent.
    total = sum(Decimal(d["mv"]) for d in expected["derived"]) + Decimal(expected["cash_and_other"]) + Decimal(
        expected["premium_discount"])
    assert total == Decimal(expected["etf_mv"])


def test_golden_cases_cover_the_rules():
    by_name = {c["name"]: c for c in GOLDEN["cases"]}
    assert Decimal(by_name["SPY discount"]["expected"]["premium_discount"]) < 0
    assert Decimal(by_name["SPY negative cash and other"]["expected"]["cash_and_other"]) < 0
    sub_cent = by_name["SPY sub-cent ETF MV"]
    assert Decimal(sub_cent["etf_qty"]) * Decimal(sub_cent["etf_price"]) != Decimal(sub_cent["expected"]["etf_mv"])
    fractional = by_name["SPY fractional derived qty, rounded per line"]
    assert any(Decimal(d["qty"]) * Decimal(c["price"]) != Decimal(d["mv"])
               for d, c in zip(fractional["expected"]["derived"], fractional["constituents"]))


# LM-647: the shares_held unit rule. The numbers come only from the fixture.

def test_golden_cases_hold_the_unit_rule():
    checked = {"PERCENTAGE": 0, "ABSOLUTE": 0}
    for case in GOLDEN["cases"]:
        for k in case["constituents"]:
            label = f'{case["name"]} {k["ticker"]}'
            price_type = k.get("price_type")
            if price_type is None:
                assert "face_held" not in k and "fund_mv" not in k, label
                continue
            assert price_type in checked, label
            assert "fund_mv" in k, label
            if price_type == "PERCENTAGE":
                assert "face_held" in k, label
                assert Decimal(k["face_held"]) / 100 == Decimal(k["shares_held"]), label
            else:
                assert "face_held" not in k, label
            assert Decimal(k["shares_held"]) * Decimal(k["price"]) == Decimal(k["fund_mv"]), label
            checked[price_type] += 1
    assert checked["PERCENTAGE"] >= 1 and checked["ABSOLUTE"] >= 1, checked


def test_golden_cases_cover_the_unit_rule():
    by_name = {c["name"]: c for c in GOLDEN["cases"]}
    [tbill] = by_name["BIL TBILL per 100 face"]["constituents"]
    assert tbill["price_type"] == "PERCENTAGE" and "face_held" in tbill
    [equity] = by_name["SPY equity shares_held unchanged"]["constituents"]
    assert equity["price_type"] == "ABSOLUTE" and "face_held" not in equity
