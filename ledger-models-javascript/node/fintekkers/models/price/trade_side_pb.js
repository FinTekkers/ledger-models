// source: fintekkers/models/price/trade_side.proto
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

goog.exportSymbol('proto.fintekkers.models.price.TradeSideProto', null, global);
/**
 * @enum {number}
 */
proto.fintekkers.models.price.TradeSideProto = {
  UNKNOWN_TRADE_SIDE: 0,
  CUSTOMER_BUY: 1,
  CUSTOMER_SELL: 2,
  INTER_DEALER: 3
};

goog.object.extend(exports, proto.fintekkers.models.price);
