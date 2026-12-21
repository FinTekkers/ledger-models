/**
 * LM-597 — the PSA speed override and the model yield are LM-590's MbsInput
 * prepayment = 11 (convention PSA, source USER) and model_yield = 15; LM-597
 * adds ValuationResponseProto psa_speed_used = 90 (DecimalValueProto). WAL is
 * LM-595's WEIGHTED_AVERAGE_LIFE: MeasureProto has exactly one average-life
 * measure. Nothing defaults a speed, a yield or psa_speed_used.
 * Parity with Python test_lm597_mbs_prepayment.py, Java
 * MbsPrepaymentInputsRoundtripTest and Rust mbs_prepayment_roundtrip_test.rs.
 *
 * google-protobuf has no runtime descriptors, so field numbers and types are
 * read from the wire: a message with one field set encodes as that field's
 * tag, and its payload decodes as the field's message type.
 */
export {};
