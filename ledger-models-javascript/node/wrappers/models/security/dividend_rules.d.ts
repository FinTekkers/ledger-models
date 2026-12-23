import { DividendProto } from '../../../fintekkers/models/security/corporate_action/dividend_pb';
import type { FieldViolationProto } from '../../../fintekkers/requests/util/errors/field_violation_pb';
/**
 * Dividend tax-split rules (LM-676): JS counterpart of Java's DividendRules
 * (docs/adr/dividend.md). Pure: proto in, violations out. The cases in
 * ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json pin the
 * same answers in Java, Python and Rust.
 *
 * Rules, checked in this order, only when `tax_splits` is not empty (empty
 * means unknown and is valid): `amount` is a set, readable decimal, else a
 * violation on `amount`; each split's `amount_per_share` is a set, readable
 * decimal, else a violation on `tax_splits[i].amount_per_share`; and, when
 * all of those hold, the splits sum exactly to `amount`, else one violation
 * on `tax_splits`. "Exactly" is numeric equality with BigInt maths, never a
 * JS `number`: scale is ignored, so 0.3 + 0.20 equals 0.50. Never throws on
 * bad or unset input; null or undefined is checked as an empty DividendProto.
 */
export declare const AMOUNT = "amount";
export declare const TAX_SPLITS = "tax_splits";
/** The field path of split `index`'s amount_per_share, e.g. `tax_splits[1].amount_per_share`. */
export declare function amountPerShare(index: number): string;
/** Returns every field-level violation on this dividend, or an empty array when it is valid. */
export declare function validate(proto: DividendProto | null | undefined): FieldViolationProto[];
/** Throws ModelValidationError carrying every violation if `validate` finds any. */
export declare function requireValid(proto: DividendProto | null | undefined): void;
