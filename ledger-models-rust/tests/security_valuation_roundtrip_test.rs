//! LM-704: Security.GetValuation, its request and its response. The messages
//! round-trip unchanged, with both stored prices set and with both unset;
//! unset reads back as None, never a default. The generated tonic server
//! trait and client carry get_valuation with the new types. Parity with
//! Java SecurityValuationRoundtripTest, Python test_lm704_security_valuation.py
//! and JS security_valuation.test.ts.

mod common;
use common::{decimal, Canonical};

use std::pin::Pin;
use std::task::{Context, Poll};

use ledger_models::fintekkers::models::position::{MeasureMapEntry, MeasureProto};
use ledger_models::fintekkers::models::price::{PriceProto, PriceSourceProto, PriceTypeProto};
use ledger_models::fintekkers::models::security::SecurityProto;
use ledger_models::fintekkers::models::util::{LocalDateProto, LocalTimestampProto, ObjectTypeProto, UuidProto};
use ledger_models::fintekkers::requests::price::{PriceSeriesRequestProto, PriceSeriesResponseProto};
use ledger_models::fintekkers::requests::security::{
    CreateCorporateActionsRequestProto, CreateCorporateActionsResponseProto, CreateSecurityRequestProto,
    CreateSecurityResponseProto, GetFieldValuesRequestProto, GetFieldValuesResponseProto, GetFieldsResponseProto,
    QueryCorporateActionsRequestProto, QueryCorporateActionsResponseProto, QuerySecurityRequestProto,
    QuerySecurityResponseProto, SecurityValuationRequestProto, SecurityValuationResponseProto,
};
use ledger_models::fintekkers::requests::util::errors::{Message as ErrorMessage, SummaryProto, WarningProto};
use ledger_models::fintekkers::requests::util::{DeleteRequestProto, DeleteResponseProto};
use ledger_models::fintekkers::requests::valuation::{OptionInputsUsedProto, ValuationResponseProto};
use ledger_models::fintekkers::services::security_service::security_client::SecurityClient;
use ledger_models::fintekkers::services::security_service::security_server::{Security, SecurityServer};
use ledger_models::fintekkers::wrappers::util::object_types::{read_type, stamp_own};
use prost::Message;
use tonic::codegen::futures_core::Stream;
use tonic::{Request, Response, Status};
use uuid::Uuid;

fn id(n: u128) -> UuidProto {
    UuidProto { raw_uuid: Uuid::from_u128(n).as_bytes().to_vec() }
}

fn option_id() -> UuidProto {
    UuidProto { raw_uuid: Uuid::parse_str("7a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d").unwrap().as_bytes().to_vec() }
}

fn at(seconds: i64) -> LocalTimestampProto {
    LocalTimestampProto {
        timestamp: Some(prost_types::Timestamp { seconds, nanos: 0 }),
        time_zone: "America/New_York".to_string(),
    }
}

const VALUATION_SECONDS: i64 = 1_798_934_400;
const PRICE_SECONDS: i64 = 1_798_848_000;

fn request() -> SecurityValuationRequestProto {
    stamp_own(SecurityValuationRequestProto {
        security_id: Some(option_id()),
        asof_datetime: Some(at(VALUATION_SECONDS)),
        measures: vec![MeasureProto::MarketValue as i32, MeasureProto::Delta as i32, MeasureProto::Gamma as i32],
        ..Default::default()
    })
}

/// A stored price whose security is a link: is_link and uuid only.
fn stored_price(uuid: u128, security: UuidProto, value: &str) -> PriceProto {
    PriceProto {
        uuid: Some(id(uuid)),
        as_of: Some(at(PRICE_SECONDS)),
        price: Some(decimal(value)),
        security: Some(SecurityProto { is_link: true, uuid: Some(security), ..Default::default() }),
        price_type: PriceTypeProto::Absolute as i32,
        price_source: PriceSourceProto::Market as i32,
        ..Default::default()
    }
}

fn valuation() -> ValuationResponseProto {
    stamp_own(ValuationResponseProto {
        measure_results: vec![MeasureMapEntry { measure: MeasureProto::Delta as i32, measure_decimal_value: Some(decimal("0.54")) }],
        summary: Some(SummaryProto { errors: vec![], warnings: vec![] }),
        option_inputs_used: Some(OptionInputsUsedProto {
            price_date: Some(LocalDateProto { year: 2026, month: 12, day: 24 }),
            ..Default::default()
        }),
        ..Default::default()
    })
}

fn response_with_prices() -> SecurityValuationResponseProto {
    stamp_own(SecurityValuationResponseProto {
        valuation: Some(valuation()),
        security_price: Some(stored_price(1, option_id(), "1.42")),
        underlier_price: Some(stored_price(2, id(3), "265.10")),
        ..Default::default()
    })
}

fn response_without_prices() -> SecurityValuationResponseProto {
    stamp_own(SecurityValuationResponseProto::default())
}

#[test]
fn request_round_trips_unchanged() {
    let original = request();
    let decoded = SecurityValuationRequestProto::decode(original.encode_to_vec().as_slice()).unwrap();
    assert_eq!(original, decoded);
    assert_eq!(read_type(&decoded), ObjectTypeProto::ObjectTypeSecurityValuationRequest);
    assert_eq!(decoded.security_id, Some(option_id()));
    assert_eq!(decoded.asof_datetime, Some(at(VALUATION_SECONDS)));
    assert_eq!(
        decoded.measures,
        vec![MeasureProto::MarketValue as i32, MeasureProto::Delta as i32, MeasureProto::Gamma as i32]
    );
}

#[test]
fn response_with_both_prices_round_trips_unchanged() {
    let original = response_with_prices();
    let decoded = SecurityValuationResponseProto::decode(original.encode_to_vec().as_slice()).unwrap();
    assert_eq!(original, decoded);
    assert_eq!(read_type(&decoded), ObjectTypeProto::ObjectTypeSecurityValuationResponse);

    let security_price = decoded.security_price.as_ref().expect("security_price set");
    let underlier_price = decoded.underlier_price.as_ref().expect("underlier_price set");
    assert_eq!(security_price.price.as_ref().unwrap().canonical(), "1.42");
    assert_eq!(underlier_price.price.as_ref().unwrap().canonical(), "265.10");
    assert_eq!(security_price.as_of, Some(at(PRICE_SECONDS)));
    let link = security_price.security.as_ref().unwrap();
    assert!(link.is_link);
    assert_eq!(link.uuid, Some(option_id()));
    let measures = &decoded.valuation.as_ref().expect("valuation set").measure_results;
    assert_eq!(measures.len(), 1);
    assert_eq!(measures[0].measure, MeasureProto::Delta as i32);
}

#[test]
fn response_with_both_prices_unset_reads_back_absent() {
    let original = response_without_prices();
    let decoded = SecurityValuationResponseProto::decode(original.encode_to_vec().as_slice()).unwrap();
    assert_eq!(original, decoded);
    assert_eq!(read_type(&decoded), ObjectTypeProto::ObjectTypeSecurityValuationResponse);
    assert!(decoded.security_price.is_none());
    assert!(decoded.underlier_price.is_none());
    assert!(decoded.valuation.is_none());
}

// ---------- metric 2: the generated server trait and client ----------

/// A finished, empty stream for Security.Search.
struct EmptyStream;

impl Stream for EmptyStream {
    type Item = Result<QuerySecurityResponseProto, Status>;
    fn poll_next(self: Pin<&mut Self>, _cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
        Poll::Ready(None)
    }
}

/// Implements the generated Security trait; only get_valuation answers. The
/// impl compiles only while get_valuation takes SecurityValuationRequestProto
/// and returns SecurityValuationResponseProto.
struct Stub;

fn unimplemented<T>() -> Result<Response<T>, Status> {
    Err(Status::unimplemented("stub: GetValuation only"))
}

#[tonic::async_trait]
impl Security for Stub {
    async fn create_or_update(
        &self,
        _r: Request<CreateSecurityRequestProto>,
    ) -> Result<Response<CreateSecurityResponseProto>, Status> {
        unimplemented()
    }
    async fn get_by_ids(&self, _r: Request<QuerySecurityRequestProto>) -> Result<Response<QuerySecurityResponseProto>, Status> {
        unimplemented()
    }
    type SearchStream = EmptyStream;
    async fn search(&self, _r: Request<QuerySecurityRequestProto>) -> Result<Response<Self::SearchStream>, Status> {
        unimplemented()
    }
    async fn list_ids(&self, _r: Request<QuerySecurityRequestProto>) -> Result<Response<QuerySecurityResponseProto>, Status> {
        unimplemented()
    }
    async fn delete(&self, _r: Request<DeleteRequestProto>) -> Result<Response<DeleteResponseProto>, Status> {
        unimplemented()
    }
    async fn validate_create_or_update(&self, _r: Request<CreateSecurityRequestProto>) -> Result<Response<SummaryProto>, Status> {
        unimplemented()
    }
    async fn validate_query_request(&self, _r: Request<QuerySecurityRequestProto>) -> Result<Response<SummaryProto>, Status> {
        unimplemented()
    }
    async fn get_fields(&self, _r: Request<()>) -> Result<Response<GetFieldsResponseProto>, Status> {
        unimplemented()
    }
    async fn get_field_values(
        &self,
        _r: Request<GetFieldValuesRequestProto>,
    ) -> Result<Response<GetFieldValuesResponseProto>, Status> {
        unimplemented()
    }
    async fn create_or_update_corporate_actions(
        &self,
        _r: Request<CreateCorporateActionsRequestProto>,
    ) -> Result<Response<CreateCorporateActionsResponseProto>, Status> {
        unimplemented()
    }
    async fn search_corporate_actions(
        &self,
        _r: Request<QueryCorporateActionsRequestProto>,
    ) -> Result<Response<QueryCorporateActionsResponseProto>, Status> {
        unimplemented()
    }
    async fn get_price_series(&self, _r: Request<PriceSeriesRequestProto>) -> Result<Response<PriceSeriesResponseProto>, Status> {
        unimplemented()
    }
    async fn get_valuation(
        &self,
        request: Request<SecurityValuationRequestProto>,
    ) -> Result<Response<SecurityValuationResponseProto>, Status> {
        // Echo the requested security into the warning, so the test sees the
        // request reached the server unchanged.
        let request = request.into_inner();
        let mut response = response_with_prices();
        response.underlier_price = None;
        let valuation = response.valuation.as_mut().unwrap();
        valuation.measure_results.clear();
        valuation.summary = Some(SummaryProto {
            errors: vec![],
            warnings: vec![WarningProto {
                detail: Some(ErrorMessage {
                    message_for_developer: format!(
                        "underlier_price: no stored price at or before asof_datetime; {} measures; security {:?}",
                        request.measures.len(),
                        request.security_id.map(|u| u.raw_uuid)
                    ),
                    ..Default::default()
                }),
                ..Default::default()
            }],
        });
        Ok(Response::new(response))
    }
}

#[tokio::test]
async fn generated_client_calls_get_valuation_on_the_generated_server() {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let port = listener.local_addr().expect("local addr").port();
    let incoming = tonic::transport::server::TcpIncoming::from_listener(listener, true, None).expect("incoming");
    let (tx, rx) = tokio::sync::oneshot::channel::<()>();
    tokio::spawn(async move {
        tonic::transport::Server::builder()
            .add_service(SecurityServer::new(Stub))
            .serve_with_incoming_shutdown(incoming, async {
                let _ = rx.await;
            })
            .await
            .expect("stub server");
    });

    let mut client = SecurityClient::connect(format!("http://127.0.0.1:{port}")).await.expect("connect");
    let response: Response<SecurityValuationResponseProto> =
        client.get_valuation(Request::new(request())).await.expect("GetValuation");
    let response = response.into_inner();
    let _ = tx.send(());

    assert_eq!(read_type(&response), ObjectTypeProto::ObjectTypeSecurityValuationResponse);
    assert!(response.security_price.is_some());
    assert!(response.underlier_price.is_none());
    let valuation = response.valuation.expect("valuation set");
    assert!(valuation.measure_results.is_empty(), "a measure that cannot be computed is left out, never 0");
    let warning = &valuation.summary.unwrap().warnings[0];
    let detail = &warning.detail.as_ref().unwrap().message_for_developer;
    assert!(detail.starts_with("underlier_price:"), "{detail}");
    assert!(detail.contains("3 measures"), "{detail}");
    assert!(detail.contains(&format!("{:?}", option_id().raw_uuid)), "{detail}");
}
