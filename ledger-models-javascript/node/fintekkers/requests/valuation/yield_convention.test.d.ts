/**
 * LM-522 — the yield convention contract.
 *
 * ValuationRequestProto.yield_convention (90) is a YieldConventionProto with
 * COMPOUNDED = 0 (the default) and STREET = 1. STREET round-trips, and request
 * bytes written by v1.1.62 (before LM-522) parse as COMPOUNDED.
 */
export {};
