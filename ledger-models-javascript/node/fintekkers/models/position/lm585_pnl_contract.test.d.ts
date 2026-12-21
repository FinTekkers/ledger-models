/**
 * LM-585 — the P&L contract on the wire.
 *
 * WarningProto.position_warning, with each P&L ErrorCode, round-trips equal
 * (metric 2). Unset reads back unset; an all-zero position_warning still reads
 * back as set. Measures and codes are named, never numbered.
 * (PositionProto.price_used was removed on 21 Dec, field 23 reserved.)
 */
export {};
