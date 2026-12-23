//! LM-587 — ETF look-through contract. Parity with Python
//! test_lm587_lookthrough.py, Java EtfLookthroughContractTest and JS
//! etf_lookthrough.test.ts.
//!
//! IndexConstituentProto keeps fields 1-3 and adds shares_held = 4; a
//! composition with an ETF owner round-trips. QueryPositionRequestProto.lookthrough
//! is bool 34 and PositionProto.lookthrough is message 24; LookthroughLineKindProto
//! is 0-4. The descriptor checks read the committed descriptor set, so a stale
//! .bin fails. With look-through unset, a request, a response and an index
//! composition serialize byte-identical to main before LM-587; setting it
//! changes the bytes. The golden cases in
//! ledger-models-protos/fixtures/etf_lookthrough_golden_cases.json match the
//! method in the lookthrough comment, computed with rust_decimal. LM-647:
//! every constituent with a price_type holds the shares_held unit rule
//! (PERCENTAGE: shares_held = face_held ÷ 100; shares_held × price = fund_mv
//! with no extra divisor).

use std::collections::BTreeMap;
use std::str::FromStr;

use ledger_models::fintekkers::models::position::{
    field_map_entry::FieldMapValueOneOf, FieldMapEntry, FieldProto, LookthroughExclusionReasonProto,
    LookthroughLineKindProto, MeasureMapEntry,
    MeasureProto, PositionFilterOperator, PositionFilterProto, PositionLookthroughProto, PositionProto,
    PositionTypeProto, PositionViewProto,
};
use ledger_models::fintekkers::models::security::{
    IdentifierProto, IdentifierTypeProto, IndexCompositionProto, IndexConstituentProto, IndexExcludedHoldingProto,
    ProductTypeProto,
    SecurityProto,
};
use ledger_models::fintekkers::models::util::{DecimalValueProto, LocalDateProto, LocalTimestampProto};
use ledger_models::fintekkers::proto::LEDGER_MODELS_PROTO_FILE_DESCRIPTOR_SET;
use ledger_models::fintekkers::requests::position::{QueryPositionRequestProto, QueryPositionResponseProto};
use ledger_models::fintekkers::requests::util::errors::{ErrorCode, Message as ErrorMessage, SummaryProto, WarningProto};
use ledger_models::fintekkers::wrappers::models::utils::decimal::{decimal_proto, require_decimal};
use prost::Message;
use prost_types::field_descriptor_proto::{Label, Type};
use prost_types::{DescriptorProto, EnumDescriptorProto, FieldDescriptorProto, FileDescriptorSet};
use rust_decimal::{Decimal, RoundingStrategy};
use serde_json::Value;

// Serialized on main at 2072cdb7, before LM-587, from the builders below
// (the same builders as test_lm587_lookthrough.py).
const REQUEST_ON_MAIN: &str = concat!(
    "a00102a80101f201020c34fa01010282020daa010a08343203455446a001018a021a0a0608808e8cd2061210416d65726963612f",
    "4e65775f596f726b"
);
const RESPONSE_ON_MAIN: &str = concat!(
    "f2017450015802a2010b080212075a0303d4786002aa0150080c224c0a3c747970652e676f6f676c65617069732e636f6d2f6669",
    "6e74656b6b6572732e6d6f64656c732e73656375726974792e536563757269747950726f746f120c5017d202072a035350593001",
    "b2010c5028d202072a035553443001f2017550015802a2010b080212075a030186a06002aa0151080c224d0a3c747970652e676f",
    "6f676c65617069732e636f6d2f66696e74656b6b6572732e6d6f64656c732e73656375726974792e536563757269747950726f74",
    "6f120d5014d202082a044141504c3001b2010c5028d202072a035553443001c2023312310801122d0a2b6e6f20686f6c64696e67",
    "7320666f7220515151206f6e206f72206265666f726520323032362d30362d3330"
);
const COMPOSITION_ON_MAIN: &str = concat!(
    "520c501ed202072a0353505830015a0708ea0f1006181ea2011d0a0d5014d202082a044141504c300112065a0201f460041a045a",
    "02c350"
);

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn unhex(s: &str) -> Vec<u8> {
    (0..s.len()).step_by(2).map(|i| u8::from_str_radix(&s[i..i + 2], 16).expect("hex")).collect()
}

fn dec_proto(unscaled_hex: &str, scale: u32) -> DecimalValueProto {
    DecimalValueProto { unscaled_value: unhex(unscaled_hex), scale }
}

fn ticker(ticker: &str, product_type: ProductTypeProto) -> SecurityProto {
    SecurityProto {
        product_type: product_type as i32,
        identifiers: vec![IdentifierProto {
            identifier_value: ticker.to_string(),
            identifier_type: IdentifierTypeProto::ExchTicker as i32,
            ..Default::default()
        }],
        ..Default::default()
    }
}

fn request() -> QueryPositionRequestProto {
    QueryPositionRequestProto {
        position_type: PositionTypeProto::TaxLot as i32,
        position_view: PositionViewProto::DefaultView as i32,
        fields: vec![FieldProto::Security as i32, FieldProto::ProductType as i32],
        measures: vec![MeasureProto::MarketValue as i32],
        filter_fields: Some(PositionFilterProto {
            filters: vec![FieldMapEntry {
                field: FieldProto::ProductType as i32,
                field_map_value_one_of: Some(FieldMapValueOneOf::StringValue("ETF".to_string())),
                operator: PositionFilterOperator::Equals as i32,
            }],
            ..Default::default()
        }),
        as_of: Some(LocalTimestampProto {
            timestamp: Some(prost_types::Timestamp { seconds: 1_782_777_600, nanos: 0 }),
            time_zone: "America/New_York".to_string(),
        }),
        ..Default::default()
    }
}

fn row(t: &str, product_type: ProductTypeProto, mv_hex: &str) -> PositionProto {
    let security = prost_types::Any {
        type_url: "type.googleapis.com/fintekkers.models.security.SecurityProto".to_string(),
        value: ticker(t, product_type).encode_to_vec(),
    };
    PositionProto {
        position_view: PositionViewProto::DefaultView as i32,
        position_type: PositionTypeProto::TaxLot as i32,
        measures: vec![MeasureMapEntry {
            measure: MeasureProto::MarketValue as i32,
            measure_decimal_value: Some(dec_proto(mv_hex, 2)),
        }],
        fields: vec![FieldMapEntry {
            field: FieldProto::Security as i32,
            field_map_value_one_of: Some(FieldMapValueOneOf::FieldValuePacked(security)),
            ..Default::default()
        }],
        reporting_currency: Some(ticker("USD", ProductTypeProto::Currency)),
        ..Default::default()
    }
}

fn response() -> QueryPositionResponseProto {
    QueryPositionResponseProto {
        positions: vec![
            row("SPY", ProductTypeProto::Etf, "03d478"),
            row("AAPL", ProductTypeProto::CommonStock, "0186a0"),
        ],
        errors_or_warnings: Some(SummaryProto {
            warnings: vec![WarningProto {
                code: ErrorCode::Warning as i32,
                detail: Some(ErrorMessage {
                    message_for_user: "no holdings for QQQ on or before 2026-06-30".to_string(),
                    ..Default::default()
                }),
                ..Default::default()
            }],
            ..Default::default()
        }),
        ..Default::default()
    }
}

fn composition(owner: SecurityProto, constituent: IndexConstituentProto) -> IndexCompositionProto {
    IndexCompositionProto {
        index_security: Some(owner),
        effective_date: Some(LocalDateProto { year: 2026, month: 6, day: 30 }),
        constituents: vec![IndexConstituentProto {
            security: Some(ticker("AAPL", ProductTypeProto::CommonStock)),
            ..constituent
        }],
        ..Default::default()
    }
}

fn descriptor_set() -> FileDescriptorSet {
    FileDescriptorSet::decode(LEDGER_MODELS_PROTO_FILE_DESCRIPTOR_SET).expect("descriptor set")
}

fn message(set: &FileDescriptorSet, package: &str, name: &str) -> DescriptorProto {
    set.file
        .iter()
        .filter(|f| f.package() == package)
        .flat_map(|f| f.message_type.iter())
        .find(|m| m.name() == name)
        .unwrap_or_else(|| panic!("no message {package}.{name}"))
        .clone()
}

fn enum_type(set: &FileDescriptorSet, package: &str, name: &str) -> EnumDescriptorProto {
    set.file
        .iter()
        .filter(|f| f.package() == package)
        .flat_map(|f| f.enum_type.iter())
        .find(|e| e.name() == name)
        .unwrap_or_else(|| panic!("no enum {package}.{name}"))
        .clone()
}

fn field(m: &DescriptorProto, number: i32) -> FieldDescriptorProto {
    m.field.iter().find(|f| f.number() == number).unwrap_or_else(|| panic!("no field {number}")).clone()
}

const SECURITY: &str = ".fintekkers.models.security.SecurityProto";
const DECIMAL: &str = ".fintekkers.models.util.DecimalValueProto";

// Metric 1: IndexConstituentProto.

#[test]
fn constituent_fields_1_to_3_are_unchanged() {
    let m = message(&descriptor_set(), "fintekkers.models.security", "IndexConstituentProto");
    for (number, name, type_name) in [(1, "security", SECURITY), (2, "weight", DECIMAL), (3, "shares_in_index", DECIMAL)] {
        let f = field(&m, number);
        assert_eq!((f.name(), f.type_name()), (name, type_name), "field {number}");
    }
}

#[test]
fn shares_held_is_decimal_field_4() {
    let m = message(&descriptor_set(), "fintekkers.models.security", "IndexConstituentProto");
    let f = field(&m, 4);
    assert_eq!((f.name(), f.type_name(), f.label()), ("shares_held", DECIMAL, Label::Optional));
    assert_eq!(m.field.len(), 4);
}

#[test]
fn etf_owner_composition_round_trips() {
    let sent = composition(
        ticker("SPY", ProductTypeProto::Etf),
        IndexConstituentProto { shares_held: Some(decimal_proto(&Decimal::from(50_000))), ..Default::default() },
    );
    let back = IndexCompositionProto::decode(sent.encode_to_vec().as_slice()).expect("decode");
    assert_eq!(back, sent);
    assert_eq!(back.index_security.as_ref().unwrap().product_type, ProductTypeProto::Etf as i32);
    let held = require_decimal(&back.constituents[0].shares_held, "shares_held").expect("shares_held");
    assert_eq!(held, Decimal::from(50_000));
}

#[test]
fn index_composition_without_shares_held_is_byte_identical_to_main() {
    let c = composition(
        ticker("SPX", ProductTypeProto::EquityIndex),
        IndexConstituentProto {
            weight: Some(dec_proto("01f4", 4)),
            shares_in_index: Some(dec_proto("c350", 0)),
            ..Default::default()
        },
    );
    assert_eq!(hex(&c.encode_to_vec()), COMPOSITION_ON_MAIN);
    assert!(c.constituents[0].shares_held.is_none());
}

// Metric 2: the request flag.

#[test]
fn request_without_lookthrough_is_byte_identical_to_main() {
    let r = request();
    assert_eq!(hex(&r.encode_to_vec()), REQUEST_ON_MAIN);
    assert!(!r.lookthrough);
}

#[test]
fn setting_lookthrough_changes_the_request_bytes() {
    let flagged = hex(&QueryPositionRequestProto { lookthrough: true, ..request() }.encode_to_vec());
    assert_ne!(flagged, REQUEST_ON_MAIN);
    assert_eq!(flagged, format!("{REQUEST_ON_MAIN}900201"));
}

#[test]
fn lookthrough_is_bool_field_34() {
    let m = message(&descriptor_set(), "fintekkers.requests.position", "QueryPositionRequestProto");
    let f = field(&m, 34);
    assert_eq!((f.name(), f.r#type()), ("lookthrough", Type::Bool));
}

#[test]
fn position_lookthrough_is_message_field_24() {
    let set = descriptor_set();
    let f = field(&message(&set, "fintekkers.models.position", "PositionProto"), 24);
    assert_eq!((f.name(), f.type_name()), ("lookthrough", ".fintekkers.models.position.PositionLookthroughProto"));
    let sub = message(&set, "fintekkers.models.position", "PositionLookthroughProto");
    assert_eq!((field(&sub, 1).name(), field(&sub, 1).type_name()), ("via_security", SECURITY));
    assert_eq!(
        (field(&sub, 2).name(), field(&sub, 2).type_name()),
        ("line_kind", ".fintekkers.models.position.LookthroughLineKindProto")
    );
}

// Metric 3: line kinds and the response.

#[test]
fn line_kinds_are_0_to_5() {
    let e = enum_type(&descriptor_set(), "fintekkers.models.position", "LookthroughLineKindProto");
    let values: BTreeMap<i32, &str> = e.value.iter().map(|v| (v.number(), v.name())).collect();
    assert_eq!(
        values,
        BTreeMap::from([
            (0, "UNKNOWN_LINE_KIND"),
            (1, "DIRECT"),
            (2, "DERIVED"),
            (3, "CASH_AND_OTHER"),
            (4, "PREMIUM_DISCOUNT"),
            // LM-676 appends EXCLUDED = 5; 0-4 keep their number and name.
            (5, "EXCLUDED"),
        ])
    );
    assert_eq!(LookthroughLineKindProto::PremiumDiscount as i32, 4);
    assert_eq!(LookthroughLineKindProto::Excluded as i32, 5);
}

#[test]
fn response_on_main_reserialises_byte_identical_without_tag_24() {
    assert_eq!(hex(&response().encode_to_vec()), RESPONSE_ON_MAIN);
    let parsed = QueryPositionResponseProto::decode(unhex(RESPONSE_ON_MAIN).as_slice()).expect("decode");
    assert_eq!(hex(&parsed.encode_to_vec()), RESPONSE_ON_MAIN);
    assert_eq!(parsed.positions.len(), 2);
    assert!(parsed.positions.iter().all(|p| p.lookthrough.is_none()));
    let warning = &parsed.errors_or_warnings.as_ref().unwrap().warnings[0];
    assert_eq!(warning.detail.as_ref().unwrap().message_for_user, "no holdings for QQQ on or before 2026-06-30");
}

#[test]
fn setting_position_lookthrough_changes_the_response_bytes() {
    let mut r = response();
    r.positions[0].lookthrough =
        Some(PositionLookthroughProto { line_kind: LookthroughLineKindProto::Direct as i32, ..Default::default() });
    assert_ne!(hex(&r.encode_to_vec()), RESPONSE_ON_MAIN);
}

// Metric 4: the golden cases, computed from the inputs with rust_decimal.

fn golden() -> Value {
    let path = format!(
        "{}/../ledger-models-protos/fixtures/etf_lookthrough_golden_cases.json",
        env!("CARGO_MANIFEST_DIR")
    );
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"))
}

fn num(v: &Value, key: &str) -> Decimal {
    Decimal::from_str(v[key].as_str().unwrap_or_else(|| panic!("{key} string"))).expect("decimal")
}

fn cent(x: Decimal) -> Decimal {
    x.round_dp_with_strategy(2, RoundingStrategy::MidpointNearestEven)
}

#[test]
fn golden_cases_match_the_method() {
    let fixture = golden();
    let cases = fixture["cases"].as_array().expect("cases");
    assert_eq!(cases.len(), 7);
    for c in cases {
        let name = c["name"].as_str().expect("name");
        let expected = &c["expected"];
        let (qty, price, nav, outstanding) =
            (num(c, "etf_qty"), num(c, "etf_price"), num(c, "nav"), num(c, "shares_outstanding"));
        assert!(c["etf"] == "SPY" || c["etf"] == "BIL", "{name}");

        let constituents = c["constituents"].as_array().expect("constituents");
        let derived = expected["derived"].as_array().expect("derived");
        assert_eq!(constituents.len(), derived.len(), "{name}");
        let mut sum_derived = Decimal::ZERO;
        for (k, want) in constituents.iter().zip(derived) {
            assert_eq!(k["ticker"], want["ticker"], "{name}");
            let q = (qty * num(k, "shares_held") / outstanding)
                .round_dp_with_strategy(12, RoundingStrategy::MidpointNearestEven);
            assert_eq!(q, num(want, "qty"), "{name} {} qty", k["ticker"]);
            let mv = cent(q * num(k, "price"));
            assert_eq!(mv, num(want, "mv"), "{name} {} mv", k["ticker"]);
            sum_derived += mv;
        }

        let etf_mv = cent(qty * price);
        let premium_discount = cent(qty * (price - nav));
        let cash_and_other = etf_mv - premium_discount - sum_derived;
        assert_eq!(etf_mv, num(expected, "etf_mv"), "{name}");
        assert_eq!(premium_discount, num(expected, "premium_discount"), "{name}");
        assert_eq!(cash_and_other, num(expected, "cash_and_other"), "{name}");
        // Cash & other = ETF qty × NAV − Σ derived MV, within a cent of the unrounded formula.
        assert!((cash_and_other - (qty * nav - sum_derived)).abs() <= Decimal::new(1, 2), "{name}");
        // All lines sum to the ETF MV to the cent.
        let total = derived.iter().map(|d| num(d, "mv")).sum::<Decimal>()
            + num(expected, "cash_and_other")
            + num(expected, "premium_discount");
        assert_eq!(total, num(expected, "etf_mv"), "{name}");
    }
}

// LM-647: the shares_held unit rule. The numbers come only from the fixture.

#[test]
fn golden_cases_hold_the_unit_rule() {
    let fixture = golden();
    let mut checked = BTreeMap::from([("PERCENTAGE", 0), ("ABSOLUTE", 0)]);
    for c in fixture["cases"].as_array().expect("cases") {
        for k in c["constituents"].as_array().expect("constituents") {
            let label = format!("{} {}", c["name"], k["ticker"]);
            let Some(price_type) = k.get("price_type") else {
                assert!(k.get("face_held").is_none() && k.get("fund_mv").is_none(), "{label}");
                continue;
            };
            let price_type = price_type.as_str().expect("price_type string");
            assert!(k.get("fund_mv").is_some(), "{label}");
            if price_type == "PERCENTAGE" {
                assert!(k.get("face_held").is_some(), "{label}");
                assert_eq!(num(k, "face_held") / Decimal::ONE_HUNDRED, num(k, "shares_held"), "{label}");
            } else {
                assert!(k.get("face_held").is_none(), "{label}");
            }
            assert_eq!(num(k, "shares_held") * num(k, "price"), num(k, "fund_mv"), "{label}");
            *checked.get_mut(price_type).unwrap_or_else(|| panic!("{label}: price_type {price_type}")) += 1;
        }
    }
    assert!(checked["PERCENTAGE"] >= 1 && checked["ABSOLUTE"] >= 1, "{checked:?}");
}

#[test]
fn golden_cases_cover_the_unit_rule() {
    let fixture = golden();
    let cases = fixture["cases"].as_array().expect("cases");
    let only = |name: &str| {
        let c = cases.iter().find(|c| c["name"] == name).unwrap_or_else(|| panic!("no case {name}"));
        let constituents = c["constituents"].as_array().expect("constituents");
        assert_eq!(constituents.len(), 1, "{name}");
        constituents[0].clone()
    };
    let tbill = only("BIL TBILL per 100 face");
    assert_eq!(tbill["price_type"], "PERCENTAGE");
    assert!(tbill.get("face_held").is_some());
    let equity = only("SPY equity shares_held unchanged");
    assert_eq!(equity["price_type"], "ABSOLUTE");
    assert!(equity.get("face_held").is_none());
}

// ---------- LM-676: EXCLUDED = 5 and excluded_reason = 3 ----------

fn pre_change(key: &str) -> Value {
    let path = format!("{}/../ledger-models-protos/fixtures/lm676_pre_change_payloads.json", env!("CARGO_MANIFEST_DIR"));
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    let v: Value = serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"));
    v[key].clone()
}

#[test]
fn lm676_excluded_reason_is_enum_field_3() {
    let set = descriptor_set();
    let f = field(&message(&set, "fintekkers.models.position", "PositionLookthroughProto"), 3);
    assert_eq!(f.name(), "excluded_reason");
    assert_eq!(f.type_name(), ".fintekkers.models.position.LookthroughExclusionReasonProto");
    let e = enum_type(&set, "fintekkers.models.position", "LookthroughExclusionReasonProto");
    let values: BTreeMap<i32, &str> = e.value.iter().map(|v| (v.number(), v.name())).collect();
    assert_eq!(
        values,
        BTreeMap::from([(0, "UNKNOWN_EXCLUSION_REASON"), (1, "UNRESOLVED_HOLDING"), (2, "UNSUPPORTED_INSTRUMENT")])
    );
}

#[test]
fn lm676_excluded_line_keeps_its_kind_reason_and_own_total() {
    let original = PositionProto {
        position_view: PositionViewProto::DefaultView as i32,
        position_type: PositionTypeProto::TaxLot as i32,
        measures: vec![MeasureMapEntry {
            measure: MeasureProto::MarketValue as i32,
            measure_decimal_value: Some(decimal_proto(&Decimal::from_str("1234567.89").expect("decimal"))),
        }],
        lookthrough: Some(PositionLookthroughProto {
            via_security: Some(ticker("JEPI", ProductTypeProto::Etf)),
            line_kind: LookthroughLineKindProto::Excluded as i32,
            excluded_reason: LookthroughExclusionReasonProto::UnsupportedInstrument as i32,
        }),
        ..Default::default()
    };
    let parsed = PositionProto::decode(original.encode_to_vec().as_slice()).expect("decode");
    assert_eq!(parsed, original);
    let lookthrough = parsed.lookthrough.as_ref().expect("lookthrough");
    assert_eq!(lookthrough.line_kind, LookthroughLineKindProto::Excluded as i32);
    assert_eq!(lookthrough.excluded_reason, LookthroughExclusionReasonProto::UnsupportedInstrument as i32);
    assert_eq!(lookthrough.via_security.as_ref().expect("via").identifiers[0].identifier_value, "JEPI");
    assert_eq!(parsed.measures.len(), 1);
    assert_eq!(parsed.measures[0].measure, MeasureProto::MarketValue as i32);
    let mv = require_decimal(&parsed.measures[0].measure_decimal_value, "measure_decimal_value").expect("mv");
    assert_eq!(mv.to_string(), "1234567.89");
}

#[test]
fn lm676_a_non_excluded_line_reads_its_reason_as_unset() {
    let derived = PositionLookthroughProto {
        via_security: Some(ticker("JEPI", ProductTypeProto::Etf)),
        line_kind: LookthroughLineKindProto::Derived as i32,
        ..Default::default()
    };
    let parsed = PositionLookthroughProto::decode(derived.encode_to_vec().as_slice()).expect("decode");
    assert_eq!(parsed.excluded_reason, LookthroughExclusionReasonProto::UnknownExclusionReason as i32);
    assert_eq!(parsed.excluded_reason(), LookthroughExclusionReasonProto::UnknownExclusionReason);
}

#[test]
fn lm676_pre_change_lookthrough_decodes_unchanged() {
    let c = pre_change("lookthrough");
    let bytes = unhex(c["hex"].as_str().expect("hex"));
    let parsed = PositionLookthroughProto::decode(bytes.as_slice()).expect("decode");
    assert_eq!(parsed.line_kind().as_str_name(), c["line_kind"].as_str().expect("line_kind"));
    assert_eq!(
        parsed.via_security.as_ref().expect("via").identifiers[0].identifier_value,
        c["via_ticker"].as_str().expect("via_ticker")
    );
    assert_eq!(parsed.excluded_reason, 0);
    assert_eq!(hex(&parsed.encode_to_vec()), c["hex"].as_str().expect("hex"));
}

// ---------- LM-676: IndexCompositionProto.excluded_holdings = 22 ----------

fn excluded_holding(reason: LookthroughExclusionReasonProto, description: &str, market_value: &str) -> IndexExcludedHoldingProto {
    IndexExcludedHoldingProto {
        reason: reason as i32,
        description: description.to_string(),
        market_value: Some(decimal_proto(&Decimal::from_str(market_value).expect("decimal"))),
    }
}

#[test]
fn lm676_excluded_holdings_is_repeated_field_22() {
    let set = descriptor_set();
    let f = field(&message(&set, "fintekkers.models.security", "IndexCompositionProto"), 22);
    assert_eq!(f.name(), "excluded_holdings");
    assert_eq!(f.label(), Label::Repeated);
    assert_eq!(f.type_name(), ".fintekkers.models.security.IndexExcludedHoldingProto");
    let holding = message(&set, "fintekkers.models.security", "IndexExcludedHoldingProto");
    let fields: Vec<(i32, &str)> = holding.field.iter().map(|f| (f.number(), f.name())).collect();
    assert_eq!(fields, vec![(1, "reason"), (2, "description"), (3, "market_value")]);
    assert_eq!(field(&holding, 1).type_name(), ".fintekkers.models.position.LookthroughExclusionReasonProto");
    assert_eq!(field(&holding, 3).type_name(), ".fintekkers.models.util.DecimalValueProto");
}

#[test]
fn lm676_composition_with_two_excluded_holdings_round_trips() {
    let mut sent = composition(
        ticker("JEPI", ProductTypeProto::Etf),
        IndexConstituentProto { shares_held: Some(decimal_proto(&Decimal::from(50000))), ..Default::default() },
    );
    sent.excluded_holdings = vec![
        excluded_holding(LookthroughExclusionReasonProto::UnsupportedInstrument, "Equity-linked note basket", "2500000000.00"),
        excluded_holding(LookthroughExclusionReasonProto::UnresolvedHolding, "ZZZQ", "1234567.89"),
    ];
    let back = IndexCompositionProto::decode(sent.encode_to_vec().as_slice()).expect("decode");
    assert_eq!(back, sent);
    let read: Vec<(i32, &str, String)> = back
        .excluded_holdings
        .iter()
        .map(|h| {
            let mv = require_decimal(&h.market_value, "market_value").expect("market_value");
            (h.reason, h.description.as_str(), mv.to_string())
        })
        .collect();
    assert_eq!(
        read,
        vec![
            (LookthroughExclusionReasonProto::UnsupportedInstrument as i32, "Equity-linked note basket", "2500000000.00".to_string()),
            (LookthroughExclusionReasonProto::UnresolvedHolding as i32, "ZZZQ", "1234567.89".to_string()),
        ]
    );
}

#[test]
fn lm676_composition_without_excluded_holdings_decodes_as_an_empty_list() {
    let sent = composition(
        ticker("SPY", ProductTypeProto::Etf),
        IndexConstituentProto { shares_held: Some(decimal_proto(&Decimal::from(50000))), ..Default::default() },
    );
    let back = IndexCompositionProto::decode(sent.encode_to_vec().as_slice()).expect("decode");
    assert!(back.excluded_holdings.is_empty());
}
