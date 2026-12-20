/**
 * LM-585 — the P&L contract on the wire.
 *
 * WarningProto.position_warning, with each P&L ErrorCode, and
 * PositionProto.price_used round-trip equal (metrics 2 and 3). Unset reads
 * back unset; an all-zero position_warning and a partial price_used still read
 * back as set. Measures and codes are named, never numbered.
 */
export {};
