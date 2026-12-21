/**
 * LM-585 — the P&L contract on the wire.
 *
 * P&L warnings on PositionProto.warnings round-trip equal (metric 2). Since
 * the 21 Dec owner ruling (LS-131) each warning is a WarningProto in the
 * warnings of the position it is about, with measure set to the measure it is
 * about, or unset when it is about the whole position. Measures and codes are
 * named, never numbered.
 * (WarningProto.position_warning and PositionProto.price_used were removed on
 * 21 Dec, fields 3 and 23 reserved.)
 */
export {};
