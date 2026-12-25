// source: fintekkers/models/position/measure.proto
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

goog.exportSymbol('proto.fintekkers.models.position.MeasureProto', null, global);
/**
 * @enum {number}
 */
proto.fintekkers.models.position.MeasureProto = {
  UNKNOWN_MEASURE: 0,
  DIRECTED_QUANTITY: 1,
  MARKET_VALUE: 2,
  UNADJUSTED_COST_BASIS: 3,
  ADJUSTED_COST_BASIS: 4,
  CURRENT_YIELD: 5,
  YIELD_TO_MATURITY: 7,
  MACAULAY_DURATION: 8,
  PRESENT_VALUE: 9,
  REAL_YIELD: 10,
  INFLATION_ADJUSTED_PRINCIPAL: 11,
  PRESENT_VALUE_CASHFLOWS: 12,
  DISCOUNT_MARGIN: 13,
  SPREAD_DURATION: 14,
  PAR_YIELD: 15,
  SPOT_YIELD: 16,
  FORWARD_YIELD: 17,
  PROFIT_LOSS: 18,
  PROFIT_LOSS_PERCENT: 19,
  ACCRUED_INTEREST: 20,
  CONVEXITY: 21,
  DIRTY_PRICE: 22,
  CLEAN_PRICE: 23,
  MODIFIED_DURATION: 24,
  DV01: 25,
  DISCOUNT_YIELD: 26,
  BOND_EQUIVALENT_YIELD: 27,
  REFERENCE_CPI: 28,
  INDEX_RATIO: 29,
  INFLATION_COMPENSATION: 30,
  TAX_PROFIT_LOSS: 32,
  YIELD_TO_WORST: 33,
  YIELD_TO_NEXT_CALL: 34,
  REALIZED_PROFIT_LOSS: 35,
  Z_SPREAD: 36,
  G_SPREAD: 37,
  CS01: 38,
  WEIGHTED_AVERAGE_LIFE: 39,
  MATURITY_PROFIT_LOSS: 40,
  COUPON_INCOME: 41,
  DIVIDEND_INCOME: 42,
  MODEL_PRICE: 43,
  IMPLIED_VOLATILITY: 44,
  DELTA: 45,
  GAMMA: 46,
  VEGA: 47,
  THETA: 48,
  RHO: 49,
  DELTA_SHARES: 50
};

goog.object.extend(exports, proto.fintekkers.models.position);
