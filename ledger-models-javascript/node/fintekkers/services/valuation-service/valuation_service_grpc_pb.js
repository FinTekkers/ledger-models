// GENERATED CODE -- DO NOT EDIT!

'use strict';
var grpc = require('@grpc/grpc-js');
var fintekkers_requests_valuation_valuation_request_pb = require('../../../fintekkers/requests/valuation/valuation_request_pb.js');
var fintekkers_requests_valuation_valuation_response_pb = require('../../../fintekkers/requests/valuation/valuation_response_pb.js');
var fintekkers_requests_valuation_curve_request_pb = require('../../../fintekkers/requests/valuation/curve_request_pb.js');
var fintekkers_requests_valuation_curve_response_pb = require('../../../fintekkers/requests/valuation/curve_response_pb.js');
var fintekkers_requests_valuation_price_series_input_pb = require('../../../fintekkers/requests/valuation/price_series_input_pb.js');
var fintekkers_requests_price_price_series_response_pb = require('../../../fintekkers/requests/price/price_series_response_pb.js');

function serialize_fintekkers_requests_price_PriceSeriesResponseProto(arg) {
  if (!(arg instanceof fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto)) {
    throw new Error('Expected argument of type fintekkers.requests.price.PriceSeriesResponseProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_price_PriceSeriesResponseProto(buffer_arg) {
  return fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_valuation_CurveRequestProto(arg) {
  if (!(arg instanceof fintekkers_requests_valuation_curve_request_pb.CurveRequestProto)) {
    throw new Error('Expected argument of type fintekkers.requests.valuation.CurveRequestProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_valuation_CurveRequestProto(buffer_arg) {
  return fintekkers_requests_valuation_curve_request_pb.CurveRequestProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_valuation_CurveResponseProto(arg) {
  if (!(arg instanceof fintekkers_requests_valuation_curve_response_pb.CurveResponseProto)) {
    throw new Error('Expected argument of type fintekkers.requests.valuation.CurveResponseProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_valuation_CurveResponseProto(buffer_arg) {
  return fintekkers_requests_valuation_curve_response_pb.CurveResponseProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_valuation_PriceSeriesInputProto(arg) {
  if (!(arg instanceof fintekkers_requests_valuation_price_series_input_pb.PriceSeriesInputProto)) {
    throw new Error('Expected argument of type fintekkers.requests.valuation.PriceSeriesInputProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_valuation_PriceSeriesInputProto(buffer_arg) {
  return fintekkers_requests_valuation_price_series_input_pb.PriceSeriesInputProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_valuation_ValuationRequestProto(arg) {
  if (!(arg instanceof fintekkers_requests_valuation_valuation_request_pb.ValuationRequestProto)) {
    throw new Error('Expected argument of type fintekkers.requests.valuation.ValuationRequestProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_valuation_ValuationRequestProto(buffer_arg) {
  return fintekkers_requests_valuation_valuation_request_pb.ValuationRequestProto.deserializeBinary(new Uint8Array(buffer_arg));
}

function serialize_fintekkers_requests_valuation_ValuationResponseProto(arg) {
  if (!(arg instanceof fintekkers_requests_valuation_valuation_response_pb.ValuationResponseProto)) {
    throw new Error('Expected argument of type fintekkers.requests.valuation.ValuationResponseProto');
  }
  return Buffer.from(arg.serializeBinary());
}

function deserialize_fintekkers_requests_valuation_ValuationResponseProto(buffer_arg) {
  return fintekkers_requests_valuation_valuation_response_pb.ValuationResponseProto.deserializeBinary(new Uint8Array(buffer_arg));
}


var ValuationService = exports.ValuationService = {
  runValuation: {
    path: '/fintekkers.services.valuation_service.Valuation/RunValuation',
    requestStream: false,
    responseStream: false,
    requestType: fintekkers_requests_valuation_valuation_request_pb.ValuationRequestProto,
    responseType: fintekkers_requests_valuation_valuation_response_pb.ValuationResponseProto,
    requestSerialize: serialize_fintekkers_requests_valuation_ValuationRequestProto,
    requestDeserialize: deserialize_fintekkers_requests_valuation_ValuationRequestProto,
    responseSerialize: serialize_fintekkers_requests_valuation_ValuationResponseProto,
    responseDeserialize: deserialize_fintekkers_requests_valuation_ValuationResponseProto,
  },
  runCurve: {
    path: '/fintekkers.services.valuation_service.Valuation/RunCurve',
    requestStream: false,
    responseStream: false,
    requestType: fintekkers_requests_valuation_curve_request_pb.CurveRequestProto,
    responseType: fintekkers_requests_valuation_curve_response_pb.CurveResponseProto,
    requestSerialize: serialize_fintekkers_requests_valuation_CurveRequestProto,
    requestDeserialize: deserialize_fintekkers_requests_valuation_CurveRequestProto,
    responseSerialize: serialize_fintekkers_requests_valuation_CurveResponseProto,
    responseDeserialize: deserialize_fintekkers_requests_valuation_CurveResponseProto,
  },
  // LM-592: price series. See docs/adr/price_series.md. Unary and
// stateless: computes RAW, PRICE_RETURN and TOTAL_RETURN from the closes,
// dividends and splits in the input, by the formulas on
// PriceSeriesResponseProto. The only place that maths runs.
runPriceSeries: {
    path: '/fintekkers.services.valuation_service.Valuation/RunPriceSeries',
    requestStream: false,
    responseStream: false,
    requestType: fintekkers_requests_valuation_price_series_input_pb.PriceSeriesInputProto,
    responseType: fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto,
    requestSerialize: serialize_fintekkers_requests_valuation_PriceSeriesInputProto,
    requestDeserialize: deserialize_fintekkers_requests_valuation_PriceSeriesInputProto,
    responseSerialize: serialize_fintekkers_requests_price_PriceSeriesResponseProto,
    responseDeserialize: deserialize_fintekkers_requests_price_PriceSeriesResponseProto,
  },
};

exports.ValuationClient = grpc.makeGenericClientConstructor(ValuationService, 'Valuation');
