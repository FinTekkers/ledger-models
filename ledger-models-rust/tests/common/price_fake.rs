//! LM-532 test stub: an in-memory Price gRPC server on 127.0.0.1:0, built on
//! the generated `price_server`. One instance per test; no shared state.
//!
//! - Search: ignores every request filter, like today's server, and streams
//!   ONE message holding one page of the seeded rows. The page token is
//!   `page-<offset>`; `next_page_token` is set while rows remain.
//! - Every other call is UNIMPLEMENTED.
//! - `fail_with` makes Search answer with that status instead.
//!
//! Every Search request is kept, in order. Include with
//! `#[path = "common/price_fake.rs"] mod price_fake;`.
#![allow(dead_code)]

use std::pin::Pin;
use std::sync::{Arc, Mutex};
use std::task::{Context, Poll};

use ledger_models::fintekkers::models::price::PriceProto;
use ledger_models::fintekkers::requests::price::{
    CreatePriceRequestProto, CreatePriceResponseProto, QueryPriceRequestProto, QueryPriceResponseProto,
};
use ledger_models::fintekkers::requests::util::errors::SummaryProto;
use ledger_models::fintekkers::services::price_service::price_server::{Price, PriceServer};
use ledger_models::fintekkers::wrappers::util::object_types::stamp_own;
use ledger_models::fintekkers::wrappers::util::service_address::ServiceAddress;
use tonic::codegen::futures_core::Stream;
use tonic::{Request, Response, Status};

#[derive(Default)]
pub struct StubState {
    pub rows: Vec<PriceProto>,
    pub page_size: usize,
    pub requests: Vec<QueryPriceRequestProto>,
    pub fail_with: Option<(tonic::Code, String)>,
}

#[derive(Clone)]
struct Stub {
    state: Arc<Mutex<StubState>>,
}

/// A finished stream over prepared messages.
pub struct VecStream(std::vec::IntoIter<Result<QueryPriceResponseProto, Status>>);

impl Stream for VecStream {
    type Item = Result<QueryPriceResponseProto, Status>;
    fn poll_next(mut self: Pin<&mut Self>, _cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
        Poll::Ready(self.0.next())
    }
}

/// The row offset of a token this stub produced; "" is 0.
fn offset_of(token: &str) -> Option<usize> {
    if token.is_empty() {
        return Some(0);
    }
    token.strip_prefix("page-").and_then(|n| n.parse().ok())
}

#[tonic::async_trait]
impl Price for Stub {
    async fn create_or_update(
        &self,
        _request: Request<CreatePriceRequestProto>,
    ) -> Result<Response<CreatePriceResponseProto>, Status> {
        Err(Status::unimplemented("stub: Search only"))
    }

    async fn get_by_ids(
        &self,
        _request: Request<QueryPriceRequestProto>,
    ) -> Result<Response<QueryPriceResponseProto>, Status> {
        Err(Status::unimplemented("stub: Search only"))
    }

    type SearchStream = VecStream;

    async fn search(&self, request: Request<QueryPriceRequestProto>) -> Result<Response<Self::SearchStream>, Status> {
        let request = request.into_inner();
        let mut state = self.state.lock().unwrap();
        state.requests.push(request.clone());
        if let Some((code, message)) = state.fail_with.clone() {
            return Err(Status::new(code, message));
        }
        let offset = offset_of(&request.page_token)
            .ok_or_else(|| Status::invalid_argument(format!("unknown page token {:?}", request.page_token)))?
            .min(state.rows.len());
        let end = (offset + state.page_size).min(state.rows.len());
        let next_page_token = if end < state.rows.len() { format!("page-{end}") } else { String::new() };
        let message = stamp_own(QueryPriceResponseProto {
            price_response: state.rows[offset..end].to_vec(),
            next_page_token,
            ..Default::default()
        });
        Ok(Response::new(VecStream(vec![Ok(message)].into_iter())))
    }

    async fn list_ids(
        &self,
        _request: Request<QueryPriceRequestProto>,
    ) -> Result<Response<QueryPriceResponseProto>, Status> {
        Err(Status::unimplemented("stub: Search only"))
    }

    async fn validate_create_or_update(
        &self,
        _request: Request<CreatePriceRequestProto>,
    ) -> Result<Response<SummaryProto>, Status> {
        Err(Status::unimplemented("stub: Search only"))
    }

    async fn validate_query_request(
        &self,
        _request: Request<QueryPriceRequestProto>,
    ) -> Result<Response<SummaryProto>, Status> {
        Err(Status::unimplemented("stub: Search only"))
    }
}

/// A running stub. Dropping it stops the server.
pub struct PriceStub {
    pub port: u16,
    pub state: Arc<Mutex<StubState>>,
    shutdown: Option<tokio::sync::oneshot::Sender<()>>,
}

impl PriceStub {
    /// Starts on 127.0.0.1:0 serving `rows`, `page_size` rows per page
    /// (`None`: every row in one page).
    pub async fn start(rows: Vec<PriceProto>, page_size: Option<usize>) -> PriceStub {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.expect("bind");
        let port = listener.local_addr().expect("local addr").port();
        let incoming = tonic::transport::server::TcpIncoming::from_listener(listener, true, None).expect("incoming");
        let page_size = page_size.unwrap_or(rows.len()).max(1);
        let state = Arc::new(Mutex::new(StubState { rows, page_size, ..Default::default() }));
        let (tx, rx) = tokio::sync::oneshot::channel::<()>();
        let service = PriceServer::new(Stub { state: state.clone() });
        tokio::spawn(async move {
            tonic::transport::Server::builder()
                .add_service(service)
                .serve_with_incoming_shutdown(incoming, async {
                    let _ = rx.await;
                })
                .await
                .expect("stub server");
        });
        PriceStub { port, state, shutdown: Some(tx) }
    }

    /// 127.0.0.1:<port>, plaintext.
    pub fn address(&self) -> ServiceAddress {
        ServiceAddress { host: "127.0.0.1".to_string(), port: self.port, plaintext: true }
    }

    /// Makes every later Search answer with `code`.
    pub fn fail_with(&self, code: tonic::Code, message: &str) {
        self.state.lock().unwrap().fail_with = Some((code, message.to_string()));
    }

    /// Every Search request so far, in order.
    pub fn requests(&self) -> Vec<QueryPriceRequestProto> {
        self.state.lock().unwrap().requests.clone()
    }

    pub fn stop(mut self) {
        if let Some(tx) = self.shutdown.take() {
            let _ = tx.send(());
        }
    }
}

impl Drop for PriceStub {
    fn drop(&mut self) {
        if let Some(tx) = self.shutdown.take() {
            let _ = tx.send(());
        }
    }
}
