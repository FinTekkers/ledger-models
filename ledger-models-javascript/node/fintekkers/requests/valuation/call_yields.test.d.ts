/**
 * LM-551 — the call yields contract.
 *
 * The golden cb7 response (four redemption candidates, maturity last) keeps
 * call_yields (70), every entry's redemption_date, price, call_type and
 * redemption_yield in order, and yield_to_worst_date (71) through a
 * round-trip. A CALLABLE_WITHOUT_SCHEDULE response round-trips with no
 * call_yields and no worst date. ledger-models computes no yield: the values
 * are the approved golden cases, as VS-199 writes them.
 */
export {};
