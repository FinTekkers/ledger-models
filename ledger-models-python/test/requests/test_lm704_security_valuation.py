"""LM-704: Security.GetValuation, SecurityValuationRequestProto and
SecurityValuationResponseProto. See docs/adr/security_valuation_request.md.

Round-trips are exact: decoded equals the original. Unset prices read back
absent (HasField is False), never as a default PriceProto. Parity with Java
SecurityValuationRoundtripTest, Rust security_valuation_roundtrip_test.rs and
JS security_valuation.test.ts.
"""
import re
import subprocess
from decimal import Decimal
from pathlib import Path
from uuid import UUID

from google.protobuf.descriptor import FieldDescriptor
from google.protobuf.timestamp_pb2 import Timestamp

from fintekkers.models.position.measure_pb2 import DELTA, GAMMA, MARKET_VALUE
from fintekkers.models.position.position_util_pb2 import MeasureMapEntry
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.requests.security.security_valuation_request_pb2 import SecurityValuationRequestProto
from fintekkers.requests.security.security_valuation_response_pb2 import SecurityValuationResponseProto
from fintekkers.requests.util.errors.summary_pb2 import SummaryProto
from fintekkers.requests.valuation.valuation_response_pb2 import OptionInputsUsedProto, ValuationResponseProto
from fintekkers.services.security_service import security_service_pb2, security_service_pb2_grpc
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil as Ser
from fintekkers.wrappers.util.object_types import read_type, stamp_own

REPO_ROOT = Path(__file__).resolve().parents[3]

OPTION = UUIDProto(raw_uuid=UUID("7a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d").bytes)
UNDERLIER = UUIDProto(raw_uuid=UUID(int=3).bytes)
VALUATION_AT = LocalTimestampProto(timestamp=Timestamp(seconds=1798934400), time_zone="America/New_York")
PRICE_AT = LocalTimestampProto(timestamp=Timestamp(seconds=1798848000), time_zone="America/New_York")
MEASURES = [MARKET_VALUE, DELTA, GAMMA]

REQUEST = "fintekkers.requests.security.SecurityValuationRequestProto"
RESPONSE = "fintekkers.requests.security.SecurityValuationResponseProto"


def _request() -> SecurityValuationRequestProto:
    return stamp_own(SecurityValuationRequestProto(security_id=OPTION, asof_datetime=VALUATION_AT, measures=MEASURES))


def _stored_price(n: int, security: UUIDProto, value: str) -> PriceProto:
    # The price's security is a link: is_link and uuid only.
    return PriceProto(uuid=UUIDProto(raw_uuid=UUID(int=n).bytes), as_of=PRICE_AT, price=Ser.serialize(Decimal(value)),
                      security=SecurityProto(is_link=True, uuid=security))


def _response_with_prices() -> SecurityValuationResponseProto:
    valuation = stamp_own(ValuationResponseProto(
        measure_results=[MeasureMapEntry(measure=DELTA, measure_decimal_value=Ser.serialize(Decimal("0.54")))],
        summary=SummaryProto(),
        option_inputs_used=OptionInputsUsedProto(price_date=LocalDateProto(year=2026, month=12, day=24))))
    return stamp_own(SecurityValuationResponseProto(
        valuation=valuation, security_price=_stored_price(1, OPTION, "1.42"),
        underlier_price=_stored_price(2, UNDERLIER, "265.10")))


def _roundtrip(message):
    return type(message).FromString(message.SerializeToString())


# ---------- metric line 1: round-trips ----------

def test_request_roundtrips_unchanged():
    original = _request()
    decoded = _roundtrip(original)
    assert decoded == original
    assert read_type(decoded) == ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_REQUEST
    assert decoded.security_id == OPTION
    assert decoded.asof_datetime == VALUATION_AT
    assert list(decoded.measures) == MEASURES


def test_response_with_both_prices_roundtrips_unchanged():
    original = _response_with_prices()
    decoded = _roundtrip(original)
    assert decoded == original
    assert read_type(decoded) == ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_RESPONSE
    assert decoded.HasField("security_price") and decoded.HasField("underlier_price")
    assert Ser.deserialize(decoded.security_price.price) == Decimal("1.42")
    assert Ser.deserialize(decoded.underlier_price.price) == Decimal("265.10")
    assert decoded.security_price.as_of == PRICE_AT
    assert decoded.security_price.security == SecurityProto(is_link=True, uuid=OPTION)
    assert decoded.underlier_price.security == SecurityProto(is_link=True, uuid=UNDERLIER)
    assert [m.measure for m in decoded.valuation.measure_results] == [DELTA]


def test_response_with_both_prices_unset_reads_back_absent():
    original = stamp_own(SecurityValuationResponseProto())
    decoded = _roundtrip(original)
    assert decoded == original
    assert read_type(decoded) == ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_RESPONSE
    assert not decoded.HasField("security_price")
    assert not decoded.HasField("underlier_price")
    assert not decoded.HasField("valuation")


# ---------- metric line 2: Security.GetValuation ----------

def test_get_valuation_takes_the_request_and_returns_the_response():
    method = security_service_pb2.DESCRIPTOR.services_by_name["Security"].methods_by_name["GetValuation"]
    assert method.input_type.full_name == REQUEST
    assert method.output_type.full_name == RESPONSE
    assert not method.client_streaming and not method.server_streaming


def test_generated_stub_and_servicer_expose_get_valuation():
    assert callable(security_service_pb2_grpc.SecurityServicer.GetValuation)

    class _Channel:
        def __getattr__(self, kind):
            return lambda path, request_serializer, response_deserializer, **_: (
                kind, path, request_serializer, response_deserializer)

    kind, path, serializer, deserializer = security_service_pb2_grpc.SecurityStub(_Channel()).GetValuation
    assert kind == "unary_unary"
    assert path == "/fintekkers.services.security_service.Security/GetValuation"
    assert serializer == SecurityValuationRequestProto.SerializeToString
    assert deserializer == SecurityValuationResponseProto.FromString


# ---------- guardrail 1: existing types reused, no copied fields ----------

def _shape(message) -> dict:
    return {f.number: (f.name, f.label == FieldDescriptor.LABEL_REPEATED,
                       (f.message_type or f.enum_type).full_name) for f in message.DESCRIPTOR.fields}


def test_request_reuses_existing_types_with_the_planned_numbers():
    assert _shape(SecurityValuationRequestProto) == {
        1: ("object_type", False, "fintekkers.models.util.ObjectTypeProto"),
        2: ("version", False, "fintekkers.models.util.VersionProto"),
        10: ("security_id", False, "fintekkers.models.util.UUIDProto"),
        11: ("asof_datetime", False, "fintekkers.models.util.LocalTimestampProto"),
        12: ("measures", True, "fintekkers.models.position.MeasureProto"),
    }


def test_response_reuses_existing_types_with_the_planned_numbers():
    assert _shape(SecurityValuationResponseProto) == {
        1: ("object_type", False, "fintekkers.models.util.ObjectTypeProto"),
        2: ("version", False, "fintekkers.models.util.VersionProto"),
        10: ("valuation", False, "fintekkers.requests.valuation.ValuationResponseProto"),
        11: ("security_price", False, "fintekkers.models.price.PriceProto"),
        12: ("underlier_price", False, "fintekkers.models.price.PriceProto"),
    }


def test_new_messages_have_no_oneof():
    for message in (SecurityValuationRequestProto, SecurityValuationResponseProto):
        assert list(message.DESCRIPTOR.oneofs) == [], message.DESCRIPTOR.full_name


# ---------- guardrail 3: generated code only, no wrapper method ----------

WRAPPER_SOURCES = ["ledger-models-java/src/main", "ledger-models-python/fintekkers/wrappers",
                   "ledger-models-javascript/node/wrappers", "ledger-models-javascript/index.ts",
                   "ledger-models-rust/fintekkers/wrappers"]
# The object_type stamp tables: one row per message, no logic.
STAMP_TABLES = ["ledger-models-java/src/main/java/common/util/ObjectTypes.java",
                "ledger-models-python/fintekkers/wrappers/util/object_types.py",
                "ledger-models-javascript/node/wrappers/util/object-types.ts",
                "ledger-models-javascript/node/wrappers/util/object-types.js",
                "ledger-models-javascript/node/wrappers/util/object-types.d.ts",
                "ledger-models-rust/fintekkers/wrappers/util/object_types.rs"]
NAMES = re.compile(r"SecurityValuation|GetValuation|getValuation|get_valuation")


def test_no_wrapper_names_the_new_call_outside_the_stamp_tables():
    hits = subprocess.run(
        ["git", "grep", "--untracked", "-n", "-E", NAMES.pattern, "--", *WRAPPER_SOURCES,
         ":(exclude)*_pb2*", ":(exclude)*.test.*", ":(exclude)*.map", *[f":(exclude){p}" for p in STAMP_TABLES]],
        cwd=REPO_ROOT, capture_output=True, text=True, check=False)
    assert hits.returncode in (0, 1), hits.stderr
    assert hits.stdout == ""
