import type { SecurityProto } from '../../../fintekkers/models/security/security_pb';
import type { FieldViolationProto } from '../../../fintekkers/requests/util/errors/field_violation_pb';
/**
 * Security input rules: JS counterpart of Java's SecurityRules
 * (docs/adr/typed-input-errors.md). Pure: proto in, violations out.
 *
 * Holds the TBILL coupon rule (LM-258, docs/adr/tbill_coupon_validation.md)
 * and the call-term rules (LM-552, docs/adr/call_schedule_validation.md);
 * LM-255c adds the bond rules Java already has. The Security wrapper does not
 * call these rules, so stored rows that break them still load; writers call
 * `validate` / `requireValid` before saving.
 */
export declare const COUPON_RATE = "bond_details.coupon_rate";
export declare const CALLABLE = "bond_details.callable";
export declare const CALL_DATE = "bond_details.call_date";
export declare const CALL_SCHEDULE = "bond_details.call_schedule";
/** The path of one call schedule entry's field, e.g. `bond_details.call_schedule[1].start_date`. */
export declare function callScheduleField(index: number, leaf: string): string;
/**
 * Returns every field-level violation on this security, or an empty array
 * when it is valid. A link security returns an empty array: hydrate it first.
 */
export declare function validate(proto: SecurityProto): FieldViolationProto[];
/** Throws ModelValidationError carrying every violation if `validate` finds any. */
export declare function requireValid(proto: SecurityProto): void;
