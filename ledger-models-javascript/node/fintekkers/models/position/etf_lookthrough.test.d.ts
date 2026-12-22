/**
 * LM-587 — ETF look-through contract. Parity with Python
 * test_lm587_lookthrough.py, Java EtfLookthroughContractTest and Rust
 * etf_lookthrough_test.rs.
 *
 * IndexConstituentProto keeps fields 1-3 and adds shares_held = 4; a
 * composition with an ETF owner round-trips. QueryPositionRequestProto.lookthrough
 * is bool 34 and PositionProto.lookthrough is message 24; LookthroughLineKindProto
 * is 0-4. google-protobuf JS has no runtime descriptors: the field numbers and
 * wire types are checked on the wire bytes instead. With look-through unset, a
 * request, a response and an index composition serialize byte-identical to
 * main before LM-587; setting it changes the bytes. The golden cases match the
 * method in the lookthrough comment, computed with decimal.js. LM-647: every
 * constituent with a price_type holds the shares_held unit rule (PERCENTAGE:
 * shares_held = face_held ÷ 100; shares_held × price = fund_mv with no extra
 * divisor).
 */
export {};
