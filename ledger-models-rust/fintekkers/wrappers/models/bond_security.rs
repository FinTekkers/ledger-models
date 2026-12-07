use chrono::{DateTime, Datelike, NaiveDate, TimeZone};
use rust_decimal::Decimal;

use crate::fintekkers::models::security::{
    BondDetailsProto, CouponFrequencyProto, CouponTypeProto, ProductTypeProto, SecurityProto,
};
use crate::fintekkers::models::util::LocalDateProto;
use crate::fintekkers::wrappers::models::utils::decimal::decimal_proto;
// security_type wrapper deleted in M1; use ProductTypeProto directly or ProductHierarchy helper.
use crate::fintekkers::wrappers::models::issuance::Issuance;
use crate::fintekkers::wrappers::models::tenor::Tenor;
use crate::fintekkers::wrappers::models::utils::errors::Error;
use crate::fintekkers::wrappers::util::object_types::stamp_own;

pub struct BondSecurity {
    pub proto: SecurityProto,
}

impl BondSecurity {
    pub fn from_proto(proto: SecurityProto) -> Result<Self, Error> {
        // Bond-shape membership uses the registry: any product_type that is
        // a descendant of "BOND" in hierarchy.json (TBILL, TREASURY_NOTE,
        // TREASURY_BOND, TIPS, TREASURY_FRN, STRIPS, SOVEREIGN_BOND,
        // CORP_BOND, MUNI_BOND, plus future planned leaves under
        // CREDIT_BOND / STRUCTURED_BOND) is accepted.
        use crate::fintekkers::wrappers::models::product_hierarchy;
        let pt = ProductTypeProto::from_i32(proto.product_type)
            .unwrap_or(ProductTypeProto::ProductTypeUnknown);
        let name = pt.as_str_name();
        if product_hierarchy::is_descendant_of(name, "BOND") {
            Ok(BondSecurity { proto })
        } else {
            Err(Error::NotABondSecurity)
        }
    }

    pub fn issue_date(&self) -> Option<NaiveDate> {
        bond_dates(&self.proto).0.and_then(|p| local_date_proto_to_naive(p).ok())
    }

    pub fn maturity_date(&self) -> Option<NaiveDate> {
        bond_dates(&self.proto).1.and_then(|p| local_date_proto_to_naive(p).ok())
    }

    /// Original tenor in decimal years: `maturity_date - issue_date` under
    /// ACT/ACT (Treasury convention). Returns None when either date is missing.
    pub fn original_tenor(&self) -> Option<Decimal> {
        let issue = self.issue_date()?;
        let maturity = self.maturity_date()?;
        Some(act_act_year_fraction(issue, maturity))
    }

    /// The tenor of one auction of this bond: the calendar period from that
    /// issuance's `auction_issue_date` to the bond's maturity, as Java's
    /// `BondSecurity.getIssuanceTenor` (`Period.between`). A reopened 26-week
    /// bill reads 26W for its original auction and 13W for a reopening 13
    /// weeks before maturity. None when either date is unset.
    pub fn issuance_tenor(&self, issuance: &Issuance) -> Option<Tenor> {
        Some(Tenor::between(issuance.issue_date()?, self.maturity_date()?))
    }

    /// Effective tenor in decimal years: `maturity_date - as_of` under ACT/ACT.
    /// Returns 0 if `as_of` is at or after maturity, None when maturity is missing.
    pub fn effective_tenor<Tz: TimeZone>(&self, as_of: DateTime<Tz>) -> Option<Decimal> {
        let maturity = self.maturity_date()?;
        let as_of_date = as_of.naive_utc().date();
        Some(act_act_year_fraction(as_of_date, maturity))
    }

    /// All `Issuance` records attached to the bond (auctions / reopenings).
    /// Empty when `bond_details` is unset or carries no issuance info.
    pub fn issuances(&self) -> Vec<Issuance> {
        self.proto
            .bond_details
            .as_ref()
            .map(|b| {
                b.issuance_info
                    .iter()
                    .cloned()
                    .map(Issuance::new)
                    .collect()
            })
            .unwrap_or_default()
    }

    /// Build a vanilla treasury-note-shaped `SecurityProto` from the typed
    /// inputs used by the pricer. Produces `bond_details` populated, no
    /// extensions, `product_type = TreasuryNote`.
    pub fn from_pricer_inputs(
        face_value: Decimal,
        coupon_rate: Decimal,
        coupon_type: CouponTypeProto,
        coupon_frequency: CouponFrequencyProto,
        issue_date: NaiveDate,
        maturity_date: NaiveDate,
    ) -> SecurityProto {
        stamp_own(SecurityProto {
            product_type: ProductTypeProto::TreasuryNote as i32,
            bond_details: Some(BondDetailsProto {
                coupon_rate: Some(decimal_proto(&coupon_rate)),
                coupon_type: coupon_type as i32,
                coupon_frequency: coupon_frequency as i32,
                face_value: Some(decimal_proto(&face_value)),
                issue_date: Some(date_proto(issue_date)),
                dated_date: None,
                maturity_date: Some(date_proto(maturity_date)),
                issuance_info: vec![],
                callable: false,
                #[allow(deprecated)] // LM-550: call_date is deprecated; still listed so the literal stays exhaustive.
                call_date: None,
                day_count: None,
                call_schedule: Vec::new(),
            }),
            ..Default::default()
        })
    }
}

fn date_proto(d: NaiveDate) -> LocalDateProto {
    LocalDateProto {
        year: d.year() as u32,
        month: d.month(),
        day: d.day(),
    }
}

pub(crate) fn bond_dates(proto: &SecurityProto) -> (Option<LocalDateProto>, Option<LocalDateProto>) {
    proto.bond_details.as_ref()
        .map(|b| (b.issue_date.clone(), b.maturity_date.clone()))
        .unwrap_or((None, None))
}

pub(crate) fn local_date_proto_to_naive(p: LocalDateProto) -> Result<NaiveDate, Error> {
    NaiveDate::from_ymd_opt(p.year as i32, p.month, p.day).ok_or(Error::DateConversion)
}

fn is_leap_year(year: i32) -> bool {
    (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0)
}

/// ACT/ACT ISDA year fraction: split the period at calendar-year boundaries;
/// each segment in calendar year Y contributes `days_in_segment / days_in_Y`
/// (365 in non-leap years, 366 in leap years). Returns 0 when end <= start.
fn act_act_year_fraction(start: NaiveDate, end: NaiveDate) -> Decimal {
    if end <= start {
        return Decimal::ZERO;
    }

    let mut total = Decimal::ZERO;
    let mut cursor = start;

    while cursor.year() < end.year() {
        let next_year_start =
            NaiveDate::from_ymd_opt(cursor.year() + 1, 1, 1).expect("valid Jan 1");
        let segment_days = (next_year_start - cursor).num_days();
        let days_in_year: i64 = if is_leap_year(cursor.year()) { 366 } else { 365 };
        total += Decimal::from(segment_days) / Decimal::from(days_in_year);
        cursor = next_year_start;
    }

    let final_days = (end - cursor).num_days();
    if final_days > 0 {
        let days_in_year: i64 = if is_leap_year(end.year()) { 366 } else { 365 };
        total += Decimal::from(final_days) / Decimal::from(days_in_year);
    }

    total
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fintekkers::models::security::{
        BondDetailsProto, CouponFrequencyProto, CouponTypeProto,
    };
    use crate::fintekkers::models::util::DecimalValueProto;
    use chrono::Utc;
    use rust_decimal_macros::dec;

    fn date(year: u32, month: u32, day: u32) -> Option<LocalDateProto> {
        Some(LocalDateProto { year, month, day })
    }

    fn decimal(s: &str) -> Option<DecimalValueProto> {
        Some(crate::fintekkers::wrappers::models::utils::decimal::decimal_proto_str(s))
    }

    fn bond_proto(
        issue: Option<LocalDateProto>,
        maturity: Option<LocalDateProto>,
        // Parameter retained so existing call sites compile; both branches
        // write through bond_details.
        _use_structured: bool,
    ) -> SecurityProto {
        SecurityProto {
            product_type: ProductTypeProto::TreasuryNote as i32,
            bond_details: Some(BondDetailsProto {
                coupon_rate: decimal("5.0"),
                coupon_type: CouponTypeProto::Fixed as i32,
                coupon_frequency: CouponFrequencyProto::Semiannually as i32,
                face_value: decimal("100"),
                issue_date: issue,
                dated_date: None,
                maturity_date: maturity,
                issuance_info: vec![],
                callable: false,
                #[allow(deprecated)] // LM-550: call_date is deprecated; still listed so the literal stays exhaustive.
                call_date: None,
                day_count: None,
                call_schedule: Vec::new(),
            }),
            ..Default::default()
        }
    }

    #[test]
    fn rejects_non_bond_security_types() {
        let proto = SecurityProto {
            product_type: ProductTypeProto::CommonStock as i32,
            ..Default::default()
        };
        let result = BondSecurity::from_proto(proto);
        assert!(matches!(result, Err(Error::NotABondSecurity)));
    }

    #[test]
    fn accepts_bond_tips_and_frn() {
        for st in [
            ProductTypeProto::TreasuryNote,
            ProductTypeProto::Tips,
            ProductTypeProto::TreasuryFrn,
        ] {
            let proto = SecurityProto {
                product_type: st as i32,
                ..Default::default()
            };
            assert!(
                BondSecurity::from_proto(proto).is_ok(),
                "expected {:?} to be accepted",
                st
            );
        }
    }

    /// Reference: spec test fixture
    /// issue=2025-01-15, maturity=2035-01-15, as_of=2030-07-15
    /// original=10y exact, effective≈4.5y under ACT/ACT.
    #[test]
    fn original_tenor_fixture_is_ten_years() {
        let proto = bond_proto(date(2025, 1, 15), date(2035, 1, 15), false);
        let bond = BondSecurity::from_proto(proto).unwrap();
        let original = bond.original_tenor().unwrap();
        // Full intermediate calendar years contribute exactly 1.0 each;
        // partial 2025 + partial 2035 sum to 365/365 = 1.0 → total 10.0 exact.
        assert_eq!(original, dec!(10));
    }

    #[test]
    fn original_tenor_works_via_structured_bond_details() {
        let proto = bond_proto(date(2025, 1, 15), date(2035, 1, 15), true);
        let bond = BondSecurity::from_proto(proto).unwrap();
        assert_eq!(bond.original_tenor().unwrap(), dec!(10));
    }

    #[test]
    fn effective_tenor_fixture_is_about_four_and_a_half_years() {
        let proto = bond_proto(date(2025, 1, 15), date(2035, 1, 15), false);
        let bond = BondSecurity::from_proto(proto).unwrap();
        let as_of = Utc.with_ymd_and_hms(2030, 7, 15, 0, 0, 0).unwrap();
        let effective = bond.effective_tenor(as_of).unwrap();

        // Hand calc:
        //   2030 (365 days, non-leap): days from 07-15 to 2031-01-01 = 170 → 170/365
        //   2031, 2033, 2034 full non-leap years → 1.0 each
        //   2032 full leap year (366/366) → 1.0
        //   2035 (365): 14 days (Jan 1 to Jan 15) → 14/365
        // total = 170/365 + 4 + 14/365 = 184/365 + 4 ≈ 4.50411
        let expected = dec!(4) + dec!(184) / dec!(365);
        let diff = (effective - expected).abs();
        assert!(
            diff < dec!(0.0001),
            "effective={} expected={} diff={}",
            effective,
            expected,
            diff
        );
        // Also assert the rough magnitude in years for readability.
        assert!(
            effective > dec!(4.5) && effective < dec!(4.51),
            "effective tenor should be ≈4.5y, got {}",
            effective
        );
    }

    #[test]
    fn effective_tenor_at_issue_equals_original_tenor() {
        let proto = bond_proto(date(2025, 1, 15), date(2035, 1, 15), false);
        let bond = BondSecurity::from_proto(proto).unwrap();
        let as_of = Utc.with_ymd_and_hms(2025, 1, 15, 0, 0, 0).unwrap();
        assert_eq!(bond.effective_tenor(as_of).unwrap(), bond.original_tenor().unwrap());
    }

    #[test]
    fn effective_tenor_at_or_after_maturity_is_zero() {
        let proto = bond_proto(date(2025, 1, 15), date(2035, 1, 15), false);
        let bond = BondSecurity::from_proto(proto).unwrap();

        let at_maturity = Utc.with_ymd_and_hms(2035, 1, 15, 0, 0, 0).unwrap();
        assert_eq!(bond.effective_tenor(at_maturity).unwrap(), Decimal::ZERO);

        let after = Utc.with_ymd_and_hms(2040, 6, 1, 0, 0, 0).unwrap();
        assert_eq!(bond.effective_tenor(after).unwrap(), Decimal::ZERO);
    }

    #[test]
    fn missing_maturity_returns_error() {
        let proto = bond_proto(date(2025, 1, 15), None, false);
        let bond = BondSecurity::from_proto(proto).unwrap();
        assert!(bond.maturity_date().is_none());
        assert!(bond.original_tenor().is_none());
    }

    #[test]
    fn missing_issue_returns_error() {
        let proto = bond_proto(None, date(2035, 1, 15), false);
        let bond = BondSecurity::from_proto(proto).unwrap();
        assert!(bond.issue_date().is_none());
        assert!(bond.original_tenor().is_none());
    }

    #[test]
    fn act_act_handles_leap_year_correctly() {
        // 2024-02-15 to 2025-02-15: spans the 2024 leap day, so the period has
        // 366 actual days but is "1 calendar year" — under ACT/ACT ISDA the
        // year fraction is ~1.00034 (NOT exactly 1.0, by design of the convention).
        // Y=2024 (leap, 366): 02-15 to 2025-01-01 = 321 days → 321/366 ≈ 0.8770
        // Y=2025 (365):       01-01 to 02-15      =  45 days →  45/365 ≈ 0.1233
        let issue = NaiveDate::from_ymd_opt(2024, 2, 15).unwrap();
        let maturity = NaiveDate::from_ymd_opt(2025, 2, 15).unwrap();
        let yf = act_act_year_fraction(issue, maturity);
        assert!(yf > dec!(1.0) && yf < dec!(1.001), "yf={}", yf);
    }

    /// Cross-language fixture test (TS/Java/Rust ACT/ACT consistency).
    /// Same dates → equivalent tenor across all three languages within tolerance.
    /// TS/Java surface a calendar Period (years/months/days); Rust returns
    /// decimal years. The conversion 10y/0m/0d ↔ Decimal(10) is exact at this
    /// fixture under ACT/ACT (full intermediate years).
    #[test]
    fn cross_language_fixture_2025_to_2035_matches_ts_java() {
        let proto = bond_proto(date(2025, 1, 15), date(2035, 1, 15), false);
        let bond = BondSecurity::from_proto(proto).unwrap();

        // TS: BondSecurity.getTenor() returns Period {years: 10, months: 0, days: 0}
        // Java: BondSecurity.getTenor() returns Period.of(10, 0, 0)
        // Rust: original_tenor() returns Decimal(10)
        let original = bond.original_tenor().unwrap();
        assert_eq!(original, dec!(10));

        // Effective from 2030-07-15:
        //   TS / Java getAdjustedTenor(asOf) → Period {years: 4, months: 6, days: 0}
        //   Rust effective_tenor(asOf) → Decimal ≈ 4.5041
        // The calendar Period (4y 6m 0d) corresponds to between 4.5 and 4.51 years
        // under ACT/ACT (depending on which months are crossed). All three should
        // agree on "4 years and 6 months" with at most one day's worth of drift.
        let as_of = Utc.with_ymd_and_hms(2030, 7, 15, 0, 0, 0).unwrap();
        let effective = bond.effective_tenor(as_of).unwrap();
        // 4.5 years exact in calendar terms = 4.5 ± a few days/365 in ACT/ACT.
        let drift = (effective - dec!(4.5)).abs();
        assert!(
            drift < dec!(0.01),
            "effective {} drifts more than 1% from 4.5y — TS/Java/Rust would disagree",
            effective
        );
    }
}
