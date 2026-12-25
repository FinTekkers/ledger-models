#!/usr/bin/env python3
"""Wire diff: every change to the protos' wire shape must be allowed (LM-318).

Compiles ledger-models-protos at a base commit and in the working tree,
then compares every message field (number, name, type, label), enum value
and extension. Options and comments are not wire shape and don't count.
Each change must match a rule in ALLOWED, which names the item that made it;
anything else fails. A PR that changes the wire adds its rule here.

Usage: wire-diff.py [base]. base defaults to the merge base with origin/main
(or main). Needs grpcio-tools (ledger-models-python's venv).
"""

import json
import subprocess
import sys
import tarfile
import tempfile
from io import BytesIO
from pathlib import Path

from google.protobuf import descriptor_pb2
from grpc_tools import protoc

REPO = Path(__file__).resolve().parents[2]
PROTOS = "ledger-models-protos"
FD = descriptor_pb2.FieldDescriptorProto

OBJECT_TYPE = ".fintekkers.models.util.ObjectTypeProto"
VERSION = ".fintekkers.models.util.VersionProto"


def git(*args: str) -> bytes:
    return subprocess.run(["git", *args], cwd=REPO, check=True, capture_output=True).stdout


def default_base() -> str:
    for ref in ("origin/main", "main"):
        try:
            return git("merge-base", "HEAD", ref).decode().strip()
        except subprocess.CalledProcessError:
            continue
    sys.exit("wire-diff: no origin/main or main to compare with; pass a base commit")


def compile_set(root: Path) -> descriptor_pb2.FileDescriptorSet:
    files = sorted(str(p.relative_to(root)) for p in root.rglob("*.proto"))
    with tempfile.NamedTemporaryFile(suffix=".binpb") as out:
        include = str(Path(protoc.__file__).parent / "_proto")
        if protoc.main(["protoc", f"-I{root}", f"-I{include}", f"--descriptor_set_out={out.name}", *files]) != 0:
            sys.exit(f"wire-diff: protoc failed on {root}")
        return descriptor_pb2.FileDescriptorSet.FromString(Path(out.name).read_bytes())


def shape(fds: descriptor_pb2.FileDescriptorSet) -> dict:
    """{key: description} for every field, enum value, extension and enum or
    message reservation (number and name)."""
    out = {}

    def field(f: FD) -> str:
        label = "repeated " if f.label == FD.LABEL_REPEATED else ""
        kind = f.type_name or FD.Type.Name(f.type)[5:].lower()
        return f"{label}{kind} {f.name}"

    def enums(prefix: str, items) -> None:
        for e in items:
            out[f"enum {prefix}.{e.name}"] = "enum"
            for v in e.value:
                out[f"value {prefix}.{e.name} = {v.number}"] = v.name
            for r in e.reserved_range:
                # Enum reserved ranges are end-inclusive in the descriptor; a
                # range of more than one number is one key, never expanded.
                span = f"{r.start}" if r.start == r.end else f"{r.start} to {r.end}"
                out[f"reserved {prefix}.{e.name} = {span}"] = "reserved"
            for n in e.reserved_name:
                out[f"reserved-name {prefix}.{e.name} {n}"] = "reserved"

    def messages(prefix: str, items) -> None:
        for m in items:
            name = f"{prefix}.{m.name}"
            out[f"message {name}"] = "message"
            for f in m.field:
                out[f"field {name} = {f.number}"] = field(f)
            for x in m.extension:
                out[f"extension {x.extendee} = {x.number}"] = field(x)
            for r in m.reserved_range:
                # Message reserved ranges are end-exclusive in the descriptor;
                # one key per number (LM-527), so a removed field's tag can be
                # checked. An open-ended range ("to max") stays one key.
                if r.end - r.start > 1000:
                    out[f"reserved {name} = {r.start} to {r.end - 1}"] = "reserved"
                    continue
                for n in range(r.start, r.end):
                    out[f"reserved {name} = {n}"] = "reserved"
            for n in m.reserved_name:
                out[f"reserved-name {name} {n}"] = "reserved"
            enums(name, m.enum_type)
            messages(name, m.nested_type)

    for f in fds.file:
        prefix = f".{f.package}" if f.package else ""
        messages(prefix, f.message_type)
        enums(prefix, f.enum_type)
        for x in f.extension:
            out[f"extension {x.extendee} = {x.number}"] = field(x)
    return out


def message_of(key: str) -> str:
    return key.split(" ")[1]


def lm318(key: str, old, new, head: dict) -> bool:
    """LM-318: object_class / version replaced in place, 1001-1004 and the
    decimal string deleted, VersionProto added, legacy_object_class gone."""
    kind = key.split(" ")[0]
    if kind == "field":
        msg = message_of(key)
        number = int(key.rsplit("= ", 1)[1])
        stamped = head.get(f"field {msg} = 1") == f"{OBJECT_TYPE} object_type"
        if stamped and number == 1:
            return old == "string object_class" and new == f"{OBJECT_TYPE} object_type"
        if stamped and number == 2:
            return old == "string version" and new == f"{VERSION} version"
        if stamped and 1001 <= number <= 1004:
            return new is None and old in {
                f"{OBJECT_TYPE} object_type", "uint32 version_major",
                "uint32 version_minor", "uint32 version_patch"}
        if msg == ".fintekkers.models.util.DecimalValueProto" and number == 10:
            return old == "string arbitrary_precision_value" and new is None
    if key == f"message {VERSION}":
        return old is None
    if key.startswith(f"field {VERSION} = "):
        return old is None and new in {"uint32 major", "uint32 minor", "uint32 patch"}
    if key == "extension .google.protobuf.EnumValueOptions = 50001":
        return old == "repeated string legacy_object_class" and new is None
    return False


def lm332(key: str, old, new, head: dict) -> bool:
    """LM-332: IndexConstituentProto.currency deleted; the linked security has it."""
    return (key == "field .fintekkers.models.security.IndexConstituentProto = 5"
            and old == "string currency" and new is None)


VALUATION = ".fintekkers.requests.valuation"
DECIMAL = ".fintekkers.models.util.DecimalValueProto"
LM343 = {
    f"message {VALUATION}.InflationIndexInput": "message",
    f"field {VALUATION}.InflationIndexInput = 1": ".fintekkers.models.security.SecurityProto index",
    f"field {VALUATION}.InflationIndexInput = 2": f"{VALUATION}.MonthlyIndexReadings readings",
    f"field {VALUATION}.InflationIndexInput = 3": f"{DECIMAL} reference_cpi",
    f"message {VALUATION}.MonthlyIndexReadings": "message",
    f"field {VALUATION}.MonthlyIndexReadings = 1": f"repeated {VALUATION}.MonthlyIndexReading readings",
    f"message {VALUATION}.MonthlyIndexReading": "message",
    f"field {VALUATION}.MonthlyIndexReading = 1": "int32 year",
    f"field {VALUATION}.MonthlyIndexReading = 2": "int32 month",
    f"field {VALUATION}.MonthlyIndexReading = 3": f"{DECIMAL} value",
    f"field {VALUATION}.TipsInput = 4": f"{VALUATION}.InflationIndexInput cpi",
    "value .fintekkers.models.position.MeasureProto = 28": "REFERENCE_CPI",
    "value .fintekkers.models.position.MeasureProto = 29": "INDEX_RATIO",
}


def lm343(key: str, old, new, head: dict) -> bool:
    """LM-343: InflationIndexInput, MonthlyIndexReading(s), TipsInput.cpi and
    the REFERENCE_CPI / INDEX_RATIO measures added. Nothing else; no source
    or timestamp field on InflationIndexInput."""
    return old is None and key in LM343 and new == LM343[key]


PRICE_RESPONSE = ".fintekkers.requests.price.QueryPriceResponseProto"
LM348 = {
    f"field {PRICE_RESPONSE} = 60": "bool truncated",
    f"field {PRICE_RESPONSE} = 61": "int32 row_cap",
}


def lm348(key: str, old, new, head: dict) -> bool:
    """LM-348: QueryPriceResponseProto.truncated / row_cap added. Nothing else;
    no request field, cursor or paging RPC."""
    return old is None and key in LM348 and new == LM348[key]


def lm349(key: str, old, new, head: dict) -> bool:
    """LM-349: QueryPositionResponseProto.errors_or_warnings = 40 added,
    matching the other query responses."""
    return (key == "field .fintekkers.requests.position.QueryPositionResponseProto = 40"
            and old is None and new == ".fintekkers.requests.util.errors.SummaryProto errors_or_warnings")


LM344 = {
    f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}"
    for f in json.loads((REPO / "test-fixtures/removed-fields/lm-344.json").read_text())["fields"]
}


def lm344(key: str, old, new, head: dict) -> bool:
    """LM-344: ValuationRequestProto 24 and 25 and TipsInput 3 deleted (0.5).
    Only deletions of exactly these fields; their numbers and names are reserved."""
    return new is None and key in LM344 and old == LM344[key]


LM365_FIXTURE = json.loads((REPO / "test-fixtures/field-changes/lm-365.json").read_text())
LM365 = {
    f"field {f['message']} = {f['number']}": f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"
    for f in LM365_FIXTURE["added"]
}
LM365[f"message {VALUATION}.ReferenceRateFixingProto"] = "message"


def lm365(key: str, old, new, head: dict) -> bool:
    """LM-365: ReferenceRateFixingProto, FrnInput.fixings = 11 and
    IssuanceProto.high_discount_rate = 28 added. Additions of exactly these
    fields and types only; no map, new enum or renumbered field."""
    return old is None and key in LM365 and new == LM365[key]


def lm367(key: str, old, new, head: dict) -> bool:
    """LM-367: AuctionTypeProto.MULTIPLE_PRICE = 2 added. Nothing else; the
    existing values and IssuanceProto.price_for_single_price_auction keep
    their numbers, names and types."""
    return (key == "value .fintekkers.models.security.bond.AuctionTypeProto = 2"
            and old is None and new == "MULTIPLE_PRICE")


def lm491(key: str, old, new, head: dict) -> bool:
    """LM-491: SecurityMetricTypeProto.EXPENSE_RATIO = 4 added. Nothing else;
    the existing values keep their numbers and names."""
    return (key == "value .fintekkers.models.security.SecurityMetricTypeProto = 4"
            and old is None and new == "EXPENSE_RATIO")


PORTFOLIO = ".fintekkers.models.portfolio"
ELECTIONS = f"{PORTFOLIO}.AmortisationElectionsProto"
TAX_LOT = ".fintekkers.models.position.TaxLotProto"
COST_BASIS = f"{VALUATION}.CostBasisInput"
LM364 = {
    f"message {ELECTIONS}": "message",
    f"field {ELECTIONS} = 10": f"{PORTFOLIO}.PremiumAmortisationElectionProto bond_premium",
    f"field {ELECTIONS} = 11": f"{PORTFOLIO}.MarketDiscountInclusionProto market_discount_inclusion",
    f"field {ELECTIONS} = 12": f"{PORTFOLIO}.MarketDiscountAccrualMethodProto market_discount_accrual",
    f"enum {PORTFOLIO}.PremiumAmortisationElectionProto": "enum",
    f"value {PORTFOLIO}.PremiumAmortisationElectionProto = 0": "UNSPECIFIED_PREMIUM_ELECTION",
    f"value {PORTFOLIO}.PremiumAmortisationElectionProto = 1": "PREMIUM_ELECTED",
    f"value {PORTFOLIO}.PremiumAmortisationElectionProto = 2": "PREMIUM_NOT_ELECTED",
    f"enum {PORTFOLIO}.MarketDiscountInclusionProto": "enum",
    f"value {PORTFOLIO}.MarketDiscountInclusionProto = 0": "UNSPECIFIED_MARKET_DISCOUNT_INCLUSION",
    f"value {PORTFOLIO}.MarketDiscountInclusionProto = 1": "AT_DISPOSITION",
    f"value {PORTFOLIO}.MarketDiscountInclusionProto = 2": "INCLUDE_CURRENTLY",
    f"enum {PORTFOLIO}.MarketDiscountAccrualMethodProto": "enum",
    f"value {PORTFOLIO}.MarketDiscountAccrualMethodProto = 0": "UNSPECIFIED_ACCRUAL_METHOD",
    f"value {PORTFOLIO}.MarketDiscountAccrualMethodProto = 1": "RATABLE",
    f"value {PORTFOLIO}.MarketDiscountAccrualMethodProto = 2": "CONSTANT_YIELD",
    f"field {PORTFOLIO}.PortfolioProto = 11": f"{ELECTIONS} amortisation_elections",
    f"message {TAX_LOT}": "message",
    f"field {TAX_LOT} = 1": ".fintekkers.models.util.LocalDateProto open_date",
    f"field {TAX_LOT} = 2": f"{DECIMAL} open_quantity",
    f"field {TAX_LOT} = 3": f"{DECIMAL} price",
    f"message {COST_BASIS}": "message",
    f"field {COST_BASIS} = 1": f"{ELECTIONS} elections",
    f"field {COST_BASIS} = 2": f"repeated {TAX_LOT} lots",
    f"field {VALUATION}.BondInput = 20": f"{COST_BASIS} cost_basis",
    f"field {VALUATION}.TipsInput = 20": f"{COST_BASIS} cost_basis",
    f"field {VALUATION}.FrnInput = 20": f"{COST_BASIS} cost_basis",
}


def lm364(key: str, old, new, head: dict) -> bool:
    """LM-364: AmortisationElectionsProto and its three enums,
    PortfolioProto.amortisation_elections = 11, TaxLotProto, CostBasisInput
    and cost_basis = 20 on BondInput, TipsInput and FrnInput added. Additions
    of exactly these only; nothing on ValuationRequestProto, whose 24 and 25
    stay reserved."""
    return old is None and key in LM364 and new == LM364[key]


LM382 = {
    f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}"
    for f in json.loads((REPO / "test-fixtures/field-changes/lm-382.json").read_text())["added"]
}


def lm382(key: str, old, new, head: dict) -> bool:
    """LM-382: IssuanceProto.auction_date = 29 and
    ReferenceRateFixingProto.bill_maturity_date = 4 added, both LocalDateProto.
    Additions of exactly these only; no stored term field."""
    return old is None and key in LM382 and new == LM382[key]


LM389 = {
    f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}"
    for f in json.loads((REPO / "test-fixtures/field-changes/lm-389.json").read_text())["added"]
}


def lm389(key: str, old, new, head: dict) -> bool:
    """LM-389: ReferenceRateFixingProto.bill_issue_date = 5 added,
    LocalDateProto. That addition only."""
    return old is None and key in LM389 and new == LM389[key]


LM395_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-395.json").read_text())
LM395 = {
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM395_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM395_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM395_SPEC["added_enums"] for v in e["values"]},
}


def lm395(key: str, old, new, head: dict) -> bool:
    """LM-395: PriceSourceProto (UNKNOWN_PRICE_SOURCE = 0, MARKET = 1,
    TRADE = 2) and PriceProto.price_source = 13 added. Additions of exactly
    these only; price_type keeps its number, name and values."""
    return old is None and key in LM395 and new == LM395[key]


LM408_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-408.json").read_text())
LM408 = {
    **{f"message {m}": "message" for m in LM408_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM408_SPEC["added"]},
}


def lm408(key: str, old, new, head: dict) -> bool:
    """LM-408: MbsInput, EquityInput and CashInput, and the ProductInput input
    types mbs = 13, equity = 14 and cash = 15 added. Additions of exactly these
    only; bond, tips and frn keep their numbers, names and types, and
    MbsInput 10-19 stay unused."""
    return old is None and key in LM408 and new == LM408[key]


LM412 = {
    f"value {v['enum']} = {v['number']}": v["name"]
    for v in json.loads((REPO / "test-fixtures/field-changes/lm-412.json").read_text())["added_values"]
}


def lm412(key: str, old, new, head: dict) -> bool:
    """LM-412: PriceTypeProto.RATE = 5 and ProductTypeProto.T_BILL_13_WEEK_SERIES
    = 36 added. Additions of exactly these values only; every existing value
    keeps its number and name."""
    return old is None and key in LM412 and new == LM412[key]


LM411 = {
    f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}"
    for f in json.loads((REPO / "test-fixtures/removed-fields/lm-376.json").read_text())["fields"]
}


def lm411(key: str, old, new, head: dict) -> bool:
    """LM-411 (LM-376): ValuationRequestProto fields 20 and 22 (the flat
    security and price) deleted. Only deletions of exactly these fields; their
    numbers and names are reserved, and position_input = 21 is unchanged."""
    return new is None and key in LM411 and old == LM411[key]


LM433 = {
    f"value {v['enum']} = {v['number']}": v["name"]
    for v in json.loads((REPO / "test-fixtures/field-changes/lm-433.json").read_text())["added_values"]
}


def lm433(key: str, old, new, head: dict) -> bool:
    """LM-433: MeasureProto.INFLATION_COMPENSATION = 30 added. That addition
    only; every existing measure keeps its number and name, and
    TipsInput.clean_price changes in its comment only."""
    return old is None and key in LM433 and new == LM433[key]


LM465 = {
    f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}"
    for f in json.loads((REPO / "test-fixtures/field-changes/lm-465.json").read_text())["added"]
}


def lm465(key: str, old, new, head: dict) -> bool:
    """LM-465: BondDetailsProto.callable = 9 (bool) and call_date = 10
    (LocalDateProto) added. Additions of exactly these only; maturity_date
    and every other BondDetailsProto field keep their numbers, names and
    types, and no call price or call schedule is added."""
    return old is None and key in LM465 and new == LM465[key]


LM477 = {
    f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}"
    for f in json.loads((REPO / "test-fixtures/field-changes/lm-477.json").read_text())["added"]
}


def lm477(key: str, old, new, head: dict) -> bool:
    """LM-477: TipsInput.assumed_inflation_rate = 5 and
    CashflowProto.index_ratio = 6 (both DecimalValueProto) added. Additions
    of exactly these only; every other TipsInput and CashflowProto field
    keeps its number, name and type."""
    return old is None and key in LM477 and new == LM477[key]


LM484_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-484.json").read_text())
LM484 = {
    **{f"message {m}": "message" for m in LM484_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"
       for f in LM484_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM484_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM484_SPEC["added_enums"] for v in e["values"]},
    **{f"value {v['enum']} = {v['number']}": v["name"] for v in LM484_SPEC["added_values"]},
}


def lm484(key: str, old, new, head: dict) -> bool:
    """LM-484: SecurityMetricTypeProto, SecurityMetricSeriesProto,
    SecurityMetricPointProto, the Create / Search / GetLatest security metric
    request and response messages, and ObjectTypeProto 17 and 134-139 added.
    Additions of exactly these only; SecurityProto, PriceProto and every
    existing field and enum value keep their numbers, names and types."""
    return old is None and key in LM484 and new == LM484[key]


LM498_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-498.json").read_text())
LM498 = {
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM498_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM498_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM498_SPEC["added_enums"] for v in e["values"]},
}


def lm498(key: str, old, new, head: dict) -> bool:
    """LM-498: DayCountConventionProto (UNKNOWN_DAY_COUNT = 0, ACT_ACT_ICMA = 1,
    THIRTY_360_US = 2, ACT_360 = 3, ACT_365_FIXED = 4) and the optional
    BondDetailsProto.day_count = 11 added. Additions of exactly these only;
    every other BondDetailsProto field keeps its number, name and type."""
    return old is None and key in LM498 and new == LM498[key]


LM508_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-508.json").read_text())
LM508_RENAMED = {
    f"field {f['message']} = {f['number']}": (f"{f['type']} {f['old_name']}", f"{f['type']} {f['new_name']}")
    for f in LM508_SPEC["renamed"]
}
LM508_ADDED = {f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM508_SPEC["added"]}


def lm508(key: str, old, new, head: dict) -> bool:
    """LM-508: PriceProto field 10 renamed price -> mid, same number and type,
    and bid = 14 and ask = 15 (both DecimalValueProto) added. Exactly these
    only; every other PriceProto field keeps its number, name and type, and
    no enum is added."""
    if key in LM508_RENAMED:
        return (old, new) == LM508_RENAMED[key]
    return old is None and key in LM508_ADDED and new == LM508_ADDED[key]


LM509_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-509.json").read_text())
LM509 = {
    **{f"message {m}": "message" for m in LM509_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM509_SPEC["added"]},
}


def lm509(key: str, old, new, head: dict) -> bool:
    """LM-509: SettlementConventionProto (trade_date = 1, settlement_lag_business_days
    = 2, calendar_id = 3), ValuationRequestProto.settlement_convention = 80,
    ValuationResponseProto.settlement_date = 60 and measure_asof_date = 61
    added. Additions of exactly these only; DV01 = 25 and every existing field
    keep their numbers, names and types. (LM-509 also added MeasureProto 31;
    LM-514 removed it, see lm514.)"""
    return old is None and key in LM509 and new == LM509[key]


LM514_SPEC = json.loads((REPO / "test-fixtures/removed-values/lm-514.json").read_text())
LM514_REMOVED = {(v["enum"], v["number"]) for v in LM514_SPEC["removed_values"]}


def lm514(key: str, old, new, head: dict) -> bool:
    """LM-514: MeasureProto value 31 deleted. Only that deletion, and only when
    head reserves both its number and its old name; the reservations are the
    only additions. DV01 = 25 and every other value are unchanged."""
    kind, rest = key.split(" ", 1)
    if kind == "value":
        enum, number = rest.rsplit(" = ", 1)
        return ((enum, int(number)) in LM514_REMOVED and old is not None and new is None
                and head.get(f"reserved {enum} = {number}") == "reserved"
                and head.get(f"reserved-name {enum} {old}") == "reserved")
    if kind == "reserved":
        enum, number = rest.rsplit(" = ", 1)
        return (number.isdigit() and (enum, int(number)) in LM514_REMOVED
                and old is None and new == "reserved")
    if kind == "reserved-name":
        enum = rest.split(" ", 1)[0]
        return (old is None and new == "reserved"
                and any(e == enum and f"value {e} = {n}" not in head for e, n in LM514_REMOVED))
    return False


LM522_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-522.json").read_text())
# The enum and value keys are historical: LM-522 added them and main has them
# since, so they never show up in a diff again. Kept so the fixture still
# records the whole enum; nothing depends on them matching.
LM522 = {
    **{f"enum {e['enum']}": "enum" for e in LM522_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM522_SPEC["added_enums"] for v in e["values"]},
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM522_SPEC["added"]},
}
LM522_REMOVED = {f"field {f['message']} = {f['number']}": f for f in LM522_SPEC["removed_reserved"]}
LM522_RESERVED = ({f"reserved {f['message']} = {f['number']}" for f in LM522_SPEC["removed_reserved"]}
                  | {f"reserved-name {f['message']} {f['name']}" for f in LM522_SPEC["removed_reserved"]})


def lm522(key: str, old, new, head: dict) -> bool:
    """LM-522, as moved by LM-527 (owner ruling, 28 Nov 2026):
    BondInput.yield_convention = 30 (YieldConventionProto) added, and
    ValuationRequestProto.yield_convention = 90 removed, only when head reserves
    both tag 90 and the name yield_convention; those two reservations are the
    only other additions. The enum (COMPOUNDED = 0, STREET = 1) is unchanged.
    Every other field and value keeps its number, name and type."""
    if key in LM522_REMOVED:
        f = LM522_REMOVED[key]
        return (old == f"{f['type']} {f['name']}" and new is None
                and head.get(f"reserved {f['message']} = {f['number']}") == "reserved"
                and head.get(f"reserved-name {f['message']} {f['name']}") == "reserved")
    if key in LM522_RESERVED:
        return old is None and new == "reserved"
    return old is None and key in LM522 and new == LM522[key]


LM529 = {
    f"value {v['enum']} = {v['number']}": v["name"]
    for v in json.loads((REPO / "test-fixtures/field-changes/lm-529.json").read_text())["added_values"]
}


def lm529(key: str, old, new, head: dict) -> bool:
    """LM-529: ProductTypeProto.AGENCY = 11 added. That addition only; every
    existing value keeps its number and name."""
    return old is None and key in LM529 and new == LM529[key]


LM531_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-531.json").read_text())
LM531_RENAMED = {
    f"field {f['message']} = {f['number']}": (f"{f['type']} {f['old_name']}", f"{f['type']} {f['new_name']}")
    for f in LM531_SPEC["renamed"]
}


def lm531(key: str, old, new, head: dict) -> bool:
    """LM-531 (owner ruling, 1 Dec 2026): PriceProto field 10 renamed back
    mid -> price, same number and type. That rename only; no field is added
    or removed and every other field keeps its number, name and type."""
    return key in LM531_RENAMED and (old, new) == LM531_RENAMED[key]


LM532_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-532.json").read_text())
LM532 = {
    **{f"value {v['enum']} = {v['number']}": v["name"] for v in LM532_SPEC["added_values"]},
    **{f"enum {e['enum']}": "enum" for e in LM532_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM532_SPEC["added_enums"] for v in e["values"]},
    **{f"message {m}": "message" for m in LM532_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM532_SPEC["added"]},
}


def lm532(key: str, old, new, head: dict) -> bool:
    """LM-532 (owner, 1 Dec 2026): PriceSourceProto QUOTE = 3, TRADE_REPORT = 4
    and EVALUATED = 5; enum PriceKindProto; message TradeSizeProto
    (quantity = 1, is_capped = 2); PriceProto price_kind = 16, trade_size = 17
    and trade_time = 18 (no trade_side: owner ruling, 1 Dec 2026); and
    QueryPriceRequestProto price_sources = 28 and price_kinds = 29 added.
    Additions of exactly these only; every existing field and value, including
    PriceProto field 10, keeps its number, name and type."""
    return old is None and key in LM532 and new == LM532[key]


LM536_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-536.json").read_text())
LM536 = {
    **{f"value {v['enum']} = {v['number']}": v["name"] for v in LM536_SPEC["added_values"]},
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM536_SPEC["added"]},
}


def lm536(key: str, old, new, head: dict) -> bool:
    """LM-536: ProductTypeProto.FED_FUNDS_SERIES = 37 and
    AmortisationElectionsProto.short_term_discount_accrual = 13
    (MarketDiscountAccrualMethodProto) added. Additions of exactly these only;
    every existing field and value, including election fields 10-12 and every
    EquityInput field, keeps its number, name and type."""
    return old is None and key in LM536 and new == LM536[key]


LM540 = {
    f"value {v['enum']} = {v['number']}": v["name"]
    for v in json.loads((REPO / "test-fixtures/field-changes/lm-540.json").read_text())["added_values"]
}


def lm540(key: str, old, new, head: dict) -> bool:
    """LM-540: MeasureProto.TAX_PROFIT_LOSS = 32 added. That addition only;
    every existing value keeps its number and name, and 31 stays reserved."""
    return old is None and key in LM540 and new == LM540[key]


LM520_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-520.json").read_text())
LM520 = {
    **{f"message {m}": "message" for m in LM520_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"
       for f in LM520_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM520_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM520_SPEC["added_enums"] for v in e["values"]},
}


def lm520(key: str, old, new, head: dict) -> bool:
    """LM-520 (implemented by LM-550): message CallScheduleEntryProto
    (start_date = 1, price = 2, type = 3, make_whole_spread_bps = 4), enum
    CallTypeProto (UNKNOWN_CALL_TYPE, ONE_TIME, FROM_DATE, PAR_CALL,
    MAKE_WHOLE) and BondDetailsProto.call_schedule = 12 (repeated) added.
    Additions of exactly these only; call_date keeps number 10 and its type
    (deprecated is an option, not wire shape), and every other
    BondDetailsProto field keeps its number, name and type."""
    return old is None and key in LM520 and new == LM520[key]


LM551_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-551.json").read_text())
LM551 = {
    **{f"message {m}": "message" for m in LM551_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"
       for f in LM551_SPEC["added"]},
    **{f"value {v['enum']} = {v['number']}": v["name"] for v in LM551_SPEC["added_values"]},
}


def lm551(key: str, old, new, head: dict) -> bool:
    """LM-551: MeasureProto YIELD_TO_WORST = 33 and YIELD_TO_NEXT_CALL = 34,
    message CallYieldProto (redemption_date = 1, price = 2, call_type = 3,
    redemption_yield = 4), ValuationResponseProto call_yields = 70 (repeated)
    and yield_to_worst_date = 71, and ErrorCode CALLABLE_WITHOUT_SCHEDULE = 2
    and NO_CALL_AFTER_SETTLEMENT = 3 added. Additions of exactly these only;
    31 stays reserved, 32 stays TAX_PROFIT_LOSS, and BondDetailsProto and the
    call schedule messages keep every field."""
    return old is None and key in LM551 and new == LM551[key]


LM574_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-574.json").read_text())
LM574 = {
    **{f"message {m}": "message" for m in LM574_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"
       for f in LM574_SPEC["added"]},
}


def lm574(key: str, old, new, head: dict) -> bool:
    """LM-574: CostBasisInput.include_lot_breakdown = 3 (bool), message
    LotCostBasisProto (lot_index = 1, adjusted_cost_basis = 2,
    unadjusted_cost_basis = 3) and ValuationResponseProto.lot_cost_basis = 80
    (repeated) added. Additions of exactly these only; TaxLotProto keeps
    exactly fields 1-3 and every existing field keeps its number, name and
    type."""
    return old is None and key in LM574 and new == LM574[key]


LM585_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-585.json").read_text())
LM585 = {
    **{f"message {m}": "message" for m in LM585_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"
       for f in LM585_SPEC["added"]},
    **{f"value {v['enum']} = {v['number']}": v["name"] for v in LM585_SPEC["added_values"]},
}
LM585_MEASURE = LM585_SPEC["added_measure"]


def lm585(key: str, old, new, head: dict) -> bool:
    """LM-585: MeasureProto REALIZED_PROFIT_LOSS, message PriceUsedProto
    (price = 1, business_date = 2, source = 3), PositionProto.price_used = 23,
    message PositionWarningProto (position_index = 1, measure = 2),
    WarningProto.position_warning = 3 and ErrorCode STALE_PRICE = 4 to
    TIPS_NO_CPI = 8 added. REALIZED_PROFIT_LOSS is matched by name: it takes
    the next free number when LM-585 merges, so any number with no value at
    the base (old is None) that is not reserved and that no other value
    holds. Additions of exactly these only; every existing field and value
    keeps its number, name and type."""
    if old is not None:
        return False
    if key in LM585:
        return new == LM585[key]
    prefix = f"value {LM585_MEASURE['enum']} = "
    if not key.startswith(prefix) or new != LM585_MEASURE["name"]:
        return False
    number = key[len(prefix):]
    if not number.isdigit():
        return False
    # Enum reserved ranges are one key, "n" or "a to b" (end-inclusive).
    reserved = f"reserved {LM585_MEASURE['enum']} = "
    spans = [k[len(reserved):].split(" to ") for k in head if k.startswith(reserved)]
    return not any(int(s[0]) <= int(number) <= int(s[-1]) for s in spans)


LM584_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-584.json").read_text())
LM584 = {f"value {v['enum']} = {v['number']}": v["name"] for v in LM584_SPEC["added_values"]}


def lm584(key: str, old, new, head: dict) -> bool:
    """LM-584: MeasureProto Z_SPREAD = 36, G_SPREAD = 37 and CS01 = 38 added
    (LM-585 merged first and took 35). Additions of exactly these only; 31
    stays reserved, every existing value keeps its number and name, and
    SecurityBasedCurveInput and BondInput get no new or renumbered field
    (their changes are comments)."""
    return old is None and key in LM584 and new == LM584[key]



LM588_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-588.json").read_text())
LM588 = {
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM588_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM588_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM588_SPEC["added_enums"] for v in e["values"]},
    **{f"value {v['enum']} = {v['number']}": v["name"] for v in LM588_SPEC["added_values"]},
}


def lm588(key: str, old, new, head: dict) -> bool:
    """LM-588: SecurityMetricTypeProto POOL_FACTOR = 5, POOL_WAC = 6,
    POOL_WAM = 7, POOL_WALA = 8 and POOL_CPR_1M = 9, enum MbsProgramProto
    (UNKNOWN_MBS_PROGRAM, UMBS, FNMA, FHLMC_GOLD, GNMA_I, GNMA_II) and
    MbsExtensionProto.program = 10 added. Additions of exactly these only;
    MbsExtensionProto fields 1-9, including wac = 3, and every existing value
    keep their numbers, names and types."""
    return old is None and key in LM588 and new == LM588[key]


LM591_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-591.json").read_text())
LM591 = {
    **{f"message {m}": "message" for m in LM591_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"
       for f in LM591_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM591_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM591_SPEC["added_enums"] for v in e["values"]},
    **{f"value {v['enum']} = {v['number']}": v["name"] for v in LM591_SPEC["added_values"]},
}


def lm591(key: str, old, new, head: dict) -> bool:
    """LM-591: DividendProto, DividendTypeProto, SplitProto, the Create and
    Query corporate-action request and response messages, and ObjectTypeProto
    18, 19 and 140-143 added. Additions of exactly these only: no SPLIT
    TransactionTypeProto value, no new PriceTypeProto value, and every existing
    field and enum value keeps its number, name and type."""
    return old is None and key in LM591 and new == LM591[key]


LM590_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-590.json").read_text())
LM590 = {
    **{f"message {m}": "message" for m in LM590_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"
       for f in LM590_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM590_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM590_SPEC["added_enums"] for v in e["values"]},
    **{f"value {v['enum']} = {v['number']}": v["name"] for v in LM590_SPEC["added_values"]},
}


def lm590(key: str, old, new, head: dict) -> bool:
    """LM-590: MbsInput history = 10, prepayment = 11, pass_through_rate = 12,
    payment_delay_days = 13, program = 14 and model_yield = 15, messages
    PoolMonthProto and PrepaymentAssumptionProto, enums
    PrepaymentConventionProto and PrepaymentSourceProto, and MeasureProto
    WEIGHTED_AVERAGE_LIFE = 39 added. Additions of exactly these only;
    MbsInput 1, 2 and 20 and every MbsExtensionProto field (wac = 3 stays a
    decimal fraction) keep their numbers, names and types."""
    return old is None and key in LM590 and new == LM590[key]


LM587_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-587.json").read_text())
LM587 = {
    **{f"message {m}": "message" for m in LM587_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"
       for f in LM587_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM587_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM587_SPEC["added_enums"] for v in e["values"]},
}


def lm587(key: str, old, new, head: dict) -> bool:
    """LM-587: IndexConstituentProto.shares_held = 4,
    QueryPositionRequestProto.lookthrough = 34 (bool), message
    PositionLookthroughProto (via_security = 1, line_kind = 2), enum
    LookthroughLineKindProto (UNKNOWN_LINE_KIND, DIRECT, DERIVED,
    CASH_AND_OTHER, PREMIUM_DISCOUNT) and PositionProto.lookthrough = 24
    added. Additions of exactly these only; IndexConstituentProto keeps
    fields 1-3 and every existing field keeps its number, name and type."""
    return old is None and key in LM587 and new == LM587[key]


LM571 = {
    f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}"
    for f in json.loads((REPO / "test-fixtures/field-changes/lm-571.json").read_text())["added"]
}


def lm571(key: str, old, new, head: dict) -> bool:
    """LM-571: BondInput.yield_to_maturity = 3 (optional DecimalValueProto)
    added. That addition only; clean_price, yield_convention and every other
    BondInput field keep their number, name and type, and no other input type
    gains a yield field."""
    return old is None and key in LM571 and new == LM571[key]


LM592_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-592.json").read_text())
LM592 = {
    **{f"message {m}": "message" for m in LM592_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"
       for f in LM592_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM592_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM592_SPEC["added_enums"] for v in e["values"]},
    **{f"value {v['enum']} = {v['number']}": v["name"] for v in LM592_SPEC["added_values"]},
}


def lm592(key: str, old, new, head: dict) -> bool:
    """LM-592: PriceSeriesBasisProto, PriceSeriesProto, PriceSeriesPointProto,
    PriceSeriesRequestProto, PriceSeriesInputProto (reusing LM-591's
    DividendProto and SplitProto), PriceSeriesResponseProto and ObjectTypeProto
    144-146 added. Additions of exactly these only; every existing field and
    enum value keeps its number, name and type. The two new RPCs are not wire
    keys: the descriptor tests guard Valuation and Security."""
    return old is None and key in LM592 and new == LM592[key]


LM597_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-597.json").read_text())
LM597 = {f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM597_SPEC["added"]}


def lm597(key: str, old, new, head: dict) -> bool:
    """LM-597: ValuationResponseProto psa_speed_used = 90 (DecimalValueProto)
    added. That addition only; MbsInput is not touched (the speed override and
    model yield are LM-590's prepayment = 11 and model_yield = 15), and every
    existing field keeps its number, name and type."""
    return old is None and key in LM597 and new == LM597[key]


PRICE_USED_SPEC = json.loads((REPO / "test-fixtures/removed-fields/price-used.json").read_text())
PRICE_USED_REMOVED = {f"field {f['message']} = {f['number']}": f for f in PRICE_USED_SPEC["removed_reserved"]}
PRICE_USED_RESERVED = ({f"reserved {f['message']} = {f['number']}" for f in PRICE_USED_SPEC["removed_reserved"]}
                       | {f"reserved-name {f['message']} {f['name']}" for f in PRICE_USED_SPEC["removed_reserved"]})
PRICE_USED_GONE = {
    **{f"message {m}": "message" for m in PRICE_USED_SPEC["removed_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in PRICE_USED_SPEC["removed_fields"]},
}


def price_used_removal(key: str, old, new, head: dict) -> bool:
    """Owner ruling, 21 Dec 2026 (LS-131): LM-585's PositionProto.price_used =
    23 removed only when head reserves both tag 23 and the name price_used,
    and message PriceUsedProto (price = 1, business_date = 2, source = 3)
    removed; those two reservations are the only additions. Every other field
    and value keeps its number, name and type."""
    if key in PRICE_USED_REMOVED:
        f = PRICE_USED_REMOVED[key]
        return (old == f"{f['type']} {f['name']}" and new is None
                and head.get(f"reserved {f['message']} = {f['number']}") == "reserved"
                and head.get(f"reserved-name {f['message']} {f['name']}") == "reserved")
    if key in PRICE_USED_RESERVED:
        return old is None and new == "reserved"
    return new is None and key in PRICE_USED_GONE and old == PRICE_USED_GONE[key]


POSITION_WARNINGS_SPEC = json.loads((REPO / "test-fixtures/field-changes/position-warnings-on-position.json").read_text())
POSITION_WARNINGS_ADDED = {
    f"field {f['message']} = {f['number']}": f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"
    for f in POSITION_WARNINGS_SPEC["added"]
}
POSITION_WARNINGS_REMOVED = {f"field {f['message']} = {f['number']}": f for f in POSITION_WARNINGS_SPEC["removed_reserved"]}
POSITION_WARNINGS_RESERVED = (
    {f"reserved {f['message']} = {f['number']}" for f in POSITION_WARNINGS_SPEC["removed_reserved"]}
    | {f"reserved-name {f['message']} {f['name']}" for f in POSITION_WARNINGS_SPEC["removed_reserved"]})
POSITION_WARNINGS_GONE = {
    **{f"message {m}": "message" for m in POSITION_WARNINGS_SPEC["removed_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}"
       for f in POSITION_WARNINGS_SPEC["removed_fields"]},
}


def position_warnings_on_position(key: str, old, new, head: dict) -> bool:
    """Owner ruling, 21 Dec 2026 (LS-131): P&L warnings move onto the
    position. PositionProto.warnings = 25 (repeated WarningProto) and
    WarningProto.measure = 4 added; LM-585's WarningProto.position_warning = 3
    removed only when head reserves both tag 3 and the name position_warning,
    and message PositionWarningProto (position_index = 1, measure = 2)
    removed; those two reservations are the only other additions. ErrorCode
    and every other field and value keep their number, name and type."""
    if key in POSITION_WARNINGS_ADDED:
        return old is None and new == POSITION_WARNINGS_ADDED[key]
    if key in POSITION_WARNINGS_REMOVED:
        f = POSITION_WARNINGS_REMOVED[key]
        return (old == f"{f['type']} {f['name']}" and new is None
                and head.get(f"reserved {f['message']} = {f['number']}") == "reserved"
                and head.get(f"reserved-name {f['message']} {f['name']}") == "reserved")
    if key in POSITION_WARNINGS_RESERVED:
        return old is None and new == "reserved"
    return new is None and key in POSITION_WARNINGS_GONE and old == POSITION_WARNINGS_GONE[key]


LM621_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-621.json").read_text())
LM621 = {f"value {v['enum']} = {v['number']}": v["name"] for v in LM621_SPEC["added_values"]}


def lm621(key: str, old, new, head: dict) -> bool:
    """LM-621: ErrorCode FRN_NO_FIXING = 9 added (the typed warning for a
    missing FRN fixing). That addition only; every other field and value
    keeps its number, name and type."""
    return old is None and key in LM621 and new == LM621[key]


LM633_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-633.json").read_text())
LM633 = {f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM633_SPEC["added"]}


def lm633(key: str, old, new, head: dict) -> bool:
    """LM-633: EquityDetailsProto first_trade_date = 1 (LocalDateProto)
    added. That addition only; every existing field keeps its number, name
    and type."""
    return old is None and key in LM633 and new == LM633[key]


LM644_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-644.json").read_text())
LM644 = {
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM644_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM644_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM644_SPEC["added_enums"] for v in e["values"]},
    **{f"value {v['enum']} = {v['number']}": v["name"] for v in LM644_SPEC["added_values"]},
}


def lm644(key: str, old, new, head: dict) -> bool:
    """LM-644: enum SettlementStatusProto (UNSPECIFIED, PENDING, SETTLED),
    TransactionProto.settlement_status = 17, TransactionTypeProto FEE = 9 and
    FieldProto SETTLEMENT_STATUS = 33 added. Additions of exactly these only;
    PositionStatusProto and every existing field and value keep their number,
    name and type."""
    return old is None and key in LM644 and new == LM644[key]


LM652_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-652.json").read_text())
LM652 = {
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM652_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM652_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM652_SPEC["added_enums"] for v in e["values"]},
}


def lm652(key: str, old, new, head: dict) -> bool:
    """LM-652: enum StrategyRoleProto (UNKNOWN_STRATEGY_ROLE,
    CUSTOMER_PRINCIPAL, BUSINESS_INCOME) and StrategyProto.role = 12 added.
    Additions of exactly these only; every existing StrategyProto field keeps
    its number, name and type."""
    return old is None and key in LM652 and new == LM652[key]


LM654_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-654.json").read_text())
LM654 = {f"value {v['enum']} = {v['number']}": v["name"] for v in LM654_SPEC["added_values"]}


def lm654(key: str, old, new, head: dict) -> bool:
    """LM-654: FieldProto TRADE_NAME = 34 added. An addition of exactly this
    value only; STRATEGY and every existing value keep their number and name."""
    return old is None and key in LM654 and new == LM654[key]


LM667_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-667.json").read_text())
LM667 = {f"value {v['enum']} = {v['number']}": v["name"] for v in LM667_SPEC["added_values"]}


def lm667(key: str, old, new, head: dict) -> bool:
    """LM-667: PriceSourceProto PLACEHOLDER = 6 and NYFED_OPERATION = 7 added.
    Additions of exactly these values only; every existing value keeps its
    number and name, and unset still reads as MARKET."""
    return old is None and key in LM667 and new == LM667[key]


LM668_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-668.json").read_text())
LM668 = {f"value {v['enum']} = {v['number']}": v["name"] for v in LM668_SPEC["added_values"]}


def lm668(key: str, old, new, head: dict) -> bool:
    """LM-668: MeasureProto MATURITY_PROFIT_LOSS = 40 and COUPON_INCOME = 41,
    and ErrorCode LOT_INCOMPLETE = 10 and SECURITY_TERMS_INCOMPLETE = 11
    added. Additions of exactly these values only; every existing value keeps
    its number and name."""
    return old is None and key in LM668 and new == LM668[key]



LM673_SPEC = json.loads((REPO / "test-fixtures/removed-fields/lm-673.json").read_text())
LM673_REMOVED = {f"field {f['message']} = {f['number']}": f for f in LM673_SPEC["removed_reserved"]}
LM673_RESERVED = ({f"reserved {f['message']} = {f['number']}" for f in LM673_SPEC["removed_reserved"]}
                  | {f"reserved-name {f['message']} {f['name']}" for f in LM673_SPEC["removed_reserved"]})


def lm673(key: str, old, new, head: dict) -> bool:
    """LM-673 (owner ruling, 23 Dec 2026): LM-532's PriceProto.trade_time =
    18 removed only when head reserves both tag 18 and the name trade_time;
    those two reservations are the only additions. as_of is the execution
    time. Every other PriceProto field keeps its number, name and type."""
    if key in LM673_REMOVED:
        f = LM673_REMOVED[key]
        return (old == f"{f['type']} {f['name']}" and new is None
                and head.get(f"reserved {f['message']} = {f['number']}") == "reserved"
                and head.get(f"reserved-name {f['message']} {f['name']}") == "reserved")
    if key in LM673_RESERVED:
        return old is None and new == "reserved"
    return False


LM676_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-676.json").read_text())
LM676 = {
    **{f"message {m}": "message" for m in LM676_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"
       for f in LM676_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM676_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM676_SPEC["added_enums"] for v in e["values"]},
    **{f"value {v['enum']} = {v['number']}": v["name"] for v in LM676_SPEC["added_values"]},
}


def lm676(key: str, old, new, head: dict) -> bool:
    """LM-676: DividendTaxSplitProto with enums DividendTaxTypeProto and
    DividendTaxSplitStatusProto, DividendProto.tax_splits = 17 (repeated),
    TransactionProto.dividend_id = 31, MeasureProto DIVIDEND_INCOME = 42,
    enum LookthroughExclusionReasonProto, LookthroughLineKindProto
    EXCLUDED = 5, PositionLookthroughProto.excluded_reason = 3,
    IndexExcludedHoldingProto and IndexCompositionProto.excluded_holdings = 22
    (repeated) added.
    Additions of exactly these only; every existing field and value keeps its
    number, name and type."""
    return old is None and key in LM676 and new == LM676[key]



LM685_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-685.json").read_text())
LM685 = {
    **{f"message {m}": "message" for m in LM685_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM685_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM685_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM685_SPEC["added_enums"] for v in e["values"]},
    **{f"value {v['enum']} = {v['number']}": v["name"] for v in LM685_SPEC["added_values"]},
}


def lm685(key: str, old, new, head: dict) -> bool:
    """LM-685: OptionDetailsProto (fields 1-9) with nested enums OptionType,
    ExerciseStyle and SettlementType, SecurityProto.option_details = 208 in
    oneof non_bond_details, ProductTypeProto EQUITY_VANILLA = 70 and
    FieldViolationProto.code = 4 added.
    Additions of exactly these only; every existing field and value keeps its
    number, name and type."""
    return old is None and key in LM685 and new == LM685[key]


LM689_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-689.json").read_text())
LM689 = {f"value {v['enum']} = {v['number']}": v["name"] for v in LM689_SPEC["added_values"]}


def lm689(key: str, old, new, head: dict) -> bool:
    """LM-689: MeasureProto MODEL_PRICE = 43, IMPLIED_VOLATILITY = 44,
    DELTA = 45, GAMMA = 46, VEGA = 47, THETA = 48, RHO = 49 and
    DELTA_SHARES = 50, and ErrorCode EXPIRED = 12, MISSING_INPUT = 13,
    PRICE_BELOW_EXERCISE_VALUE = 14 and NO_IMPLIED_VOLATILITY = 15 added.
    Additions of exactly these values only: no field or message, and every
    existing value keeps its number and name."""
    return old is None and key in LM689 and new == LM689[key]


LM686_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-686.json").read_text())
LM686 = {
    **{f"message {m}": "message" for m in LM686_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM686_SPEC["added"]},
}


def lm686(key: str, old, new, head: dict) -> bool:
    """LM-686: message OptionInput (security = 1, unit_price = 2),
    ProductInput.option = 16 in oneof input and PriceProto.source_reference
    = 19 added. Additions of exactly these only; every existing field and
    value keeps its number, name and type, and PriceProto 18 stays reserved."""
    return old is None and key in LM686 and new == LM686[key]


LM688_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-688.json").read_text())
LM688 = {
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM688_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM688_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM688_SPEC["added_enums"] for v in e["values"]},
    **{f"value {v['enum']} = {v['number']}": v["name"] for v in LM688_SPEC["added_values"]},
}


def lm688(key: str, old, new, head: dict) -> bool:
    """LM-688: enum PositionEffectProto (POSITION_EFFECT_UNSPECIFIED = 0,
    OPEN = 1, CLOSE = 2), TransactionProto.position_effect = 32 and
    TransactionTypeProto OPTION_EXERCISE = 10, OPTION_ASSIGNMENT = 11 and
    OPTION_EXPIRY = 12 added. Additions of exactly these only; every existing
    field and value keeps its number, name and type."""
    return old is None and key in LM688 and new == LM688[key]


LM691_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-691.json").read_text())
LM691 = {
    **{f"message {m}": "message" for m in LM691_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM691_SPEC["added"]},
}


def lm691(key: str, old, new, head: dict) -> bool:
    """LM-691: OptionInput.underlier_price = 3, rate_curve = 4
    (SecurityBasedCurveInput) and dividends = 5 (OptionDividendsInput);
    messages OptionDividendsInput, OptionDividendInput (DividendProto
    dividend = 1, bool projected = 2) and OptionInputsUsedProto; and
    ValuationResponseProto.option_inputs_used = 100 added. Additions of exactly
    these only, with exactly these types: no ProductInput.input case, no
    DividendProto field, and every existing field keeps its number, name and
    type."""
    return old is None and key in LM691 and new == LM691[key]


LM699_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-699.json").read_text())
LM699 = {
    **{f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM699_SPEC["added"]},
    **{f"enum {e['enum']}": "enum" for e in LM699_SPEC["added_enums"]},
    **{f"value {e['enum']} = {v['number']}": v["name"] for e in LM699_SPEC["added_enums"] for v in e["values"]},
}


def lm699(key: str, old, new, head: dict) -> bool:
    """LM-699: enum TransactionOrderByProto (TRANSACTION_ORDER_BY_UNSET,
    TRADE_DATE_NEWEST_FIRST, TRADE_DATE_OLDEST_FIRST) and
    QueryTransactionRequestProto.order_by = 25 added. Additions of exactly
    these only; every existing QueryTransactionRequestProto field keeps its
    number, name and type."""
    return old is None and key in LM699 and new == LM699[key]


LM690_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-690.json").read_text())
LM690 = {f"field {f['message']} = {f['number']}": f"{f['type']} {f['name']}" for f in LM690_SPEC["added"]}


def lm690(key: str, old, new, head: dict) -> bool:
    """LM-690: TransactionProto.premium_basis_adjustment = 33 (DecimalValueProto)
    added. An addition of exactly this only; every existing field keeps its
    number, name and type."""
    return old is None and key in LM690 and new == LM690[key]


LM704_SPEC = json.loads((REPO / "test-fixtures/field-changes/lm-704.json").read_text())
LM704 = {
    **{f"message {m}": "message" for m in LM704_SPEC["added_messages"]},
    **{f"field {f['message']} = {f['number']}": f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"
       for f in LM704_SPEC["added"]},
    **{f"value {v['enum']} = {v['number']}": v["name"] for v in LM704_SPEC["added_values"]},
}


def lm704(key: str, old, new, head: dict) -> bool:
    """LM-704: SecurityValuationRequestProto, SecurityValuationResponseProto
    (reusing ValuationResponseProto, PriceProto and MeasureProto unchanged)
    and ObjectTypeProto 147-148 added. Additions of exactly these only; every
    existing field and enum value keeps its number, name and type. The new
    RPC is not a wire key: the descriptor tests guard Security.GetValuation."""
    return old is None and key in LM704 and new == LM704[key]


ALLOWED = [lm318, lm332, lm343, lm348, lm349, lm344, lm365, lm367, lm364, lm382, lm389, lm395, lm408, lm412, lm411,
           lm433, lm465, lm477, lm484, lm491, lm498, lm508, lm509, lm514,
           lm522, lm529, lm531, lm532, lm536, lm540, lm520, lm551, lm574, lm585, lm584,
           lm588, lm591, lm587, lm590, lm571, lm592, lm597, price_used_removal,
           position_warnings_on_position, lm621, lm633, lm644, lm652, lm654, lm667, lm668, lm673, lm676, lm685,
           lm689, lm686, lm688, lm691, lm699, lm690, lm704]


def main() -> int:
    base = sys.argv[1] if len(sys.argv) > 1 else default_base()
    with tempfile.TemporaryDirectory() as tmp:
        with tarfile.open(fileobj=BytesIO(git("archive", "--format=tar", base, PROTOS))) as tar:
            tar.extractall(tmp, filter="data")
        before = shape(compile_set(Path(tmp) / PROTOS))
    after = shape(compile_set(REPO / PROTOS))

    changes = sorted(k for k in before.keys() | after.keys() if before.get(k) != after.get(k))
    bad = [k for k in changes if not any(rule(k, before.get(k), after.get(k), after) for rule in ALLOWED)]
    for k in bad:
        print(f"wire-diff: not allowed: {k}: {before.get(k)} -> {after.get(k)}", file=sys.stderr)
    print(f"wire-diff: {len(changes)} wire changes since {base[:12]}, {len(bad)} not allowed")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
