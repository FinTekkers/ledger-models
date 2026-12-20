/**
 * LM-597 — MbsInput psa_speed_override = 10 and model_yield = 11, and
 * ValuationResponseProto psa_speed_used = 90, all DecimalValueProto. WAL is
 * LM-595's WEIGHTED_AVERAGE_LIFE: MeasureProto has exactly one average-life
 * measure. The wrapper builder never sets the new inputs (no default speed).
 * Parity with Python test_lm597_mbs_prepayment.py, Java
 * MbsPrepaymentInputsRoundtripTest and Rust mbs_prepayment_roundtrip_test.rs.
 *
 * google-protobuf has no runtime descriptors, so field numbers and types are
 * read from the wire: a message with one field set encodes as that field's
 * tag, and its payload decodes as a DecimalValueProto.
 */
export {};
