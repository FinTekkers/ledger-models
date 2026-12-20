extern crate core;

pub mod fintekkers {

    pub mod proto {
        pub const LEDGER_MODELS_PROTO_FILE_DESCRIPTOR_SET: &[u8] =
            include_bytes!("ledger_models_file_descriptor_set_v_todo.bin");
    }

    pub mod wrappers;

    pub mod models {
        pub mod portfolio {
            include!("fintekkers.models.portfolio.rs");
        }
        pub mod position {
            include!("fintekkers.models.position.rs");
        }
        pub mod price {
            include!("fintekkers.models.price.rs");
        }
        pub mod security {
            include!("fintekkers.models.security.rs");

            pub mod bond {
                include!("fintekkers.models.security.bond.rs");
            }
            pub mod corporate_action {
                include!("fintekkers.models.security.corporate_action.rs");
            }
            pub mod index {
                include!("fintekkers.models.security.index.rs");
            }
        }
        pub mod strategy {
            include!("fintekkers.models.strategy.rs");
        }
        pub mod transaction {
            include!("fintekkers.models.transaction.rs");
        }
        pub mod util {
            include!("fintekkers.models.util.rs");

            pub mod api {
                include!("fintekkers.models.util.api.rs");
            }
            pub mod lock {
                include!("fintekkers.models.util.lock.rs");
            }
        }
        pub mod valuation {
            include!("fintekkers.models.valuation.rs");
        }
    }

    pub mod requests {
        pub mod index_composition {
            include!("fintekkers.requests.index_composition.rs");
        }
        pub mod portfolio {
            include!("fintekkers.requests.portfolio.rs");
        }
        pub mod position {
            include!("fintekkers.requests.position.rs");
        }
        pub mod price {
            include!("fintekkers.requests.price.rs");
        }
        pub mod security {
            include!("fintekkers.requests.security.rs");
        }
        pub mod security_metric {
            include!("fintekkers.requests.security_metric.rs");
        }
        pub mod strategy {}
        pub mod transaction {
            include!("fintekkers.requests.transaction.rs");
        }
        pub mod util {
            pub mod lock {
                include!("fintekkers.requests.util.lock.rs");
            }
            pub mod errors {
                include!("fintekkers.requests.util.errors.rs");
            }
            include!("fintekkers.requests.util.rs");
        }
        pub mod valuation {
            include!("fintekkers.requests.valuation.rs");
        }
    }

    pub mod services {
        pub mod index_composition_service {
            include!("fintekkers.services.index_composition_service.rs");
        }
        pub mod lock_service {
            include!("fintekkers.services.lock_service.rs");
        }
        pub mod portfolio_service {
            include!("fintekkers.services.portfolio_service.rs");
        }
        pub mod position_service {
            include!("fintekkers.services.position_service.rs");
        }
        pub mod price_service {
            include!("fintekkers.services.price_service.rs");
        }
        pub mod security_service {
            include!("fintekkers.services.security_service.rs");
        }
        pub mod security_metric_service {
            include!("fintekkers.services.security_metric_service.rs");
        }
        pub mod transaction_service {
            include!("fintekkers.services.transaction_service.rs");
        }
        pub mod valuation_service {
            include!("fintekkers.services.valuation_service.rs");
        }
    }
}

#[cfg(test)]
mod query_paging_tests;

#[cfg(test)]
mod tests {
    use prost_types::Timestamp;

    use crate::fintekkers;

    #[test]
    fn it_works() {
        let now_timestamp = Timestamp::default();
        let now_wrapped_timestap = Some(now_timestamp);

        let as_of_timestamp = fintekkers::models::util::LocalTimestampProto {
            time_zone: String::from("America/New_York"),
            timestamp: now_wrapped_timestap,
        };

        let portfolio = fintekkers::models::portfolio::PortfolioProto {
            as_of: Some(as_of_timestamp.clone()),
            valid_from: Some(as_of_timestamp.clone()),
            valid_to: None,
            portfolio_name: String::from("PortfolioName"),
            is_link: false,
            uuid: None,
            ..Default::default()
        };

        assert_eq!(portfolio.portfolio_name, String::from("PortfolioName"))
    }
}
