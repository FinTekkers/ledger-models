// GENERATED CODE -- DO NOT EDIT!

'use strict';
var grpc = require('@grpc/grpc-js');
var fintekkers_requests_security_query_security_request_pb = require('../../../fintekkers/requests/security/query_security_request_pb.js');
var fintekkers_requests_security_query_security_response_pb = require('../../../fintekkers/requests/security/query_security_response_pb.js');
var fintekkers_requests_security_create_security_request_pb = require('../../../fintekkers/requests/security/create_security_request_pb.js');
var fintekkers_requests_security_create_security_response_pb = require('../../../fintekkers/requests/security/create_security_response_pb.js');
var fintekkers_requests_security_get_fields_response_pb = require('../../../fintekkers/requests/security/get_fields_response_pb.js');
var fintekkers_requests_security_create_corporate_actions_request_pb = require('../../../fintekkers/requests/security/create_corporate_actions_request_pb.js');
var fintekkers_requests_security_create_corporate_actions_response_pb = require('../../../fintekkers/requests/security/create_corporate_actions_response_pb.js');
var fintekkers_requests_security_query_corporate_actions_request_pb = require('../../../fintekkers/requests/security/query_corporate_actions_request_pb.js');
var fintekkers_requests_security_query_corporate_actions_response_pb = require('../../../fintekkers/requests/security/query_corporate_actions_response_pb.js');
var fintekkers_requests_security_get_field_values_request_pb = require('../../../fintekkers/requests/security/get_field_values_request_pb.js');
var fintekkers_requests_security_get_field_values_response_pb = require('../../../fintekkers/requests/security/get_field_values_response_pb.js');
var fintekkers_requests_price_price_series_request_pb = require('../../../fintekkers/requests/price/price_series_request_pb.js');
var fintekkers_requests_price_price_series_response_pb = require('../../../fintekkers/requests/price/price_series_response_pb.js');
var fintekkers_requests_security_security_valuation_request_pb = require('../../../fintekkers/requests/security/security_valuation_request_pb.js');
var fintekkers_requests_security_security_valuation_response_pb = require('../../../fintekkers/requests/security/security_valuation_response_pb.js');
var fintekkers_requests_util_errors_summary_pb = require('../../../fintekkers/requests/util/errors/summary_pb.js');
var fintekkers_requests_util_delete_request_pb = require('../../../fintekkers/requests/util/delete_request_pb.js');
var google_protobuf_empty_pb = require('google-protobuf/google/protobuf/empty_pb.js');

function serialize_fintekkers_requests_price_PriceSeriesRequestProto(arg) {
  if (!(arg instanceof fintekkers_requests_price_price_series_request_pb.PriceSeriesRequestProto)) {
    throw new Error('Expected argument of type fintekkers.requests.price.PriceSeriesRequestProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_price_PriceSeriesRequestProto(buffer_arg) {
  return fintekkers_requests_price_price_series_request_pb.PriceSeriesRequestProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_price_PriceSeriesResponseProto(arg) {
  if (!(arg instanceof fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto)) {
    throw new Error('Expected argument of type fintekkers.requests.price.PriceSeriesResponseProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_price_PriceSeriesResponseProto(buffer_arg) {
  return fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_security_CreateCorporateActionsRequestProto(arg) {
  if (!(arg instanceof fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto)) {
    throw new Error('Expected argument of type fintekkers.requests.security.CreateCorporateActionsRequestProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_security_CreateCorporateActionsRequestProto(buffer_arg) {
  return fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_security_CreateCorporateActionsResponseProto(arg) {
  if (!(arg instanceof fintekkers_requests_security_create_corporate_actions_response_pb.CreateCorporateActionsResponseProto)) {
    throw new Error('Expected argument of type fintekkers.requests.security.CreateCorporateActionsResponseProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_security_CreateCorporateActionsResponseProto(buffer_arg) {
  return fintekkers_requests_security_create_corporate_actions_response_pb.CreateCorporateActionsResponseProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_security_CreateSecurityRequestProto(arg) {
  if (!(arg instanceof fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto)) {
    throw new Error('Expected argument of type fintekkers.requests.security.CreateSecurityRequestProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_security_CreateSecurityRequestProto(buffer_arg) {
  return fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_security_CreateSecurityResponseProto(arg) {
  if (!(arg instanceof fintekkers_requests_security_create_security_response_pb.CreateSecurityResponseProto)) {
    throw new Error('Expected argument of type fintekkers.requests.security.CreateSecurityResponseProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_security_CreateSecurityResponseProto(buffer_arg) {
  return fintekkers_requests_security_create_security_response_pb.CreateSecurityResponseProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_security_GetFieldValuesRequestProto(arg) {
  if (!(arg instanceof fintekkers_requests_security_get_field_values_request_pb.GetFieldValuesRequestProto)) {
    throw new Error('Expected argument of type fintekkers.requests.security.GetFieldValuesRequestProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_security_GetFieldValuesRequestProto(buffer_arg) {
  return fintekkers_requests_security_get_field_values_request_pb.GetFieldValuesRequestProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_security_GetFieldValuesResponseProto(arg) {
  if (!(arg instanceof fintekkers_requests_security_get_field_values_response_pb.GetFieldValuesResponseProto)) {
    throw new Error('Expected argument of type fintekkers.requests.security.GetFieldValuesResponseProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_security_GetFieldValuesResponseProto(buffer_arg) {
  return fintekkers_requests_security_get_field_values_response_pb.GetFieldValuesResponseProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_security_GetFieldsResponseProto(arg) {
  if (!(arg instanceof fintekkers_requests_security_get_fields_response_pb.GetFieldsResponseProto)) {
    throw new Error('Expected argument of type fintekkers.requests.security.GetFieldsResponseProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_security_GetFieldsResponseProto(buffer_arg) {
  return fintekkers_requests_security_get_fields_response_pb.GetFieldsResponseProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_security_QueryCorporateActionsRequestProto(arg) {
  if (!(arg instanceof fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto)) {
    throw new Error('Expected argument of type fintekkers.requests.security.QueryCorporateActionsRequestProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_security_QueryCorporateActionsRequestProto(buffer_arg) {
  return fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_security_QueryCorporateActionsResponseProto(arg) {
  if (!(arg instanceof fintekkers_requests_security_query_corporate_actions_response_pb.QueryCorporateActionsResponseProto)) {
    throw new Error('Expected argument of type fintekkers.requests.security.QueryCorporateActionsResponseProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_security_QueryCorporateActionsResponseProto(buffer_arg) {
  return fintekkers_requests_security_query_corporate_actions_response_pb.QueryCorporateActionsResponseProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_security_QuerySecurityRequestProto(arg) {
  if (!(arg instanceof fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto)) {
    throw new Error('Expected argument of type fintekkers.requests.security.QuerySecurityRequestProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_security_QuerySecurityRequestProto(buffer_arg) {
  return fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_security_QuerySecurityResponseProto(arg) {
  if (!(arg instanceof fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto)) {
    throw new Error('Expected argument of type fintekkers.requests.security.QuerySecurityResponseProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_security_QuerySecurityResponseProto(buffer_arg) {
  return fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_security_SecurityValuationRequestProto(arg) {
  if (!(arg instanceof fintekkers_requests_security_security_valuation_request_pb.SecurityValuationRequestProto)) {
    throw new Error('Expected argument of type fintekkers.requests.security.SecurityValuationRequestProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_security_SecurityValuationRequestProto(buffer_arg) {
  return fintekkers_requests_security_security_valuation_request_pb.SecurityValuationRequestProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_security_SecurityValuationResponseProto(arg) {
  if (!(arg instanceof fintekkers_requests_security_security_valuation_response_pb.SecurityValuationResponseProto)) {
    throw new Error('Expected argument of type fintekkers.requests.security.SecurityValuationResponseProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_security_SecurityValuationResponseProto(buffer_arg) {
  return fintekkers_requests_security_security_valuation_response_pb.SecurityValuationResponseProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_util_DeleteRequestProto(arg) {
  if (!(arg instanceof fintekkers_requests_util_delete_request_pb.DeleteRequestProto)) {
    throw new Error('Expected argument of type fintekkers.requests.util.DeleteRequestProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_util_DeleteRequestProto(buffer_arg) {
  return fintekkers_requests_util_delete_request_pb.DeleteRequestProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_util_DeleteResponseProto(arg) {
  if (!(arg instanceof fintekkers_requests_util_delete_request_pb.DeleteResponseProto)) {
    throw new Error('Expected argument of type fintekkers.requests.util.DeleteResponseProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_util_DeleteResponseProto(buffer_arg) {
  return fintekkers_requests_util_delete_request_pb.DeleteResponseProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_util_errors_SummaryProto(arg) {
  if (!(arg instanceof fintekkers_requests_util_errors_summary_pb.SummaryProto)) {
    throw new Error('Expected argument of type fintekkers.requests.util.errors.SummaryProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_util_errors_SummaryProto(buffer_arg) {
  return fintekkers_requests_util_errors_summary_pb.SummaryProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_google_protobuf_Empty(arg) {
  if (!(arg instanceof google_protobuf_empty_pb.Empty)) {
    throw new Error('Expected argument of type google.protobuf.Empty');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_google_protobuf_Empty(buffer_arg) {
  return google_protobuf_empty_pb.Empty.deserializeBinary(new Uint8Array(buffer_arg));
}


var SecurityService = exports.SecurityService = {
  createOrUpdate: {
    path: '/fintekkers.services.security_service.Security/CreateOrUpdate',
    requestStream: false,
    responseStream: false,
    requestType: fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto,
    responseType: fintekkers_requests_security_create_security_response_pb.CreateSecurityResponseProto,
    requestSerialize: serialize_fintekkers_requests_security_CreateSecurityRequestProto,
    requestDeserialize: deserialize_fintekkers_requests_security_CreateSecurityRequestProto,
    responseSerialize: serialize_fintekkers_requests_security_CreateSecurityResponseProto,
    responseDeserialize: deserialize_fintekkers_requests_security_CreateSecurityResponseProto,
  },
  getByIds: {
    path: '/fintekkers.services.security_service.Security/GetByIds',
    requestStream: false,
    responseStream: false,
    requestType: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto,
    responseType: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto,
    requestSerialize: serialize_fintekkers_requests_security_QuerySecurityRequestProto,
    requestDeserialize: deserialize_fintekkers_requests_security_QuerySecurityRequestProto,
    responseSerialize: serialize_fintekkers_requests_security_QuerySecurityResponseProto,
    responseDeserialize: deserialize_fintekkers_requests_security_QuerySecurityResponseProto,
  },
  search: {
    path: '/fintekkers.services.security_service.Security/Search',
    requestStream: false,
    responseStream: true,
    requestType: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto,
    responseType: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto,
    requestSerialize: serialize_fintekkers_requests_security_QuerySecurityRequestProto,
    requestDeserialize: deserialize_fintekkers_requests_security_QuerySecurityRequestProto,
    responseSerialize: serialize_fintekkers_requests_security_QuerySecurityResponseProto,
    responseDeserialize: deserialize_fintekkers_requests_security_QuerySecurityResponseProto,
  },
  listIds: {
    path: '/fintekkers.services.security_service.Security/ListIds',
    requestStream: false,
    responseStream: false,
    requestType: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto,
    responseType: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto,
    requestSerialize: serialize_fintekkers_requests_security_QuerySecurityRequestProto,
    requestDeserialize: deserialize_fintekkers_requests_security_QuerySecurityRequestProto,
    responseSerialize: serialize_fintekkers_requests_security_QuerySecurityResponseProto,
    responseDeserialize: deserialize_fintekkers_requests_security_QuerySecurityResponseProto,
  },
  delete: {
    path: '/fintekkers.services.security_service.Security/Delete',
    requestStream: false,
    responseStream: false,
    requestType: fintekkers_requests_util_delete_request_pb.DeleteRequestProto,
    responseType: fintekkers_requests_util_delete_request_pb.DeleteResponseProto,
    requestSerialize: serialize_fintekkers_requests_util_DeleteRequestProto,
    requestDeserialize: deserialize_fintekkers_requests_util_DeleteRequestProto,
    responseSerialize: serialize_fintekkers_requests_util_DeleteResponseProto,
    responseDeserialize: deserialize_fintekkers_requests_util_DeleteResponseProto,
  },
  validateCreateOrUpdate: {
    path: '/fintekkers.services.security_service.Security/ValidateCreateOrUpdate',
    requestStream: false,
    responseStream: false,
    requestType: fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto,
    responseType: fintekkers_requests_util_errors_summary_pb.SummaryProto,
    requestSerialize: serialize_fintekkers_requests_security_CreateSecurityRequestProto,
    requestDeserialize: deserialize_fintekkers_requests_security_CreateSecurityRequestProto,
    responseSerialize: serialize_fintekkers_requests_util_errors_SummaryProto,
    responseDeserialize: deserialize_fintekkers_requests_util_errors_SummaryProto,
  },
  validateQueryRequest: {
    path: '/fintekkers.services.security_service.Security/ValidateQueryRequest',
    requestStream: false,
    responseStream: false,
    requestType: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto,
    responseType: fintekkers_requests_util_errors_summary_pb.SummaryProto,
    requestSerialize: serialize_fintekkers_requests_security_QuerySecurityRequestProto,
    requestDeserialize: deserialize_fintekkers_requests_security_QuerySecurityRequestProto,
    responseSerialize: serialize_fintekkers_requests_util_errors_SummaryProto,
    responseDeserialize: deserialize_fintekkers_requests_util_errors_SummaryProto,
  },
  getFields: {
    path: '/fintekkers.services.security_service.Security/GetFields',
    requestStream: false,
    responseStream: false,
    requestType: google_protobuf_empty_pb.Empty,
    responseType: fintekkers_requests_security_get_fields_response_pb.GetFieldsResponseProto,
    requestSerialize: serialize_google_protobuf_Empty,
    requestDeserialize: deserialize_google_protobuf_Empty,
    responseSerialize: serialize_fintekkers_requests_security_GetFieldsResponseProto,
    responseDeserialize: deserialize_fintekkers_requests_security_GetFieldsResponseProto,
  },
  getFieldValues: {
    path: '/fintekkers.services.security_service.Security/GetFieldValues',
    requestStream: false,
    responseStream: false,
    requestType: fintekkers_requests_security_get_field_values_request_pb.GetFieldValuesRequestProto,
    responseType: fintekkers_requests_security_get_field_values_response_pb.GetFieldValuesResponseProto,
    requestSerialize: serialize_fintekkers_requests_security_GetFieldValuesRequestProto,
    requestDeserialize: deserialize_fintekkers_requests_security_GetFieldValuesRequestProto,
    responseSerialize: serialize_fintekkers_requests_security_GetFieldValuesResponseProto,
    responseDeserialize: deserialize_fintekkers_requests_security_GetFieldValuesResponseProto,
  },
  // LM-591: dividends and splits. See docs/adr/corporate_action_requests.md.
// Creates or updates DividendProto and SplitProto records, keyed by uuid.
// A record's own as_of wins over the request's; see
// CreateCorporateActionsRequestProto.as_of.
createOrUpdateCorporateActions: {
    path: '/fintekkers.services.security_service.Security/CreateOrUpdateCorporateActions',
    requestStream: false,
    responseStream: false,
    requestType: fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto,
    responseType: fintekkers_requests_security_create_corporate_actions_response_pb.CreateCorporateActionsResponseProto,
    requestSerialize: serialize_fintekkers_requests_security_CreateCorporateActionsRequestProto,
    requestDeserialize: deserialize_fintekkers_requests_security_CreateCorporateActionsRequestProto,
    responseSerialize: serialize_fintekkers_requests_security_CreateCorporateActionsResponseProto,
    responseDeserialize: deserialize_fintekkers_requests_security_CreateCorporateActionsResponseProto,
  },
  // Unary and paged (docs/adr/query_paging.md): one page per call, the next
// through next_page_token. Records are as stored: amounts are never
// split-adjusted and prices are not returned. ABSOLUTE prices are the
// traded close and raw rows are MARKET/CLOSE; adjusted series come only
// from Valuation.RunPriceSeries, served by Security.GetPriceSeries.
searchCorporateActions: {
    path: '/fintekkers.services.security_service.Security/SearchCorporateActions',
    requestStream: false,
    responseStream: false,
    requestType: fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto,
    responseType: fintekkers_requests_security_query_corporate_actions_response_pb.QueryCorporateActionsResponseProto,
    requestSerialize: serialize_fintekkers_requests_security_QueryCorporateActionsRequestProto,
    requestDeserialize: deserialize_fintekkers_requests_security_QueryCorporateActionsRequestProto,
    responseSerialize: serialize_fintekkers_requests_security_QueryCorporateActionsResponseProto,
    responseDeserialize: deserialize_fintekkers_requests_security_QueryCorporateActionsResponseProto,
  },
  // LM-592: price series. See docs/adr/price_series.md. Unary, not a
// stream. The closes, dividends and splits are gathered and passed to
// Valuation.RunPriceSeries, which computes the series; this RPC does no
// maths of its own.
getPriceSeries: {
    path: '/fintekkers.services.security_service.Security/GetPriceSeries',
    requestStream: false,
    responseStream: false,
    requestType: fintekkers_requests_price_price_series_request_pb.PriceSeriesRequestProto,
    responseType: fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto,
    requestSerialize: serialize_fintekkers_requests_price_PriceSeriesRequestProto,
    requestDeserialize: deserialize_fintekkers_requests_price_PriceSeriesRequestProto,
    responseSerialize: serialize_fintekkers_requests_price_PriceSeriesResponseProto,
    responseDeserialize: deserialize_fintekkers_requests_price_PriceSeriesResponseProto,
  },
  // LM-704: value one security at a date-time, whether or not anyone holds
// it. See docs/adr/security_valuation_request.md. Unary. The stored
// prices and market data are gathered and passed to
// Valuation.RunValuation; this RPC does no maths of its own. The
// response returns the stored prices used.
getValuation: {
    path: '/fintekkers.services.security_service.Security/GetValuation',
    requestStream: false,
    responseStream: false,
    requestType: fintekkers_requests_security_security_valuation_request_pb.SecurityValuationRequestProto,
    responseType: fintekkers_requests_security_security_valuation_response_pb.SecurityValuationResponseProto,
    requestSerialize: serialize_fintekkers_requests_security_SecurityValuationRequestProto,
    requestDeserialize: deserialize_fintekkers_requests_security_SecurityValuationRequestProto,
    responseSerialize: serialize_fintekkers_requests_security_SecurityValuationResponseProto,
    responseDeserialize: deserialize_fintekkers_requests_security_SecurityValuationResponseProto,
  },
};

exports.SecurityClient = grpc.makeGenericClientConstructor(SecurityService, 'Security');
