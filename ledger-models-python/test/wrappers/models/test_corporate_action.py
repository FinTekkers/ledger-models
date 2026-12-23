"""LM-591: Dividend, Split and the corporate-action requests round-trip
unchanged, from the shared golden cases. Parity with Java
CorporateActionRoundTripTest, Rust corporate_action_roundtrip_test.rs and JS
corporate-action-roundtrip.test.ts.

Cases live in ledger-models-protos/fixtures/corporate_action_golden_cases.json.
Tolerance is zero: decimals by canonical string with scale kept, dates by
day, as_of by seconds, nanos and time zone; unset stays unset.
"""
import json
from datetime import date
from decimal import Decimal
from pathlib import Path
from uuid import UUID

import pytest
from google.protobuf.timestamp_pb2 import Timestamp

from fintekkers.models.security.corporate_action.dividend_pb2 import (
    DividendProto,
    DividendTaxSplitProto,
    DividendTaxSplitStatusProto,
    DividendTaxTypeProto,
    DividendTypeProto,
)
from fintekkers.models.security.corporate_action.split_pb2 import SplitProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.requests.security.create_corporate_actions_request_pb2 import CreateCorporateActionsRequestProto
from fintekkers.requests.security.create_corporate_actions_response_pb2 import CreateCorporateActionsResponseProto
from fintekkers.requests.security.query_corporate_actions_request_pb2 import QueryCorporateActionsRequestProto
from fintekkers.requests.security.query_corporate_actions_response_pb2 import QueryCorporateActionsResponseProto
from fintekkers.requests.util.errors.error_pb2 import WARNING, WarningProto
from fintekkers.requests.util.operation_pb2 import RequestOperationTypeProto
from fintekkers.services.security_service import security_service_pb2
from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.security.corporate_action import Dividend, Split
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal
from fintekkers.wrappers.util.object_types import read_type, read_version, stamp_own, SCHEMA_VERSION

REPO_ROOT = Path(__file__).resolve().parents[4]
FIXTURE = json.loads((REPO_ROOT / "ledger-models-protos/fixtures/corporate_action_golden_cases.json").read_text())
SECURITIES = FIXTURE["securities"]

MESSAGES = [DividendProto, SplitProto, CreateCorporateActionsRequestProto, CreateCorporateActionsResponseProto,
            QueryCorporateActionsRequestProto, QueryCorporateActionsResponseProto]


def _uuid(name_or_id: str) -> UUID:
    return UUID(SECURITIES.get(name_or_id, name_or_id))


def _date(text):
    return None if text is None else date.fromisoformat(text)


def _decimal(text):
    return None if text is None else Decimal(text)


def _as_of(spec) -> LocalTimestampProto:
    return LocalTimestampProto(timestamp=Timestamp(seconds=spec["seconds"], nanos=spec["nanos"]),
                               time_zone=spec["time_zone"])


def _currency(name: str) -> SecurityProto:
    return SecurityProto(is_link=True, uuid=UUIDProto(raw_uuid=_uuid(name).bytes))


def dividend(name: str) -> Dividend:
    c = FIXTURE["dividends"][name]
    return Dividend.create(
        security_id=_uuid(c["security_id"]), ex_date=_date(c["ex_date"]), amount=_decimal(c["amount"]),
        settlement_currency=_currency(c["settlement_currency"]),
        dividend_type=DividendTypeProto.Value(c["dividend_type"]), as_of=_as_of(c["as_of"]),
        pay_date=_date(c["pay_date"]), record_date=_date(c["record_date"]), uuid=UUID(c["uuid"]))


def split(name: str) -> Split:
    c = FIXTURE["splits"][name]
    return Split.create(
        security_id=_uuid(c["security_id"]), ex_date=_date(c["ex_date"]),
        from_quantity=_decimal(c["from_quantity"]), to_quantity=_decimal(c["to_quantity"]),
        as_of=_as_of(c["as_of"]), cash_in_lieu=_decimal(c["cash_in_lieu"]), uuid=UUID(c["uuid"]))


def _date_proto(text: str) -> LocalDateProto:
    d = _date(text)
    return LocalDateProto(year=d.year, month=d.month, day=d.day)


def create_request() -> CreateCorporateActionsRequestProto:
    c = FIXTURE["create_request"]
    return stamp_own(CreateCorporateActionsRequestProto(
        operation_type=RequestOperationTypeProto.Value(c["operation_type"]),
        dividends=[dividend(n).to_proto() for n in c["dividends"]],
        splits=[split(n).to_proto() for n in c["splits"]],
        as_of=_as_of(c["as_of"])))


def create_response() -> CreateCorporateActionsResponseProto:
    c = FIXTURE["create_response"]
    response = CreateCorporateActionsResponseProto(
        corporate_actions_request=create_request(),
        dividends=[dividend(n).to_proto() for n in c["dividends"]],
        splits=[split(n).to_proto() for n in c["splits"]])
    response.errors_or_warnings.warnings.append(WarningProto(code=WARNING))
    response.errors_or_warnings.warnings[0].detail.message_for_user = c["warning"]
    return stamp_own(response)


def query_request() -> QueryCorporateActionsRequestProto:
    c = FIXTURE["query_request"]
    return stamp_own(QueryCorporateActionsRequestProto(
        security_ids=[UUIDProto(raw_uuid=_uuid(s).bytes) for s in c["security_ids"]],
        ex_date_from=_date_proto(c["ex_date_from"]), ex_date_to=_date_proto(c["ex_date_to"]),
        as_of=_as_of(c["as_of"]), limit=c["limit"], page_token=c["page_token"]))


def query_response() -> QueryCorporateActionsResponseProto:
    c = FIXTURE["query_response"]
    return stamp_own(QueryCorporateActionsResponseProto(
        query_request=query_request(),
        dividends=[dividend(n).to_proto() for n in c["dividends"]],
        splits=[split(n).to_proto() for n in c["splits"]],
        next_page_token=c["next_page_token"]))


def _wire(message):
    """message -> bytes -> a new message of the same type."""
    return type(message).FromString(message.SerializeToString())


def _canonical(value: Decimal) -> str:
    return format(value, "f")


def assert_as_of(proto: LocalTimestampProto, spec) -> None:
    assert (proto.timestamp.seconds, proto.timestamp.nanos, proto.time_zone) == \
        (spec["seconds"], spec["nanos"], spec["time_zone"])


def assert_dividend(wrapper: Dividend, name: str) -> None:
    c = FIXTURE["dividends"][name]
    assert read_type(wrapper.proto) == ObjectTypeProto.OBJECT_TYPE_DIVIDEND
    assert read_version(wrapper.proto) == SCHEMA_VERSION
    assert wrapper.get_uuid() == UUID(c["uuid"])
    assert_as_of(wrapper.get_as_of(), c["as_of"])
    assert wrapper.get_security_id() == _uuid(c["security_id"])
    assert wrapper.get_ex_date() == _date(c["ex_date"])
    assert wrapper.get_record_date() == _date(c["record_date"])
    assert wrapper.get_pay_date() == _date(c["pay_date"])
    assert wrapper.proto.HasField("pay_date") == (c["pay_date"] is not None)
    assert wrapper.proto.HasField("record_date") == (c["record_date"] is not None)
    assert _canonical(wrapper.get_amount()) == c["amount"]
    assert wrapper.get_settlement_currency() == _currency(c["settlement_currency"])
    assert wrapper.get_dividend_type() == DividendTypeProto.Value(c["dividend_type"])


def assert_split(wrapper: Split, name: str) -> None:
    c = FIXTURE["splits"][name]
    assert read_type(wrapper.proto) == ObjectTypeProto.OBJECT_TYPE_SPLIT
    assert read_version(wrapper.proto) == SCHEMA_VERSION
    assert wrapper.get_uuid() == UUID(c["uuid"])
    assert_as_of(wrapper.get_as_of(), c["as_of"])
    assert wrapper.get_security_id() == _uuid(c["security_id"])
    assert wrapper.get_ex_date() == _date(c["ex_date"])
    assert _canonical(wrapper.get_from_quantity()) == c["from_quantity"]
    assert _canonical(wrapper.get_to_quantity()) == c["to_quantity"]
    assert wrapper.proto.HasField("cash_in_lieu") == (c["cash_in_lieu"] is not None)
    cash = wrapper.get_cash_in_lieu()
    assert (None if cash is None else _canonical(cash)) == c["cash_in_lieu"]


@pytest.mark.parametrize("name", sorted(FIXTURE["dividends"]))
def test_dividend_round_trips_every_field(name):
    original = dividend(name).to_proto()
    parsed = _wire(original)
    assert parsed == original
    assert_dividend(Dividend(parsed), name)


@pytest.mark.parametrize("name", sorted(FIXTURE["splits"]))
def test_split_round_trips_every_field(name):
    original = split(name).to_proto()
    parsed = _wire(original)
    assert parsed == original
    assert_split(Split(parsed), name)


def test_special_dividend_pay_date_unset_reads_as_none():
    parsed = Dividend(_wire(dividend("dividend_special_pay_date_unset").to_proto()))
    assert not parsed.proto.HasField("pay_date")
    assert parsed.get_pay_date() is None
    assert parsed.get_record_date() is None


@pytest.mark.parametrize("name", FIXTURE["ratio_cases"])
def test_split_ratio_cases_keep_quantities_and_cash_in_lieu(name):
    c = FIXTURE["splits"][name]
    parsed = Split(_wire(split(name).to_proto()))
    # The quantities as sent: never a computed ratio.
    assert _canonical(parsed.get_from_quantity()) == c["from_quantity"]
    assert _canonical(parsed.get_to_quantity()) == c["to_quantity"]
    if c["cash_in_lieu"] is None:
        assert not parsed.proto.HasField("cash_in_lieu")
        assert parsed.get_cash_in_lieu() is None
    else:
        assert _canonical(parsed.get_cash_in_lieu()) == c["cash_in_lieu"]


def test_decimal_scale_survives():
    parsed = Split(_wire(split("split_10_for_1_cash_in_lieu").to_proto()))
    assert _canonical(parsed.get_to_quantity()) == "10.0"
    assert _canonical(parsed.get_cash_in_lieu()) == "12.50"
    assert parsed.proto.to_quantity.scale == 1
    assert parsed.proto.cash_in_lieu.scale == 2


def test_create_request_round_trips_with_both_knowledge_times():
    original = create_request()
    parsed = _wire(original)
    assert parsed == original
    c = FIXTURE["create_request"]
    assert read_type(parsed) == ObjectTypeProto.OBJECT_TYPE_CREATE_CORPORATE_ACTIONS_REQUEST
    assert parsed.operation_type == RequestOperationTypeProto.Value(c["operation_type"])
    assert_as_of(parsed.as_of, c["as_of"])
    for proto, name in zip(parsed.dividends, c["dividends"], strict=True):
        assert_dividend(Dividend(proto), name)
        assert proto.as_of != parsed.as_of
    for proto, name in zip(parsed.splits, c["splits"], strict=True):
        assert_split(Split(proto), name)
        assert proto.as_of != parsed.as_of


def test_create_response_round_trips():
    original = create_response()
    parsed = _wire(original)
    assert parsed == original
    c = FIXTURE["create_response"]
    assert read_type(parsed) == ObjectTypeProto.OBJECT_TYPE_CREATE_CORPORATE_ACTIONS_RESPONSE
    assert parsed.corporate_actions_request == create_request()
    for proto, name in zip(parsed.dividends, c["dividends"], strict=True):
        assert_dividend(Dividend(proto), name)
    for proto, name in zip(parsed.splits, c["splits"], strict=True):
        assert_split(Split(proto), name)
    assert parsed.errors_or_warnings.warnings[0].detail.message_for_user == c["warning"]


def test_query_request_round_trips_every_paging_field():
    original = query_request()
    parsed = _wire(original)
    assert parsed == original
    c = FIXTURE["query_request"]
    assert read_type(parsed) == ObjectTypeProto.OBJECT_TYPE_QUERY_CORPORATE_ACTIONS_REQUEST
    assert [UUID(bytes=u.raw_uuid) for u in parsed.security_ids] == [_uuid(s) for s in c["security_ids"]]
    assert parsed.ex_date_from == _date_proto(c["ex_date_from"])
    assert parsed.ex_date_to == _date_proto(c["ex_date_to"])
    assert_as_of(parsed.as_of, c["as_of"])
    assert parsed.limit == c["limit"]
    assert parsed.page_token == c["page_token"]


def test_query_response_round_trips():
    original = query_response()
    parsed = _wire(original)
    assert parsed == original
    c = FIXTURE["query_response"]
    assert read_type(parsed) == ObjectTypeProto.OBJECT_TYPE_QUERY_CORPORATE_ACTIONS_RESPONSE
    assert parsed.query_request == query_request()
    assert_as_of(parsed.query_request.as_of, FIXTURE["query_request"]["as_of"])
    for proto, name in zip(parsed.dividends, c["dividends"], strict=True):
        assert_dividend(Dividend(proto), name)
    for proto, name in zip(parsed.splits, c["splits"], strict=True):
        assert_split(Split(proto), name)
    assert parsed.next_page_token == c["next_page_token"]


def test_every_field_of_the_six_messages_is_set_in_some_case():
    """R4: "every field equal" covers every field, not only the ones a case
    happens to set."""
    built = [dividend(n).to_proto() for n in FIXTURE["dividends"]] \
        + [split(n).to_proto() for n in FIXTURE["splits"]] \
        + [create_request(), create_response(), query_request(), query_response()] \
        + [_with_tax_splits()]  # LM-676: tax_splits = 17
    for message in MESSAGES:
        seen = set()
        for proto in built:
            stack = [proto]
            while stack:
                m = stack.pop()
                for field, value in m.ListFields():
                    if m.DESCRIPTOR.full_name == message.DESCRIPTOR.full_name:
                        seen.add(field.name)
                    if field.message_type is not None:
                        stack.extend(value if field.label == field.LABEL_REPEATED else [value])
        missing = {f.name for f in message.DESCRIPTOR.fields} - seen
        assert not missing, f"{message.DESCRIPTOR.full_name}: no case sets {sorted(missing)}"


def test_new_messages_have_no_oneof():
    for message in MESSAGES:
        assert not message.DESCRIPTOR.oneofs, message.DESCRIPTOR.full_name


def test_security_service_defines_both_unary_rpcs():
    service = security_service_pb2.DESCRIPTOR.services_by_name["Security"]
    expected = {
        "CreateOrUpdateCorporateActions": (CreateCorporateActionsRequestProto, CreateCorporateActionsResponseProto),
        "SearchCorporateActions": (QueryCorporateActionsRequestProto, QueryCorporateActionsResponseProto),
    }
    methods = {m.name: m for m in service.methods}
    for name, (request, response) in expected.items():
        method = methods[name]
        assert method.input_type.full_name == request.DESCRIPTOR.full_name
        assert method.output_type.full_name == response.DESCRIPTOR.full_name
        assert method.client_streaming is False
        assert method.server_streaming is False
    # Sanity: the attribute reads true for the streaming Search.
    assert methods["Search"].server_streaming is True


def test_missing_amount_is_a_typed_error_naming_it():
    proto = dividend("dividend_regular_with_pay_date").to_proto()
    proto.ClearField("amount")
    with pytest.raises(ModelValidationError) as error:
        Dividend(proto).get_amount()
    assert error.value.field == "amount"
    assert error.value.object_id == UUID(FIXTURE["dividends"]["dividend_regular_with_pay_date"]["uuid"])


# ---------- LM-676: DividendProto.tax_splits = 17 ----------

PRE_CHANGE = json.loads((REPO_ROOT / "ledger-models-protos/fixtures/lm676_pre_change_payloads.json").read_text())


def _with_tax_splits() -> DividendProto:
    proto = dividend("dividend_regular_with_pay_date").to_proto()
    proto.tax_splits.extend([
        DividendTaxSplitProto(tax_type=DividendTaxTypeProto.QUALIFIED, amount_per_share=encode_decimal(Decimal("0.30")),
                              status=DividendTaxSplitStatusProto.ESTIMATED),
        DividendTaxSplitProto(tax_type=DividendTaxTypeProto.RETURN_OF_CAPITAL,
                              amount_per_share=encode_decimal(Decimal("0.20")), status=DividendTaxSplitStatusProto.FINAL),
        DividendTaxSplitProto(tax_type=DividendTaxTypeProto.ORDINARY, amount_per_share=encode_decimal(Decimal("0.00"))),
    ])
    return proto


def test_lm676_tax_splits_round_trip_every_field_in_order():
    original = _with_tax_splits()
    parsed = DividendProto.FromString(original.SerializeToString())
    assert parsed == original
    got = [(s.tax_type, str(decode_decimal(s.amount_per_share)), s.status) for s in parsed.tax_splits]
    assert got == [
        (DividendTaxTypeProto.QUALIFIED, "0.30", DividendTaxSplitStatusProto.ESTIMATED),
        (DividendTaxTypeProto.RETURN_OF_CAPITAL, "0.20", DividendTaxSplitStatusProto.FINAL),
        # Unset status reads as unknown, never ESTIMATED or FINAL.
        (DividendTaxTypeProto.ORDINARY, "0.00", DividendTaxSplitStatusProto.UNKNOWN_TAX_SPLIT_STATUS),
    ]


def test_lm676_empty_tax_splits_decode_as_unknown():
    parsed = DividendProto.FromString(dividend("dividend_regular_with_pay_date").to_proto().SerializeToString())
    assert len(parsed.tax_splits) == 0
    assert DividendTaxSplitProto().tax_type == DividendTaxTypeProto.UNKNOWN_DIVIDEND_TAX_TYPE
    assert DividendTaxSplitProto().status == DividendTaxSplitStatusProto.UNKNOWN_TAX_SPLIT_STATUS


def test_lm676_tax_split_numbers():
    fields = DividendProto.DESCRIPTOR.fields_by_name["tax_splits"]
    assert (fields.number, fields.label) == (17, fields.LABEL_REPEATED)
    assert {v.number: v.name for v in DividendTaxTypeProto.DESCRIPTOR.values} == {
        0: "UNKNOWN_DIVIDEND_TAX_TYPE", 1: "QUALIFIED", 2: "ORDINARY", 3: "RETURN_OF_CAPITAL", 4: "CAPITAL_GAIN"}
    assert {v.number: v.name for v in DividendTaxSplitStatusProto.DESCRIPTOR.values} == {
        0: "UNKNOWN_TAX_SPLIT_STATUS", 1: "ESTIMATED", 2: "FINAL"}


def test_lm676_pre_change_dividend_decodes_unchanged():
    c = PRE_CHANGE["dividend"]
    parsed = DividendProto.FromString(bytes.fromhex(c["hex"]))
    assert len(parsed.tax_splits) == 0
    assert UUID(bytes=parsed.uuid.raw_uuid) == UUID(c["uuid"])
    assert str(decode_decimal(parsed.amount)) == c["amount"]
    assert parsed.SerializeToString().hex() == c["hex"]
