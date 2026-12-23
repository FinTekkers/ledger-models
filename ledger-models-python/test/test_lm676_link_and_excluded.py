"""LM-676 metric 4: TransactionProto.dividend_id = 31 and the look-through
EXCLUDED line (LookthroughLineKindProto.EXCLUDED = 5, with
PositionLookthroughProto.excluded_reason = 3) round-trip; unset reads as
absent; payloads from before LM-676 decode unchanged. Parity with Java
TransactionRoundTripTest and EtfLookthroughContractTest, Rust
etf_lookthrough_test.rs and JS etf_lookthrough.test.ts. Securities are
matched by ticker.
"""
import json
from decimal import Decimal
from pathlib import Path
from uuid import UUID

from fintekkers.models.position import measure_pb2, position_pb2, position_util_pb2
from fintekkers.models.security import index_composition_pb2, product_type_pb2, security_pb2
from fintekkers.models.security.identifier import identifier_pb2, identifier_type_pb2
from fintekkers.models.transaction.settlement_status_pb2 import SettlementStatusProto
from fintekkers.models.transaction.transaction_pb2 import TransactionProto
from fintekkers.models.transaction.transaction_type_pb2 import TransactionTypeProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal

REPO_ROOT = Path(__file__).resolve().parents[2]
PRE_CHANGE = json.loads((REPO_ROOT / "ledger-models-protos/fixtures/lm676_pre_change_payloads.json").read_text())
DIVIDEND = UUID("00000000-0000-4000-8000-000000000676")


def _etf(ticker: str) -> security_pb2.SecurityProto:
    return security_pb2.SecurityProto(
        product_type=product_type_pb2.ProductTypeProto.ETF,
        identifiers=[identifier_pb2.IdentifierProto(identifier_type=identifier_type_pb2.IdentifierTypeProto.EXCH_TICKER,
                                                    identifier_value=ticker)])


# ---------- TransactionProto.dividend_id = 31 ----------

def test_dividend_id_is_uuid_field_31():
    field = TransactionProto.DESCRIPTOR.fields_by_name["dividend_id"]
    assert (field.number, field.message_type.full_name) == (31, "fintekkers.models.util.UUIDProto")


def test_dividend_id_round_trips():
    original = TransactionProto(transaction_type=TransactionTypeProto.DEPOSIT,
                                settlement_status=SettlementStatusProto.PENDING,
                                dividend_id=UUIDProto(raw_uuid=DIVIDEND.bytes))
    parsed = TransactionProto.FromString(original.SerializeToString())
    assert parsed == original
    assert parsed.HasField("dividend_id")
    assert UUID(bytes=parsed.dividend_id.raw_uuid) == DIVIDEND


def test_unset_dividend_id_reads_as_absent():
    parsed = TransactionProto.FromString(TransactionProto(transaction_type=TransactionTypeProto.DEPOSIT).SerializeToString())
    assert not parsed.HasField("dividend_id")


def test_pre_change_transaction_decodes_unchanged():
    c = PRE_CHANGE["transaction"]
    parsed = TransactionProto.FromString(bytes.fromhex(c["hex"]))
    assert not parsed.HasField("dividend_id")
    assert UUID(bytes=parsed.uuid.raw_uuid) == UUID(c["uuid"])
    assert TransactionTypeProto.Name(parsed.transaction_type) == c["transaction_type"]
    assert SettlementStatusProto.Name(parsed.settlement_status) == c["settlement_status"]
    assert parsed.SerializeToString().hex() == c["hex"]


# ---------- EXCLUDED = 5 and excluded_reason = 3 ----------

def test_excluded_is_line_kind_5_and_reason_is_field_3():
    values = {v.number: v.name for v in position_pb2.LookthroughLineKindProto.DESCRIPTOR.values}
    assert values[5] == "EXCLUDED"
    field = position_pb2.PositionLookthroughProto.DESCRIPTOR.fields_by_name["excluded_reason"]
    assert (field.number, field.enum_type.full_name) == (3, "fintekkers.models.position.LookthroughExclusionReasonProto")
    assert {v.number: v.name for v in position_pb2.LookthroughExclusionReasonProto.DESCRIPTOR.values} == {
        0: "UNKNOWN_EXCLUSION_REASON", 1: "UNRESOLVED_HOLDING", 2: "UNSUPPORTED_INSTRUMENT"}


def test_excluded_line_keeps_its_kind_reason_and_own_total():
    original = position_pb2.PositionProto(
        position_view=position_pb2.DEFAULT_VIEW, position_type=position_pb2.TAX_LOT,
        measures=[position_util_pb2.MeasureMapEntry(measure=measure_pb2.MARKET_VALUE,
                                                    measure_decimal_value=encode_decimal(Decimal("1234567.89")))],
        lookthrough=position_pb2.PositionLookthroughProto(
            via_security=_etf("JEPI"), line_kind=position_pb2.EXCLUDED,
            excluded_reason=position_pb2.UNSUPPORTED_INSTRUMENT))
    parsed = position_pb2.PositionProto.FromString(original.SerializeToString())
    assert parsed == original
    assert parsed.lookthrough.line_kind == position_pb2.EXCLUDED
    assert parsed.lookthrough.excluded_reason == position_pb2.UNSUPPORTED_INSTRUMENT
    assert parsed.lookthrough.via_security.identifiers[0].identifier_value == "JEPI"
    assert [(m.measure, str(decode_decimal(m.measure_decimal_value))) for m in parsed.measures] == [
        (measure_pb2.MARKET_VALUE, "1234567.89")]


def test_a_non_excluded_line_reads_its_reason_as_unset():
    derived = position_pb2.PositionLookthroughProto(via_security=_etf("JEPI"), line_kind=position_pb2.DERIVED)
    parsed = position_pb2.PositionLookthroughProto.FromString(derived.SerializeToString())
    assert parsed.excluded_reason == position_pb2.UNKNOWN_EXCLUSION_REASON


def test_pre_change_lookthrough_decodes_unchanged():
    c = PRE_CHANGE["lookthrough"]
    parsed = position_pb2.PositionLookthroughProto.FromString(bytes.fromhex(c["hex"]))
    assert position_pb2.LookthroughLineKindProto.Name(parsed.line_kind) == c["line_kind"]
    assert parsed.via_security.identifiers[0].identifier_value == c["via_ticker"]
    assert parsed.excluded_reason == position_pb2.UNKNOWN_EXCLUSION_REASON
    assert parsed.SerializeToString().hex() == c["hex"]


# ---------- IndexCompositionProto.excluded_holdings = 22 ----------

def _composition(ticker: str) -> index_composition_pb2.IndexCompositionProto:
    return index_composition_pb2.IndexCompositionProto(
        index_security=_etf(ticker), effective_date=LocalDateProto(year=2026, month=6, day=30),
        constituents=[index_composition_pb2.IndexConstituentProto(shares_held=encode_decimal(Decimal("50000")))])


def test_excluded_holdings_is_repeated_field_22():
    field = index_composition_pb2.IndexCompositionProto.DESCRIPTOR.fields_by_name["excluded_holdings"]
    assert (field.number, field.label, field.message_type.full_name) == (
        22, field.LABEL_REPEATED, "fintekkers.models.security.IndexExcludedHoldingProto")
    holding = index_composition_pb2.IndexExcludedHoldingProto.DESCRIPTOR
    assert [(f.number, f.name) for f in holding.fields] == [(1, "reason"), (2, "description"), (3, "market_value")]
    assert holding.fields_by_name["reason"].enum_type.full_name == "fintekkers.models.position.LookthroughExclusionReasonProto"


def test_composition_with_two_excluded_holdings_round_trips():
    sent = _composition("JEPI")
    sent.excluded_holdings.add(reason=position_pb2.UNSUPPORTED_INSTRUMENT, description="Equity-linked note basket",
                               market_value=encode_decimal(Decimal("2500000000.00")))
    sent.excluded_holdings.add(reason=position_pb2.UNRESOLVED_HOLDING, description="ZZZQ",
                               market_value=encode_decimal(Decimal("1234567.89")))
    back = index_composition_pb2.IndexCompositionProto.FromString(sent.SerializeToString())
    assert back == sent
    assert [(h.reason, h.description, decode_decimal(h.market_value)) for h in back.excluded_holdings] == [
        (position_pb2.UNSUPPORTED_INSTRUMENT, "Equity-linked note basket", Decimal("2500000000.00")),
        (position_pb2.UNRESOLVED_HOLDING, "ZZZQ", Decimal("1234567.89")),
    ]
    assert str(decode_decimal(back.excluded_holdings[0].market_value)) == "2500000000.00"


def test_composition_without_excluded_holdings_decodes_as_an_empty_list():
    back = index_composition_pb2.IndexCompositionProto.FromString(_composition("SPY").SerializeToString())
    assert len(back.excluded_holdings) == 0
    assert list(back.excluded_holdings) == []
