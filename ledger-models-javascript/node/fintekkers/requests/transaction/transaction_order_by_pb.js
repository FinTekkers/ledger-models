// source: fintekkers/requests/transaction/transaction_order_by.proto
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

goog.exportSymbol('proto.fintekkers.requests.transaction.TransactionOrderByProto', null, global);
/**
 * @enum {number}
 */
proto.fintekkers.requests.transaction.TransactionOrderByProto = {
  TRANSACTION_ORDER_BY_UNSET: 0,
  TRADE_DATE_NEWEST_FIRST: 1,
  TRADE_DATE_OLDEST_FIRST: 2
};

goog.object.extend(exports, proto.fintekkers.requests.transaction);
