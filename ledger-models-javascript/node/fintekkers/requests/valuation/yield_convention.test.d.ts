/**
 * LM-522, moved by LM-527 — the yield convention contract.
 *
 * BondInput.yield_convention (30) is a YieldConventionProto with
 * COMPOUNDED = 0 (the default) and STREET = 1. STREET round-trips, an unset
 * field reads COMPOUNDED, and request bytes written by v1.1.62 (before LM-522)
 * parse with product_input.bond reading COMPOUNDED.
 */
export {};
