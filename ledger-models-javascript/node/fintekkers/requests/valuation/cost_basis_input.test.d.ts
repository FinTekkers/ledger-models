/**
 * LM-364 — a TipsInput with cost_basis (20): non-default elections and two
 * TaxLotProto lots round-trip unchanged.
 *
 * LM-378 — a TIPS ADJUSTED_COST_BASIS request: two lots plus the valuation
 * date's m-3 and m-2 CPI readings round-trip unchanged.
 *
 * LM-536 — a BondInput (TBILL) with short_term_discount_accrual (13) set to
 * CONSTANT_YIELD round-trips unchanged; elections without field 13 decode it
 * as UNSPECIFIED_ACCRUAL_METHOD, which means RATABLE.
 *
 * LM-574 — a BondInput with include_lot_breakdown (3) set round-trips
 * unchanged and the flag defaults to false; a ValuationResponseProto with a
 * two-entry lot_cost_basis (80) breakdown round-trips unchanged.
 *
 * The enum values are all non-zero: value 0 is not written on the wire.
 */
export {};
