import { PriceProto } from '../../../fintekkers/models/price/price_pb';
import type { FieldViolationProto } from '../../../fintekkers/requests/util/errors/field_violation_pb';
/**
 * Price input rules (LM-289): JS counterpart of Java's PriceRules
 * (docs/adr/typed-input-errors.md). Pure: proto in, violations out.
 *
 * Rules, checked in this order: `security` has a non-empty UUID; at least
 * one of price, bid and ask has a non-empty unscaled_value (zero is valid, see
 * the PriceProto comment), else a violation on `price`; when bid and ask are
 * both set, ask >= bid, else a violation on `ask` (LM-508); and `price_type`
 * is not UNKNOWN_PRICE_TYPE. Unless price_source is TRADE_REPORT, trade_side,
 * trade_size and trade_time are unset, else a violation on each one set
 * (LM-532). Only bid and ask are parsed, for the
 * comparison; an unreadable one skips it. Never throws on bad or unset
 * input; null or undefined is checked as an empty PriceProto. Unlike
 * security_rules, a link price is not skipped: hydrate it first. The Price
 * wrapper does not call these rules.
 */
export declare const SECURITY = "security";
/** Field 10 (LM-531: named `price` again). */
export declare const PRICE = "price";
export declare const BID = "bid";
export declare const ASK = "ask";
export declare const PRICE_TYPE = "price_type";
/** LM-532: set only on a TRADE_REPORT price. */
export declare const TRADE_SIDE = "trade_side";
export declare const TRADE_SIZE = "trade_size";
export declare const TRADE_TIME = "trade_time";
/** Returns every field-level violation on this price, or an empty array when it is valid. */
export declare function validate(proto: PriceProto | null | undefined): FieldViolationProto[];
/** Throws ModelValidationError carrying every violation if `validate` finds any. */
export declare function requireValid(proto: PriceProto | null | undefined): void;
