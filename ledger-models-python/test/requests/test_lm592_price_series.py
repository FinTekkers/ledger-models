"""LM-592: price-series messages, Valuation.RunPriceSeries and
Security.GetPriceSeries. See docs/adr/price_series.md.

Round-trips are exact: decoded equals the original, decimal scale included.
Parity with Java PriceSeriesRoundtripTest, Rust price_series_roundtrip_test.rs
and JS lm592_price_series.test.ts.
"""
import re
import subprocess
from datetime import date
from decimal import Decimal
from pathlib import Path
from uuid import UUID

from fintekkers.models.price import price_series_pb2
from fintekkers.models.price.price_series_pb2 import (
    PRICE_RETURN, RAW, TOTAL_RETURN, PriceSeriesBasisProto, PriceSeriesPointProto, PriceSeriesProto,
)
from fintekkers.models.security.corporate_action.dividend_pb2 import REGULAR, DividendProto
from fintekkers.models.security.corporate_action.split_pb2 import SplitProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.requests.price import price_series_request_pb2, price_series_response_pb2
from fintekkers.requests.price.price_series_request_pb2 import PriceSeriesRequestProto
from fintekkers.requests.price.price_series_response_pb2 import PriceSeriesResponseProto
from fintekkers.requests.valuation import price_series_input_pb2
from fintekkers.requests.valuation.price_series_input_pb2 import PriceSeriesInputProto
from fintekkers.services.security_service import security_service_pb2
from fintekkers.services.valuation_service import valuation_service_pb2
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil as Ser
from fintekkers.wrappers.util.object_types import read_type, stamp_own
from google.protobuf.timestamp_pb2 import Timestamp

REPO_ROOT = Path(__file__).resolve().parents[3]
PROTOS = REPO_ROOT / "ledger-models-protos"
ADR = REPO_ROOT / "docs" / "adr" / "price_series.md"
RESPONSE_PROTO = PROTOS / "fintekkers" / "requests" / "price" / "price_series_response.proto"

SECURITY = UUIDProto(raw_uuid=UUID("5f0c6a1e-3b8d-4c2a-9e47-1d2b3c4d5e6f").bytes)
AS_OF = LocalTimestampProto(timestamp=Timestamp(seconds=1709683200, nanos=500), time_zone="America/New_York")
BASES = [RAW, PRICE_RETURN, TOTAL_RETURN]

NEW_MESSAGES = [PriceSeriesProto, PriceSeriesPointProto, PriceSeriesRequestProto, PriceSeriesInputProto,
                PriceSeriesResponseProto]

FORMULA_TR = "TR_t = TR_{t-1} × (P_t + D_t) / (P_{t-1} / r_t)"
FORMULA_S = "S_t = P_t / Π new/old"


def _point(day: date, value: str) -> PriceSeriesPointProto:
    return PriceSeriesPointProto(date=Ser.serialize(day), value=Ser.serialize(Decimal(value)))


def _request() -> PriceSeriesRequestProto:
    return stamp_own(PriceSeriesRequestProto(
        security_id=SECURITY, start_date=Ser.serialize(date(2024, 3, 1)), end_date=Ser.serialize(date(2024, 3, 5)),
        bases=BASES, as_of=AS_OF))


def _input() -> PriceSeriesInputProto:
    dividend = DividendProto(
        uuid=UUIDProto(raw_uuid=UUID(int=1).bytes), as_of=AS_OF, security_id=SECURITY,
        ex_date=Ser.serialize(date(2024, 3, 5)), pay_date=Ser.serialize(date(2024, 3, 20)),
        amount=Ser.serialize(Decimal("0.50")),
        settlement_currency=SecurityProto(is_link=True, uuid=UUIDProto(raw_uuid=UUID(int=2).bytes)),
        dividend_type=REGULAR)
    split = SplitProto(
        uuid=UUIDProto(raw_uuid=UUID(int=3).bytes), as_of=AS_OF, security_id=SECURITY,
        ex_date=Ser.serialize(date(2024, 3, 4)), from_quantity=Ser.serialize(Decimal("1")),
        to_quantity=Ser.serialize(Decimal("2")))
    return stamp_own(PriceSeriesInputProto(
        security_id=SECURITY, start_date=Ser.serialize(date(2024, 3, 1)), end_date=Ser.serialize(date(2024, 3, 5)),
        bases=BASES, as_of=AS_OF,
        closes=[_point(date(2024, 3, 1), "100.00"), _point(date(2024, 3, 4), "50.50"),
                _point(date(2024, 3, 5), "51.00")],
        dividends=[dividend], splits=[split]))


def _response() -> PriceSeriesResponseProto:
    days = [date(2024, 3, 1), date(2024, 3, 4), date(2024, 3, 5)]
    values = {RAW: ["100.00", "50.50", "51.00"], PRICE_RETURN: ["50.000000", "50.50", "51.000000"],
              TOTAL_RETURN: ["50.000000", "50.500000", "51.500000"]}
    return stamp_own(PriceSeriesResponseProto(
        security_id=SECURITY,
        series=[PriceSeriesProto(basis=b, points=[_point(d, v) for d, v in zip(days, values[b])]) for b in BASES]))


def _roundtrip(message):
    return type(message).FromString(message.SerializeToString())


# ---------- metric line 2: round-trips ----------

def test_request_roundtrips_unchanged():
    original = _request()
    decoded = _roundtrip(original)
    assert decoded == original
    assert read_type(decoded) == ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_REQUEST
    assert list(decoded.bases) == BASES


def test_input_roundtrips_with_real_corporate_actions():
    original = _input()
    decoded = _roundtrip(original)
    assert decoded == original
    assert read_type(decoded) == ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_INPUT
    assert list(decoded.bases) == BASES
    # Non-default LM-591 records survive.
    assert len(decoded.dividends) == 1 and decoded.dividends[0] != DividendProto()
    assert Ser.deserialize(decoded.dividends[0].amount) == Decimal("0.50")
    assert str(Ser.deserialize(decoded.dividends[0].amount)) == "0.50"
    assert len(decoded.splits) == 1 and decoded.splits[0] != SplitProto()
    assert Ser.deserialize(decoded.splits[0].to_quantity) == Decimal("2")


def test_response_roundtrips_with_one_series_per_basis():
    original = _response()
    decoded = _roundtrip(original)
    assert decoded == original
    assert read_type(decoded) == ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_RESPONSE

    assert [s.basis for s in decoded.series] == BASES
    by_basis = {PriceSeriesBasisProto.Name(s.basis): s for s in decoded.series}
    assert set(by_basis) == {"RAW", "PRICE_RETURN", "TOTAL_RETURN"}
    for series in by_basis.values():
        assert len(series.points) >= 2

    # 50.50 keeps scale 2 after decoding.
    raw = by_basis["RAW"].points[1]
    assert raw.value.scale == 2
    assert str(Ser.deserialize(raw.value)) == "50.50"
    assert Ser.deserialize(raw.date) == date(2024, 3, 4)


# ---------- metric line 3 and guardrail 1: service descriptors ----------

EXPECTED_METHODS = {
    "Valuation": (valuation_service_pb2, {
        "RunValuation": ("fintekkers.requests.valuation.ValuationRequestProto",
                         "fintekkers.requests.valuation.ValuationResponseProto", False),
        "RunCurve": ("fintekkers.requests.valuation.CurveRequestProto",
                     "fintekkers.requests.valuation.CurveResponseProto", False),
    }),
    "Security": (security_service_pb2, {
        "CreateOrUpdate": ("fintekkers.requests.security.CreateSecurityRequestProto",
                           "fintekkers.requests.security.CreateSecurityResponseProto", False),
        "GetByIds": ("fintekkers.requests.security.QuerySecurityRequestProto",
                     "fintekkers.requests.security.QuerySecurityResponseProto", False),
        "Search": ("fintekkers.requests.security.QuerySecurityRequestProto",
                   "fintekkers.requests.security.QuerySecurityResponseProto", True),
        "ListIds": ("fintekkers.requests.security.QuerySecurityRequestProto",
                    "fintekkers.requests.security.QuerySecurityResponseProto", False),
        "Delete": ("fintekkers.requests.util.DeleteRequestProto", "fintekkers.requests.util.DeleteResponseProto",
                   False),
        "ValidateCreateOrUpdate": ("fintekkers.requests.security.CreateSecurityRequestProto",
                                   "fintekkers.requests.util.errors.SummaryProto", False),
        "ValidateQueryRequest": ("fintekkers.requests.security.QuerySecurityRequestProto",
                                 "fintekkers.requests.util.errors.SummaryProto", False),
        "GetFields": ("google.protobuf.Empty", "fintekkers.requests.security.GetFieldsResponseProto", False),
        "GetFieldValues": ("fintekkers.requests.security.GetFieldValuesRequestProto",
                           "fintekkers.requests.security.GetFieldValuesResponseProto", False),
        "CreateOrUpdateCorporateActions": ("fintekkers.requests.security.CreateCorporateActionsRequestProto",
                                           "fintekkers.requests.security.CreateCorporateActionsResponseProto", False),
        "SearchCorporateActions": ("fintekkers.requests.security.QueryCorporateActionsRequestProto",
                                   "fintekkers.requests.security.QueryCorporateActionsResponseProto", False),
    }),
}
NEW_METHODS = {
    "Valuation": ("RunPriceSeries", "fintekkers.requests.valuation.PriceSeriesInputProto"),
    "Security": ("GetPriceSeries", "fintekkers.requests.price.PriceSeriesRequestProto"),
}
RESPONSE = "fintekkers.requests.price.PriceSeriesResponseProto"
# RPCs added by later items; their own tests check their types.
# LM-704: Security.GetValuation (test_lm704_security_valuation.py).
LATER_METHODS = {"Valuation": set(), "Security": {"GetValuation"}}


def _methods(name):
    module, _ = EXPECTED_METHODS[name]
    service = module.DESCRIPTOR.services_by_name[name]
    return {m.name: m for m in service.methods}


def test_new_rpcs_exist_with_the_new_types_and_are_unary():
    for name, (rpc, request) in NEW_METHODS.items():
        method = _methods(name)[rpc]
        assert method.input_type.full_name == request
        assert method.output_type.full_name == RESPONSE
        assert not method.client_streaming and not method.server_streaming


def test_existing_rpcs_are_unchanged_and_only_the_new_one_is_added():
    for name, (_, expected) in EXPECTED_METHODS.items():
        methods = _methods(name)
        assert set(methods) - set(expected) == {NEW_METHODS[name][0]} | LATER_METHODS[name]
        for rpc, (request, response, server_streaming) in expected.items():
            m = methods[rpc]
            assert (m.input_type.full_name, m.output_type.full_name) == (request, response), rpc
            assert m.server_streaming == server_streaming, rpc
            assert not m.client_streaming, rpc


# ---------- guardrail 2: plain messages, LM-591 types reused ----------

def test_new_messages_have_no_oneof():
    for message in NEW_MESSAGES:
        assert list(message.DESCRIPTOR.oneofs) == [], message.DESCRIPTOR.full_name


def test_input_reuses_lm591_dividend_and_split():
    fields = PriceSeriesInputProto.DESCRIPTOR.fields_by_name
    assert fields["dividends"].message_type.full_name == "fintekkers.models.security.corporate_action.DividendProto"
    assert fields["splits"].message_type.full_name == "fintekkers.models.security.corporate_action.SplitProto"
    for module in (price_series_pb2, price_series_request_pb2, price_series_response_pb2, price_series_input_pb2):
        assert "DividendProto" not in module.DESCRIPTOR.message_types_by_name
        assert "SplitProto" not in module.DESCRIPTOR.message_types_by_name
    for path in (PROTOS / "fintekkers" / "models" / "price").glob("*.proto"):
        assert not re.search(r"^\s*message\s+(DividendProto|SplitProto)\b", path.read_text(), re.M), path
    for path in (PROTOS / "fintekkers" / "requests" / "price").glob("*.proto"):
        assert not re.search(r"^\s*message\s+(DividendProto|SplitProto)\b", path.read_text(), re.M), path


# ---------- metric line 1: the ADR ----------

def test_adr_cites_the_series_precedent_and_the_response_comment():
    text = ADR.read_text()
    assert "security_metric_series.md" in text
    assert "price_series_response.proto" in text


# ---------- metric line 4 and guardrail 3: the formula comment ----------

def _comment_above(path: Path, declaration: str) -> str:
    """The `//` lines directly above `declaration`, joined with single spaces."""
    lines = path.read_text().splitlines()
    index = next(i for i, line in enumerate(lines) if line.startswith(declaration))
    comment = []
    i = index - 1
    while i >= 0 and lines[i].strip().startswith("//"):
        comment.insert(0, lines[i].strip()[2:].strip())
        i -= 1
    return " ".join(" ".join(comment).split())


def test_response_comment_is_the_spec():
    comment = _comment_above(RESPONSE_PROTO, "message PriceSeriesResponseProto")
    for text in (FORMULA_TR, FORMULA_S, "ex-date close", "gross of withholding tax", "pay_date plays no part",
                 # The rule for a dividend or split whose ex-date has no close.
                 "A dividend or split whose ex-date has no close applies at the next close in the series",
                 # What P_{t-1} means.
                 "P_{t-1} is the raw close of the previous point in the series, not of the previous calendar day",
                 "in the same currency and per-share unit as P_t"):
        assert text in comment, text


def test_formulas_appear_only_in_the_response_comment():
    hits = subprocess.run(
        ["git", "grep", "--untracked", "-l", "-F", "-e", "TR_t =", "-e", "S_t =", "--", "ledger-models-protos", "docs"],
        cwd=REPO_ROOT, capture_output=True, text=True, check=False)
    assert hits.returncode in (0, 1), hits.stderr
    assert hits.stdout.split() == ["ledger-models-protos/fintekkers/requests/price/price_series_response.proto"]
    assert "TR_t =" not in ADR.read_text() and "S_t =" not in ADR.read_text()


# ---------- guardrail 4: no price-series maths in the wrappers ----------

WRAPPER_SOURCES = ["ledger-models-java/src/main", "ledger-models-python/fintekkers/wrappers",
                   "ledger-models-javascript/node/wrappers", "ledger-models-javascript/index.ts",
                   "ledger-models-rust/fintekkers/wrappers"]
STAMP_TABLES = ["ledger-models-java/src/main/java/common/util/ObjectTypes.java",
                "ledger-models-python/fintekkers/wrappers/util/object_types.py",
                "ledger-models-javascript/node/wrappers/util/object-types.ts",
                "ledger-models-javascript/node/wrappers/util/object-types.js",
                "ledger-models-javascript/node/wrappers/util/object-types.d.ts",
                "ledger-models-rust/fintekkers/wrappers/util/object_types.rs"]
COMMENT = re.compile(r"^\s*(//|/?\*|#)")
# Prose that points at the RPCs, as LM-591's corporate-action docstrings do.
RPC_MENTION = re.compile(r"Valuation\.RunPriceSeries|Security\.GetPriceSeries")
NAMES = re.compile(r"PriceSeries|TOTAL_RETURN|PRICE_RETURN")


# LM-636 (owner ruling, 22 Dec): the one allowed exception is the TS
# SecurityService.getPriceSeries pass-through. It builds the request, calls
# Security.GetPriceSeries and returns the response unchanged. Only that method
# (and the imports of the proto types it names) in that file and its build
# output may name price series.
# LM-637 (approved plan, Option A): the Python SecurityService.get_price_series
# is the same pass-through, allowed on the same terms.
PY_PASS_THROUGH = "ledger-models-python/fintekkers/wrappers/services/security.py"
PASS_THROUGH_FILES = {f"ledger-models-javascript/node/wrappers/services/security-service/SecurityService.{ext}"
                      for ext in ("ts", "js", "d.ts")} | {PY_PASS_THROUGH}
PASS_THROUGH_METHOD = re.compile(r"^\s*((async\s+)?getPriceSeries|def get_price_series)\(")
PASS_THROUGH_IMPORT = re.compile(
    r"^import (type )?\{ PriceSeries(Request|Response|Basis)Proto \} from '(\.\./)+fintekkers/[\w/]+_pb';$"
    r"|^from fintekkers\.[\w.]+\.price_series(_request|_response)?_pb2 import PriceSeries(Request|Response|Basis)Proto$")
PASS_THROUGH_RETURN = "return await getPriceSeriesAsync(request) as PriceSeriesResponseProto;"
PY_PASS_THROUGH_RETURN = "return self.stub.GetPriceSeries(request)"


def _method_lines(path: str) -> list:
    """1-based line numbers of the getPriceSeries method in `path`: from its
    signature to its closing brace, or to the `;` of a .d.ts declaration."""
    lines = (REPO_ROOT / path).read_text().splitlines()
    starts = [i for i, line in enumerate(lines) if PASS_THROUGH_METHOD.match(line)]
    assert len(starts) == 1, (path, starts)
    if path.endswith(".py"):
        # Python: to the last line before the next one indented no deeper
        # than the def (the `) -> ...:` closing a wrapped signature aside).
        indent = len(lines[starts[0]]) - len(lines[starts[0]].lstrip())
        end = next((i for i in range(starts[0] + 1, len(lines))
                    if lines[i].strip() and not lines[i].lstrip().startswith(")")
                    and len(lines[i]) - len(lines[i].lstrip()) <= indent), len(lines))
        while not lines[end - 1].strip():
            end -= 1
        return list(range(starts[0] + 1, end + 1))
    depth, opened = 0, False
    for i in range(starts[0], len(lines)):
        depth += lines[i].count("{") - lines[i].count("}")
        opened = opened or "{" in lines[i]
        if (opened and depth == 0) or (not opened and lines[i].rstrip().endswith(";")):
            return list(range(starts[0] + 1, i + 2))
    raise AssertionError(f"unterminated getPriceSeries in {path}")


def _is_pass_through(hit: str) -> bool:
    path, number, text = hit.split(":", 2)
    if path not in PASS_THROUGH_FILES:
        return False
    return int(number) in _method_lines(path) or bool(PASS_THROUGH_IMPORT.match(text.strip()))


def _price_series_code(grep_output: str) -> list:
    # A comment or a mention of the RPC is not maths; code is.
    return [line for line in grep_output.splitlines()
            if not COMMENT.match(line.split(":", 2)[2]) and NAMES.search(RPC_MENTION.sub("", line.split(":", 2)[2]))
            and not _is_pass_through(line)]


def test_no_wrapper_code_names_price_series():
    hits = subprocess.run(
        ["git", "grep", "--untracked", "-n", "-E", "PriceSeries|TOTAL_RETURN|PRICE_RETURN", "--", *WRAPPER_SOURCES,
         ":(exclude)*_pb2*", ":(exclude)*.test.*", ":(exclude)*.map",
         *[f":(exclude){p}" for p in STAMP_TABLES]],
        cwd=REPO_ROOT, capture_output=True, text=True, check=False)
    assert hits.returncode in (0, 1), hits.stderr
    assert _price_series_code(hits.stdout) == []


def test_price_series_guard_allows_only_the_get_price_series_pass_through():
    ts = "ledger-models-javascript/node/wrappers/services/security-service/SecurityService.ts"
    inside = _method_lines(ts)[0]
    outside = next(n for n in range(1, inside) if n not in _method_lines(ts))
    allowed = [f"{ts}:{inside}:  async getPriceSeries(",
               f"{ts}:3:import {{ PriceSeriesRequestProto }} from '../../../fintekkers/requests/price/price_series_request_pb';"]
    py = PY_PASS_THROUGH
    py_inside = _method_lines(py)[0]
    allowed += [f"{py}:{py_inside}:    def get_price_series(",
                f"{py}:20:from fintekkers.requests.price.price_series_request_pb2 import PriceSeriesRequestProto"]
    still_failing = [
        f"{ts}:{outside}:  const s: PriceSeriesProto = toTotalReturn(x);",
        f"{py}:{_method_lines(py)[-1] + 1}:    def to_total_return(self, s: PriceSeriesProto):",
        f"{py}:20:from fintekkers.models.price.price_series_pb2 import PriceSeriesProto",
        f"{ts}:{outside}:import {{ PriceSeriesProto }} from '../../../fintekkers/models/price/price_series_pb';",
        "ledger-models-javascript/node/wrappers/services/valuation-service/ValuationService.ts:40:"
        "  async runPriceSeries(input: PriceSeriesInputProto) {",
        "ledger-models-javascript/node/wrappers/services/security-service/SecurityHelpers.ts:1:  getPriceSeries(",
        "ledger-models-python/fintekkers/wrappers/services/security.py:10:    def get_price_series(self, b=TOTAL_RETURN):",
    ]
    assert _price_series_code("\n".join(allowed)) == []
    assert _price_series_code("\n".join(still_failing)) == still_failing


def test_get_price_series_returns_the_rpc_response_unchanged():
    # The pass-through's only return is the GetPriceSeries response as sent.
    # Its runtime proof is security_price_series.test.ts ("returns the
    # GetPriceSeries response unchanged").
    ts = "ledger-models-javascript/node/wrappers/services/security-service/SecurityService.ts"
    lines = (REPO_ROOT / ts).read_text().splitlines()
    body = [lines[n - 1].strip() for n in _method_lines(ts)]
    assert [line for line in body if line.startswith("return")] == [PASS_THROUGH_RETURN]
    assert sum("this.client.getPriceSeries" in line for line in body) == 1


def test_python_get_price_series_returns_the_rpc_response_unchanged():
    # LM-637: the Python pass-through's only return is the GetPriceSeries
    # response as sent. Its runtime proof is test/services/test_price_series_request.py.
    lines = (REPO_ROOT / PY_PASS_THROUGH).read_text().splitlines()
    body = [lines[n - 1].strip() for n in _method_lines(PY_PASS_THROUGH)]
    assert [line for line in body if line.startswith("return")] == [PY_PASS_THROUGH_RETURN]
    assert sum("self.stub.GetPriceSeries" in line for line in body) == 1
