// source: fintekkers/models/price/price_source.proto
/**
 * @fileoverview
 * @enhanceable
 * @suppress {missingRequire} reports error on implicit type usages.
 * @suppress {messageConventions} JS Compiler reports an error if a variable or
 *     field starts with 'MSG_' and isn't a translatable message.
 * @public
 */
// GENERATED CODE -- DO NOT EDIT!
/* eslint-disable */
// @ts-nocheck

var jspb = require('google-protobuf');
var goog = jspb;
var global = (function() {
  if (this) { return this; }
  if (typeof window !== 'undefined') { return window; }
  if (typeof global !== 'undefined') { return global; }
  if (typeof self !== 'undefined') { return self; }
  return Function('return this')();
}.call(null));

goog.exportSymbol('proto.fintekkers.models.price.PriceSourceProto', null, global);
/**
 * @enum {number}
 */
proto.fintekkers.models.price.PriceSourceProto = {
  UNKNOWN_PRICE_SOURCE: 0,
  MARKET: 1,
  TRADE: 2,
  QUOTE: 3,
  TRADE_REPORT: 4,
  EVALUATED: 5,
  PLACEHOLDER: 6,
  NYFED_OPERATION: 7
};

goog.object.extend(exports, proto.fintekkers.models.price);
