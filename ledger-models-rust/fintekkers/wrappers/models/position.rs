use crate::fintekkers::models::portfolio::PortfolioProto;
use crate::fintekkers::models::position::{
    field_map_entry, FieldMapEntry, FieldProto, MeasureMapEntry, MeasureProto, PositionFilterOperator,
    PositionFilterProto, PositionProto,
};
use crate::fintekkers::wrappers::models::product_hierarchy;
use crate::fintekkers::models::price::PriceProto;
use crate::fintekkers::models::security::{IdentifierProto, SecurityProto, TenorProto};
use crate::fintekkers::models::strategy::StrategyAllocationProto;
use crate::fintekkers::models::util::{LocalDateProto, LocalTimestampProto, UuidProto};
use crate::fintekkers::wrappers::models::portfolio::PortfolioWrapper;
use crate::fintekkers::wrappers::models::security::SecurityWrapper;
use crate::fintekkers::wrappers::models::utils::errors::Error;
use crate::fintekkers::wrappers::models::utils::serialization::ProtoSerializationUtil;
use chrono::naive::NaiveDate;
use chrono::DateTime;
use chrono_tz::Tz;
use prost::Message;
use prost_types::Any;
use rust_decimal::Decimal;
use uuid::Uuid;

#[derive(Debug)]
pub struct Position {
    position_proto: PositionProto,
}

impl Position {
    pub fn new(position_proto: PositionProto) -> Position {
        Position { position_proto }
    }

    pub fn get_field_value(
        &self,
        field: FieldProto,
    ) -> Result<Box<dyn std::any::Any>, &'static str> {
        let field_entry = FieldMapEntry {
            field: field as i32,
            operator: 0,
            field_map_value_one_of: None,
        };
        self.get_field(field_entry)
    }

    pub fn get_field(
        &self,
        field_to_get: FieldMapEntry,
    ) -> Result<Box<dyn std::any::Any>, &'static str> {
        for tmp_field in &self.position_proto.fields {
            if tmp_field.field == field_to_get.field {
                // Check for string value first
                if let Some(field_map_entry::FieldMapValueOneOf::StringValue(ref s)) =
                    tmp_field.field_map_value_one_of
                {
                    if !s.is_empty() {
                        return Ok(Box::new(s.clone()));
                    }
                }

                // Check for enum value
                if let Some(field_map_entry::FieldMapValueOneOf::EnumValue(enum_val)) =
                    tmp_field.field_map_value_one_of
                {
                    return Ok(Box::new(enum_val));
                }

                // Handle packed values
                if let Some(field_map_entry::FieldMapValueOneOf::FieldValuePacked(_)) =
                    tmp_field.field_map_value_one_of
                {
                    let field_enum = FieldProto::from_i32(field_to_get.field)
                        .ok_or("Invalid field enum value")?;

                    // Special handling for Portfolio and Security - return wrappers
                    if field_enum == FieldProto::Portfolio {
                        if let Ok(proto) =
                            Self::unpack_field(tmp_field)?.downcast::<PortfolioProto>()
                        {
                            return Ok(Box::new(PortfolioWrapper::new(*proto)));
                        }
                    }

                    if field_enum == FieldProto::Security
                        || field_enum == FieldProto::CashImpactSecurity
                    {
                        if let Ok(proto) =
                            Self::unpack_field(tmp_field)?.downcast::<SecurityProto>()
                        {
                            return Ok(Box::new(SecurityWrapper::new(*proto)));
                        }
                    }

                    // For other fields, return the unpacked value
                    return Self::unpack_field(tmp_field);
                }
            }
        }
        Err("Could not find field in position")
    }

    pub fn get_measure_value(&self, measure: MeasureProto) -> Result<Decimal, &'static str> {
        let measure_entry = MeasureMapEntry {
            measure: measure as i32,
            measure_decimal_value: None,
        };
        self.get_measure(measure_entry)
    }

    pub fn get_measure(&self, measure_to_get: MeasureMapEntry) -> Result<Decimal, &'static str> {
        for tmp_measure in &self.position_proto.measures {
            if tmp_measure.measure == measure_to_get.measure {
                return Self::unpack_measure(tmp_measure);
            }
        }
        Err("Could not find measure in position")
    }

    pub fn get_field_display(&self, field_to_get: FieldMapEntry) -> Result<String, &'static str> {
        let value = self.get_field(field_to_get)?;

        // Try to downcast_ref to different types and format them
        if let Some(s) = value.downcast_ref::<String>() {
            return Ok(s.clone());
        }

        if let Some(i) = value.downcast_ref::<i32>() {
            return Ok(i.to_string());
        }

        // For wrapper types, use their Display implementation
        if let Some(portfolio) = value.downcast_ref::<PortfolioWrapper>() {
            return Ok(portfolio.portfolio_name().to_string());
        }

        if let Some(_security) = value.downcast_ref::<SecurityWrapper>() {
            // SecurityWrapper doesn't implement Debug, so use a simple representation
            return Ok("Security".to_string());
        }

        if let Some(uuid) = value.downcast_ref::<Uuid>() {
            return Ok(uuid.to_string());
        }

        if let Some(date) = value.downcast_ref::<NaiveDate>() {
            return Ok(date.to_string());
        }

        if let Some(timestamp) = value.downcast_ref::<DateTime<Tz>>() {
            return Ok(timestamp.to_string());
        }

        if let Some(price_proto) = value.downcast_ref::<PriceProto>() {
            if let Some(ref uuid_proto) = price_proto.uuid {
                let uuid = ProtoSerializationUtil::deserialize_uuid(uuid_proto)
                    .map_err(|_| "Failed to convert UuidProto to Uuid")?;
                return Ok(uuid.to_string());
            }
        }

        // Same rule as the JS Position.getFieldDisplay: strategy names in
        // allocation order, joined with ", "; entries without a key are skipped.
        if let Some(allocation) = value.downcast_ref::<StrategyAllocationProto>() {
            return Ok(allocation
                .allocations
                .iter()
                .filter_map(|e| e.key.as_ref())
                .map(|s| s.strategy_name.clone())
                .collect::<Vec<_>>()
                .join(", "));
        }

        // Default: try to format as debug string
        Ok("Unknown field type".to_string())
    }

    pub fn get_measures(&self) -> Vec<MeasureMapEntry> {
        self.position_proto.measures.clone()
    }

    pub fn get_fields(&self) -> Vec<FieldMapEntry> {
        self.position_proto.fields.clone()
    }

    pub fn to_string(&self) -> String {
        let mut output = String::new();

        for field in self.get_fields() {
            let field_name = FieldProto::from_i32(field.field)
                .map(|f| f.as_str_name())
                .unwrap_or("UNKNOWN");
            output.push_str(field_name);
            output.push(',');

            if let Ok(display) = self.get_field_display(field) {
                output.push_str(&display);
            }
            output.push(';');
        }

        for measure in self.get_measures() {
            // MeasureProto doesn't have from_i32, so we'll use the numeric value
            // or try to match it manually
            let measure_name = match measure.measure {
                0 => "UNKNOWN_MEASURE",
                1 => "DIRECTED_QUANTITY",
                2 => "MARKET_VALUE",
                3 => "UNADJUSTED_COST_BASIS",
                4 => "ADJUSTED_COST_BASIS",
                5 => "CURRENT_YIELD",
                6 => "YIELD_TO_MATURITY",
                _ => "UNKNOWN",
            };
            output.push_str(measure_name);
            output.push(',');

            if let Ok(decimal) = self.get_measure(measure) {
                output.push_str(&decimal.to_string());
            }
            output.push(';');
        }

        output
    }

    fn wrap_string_to_any(my_string: &str) -> prost_types::Any {
        // StringValue wrapper encoding - for now return a placeholder
        // This would need proper StringValue proto support
        Any {
            type_url: "type.googleapis.com/google.protobuf.StringValue".to_string(),
            value: my_string.as_bytes().to_vec(),
        }
    }

    fn pack_field(field_to_pack: &dyn std::any::Any) -> Result<prost_types::Any, &'static str> {
        // Try to downcast to LocalDateProto
        if let Some(date_proto) = field_to_pack.downcast_ref::<LocalDateProto>() {
            let mut bytes = Vec::new();
            date_proto
                .encode(&mut bytes)
                .map_err(|_| "Failed to encode LocalDateProto")?;
            return Ok(Any {
                type_url: "type.googleapis.com/fintekkers.models.util.LocalDateProto".to_string(),
                value: bytes,
            });
        }

        Err("Unsupported field type for packing")
    }

    fn unpack_field(
        field_to_unpack: &FieldMapEntry,
    ) -> Result<Box<dyn std::any::Any>, &'static str> {
        let packed_value = match &field_to_unpack.field_map_value_one_of {
            Some(field_map_entry::FieldMapValueOneOf::FieldValuePacked(any)) => any,
            _ => return Err("Field value is required"),
        };

        let binary_value = &packed_value.value;
        let field_enum =
            FieldProto::from_i32(field_to_unpack.field).ok_or("Invalid field enum value")?;

        match field_enum {
            FieldProto::PortfolioId
            | FieldProto::SecurityId
            | FieldProto::PriceId
            | FieldProto::Id => {
                let uuid_proto = UuidProto::decode(binary_value.as_slice())
                    .map_err(|_| "Failed to decode UUIDProto")?;
                let uuid = ProtoSerializationUtil::deserialize_uuid(&uuid_proto)
                    .map_err(|_| "Failed to convert UuidProto to Uuid")?;
                Ok(Box::new(uuid))
            }
            FieldProto::AsOf => {
                let timestamp_proto = LocalTimestampProto::decode(binary_value.as_slice())
                    .map_err(|_| "Failed to decode LocalTimestampProto")?;
                let timestamp = ProtoSerializationUtil::deserialize_timestamp(&timestamp_proto)
                    .map_err(|_| "Failed to convert LocalTimestampProto to DateTime")?;
                Ok(Box::new(timestamp))
            }
            FieldProto::TradeDate
            | FieldProto::MaturityDate
            | FieldProto::IssueDate
            | FieldProto::SettlementDate
            | FieldProto::TaxLotOpenDate
            | FieldProto::TaxLotCloseDate
            | FieldProto::EffectiveDate => {
                let date_proto = LocalDateProto::decode(binary_value.as_slice())
                    .map_err(|_| "Failed to decode LocalDateProto")?;
                let date = ProtoSerializationUtil::deserialize_date(&date_proto)
                    .map_err(|_| "Failed to convert LocalDateProto to NaiveDate")?;
                Ok(Box::new(date))
            }
            FieldProto::Identifier => {
                let identifier_proto = IdentifierProto::decode(binary_value.as_slice())
                    .map_err(|_| "Failed to decode IdentifierProto")?;
                Ok(Box::new(identifier_proto))
            }
            FieldProto::Strategy => {
                // Positions carry STRATEGY as a StrategyAllocationProto (field.proto).
                let allocation_proto = StrategyAllocationProto::decode(binary_value.as_slice())
                    .map_err(|_| "Failed to decode StrategyAllocationProto")?;
                Ok(Box::new(allocation_proto))
            }
            FieldProto::Tenor | FieldProto::AdjustedTenor => {
                let tenor_proto = TenorProto::decode(binary_value.as_slice())
                    .map_err(|_| "Failed to decode TenorProto")?;
                Ok(Box::new(tenor_proto))
            }
            FieldProto::Price => {
                let price_proto = PriceProto::decode(binary_value.as_slice())
                    .map_err(|_| "Failed to decode PriceProto")?;
                Ok(Box::new(price_proto))
            }
            FieldProto::PortfolioName
            | FieldProto::SecurityDescription
            | FieldProto::SecurityIssuerName
            | FieldProto::ProductType
            | FieldProto::ProductClass
            | FieldProto::AssetClass => {
                // StringValue is a wrapper, but we can decode it manually
                // For now, try to decode as a simple string representation
                // In practice, these might be stored as StringValue in the Any
                // We'll need to handle the StringValue wrapper properly
                // For now, return an error and note this needs proper StringValue handling
                Err("StringValue decoding not yet implemented - needs prost_types StringValue support")
            }
            FieldProto::Portfolio => {
                let portfolio_proto = PortfolioProto::decode(binary_value.as_slice())
                    .map_err(|_| "Failed to decode PortfolioProto")?;
                Ok(Box::new(portfolio_proto))
            }
            FieldProto::Security | FieldProto::CashImpactSecurity => {
                let security_proto = SecurityProto::decode(binary_value.as_slice())
                    .map_err(|_| "Failed to decode SecurityProto")?;
                Ok(Box::new(security_proto))
            }
            FieldProto::TransactionType | FieldProto::PositionStatus => {
                // These are enum values, return the enum value directly
                if let Some(field_map_entry::FieldMapValueOneOf::EnumValue(val)) =
                    &field_to_unpack.field_map_value_one_of
                {
                    Ok(Box::new(*val))
                } else {
                    Err("Enum value expected for TransactionType or PositionStatus")
                }
            }
            _ => Err("Field not found. Could not unpack field. Mapping missing"),
        }
    }

    fn unpack_measure(measure_to_unpack: &MeasureMapEntry) -> Result<Decimal, &'static str> {
        let decimal_proto = measure_to_unpack
            .measure_decimal_value
            .as_ref()
            .ok_or("Measure decimal value is required")?;
        ProtoSerializationUtil::deserialize_decimal(decimal_proto)
            .map_err(|_| "Failed to convert DecimalValueProto to Decimal")
    }
}

#[derive(Debug)]
pub struct PositionFilter {
    filter_proto: PositionFilterProto,
}

impl PositionFilter {
    pub fn new(filter_proto: PositionFilterProto) -> PositionFilter {
        PositionFilter { filter_proto }
    }

    pub fn get_filters(&self) -> &[FieldMapEntry] {
        &self.filter_proto.filters
    }

    pub fn to_proto(&self) -> PositionFilterProto {
        self.filter_proto.clone()
    }

    /// Find the first filter entry matching the given field.
    pub fn find_filter(&self, field: FieldProto) -> Option<&FieldMapEntry> {
        self.filter_proto
            .filters
            .iter()
            .find(|f| f.field == field as i32)
    }

    /// Every filter entry on the given field, in order (LM-659). A field may
    /// carry several entries, e.g. a `TRADE_DATE` range; all are ANDed.
    pub fn find_filters(&self, field: FieldProto) -> Vec<&FieldMapEntry> {
        self.filter_proto
            .filters
            .iter()
            .filter(|f| f.field == field as i32)
            .collect()
    }

    /// Extract a UUID value from a filter entry for UUID-typed fields
    /// (SECURITY_ID, PORTFOLIO_ID, PRICE_ID, ID).
    ///
    /// This is the primary method the price-service and other Rust services
    /// should use to extract a security UUID from a PositionFilter.
    pub fn get_uuid(&self, field: FieldProto) -> Result<Uuid, &'static str> {
        let entry = self
            .find_filter(field)
            .ok_or("Field not found in filter")?;

        let packed_value = match &entry.field_map_value_one_of {
            Some(field_map_entry::FieldMapValueOneOf::FieldValuePacked(any)) => any,
            _ => return Err("Expected packed value for UUID field"),
        };

        let uuid_proto = UuidProto::decode(packed_value.value.as_slice())
            .map_err(|_| "Failed to decode UUIDProto")?;
        ProtoSerializationUtil::deserialize_uuid(&uuid_proto)
            .map_err(|_| "Failed to convert UuidProto to Uuid")
    }

    /// Extract a string value from a filter entry for string-typed fields
    /// (ASSET_CLASS, PORTFOLIO_NAME, SECURITY_DESCRIPTION, etc.).
    pub fn get_string(&self, field: FieldProto) -> Result<String, &'static str> {
        let entry = self
            .find_filter(field)
            .ok_or("Field not found in filter")?;

        match &entry.field_map_value_one_of {
            Some(field_map_entry::FieldMapValueOneOf::StringValue(s)) => Ok(s.clone()),
            _ => Err("Expected string value for this field"),
        }
    }

    /// Extract a date value from a filter entry for date-typed fields
    /// (TRADE_DATE, MATURITY_DATE, ISSUE_DATE, SETTLEMENT_DATE, etc.).
    pub fn get_date(&self, field: FieldProto) -> Result<NaiveDate, &'static str> {
        let entry = self
            .find_filter(field)
            .ok_or("Field not found in filter")?;

        let packed_value = match &entry.field_map_value_one_of {
            Some(field_map_entry::FieldMapValueOneOf::FieldValuePacked(any)) => any,
            _ => return Err("Expected packed value for date field"),
        };

        let date_proto = LocalDateProto::decode(packed_value.value.as_slice())
            .map_err(|_| "Failed to decode LocalDateProto")?;
        ProtoSerializationUtil::deserialize_date(&date_proto)
            .map_err(|_| "Failed to convert LocalDateProto to NaiveDate")
    }

    /// Extract an enum value from a filter entry for enum-typed fields
    /// (TRANSACTION_TYPE, POSITION_STATUS).
    pub fn get_enum_value(&self, field: FieldProto) -> Result<i32, &'static str> {
        let entry = self
            .find_filter(field)
            .ok_or("Field not found in filter")?;

        match &entry.field_map_value_one_of {
            Some(field_map_entry::FieldMapValueOneOf::EnumValue(val)) => Ok(*val),
            _ => Err("Expected enum value for this field"),
        }
    }

    /// Extract a timestamp value from a filter entry (AS_OF field).
    pub fn get_timestamp(&self, field: FieldProto) -> Result<DateTime<Tz>, &'static str> {
        let entry = self
            .find_filter(field)
            .ok_or("Field not found in filter")?;

        let packed_value = match &entry.field_map_value_one_of {
            Some(field_map_entry::FieldMapValueOneOf::FieldValuePacked(any)) => any,
            _ => return Err("Expected packed value for timestamp field"),
        };

        let timestamp_proto = LocalTimestampProto::decode(packed_value.value.as_slice())
            .map_err(|_| "Failed to decode LocalTimestampProto")?;
        ProtoSerializationUtil::deserialize_timestamp(&timestamp_proto)
            .map_err(|_| "Failed to convert LocalTimestampProto to DateTime")
    }

    /// Single-field evaluator (LM-281): `ASSET_CLASS` with `EQUALS` /
    /// `NOT_EQUALS` uses the shared [`product_hierarchy::asset_class_matches`]
    /// rule; every other field compares strings exactly. A missing stored
    /// value never throws and drops the row for every operator, except
    /// `ASSET_CLASS` with `NOT_EQUALS`, which keeps it — the same rule as
    /// Java's `PositionFilter.matches`. Here the `ASSET_CLASS` branch runs
    /// first and handles its own missing value, so the `None` branch below only
    /// sees other fields (LM-284).
    pub fn matches(
        field: FieldProto,
        operator: PositionFilterOperator,
        filter_value: &str,
        stored_value: Option<&str>,
    ) -> bool {
        if field == FieldProto::AssetClass
            && (operator == PositionFilterOperator::Equals
                || operator == PositionFilterOperator::NotEquals)
        {
            let equals =
                product_hierarchy::asset_class_matches(Some(filter_value), stored_value);
            return if operator == PositionFilterOperator::Equals {
                equals
            } else {
                !equals
            };
        }
        Self::compare_ord(operator, stored_value, filter_value)
    }

    /// The ordering comparison shared by string and date entries. A missing
    /// stored value drops the row for every operator, as in [`Self::matches`].
    fn compare_ord<T: PartialOrd + ?Sized>(
        operator: PositionFilterOperator,
        stored_value: Option<&T>,
        filter_value: &T,
    ) -> bool {
        match stored_value {
            None => false,
            Some(stored) => match operator {
                PositionFilterOperator::Equals => stored == filter_value,
                PositionFilterOperator::NotEquals => stored != filter_value,
                PositionFilterOperator::LessThan => stored < filter_value,
                PositionFilterOperator::LessThanOrEquals => stored <= filter_value,
                PositionFilterOperator::MoreThan => stored > filter_value,
                PositionFilterOperator::MoreThanOrEquals => stored >= filter_value,
                PositionFilterOperator::UnknownOperator => false,
            },
        }
    }

    /// A packed `LocalDateProto` value as a date; `None` for any other value.
    fn packed_date(value: &Option<field_map_entry::FieldMapValueOneOf>) -> Option<NaiveDate> {
        match value {
            Some(field_map_entry::FieldMapValueOneOf::FieldValuePacked(any))
                if any.type_url.ends_with("/fintekkers.models.util.LocalDateProto") =>
            {
                let date_proto = LocalDateProto::decode(any.value.as_slice()).ok()?;
                ProtoSerializationUtil::deserialize_date(&date_proto).ok()
            }
            _ => None,
        }
    }

    fn entry_matches(position: &Position, entry: &FieldMapEntry) -> bool {
        let field = match FieldProto::from_i32(entry.field) {
            Some(f) => f,
            None => return false,
        };
        let operator = match PositionFilterOperator::from_i32(entry.operator) {
            Some(o) => o,
            None => return false,
        };
        let stored_entry = position
            .position_proto
            .fields
            .iter()
            .find(|f| f.field == field as i32);
        if let Some(filter_date) = Self::packed_date(&entry.field_map_value_one_of) {
            // LM-659: a packed LocalDateProto compares as a date; a stored value
            // that is missing or not a date drops the row.
            let stored = stored_entry.and_then(|f| Self::packed_date(&f.field_map_value_one_of));
            return Self::compare_ord(operator, stored.as_ref(), &filter_date);
        }
        let filter_value = match &entry.field_map_value_one_of {
            Some(field_map_entry::FieldMapValueOneOf::StringValue(s)) => s,
            _ => return false,
        };
        let stored = stored_entry.and_then(|f| match &f.field_map_value_one_of {
            Some(field_map_entry::FieldMapValueOneOf::StringValue(s)) => Some(s.as_str()),
            _ => None,
        });
        Self::matches(field, operator, filter_value, stored)
    }

    /// Keep the positions matching every entry of `filter` (AND semantics,
    /// input order preserved). A field may carry several entries, e.g. a
    /// `TRADE_DATE` range, and every one must match (LM-659). String entries
    /// and packed `LocalDateProto` entries are evaluated; anything else
    /// matches nothing.
    pub fn filter_positions<'a>(
        positions: &'a [Position],
        filter: &PositionFilter,
    ) -> Vec<&'a Position> {
        positions
            .iter()
            .filter(|p| filter.get_filters().iter().all(|e| Self::entry_matches(p, e)))
            .collect()
    }
}

impl TryFrom<&[u8]> for PositionFilterProto {
    type Error = Error;

    fn try_from(bytes: &[u8]) -> Result<Self, Self::Error> {
        PositionFilterProto::decode(bytes).map_err(|_| Error::DeserializationError)
    }
}

impl TryFrom<Vec<u8>> for PositionFilterProto {
    type Error = Error;

    fn try_from(bytes: Vec<u8>) -> Result<Self, Self::Error> {
        PositionFilterProto::decode(bytes.as_slice()).map_err(|_| Error::DeserializationError)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use crate::fintekkers::models::position::{field_map_entry, PositionFilterOperator};
    use crate::fintekkers::wrappers::models::utils::decimal::decimal_proto_str;
    use crate::fintekkers::models::util::UuidProto;
    use crate::fintekkers::wrappers::models::utils::uuid_wrapper::UUIDWrapper;
    use chrono::naive::NaiveDate;
    use chrono::{DateTime, Datelike};
    use chrono_tz::Tz;
    use prost_types::Any;
    use uuid::Uuid;

    // Helper function to create a UUID field entry
    fn create_uuid_field_entry(field: FieldProto, uuid_str: &str) -> FieldMapEntry {
        let uuid = Uuid::parse_str(uuid_str).unwrap();
        let uuid_proto = UuidProto {
            raw_uuid: uuid.as_bytes().to_vec(),
        };
        let mut uuid_bytes = Vec::new();
        uuid_proto.encode(&mut uuid_bytes).unwrap();

        let packed_uuid = Any {
            type_url: "type.googleapis.com/fintekkers.models.util.UUIDProto".to_string(),
            value: uuid_bytes,
        };

        FieldMapEntry {
            field: field as i32,
            operator: 0,
            field_map_value_one_of: Some(field_map_entry::FieldMapValueOneOf::FieldValuePacked(
                packed_uuid,
            )),
        }
    }

    // Helper function to create a date field entry
    fn create_date_field_entry(
        field: FieldProto,
        year: u32,
        month: u32,
        day: u32,
    ) -> FieldMapEntry {
        let date_proto = LocalDateProto { year, month, day };
        let mut date_bytes = Vec::new();
        date_proto.encode(&mut date_bytes).unwrap();

        let packed_date = Any {
            type_url: "type.googleapis.com/fintekkers.models.util.LocalDateProto".to_string(),
            value: date_bytes,
        };

        FieldMapEntry {
            field: field as i32,
            operator: 0,
            field_map_value_one_of: Some(field_map_entry::FieldMapValueOneOf::FieldValuePacked(
                packed_date,
            )),
        }
    }

    // Helper function to create a timestamp field entry
    fn create_timestamp_field_entry() -> FieldMapEntry {
        let timestamp = prost_types::Timestamp {
            seconds: 1609459200, // 2021-01-01 00:00:00 UTC
            nanos: 0,
        };
        let timestamp_proto = LocalTimestampProto {
            timestamp: Some(timestamp),
            time_zone: "America/New_York".to_string(), // Use a specific timezone to test
        };
        let mut timestamp_bytes = Vec::new();
        timestamp_proto.encode(&mut timestamp_bytes).unwrap();

        let packed_timestamp = Any {
            type_url: "type.googleapis.com/fintekkers.models.util.LocalTimestampProto".to_string(),
            value: timestamp_bytes,
        };

        FieldMapEntry {
            field: FieldProto::AsOf as i32,
            operator: 0,
            field_map_value_one_of: Some(field_map_entry::FieldMapValueOneOf::FieldValuePacked(
                packed_timestamp,
            )),
        }
    }

    // Helper function to create a string field entry
    fn create_string_field_entry(field: FieldProto, value: &str) -> FieldMapEntry {
        FieldMapEntry {
            field: field as i32,
            operator: 0,
            field_map_value_one_of: Some(field_map_entry::FieldMapValueOneOf::StringValue(
                value.to_string(),
            )),
        }
    }

    // Helper function to create an enum field entry
    fn create_enum_field_entry(field: FieldProto, enum_value: i32) -> FieldMapEntry {
        FieldMapEntry {
            field: field as i32,
            operator: 0,
            field_map_value_one_of: Some(field_map_entry::FieldMapValueOneOf::EnumValue(
                enum_value,
            )),
        }
    }

    // Helper function to create a measure entry
    fn create_measure_entry(measure: MeasureProto, value: &str) -> MeasureMapEntry {
        MeasureMapEntry {
            measure: measure as i32,
            measure_decimal_value: Some(decimal_proto_str(value)),
        }
    }

    #[test]
    fn test_position_filter_with_security_id_uuid() {
        // Create a UUID
        let uuid = Uuid::parse_str("550e8400-e29b-41d4-a716-446655440000").unwrap();
        let uuid_wrapper = UUIDWrapper::new(UuidProto {
            raw_uuid: uuid.as_bytes().to_vec(),
        });

        // Convert UUID to UuidProto and encode it
        let uuid_proto: UuidProto = uuid_wrapper.into();
        let mut uuid_bytes = Vec::new();
        uuid_proto.encode(&mut uuid_bytes).unwrap();

        // Create an Any with the packed UUID
        let packed_uuid = Any {
            type_url: "type.googleapis.com/fintekkers.models.util.UUIDProto".to_string(),
            value: uuid_bytes,
        };

        // Create a FieldMapEntry with SECURITY_ID field and the packed UUID
        let field_entry = FieldMapEntry {
            field: FieldProto::SecurityId as i32,
            operator: PositionFilterOperator::Equals as i32,
            field_map_value_one_of: Some(field_map_entry::FieldMapValueOneOf::FieldValuePacked(
                packed_uuid,
            )),
        };

        // Create PositionFilterProto with the filter
        let filter_proto = PositionFilterProto {
            filters: vec![field_entry],
            ..Default::default()
        };

        // Create PositionFilter
        let position_filter = PositionFilter::new(filter_proto.clone());

        // Verify the filter was created correctly
        let filters = position_filter.get_filters();
        assert_eq!(filters.len(), 1);
        assert_eq!(filters[0].field, FieldProto::SecurityId as i32);
        assert_eq!(filters[0].operator, PositionFilterOperator::Equals as i32);

        // Verify we can get the proto back
        let retrieved_proto = position_filter.to_proto();
        assert_eq!(retrieved_proto.filters.len(), 1);
    }

    #[test]
    fn test_position_with_string_field() {
        let field_entry = create_string_field_entry(FieldProto::PortfolioName, "Test Portfolio");
        let position_proto = PositionProto {
            position_view: 0,
            position_type: 0,
            measures: vec![],
            reporting_currency: None,
            fields: vec![field_entry.clone()],
            ..Default::default()
        };

        let position = Position::new(position_proto);

        // Test get_field_value
        let value = position.get_field_value(FieldProto::PortfolioName).unwrap();
        let string_value = value.downcast_ref::<String>().unwrap();
        assert_eq!(string_value, "Test Portfolio");

        // Test get_field
        let field_value = position.get_field(field_entry.clone()).unwrap();
        let string_value = field_value.downcast_ref::<String>().unwrap();
        assert_eq!(string_value, "Test Portfolio");

        // Test get_field_display
        let display = position.get_field_display(field_entry).unwrap();
        assert_eq!(display, "Test Portfolio");
    }

    #[test]
    fn test_position_with_uuid_fields() {
        let id_entry =
            create_uuid_field_entry(FieldProto::Id, "550e8400-e29b-41d4-a716-446655440000");
        let security_id_entry = create_uuid_field_entry(
            FieldProto::SecurityId,
            "660e8400-e29b-41d4-a716-446655440001",
        );
        let portfolio_id_entry = create_uuid_field_entry(
            FieldProto::PortfolioId,
            "770e8400-e29b-41d4-a716-446655440002",
        );

        let position_proto = PositionProto {
            position_view: 0,
            position_type: 0,
            measures: vec![],
            reporting_currency: None,
            fields: vec![
                id_entry.clone(),
                security_id_entry.clone(),
                portfolio_id_entry.clone(),
            ],
            ..Default::default()
        };

        let position = Position::new(position_proto);

        // Test Id field - should return native Rust Uuid
        let value = position.get_field_value(FieldProto::Id).unwrap();
        let uuid = value.downcast_ref::<Uuid>().unwrap();
        assert_eq!(uuid.to_string(), "550e8400-e29b-41d4-a716-446655440000");

        // Test SecurityId field
        let value = position.get_field_value(FieldProto::SecurityId).unwrap();
        let uuid = value.downcast_ref::<Uuid>().unwrap();
        assert_eq!(uuid.to_string(), "660e8400-e29b-41d4-a716-446655440001");

        // Test PortfolioId field
        let value = position.get_field_value(FieldProto::PortfolioId).unwrap();
        let uuid = value.downcast_ref::<Uuid>().unwrap();
        assert_eq!(uuid.to_string(), "770e8400-e29b-41d4-a716-446655440002");
    }

    #[test]
    fn test_position_with_date_fields() {
        let trade_date_entry = create_date_field_entry(FieldProto::TradeDate, 2023, 10, 15);
        let maturity_date_entry = create_date_field_entry(FieldProto::MaturityDate, 2025, 12, 31);
        let settlement_date_entry =
            create_date_field_entry(FieldProto::SettlementDate, 2023, 10, 17);

        let position_proto = PositionProto {
            position_view: 0,
            position_type: 0,
            measures: vec![],
            reporting_currency: None,
            fields: vec![
                trade_date_entry.clone(),
                maturity_date_entry.clone(),
                settlement_date_entry.clone(),
            ],
            ..Default::default()
        };

        let position = Position::new(position_proto);

        // Test TradeDate - should return native Rust NaiveDate
        let value = position.get_field_value(FieldProto::TradeDate).unwrap();
        let date = value.downcast_ref::<NaiveDate>().unwrap();
        assert_eq!(date.year(), 2023);
        assert_eq!(date.month(), 10);
        assert_eq!(date.day(), 15);

        // Test get_field_display for date
        let display = position.get_field_display(trade_date_entry).unwrap();
        assert_eq!(display, "2023-10-15");

        // Test MaturityDate
        let value = position.get_field_value(FieldProto::MaturityDate).unwrap();
        let date = value.downcast_ref::<NaiveDate>().unwrap();
        assert_eq!(date.year(), 2025);
        assert_eq!(date.month(), 12);
        assert_eq!(date.day(), 31);
    }

    #[test]
    fn test_position_with_timestamp_field() {
        let as_of_entry = create_timestamp_field_entry();

        let position_proto = PositionProto {
            position_view: 0,
            position_type: 0,
            measures: vec![],
            reporting_currency: None,
            fields: vec![as_of_entry.clone()],
            ..Default::default()
        };

        let position = Position::new(position_proto);

        // Test AsOf field - should return native Rust DateTime<Tz> with correct timezone
        let value = position.get_field_value(FieldProto::AsOf).unwrap();
        let timestamp = value.downcast_ref::<DateTime<Tz>>().unwrap();

        // The timestamp is 2021-01-01 00:00:00 UTC, which is 2020-12-31 19:00:00 EST
        // So in EST timezone (America/New_York), it should be Dec 31, 2020
        assert_eq!(timestamp.year(), 2020);
        assert_eq!(timestamp.month(), 12);
        assert_eq!(timestamp.day(), 31);

        // Verify the timezone is America/New_York (EST/EDT)
        let timezone_str = timestamp.timezone().to_string();
        assert!(
            timezone_str.contains("EST")
                || timezone_str.contains("EDT")
                || timezone_str.contains("America/New_York")
        );

        // Test get_field_display for timestamp
        let display = position.get_field_display(as_of_entry).unwrap();
        assert!(display.contains("2020")); // Should contain the year (EST is 5 hours behind UTC)
    }

    #[test]
    fn test_position_with_enum_field() {
        // TransactionType enum value (assuming 1 = BUY, 2 = SELL, etc.)
        let transaction_type_entry = create_enum_field_entry(FieldProto::TransactionType, 1);

        let position_proto = PositionProto {
            position_view: 0,
            position_type: 0,
            measures: vec![],
            reporting_currency: None,
            fields: vec![transaction_type_entry.clone()],
            ..Default::default()
        };

        let position = Position::new(position_proto);

        // Test enum field
        let value = position
            .get_field_value(FieldProto::TransactionType)
            .unwrap();
        let enum_value = value.downcast_ref::<i32>().unwrap();
        assert_eq!(*enum_value, 1);

        // Test get_field_display for enum
        let display = position.get_field_display(transaction_type_entry).unwrap();
        assert_eq!(display, "1");
    }

    #[test]
    fn test_position_with_decimal_measures() {
        let directed_quantity = create_measure_entry(MeasureProto::DirectedQuantity, "100.50");
        let market_value = create_measure_entry(MeasureProto::MarketValue, "50000.75");

        let position_proto = PositionProto {
            position_view: 0,
            position_type: 0,
            measures: vec![directed_quantity.clone(), market_value.clone()],
            reporting_currency: None,
            fields: vec![],
            ..Default::default()
        };

        let position = Position::new(position_proto);

        // Test get_measure_value - should return native Rust Decimal
        let measure = position
            .get_measure_value(MeasureProto::DirectedQuantity)
            .unwrap();
        assert_eq!(measure.to_string(), "100.50");

        // Test get_measure
        let measure = position.get_measure(directed_quantity).unwrap();
        assert_eq!(measure.to_string(), "100.50");

        // Test MarketValue
        let measure = position
            .get_measure_value(MeasureProto::MarketValue)
            .unwrap();
        assert_eq!(measure.to_string(), "50000.75");
    }

    #[test]
    fn test_position_get_fields_and_measures() {
        let field1 = create_string_field_entry(FieldProto::PortfolioName, "Portfolio 1");
        let field2 =
            create_uuid_field_entry(FieldProto::Id, "550e8400-e29b-41d4-a716-446655440000");
        let measure1 = create_measure_entry(MeasureProto::DirectedQuantity, "100.0");

        let position_proto = PositionProto {
            position_view: 0,
            position_type: 0,
            measures: vec![measure1],
            reporting_currency: None,
            fields: vec![field1, field2],
            ..Default::default()
        };

        let position = Position::new(position_proto);

        // Test get_fields
        let fields = position.get_fields();
        assert_eq!(fields.len(), 2);

        // Test get_measures
        let measures = position.get_measures();
        assert_eq!(measures.len(), 1);
    }

    #[test]
    fn test_position_to_string() {
        let field1 = create_string_field_entry(FieldProto::PortfolioName, "Test Portfolio");
        let field2 = create_date_field_entry(FieldProto::TradeDate, 2023, 10, 15);
        let measure1 = create_measure_entry(MeasureProto::DirectedQuantity, "100.50");

        let position_proto = PositionProto {
            position_view: 0,
            position_type: 0,
            measures: vec![measure1],
            reporting_currency: None,
            fields: vec![field1, field2],
            ..Default::default()
        };

        let position = Position::new(position_proto);

        let result = position.to_string();
        assert!(result.contains("PORTFOLIO_NAME"));
        assert!(result.contains("Test Portfolio"));
        assert!(result.contains("TRADE_DATE"));
        assert!(result.contains("2023-10-15"));
        assert!(result.contains("DIRECTED_QUANTITY"));
        assert!(result.contains("100.50"));
    }

    #[test]
    fn test_position_field_not_found() {
        let position_proto = PositionProto {
            position_view: 0,
            position_type: 0,
            measures: vec![],
            reporting_currency: None,
            fields: vec![],
            ..Default::default()
        };

        let position = Position::new(position_proto);

        // Test get_field_value for non-existent field
        let result = position.get_field_value(FieldProto::PortfolioName);
        assert!(result.is_err());
        assert_eq!(result.unwrap_err(), "Could not find field in position");

        // Test get_measure_value for non-existent measure
        let result = position.get_measure_value(MeasureProto::DirectedQuantity);
        assert!(result.is_err());
        assert_eq!(result.unwrap_err(), "Could not find measure in position");
    }

    #[test]
    fn test_position_filter_get_uuid() {
        let uuid_str = "550e8400-e29b-41d4-a716-446655440000";
        let field_entry = create_uuid_field_entry(FieldProto::SecurityId, uuid_str);
        let filter = PositionFilter::new(PositionFilterProto {
            filters: vec![field_entry],
            ..Default::default()
        });

        let uuid = filter.get_uuid(FieldProto::SecurityId).unwrap();
        assert_eq!(uuid.to_string(), uuid_str);
    }

    #[test]
    fn test_position_filter_get_uuid_not_found() {
        let filter = PositionFilter::new(PositionFilterProto {
            filters: vec![],
            ..Default::default()
        });

        let result = filter.get_uuid(FieldProto::SecurityId);
        assert!(result.is_err());
        assert_eq!(result.unwrap_err(), "Field not found in filter");
    }

    #[test]
    fn test_position_filter_get_string() {
        let field_entry = create_string_field_entry(FieldProto::AssetClass, "Fixed Income");
        let filter = PositionFilter::new(PositionFilterProto {
            filters: vec![field_entry],
            ..Default::default()
        });

        let value = filter.get_string(FieldProto::AssetClass).unwrap();
        assert_eq!(value, "Fixed Income");
    }

    #[test]
    fn test_position_filter_get_date() {
        let field_entry = create_date_field_entry(FieldProto::MaturityDate, 2030, 6, 15);
        let filter = PositionFilter::new(PositionFilterProto {
            filters: vec![field_entry],
            ..Default::default()
        });

        let date = filter.get_date(FieldProto::MaturityDate).unwrap();
        assert_eq!(date.year(), 2030);
        assert_eq!(date.month(), 6);
        assert_eq!(date.day(), 15);
    }

    #[test]
    fn test_position_filter_get_enum_value() {
        let field_entry = create_enum_field_entry(FieldProto::TransactionType, 1); // BUY
        let filter = PositionFilter::new(PositionFilterProto {
            filters: vec![field_entry],
            ..Default::default()
        });

        let value = filter.get_enum_value(FieldProto::TransactionType).unwrap();
        assert_eq!(value, 1);
    }

    #[test]
    fn test_position_filter_multiple_filters() {
        let uuid_str = "550e8400-e29b-41d4-a716-446655440000";
        let uuid_entry = create_uuid_field_entry(FieldProto::SecurityId, uuid_str);
        let string_entry = create_string_field_entry(FieldProto::AssetClass, "Fixed Income");
        let date_entry = create_date_field_entry(FieldProto::MaturityDate, 2030, 1, 15);

        let filter = PositionFilter::new(PositionFilterProto {
            filters: vec![uuid_entry, string_entry, date_entry],
            ..Default::default()
        });

        // All three should be extractable
        assert_eq!(
            filter.get_uuid(FieldProto::SecurityId).unwrap().to_string(),
            uuid_str
        );
        assert_eq!(
            filter.get_string(FieldProto::AssetClass).unwrap(),
            "Fixed Income"
        );
        assert_eq!(filter.get_date(FieldProto::MaturityDate).unwrap().year(), 2030);
    }

    #[test]
    fn test_position_with_multiple_field_types() {
        // Test a position with various field types
        let string_field = create_string_field_entry(FieldProto::AssetClass, "Equity");
        let uuid_field = create_uuid_field_entry(
            FieldProto::SecurityId,
            "880e8400-e29b-41d4-a716-446655440003",
        );
        let date_field = create_date_field_entry(FieldProto::MaturityDate, 2024, 6, 30);
        let enum_field = create_enum_field_entry(FieldProto::PositionStatus, 1);
        let timestamp_field = create_timestamp_field_entry();

        let position_proto = PositionProto {
            position_view: 0,
            position_type: 0,
            measures: vec![
                create_measure_entry(MeasureProto::DirectedQuantity, "50.25"),
                create_measure_entry(MeasureProto::MarketValue, "25000.00"),
            ],
            reporting_currency: None,
            fields: vec![
                string_field.clone(),
                uuid_field.clone(),
                date_field.clone(),
                enum_field.clone(),
                timestamp_field.clone(),
            ],
            ..Default::default()
        };

        let position = Position::new(position_proto);

        // Verify all fields can be retrieved
        assert!(position.get_field_value(FieldProto::AssetClass).is_ok());
        assert!(position.get_field_value(FieldProto::SecurityId).is_ok());
        assert!(position.get_field_value(FieldProto::MaturityDate).is_ok());
        assert!(position.get_field_value(FieldProto::PositionStatus).is_ok());
        assert!(position.get_field_value(FieldProto::AsOf).is_ok());

        // Verify measures can be retrieved
        assert!(position
            .get_measure_value(MeasureProto::DirectedQuantity)
            .is_ok());
        assert!(position
            .get_measure_value(MeasureProto::MarketValue)
            .is_ok());

        // Verify get_field_display works for all types
        assert!(position.get_field_display(string_field).is_ok());
        assert!(position.get_field_display(uuid_field).is_ok());
        assert!(position.get_field_display(date_field).is_ok());
        assert!(position.get_field_display(enum_field).is_ok());
        assert!(position.get_field_display(timestamp_field).is_ok());
    }

    // Helper: a position carrying a single ASSET_CLASS string field.
    fn position_with_asset_class(value: &str) -> Position {
        Position::new(PositionProto {
            position_view: 0,
            position_type: 0,
            measures: vec![],
            reporting_currency: None,
            fields: vec![create_string_field_entry(FieldProto::AssetClass, value)],
            ..Default::default()
        })
    }

    // Helper: read the ASSET_CLASS string back out of a position.
    fn asset_class_of(position: &Position) -> String {
        position
            .get_field_value(FieldProto::AssetClass)
            .unwrap()
            .downcast_ref::<String>()
            .unwrap()
            .clone()
    }

    // Helper: a one-entry ASSET_CLASS filter for FIXED_INCOME.
    fn asset_class_filter(operator: PositionFilterOperator) -> PositionFilter {
        PositionFilter::new(PositionFilterProto {
            filters: vec![FieldMapEntry {
                field: FieldProto::AssetClass as i32,
                operator: operator as i32,
                field_map_value_one_of: Some(field_map_entry::FieldMapValueOneOf::StringValue(
                    "FIXED_INCOME".to_string(),
                )),
            }],
            ..Default::default()
        })
    }

    #[test]
    fn filter_positions_asset_class_equals_matches_group_members() {
        let positions = ["RATES", "CREDIT", "Fixed Income", "EQUITY"]
            .iter()
            .map(|v| position_with_asset_class(v))
            .collect::<Vec<_>>();

        let result = PositionFilter::filter_positions(
            &positions,
            &asset_class_filter(PositionFilterOperator::Equals),
        );
        let kept = result.iter().map(|p| asset_class_of(p)).collect::<Vec<_>>();

        assert_eq!(kept, vec!["RATES", "CREDIT", "Fixed Income"].iter().map(|s| s.to_string()).collect::<Vec<_>>());
    }

    #[test]
    fn filter_positions_asset_class_not_equals_keeps_only_non_members() {
        let positions = ["RATES", "CREDIT", "Fixed Income", "EQUITY"]
            .iter()
            .map(|v| position_with_asset_class(v))
            .collect::<Vec<_>>();

        let result = PositionFilter::filter_positions(
            &positions,
            &asset_class_filter(PositionFilterOperator::NotEquals),
        );
        let kept = result.iter().map(|p| asset_class_of(p)).collect::<Vec<_>>();

        assert_eq!(kept, vec!["EQUITY".to_string()]);
    }

    #[test]
    fn filter_positions_asset_class_missing_empty_unknown() {
        let missing = Position::new(PositionProto {
            position_view: 0,
            position_type: 0,
            measures: vec![],
            reporting_currency: None,
            fields: vec![],
            ..Default::default()
        });
        let positions = vec![
            missing,
            position_with_asset_class(""),
            position_with_asset_class("NOT_A_CLASS"),
        ];

        let equals = PositionFilter::filter_positions(
            &positions,
            &asset_class_filter(PositionFilterOperator::Equals),
        );
        assert!(equals.is_empty());

        let not_equals = PositionFilter::filter_positions(
            &positions,
            &asset_class_filter(PositionFilterOperator::NotEquals),
        );
        assert_eq!(not_equals.len(), 3);
    }

    #[test]
    fn matches_other_fields_compare_exactly() {
        assert!(PositionFilter::matches(
            FieldProto::PortfolioName,
            PositionFilterOperator::Equals,
            "a",
            Some("a")
        ));
        assert!(!PositionFilter::matches(
            FieldProto::PortfolioName,
            PositionFilterOperator::Equals,
            "a",
            Some("b")
        ));
        assert!(PositionFilter::matches(
            FieldProto::PortfolioName,
            PositionFilterOperator::NotEquals,
            "a",
            Some("b")
        ));
        assert!(!PositionFilter::matches(
            FieldProto::PortfolioName,
            PositionFilterOperator::NotEquals,
            "a",
            Some("a")
        ));
        assert!(PositionFilter::matches(
            FieldProto::PortfolioName,
            PositionFilterOperator::MoreThan,
            "a",
            Some("b")
        ));
        assert!(!PositionFilter::matches(
            FieldProto::PortfolioName,
            PositionFilterOperator::Equals,
            "a",
            None
        ));
        assert!(!PositionFilter::matches(
            FieldProto::PortfolioName,
            PositionFilterOperator::NotEquals,
            "a",
            None
        ));
    }

    #[test]
    fn null_cases_shared_fixture() {
        // Shared with the Java, JS and Python tests (LM-284).
        let path = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../ledger-models-protos/fixtures/position_filter_null_cases.json"
        );
        let text = std::fs::read_to_string(path)
            .expect("read shared position_filter_null_cases.json fixture");
        let root: serde_json::Value = serde_json::from_str(&text).expect("parse fixture");
        let cases = root
            .get("cases")
            .and_then(|c| c.as_array())
            .expect("fixture has cases");
        assert!(cases.len() >= 7, "fixture has too few cases");
        for case in cases {
            let field_name = case.get("field").and_then(|v| v.as_str()).unwrap();
            let operator_name = case.get("operator").and_then(|v| v.as_str()).unwrap();
            let field = FieldProto::from_str_name(field_name).expect("known field");
            let operator =
                PositionFilterOperator::from_str_name(operator_name).expect("known operator");
            let filter = case.get("filter").and_then(|v| v.as_str()).unwrap();
            let expected = case
                .get("expected")
                .and_then(|v| v.as_bool())
                .expect("case has expected");
            assert_eq!(
                PositionFilter::matches(field, operator, filter, None),
                expected,
                "{} {} {:?} on null",
                field_name,
                operator_name,
                filter
            );
        }
    }

    #[test]
    fn filter_positions_not_equals_drops_missing_other_field() {
        let missing = Position::new(PositionProto {
            position_view: 0,
            position_type: 0,
            measures: vec![],
            reporting_currency: None,
            fields: vec![],
            ..Default::default()
        });
        let positions = vec![missing];
        let filter = PositionFilter::new(PositionFilterProto {
            filters: vec![FieldMapEntry {
                field: FieldProto::PortfolioName as i32,
                operator: PositionFilterOperator::NotEquals as i32,
                field_map_value_one_of: Some(field_map_entry::FieldMapValueOneOf::StringValue(
                    "a".to_string(),
                )),
            }],
            ..Default::default()
        });
        assert!(PositionFilter::filter_positions(&positions, &filter).is_empty());
    }

    /// LM-447: the EFFECTIVE_DATE entries Java packs, shared with the Java,
    /// Python and JS tests.
    fn effective_date_case(name: &str) -> Position {
        let path = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../ledger-models-protos/fixtures/position_effective_date_cases.json"
        );
        let text = std::fs::read_to_string(path)
            .expect("read shared position_effective_date_cases.json fixture");
        let root: serde_json::Value = serde_json::from_str(&text).expect("parse fixture");
        let case = root
            .get("cases")
            .and_then(|c| c.as_array())
            .expect("fixture has cases")
            .iter()
            .find(|c| c.get("name").and_then(|n| n.as_str()) == Some(name))
            .unwrap_or_else(|| panic!("fixture case missing: {}", name));
        let hex = case
            .get("entry_hex")
            .and_then(|v| v.as_str())
            .expect("case has entry_hex");
        let bytes: Vec<u8> = (0..hex.len())
            .step_by(2)
            .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).expect("valid hex"))
            .collect();
        let entry = FieldMapEntry::decode(bytes.as_slice()).expect("decode FieldMapEntry");
        Position::new(PositionProto {
            fields: vec![entry],
            ..Default::default()
        })
    }

    #[test]
    fn effective_date_shared_fixture_decodes_to_local_date() {
        let value = effective_date_case("set")
            .get_field_value(FieldProto::EffectiveDate)
            .expect("EFFECTIVE_DATE decodes");
        let date = value
            .downcast::<NaiveDate>()
            .expect("EFFECTIVE_DATE is a NaiveDate");
        assert_eq!(*date, NaiveDate::from_ymd_opt(2024, 3, 15).unwrap());
    }

    #[test]
    fn effective_date_shared_fixture_unset_is_absent() {
        let result = effective_date_case("unset").get_field_value(FieldProto::EffectiveDate);
        assert_eq!(result.err(), Some("Could not find field in position"));
    }

    // LM-663: positions carry STRATEGY as a packed StrategyAllocationProto.
    #[test]
    fn test_position_strategy_allocation_field_display() {
        use crate::fintekkers::models::strategy::{MapFieldEntry, StrategyProto};

        let entry_for = |name: &str| MapFieldEntry {
            key: Some(StrategyProto {
                strategy_name: name.to_string(),
                ..Default::default()
            }),
            value: Some(decimal_proto_str("0.5")),
        };
        let allocation = StrategyAllocationProto {
            allocations: vec![entry_for("Income"), entry_for("Growth")],
            ..Default::default()
        };
        let field_entry = FieldMapEntry {
            field: FieldProto::Strategy as i32,
            operator: 0,
            field_map_value_one_of: Some(field_map_entry::FieldMapValueOneOf::FieldValuePacked(
                Any {
                    type_url: "type.googleapis.com/fintekkers.models.strategy.StrategyAllocationProto"
                        .to_string(),
                    value: allocation.encode_to_vec(),
                },
            )),
        };
        let position = Position::new(PositionProto {
            fields: vec![field_entry.clone()],
            ..Default::default()
        });

        let value = position.get_field(field_entry.clone()).unwrap();
        let decoded = value
            .downcast_ref::<StrategyAllocationProto>()
            .expect("STRATEGY decodes as StrategyAllocationProto");
        assert_eq!(decoded.allocations.len(), 2);

        assert_eq!(position.get_field_display(field_entry).unwrap(), "Income, Growth");
    }
}

// ...
