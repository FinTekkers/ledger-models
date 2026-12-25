import { CallTypeProto } from '../../../fintekkers/models/security/bond/call_schedule_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import type { SecurityProto } from '../../../fintekkers/models/security/security_pb';
import type { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import type { FieldViolationProto } from '../../../fintekkers/requests/util/errors/field_violation_pb';
import { ModelValidationError, violation } from '../errors';
import { UUID } from '../utils/uuid';
import { decodeDecimal, isUnsetDecimal, toCanonicalString, type CompactDecimal } from '../utils/decimal';
import { optionViolations } from './option_rules';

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

export const COUPON_RATE = 'bond_details.coupon_rate';
export const CALLABLE = 'bond_details.callable';
export const CALL_DATE = 'bond_details.call_date';
export const CALL_SCHEDULE = 'bond_details.call_schedule';

/** The path of one call schedule entry's field, e.g. `bond_details.call_schedule[1].start_date`. */
export function callScheduleField(index: number, leaf: string): string {
    return `${CALL_SCHEDULE}[${index}].${leaf}`;
}

/**
 * Returns every field-level violation on this security, or an empty array
 * when it is valid. A link security returns an empty array: hydrate it first.
 */
export function validate(proto: SecurityProto): FieldViolationProto[] {
    if (proto.getIsLink()) return [];
    const out: FieldViolationProto[] = [];
    const id = objectIdOf(proto);
    const coupon = tbillCouponViolation(proto, id);
    if (coupon) out.push(coupon);
    out.push(...callTermViolations(proto, id));
    // LM-685: options only (docs/adr/option_contract.md).
    out.push(...optionViolations(proto, id));
    return out;
}

/** Throws ModelValidationError carrying every violation if `validate` finds any. */
export function requireValid(proto: SecurityProto): void {
    const violations = validate(proto);
    if (violations.length > 0) throw new ModelValidationError(violations);
}

/**
 * A TBILL pays no coupon, so coupon_rate must be unset or 0. Uses the
 * explicit product_type only. Units are not checked. A value that does not
 * parse is skipped.
 */
function tbillCouponViolation(proto: SecurityProto, id: UUID | undefined): FieldViolationProto | undefined {
    if (proto.getProductType() !== ProductTypeProto.TBILL) return undefined;
    const raw = proto.getBondDetails()?.getCouponRate();
    if (!raw || isUnsetDecimal(raw)) return undefined;
    let coupon: CompactDecimal;
    try {
        coupon = decodeDecimal(raw);
    } catch (e) {
        if (e instanceof ModelValidationError) return undefined;
        throw e;
    }
    if (coupon.unscaled === BigInt(0)) return undefined;
    return violation(COUPON_RATE, id, `coupon_rate must be null or 0 for a TBILL: coupon_rate=${toCanonicalString(coupon)}`);
}

/**
 * LM-552 call-term rules, the same in all four languages. Unset or invalid
 * dates are skipped. A callable bond with no schedule, or with only
 * call_date, is valid.
 */
function callTermViolations(proto: SecurityProto, id: UUID | undefined): FieldViolationProto[] {
    const out: FieldViolationProto[] = [];
    const bond = proto.getBondDetails();
    if (!bond) return out;
    const schedule = bond.getCallScheduleList();

    // R1: a schedule needs callable.
    if (schedule.length > 0 && !bond.getCallable()) {
        out.push(violation(CALLABLE, id, 'callable must be true when call_schedule is set'));
    }

    const maturity = dateOf(bond.getMaturityDate());
    let previous: string | undefined;
    let firstParCall: string | undefined;
    schedule.forEach((entry, i) => {
        const start = dateOf(entry.getStartDate());
        const startField = callScheduleField(i, 'start_date');
        // R2: entries sorted, strictly ascending start_date.
        if (start !== undefined && previous !== undefined && start <= previous) {
            out.push(violation(startField, id,
                `start_date must be after the previous entry's: start_date=${start}, previous=${previous}`));
        }
        // R3: every entry falls before maturity_date.
        if (start !== undefined && maturity !== undefined && start >= maturity) {
            out.push(violation(startField, id,
                `start_date must be before maturity_date: start_date=${start}, maturity=${maturity}`));
        }
        // R4: a MAKE_WHOLE entry has a spread (zero counts as set).
        const spread = entry.getMakeWholeSpreadBps();
        if (entry.getType() === CallTypeProto.MAKE_WHOLE && (!spread || isUnsetDecimal(spread))) {
            out.push(violation(callScheduleField(i, 'make_whole_spread_bps'), id,
                'make_whole_spread_bps is required for a MAKE_WHOLE entry'));
        }
        if (entry.getType() === CallTypeProto.PAR_CALL && start !== undefined
            && (firstParCall === undefined || start < firstParCall)) {
            firstParCall = start;
        }
        previous = start;
    });

    // R5: call_date equals the earliest PAR_CALL start_date, when both are set.
    const callDate = dateOf(bond.getCallDate());
    if (callDate !== undefined && firstParCall !== undefined && callDate !== firstParCall) {
        out.push(violation(CALL_DATE, id,
            `call_date must equal the first PAR_CALL start_date: call_date=${callDate}, first PAR_CALL=${firstParCall}`));
    }
    return out;
}

/**
 * The date as `YYYY-MM-DD` (so string order is date order), or undefined
 * when it is unset or invalid: month 13, or a year outside 1-9999 (Python's
 * date range, so all four languages agree).
 */
function dateOf(p: LocalDateProto | undefined): string | undefined {
    if (!p) return undefined;
    const year = p.getYear();
    const month = p.getMonth();
    const day = p.getDay();
    if (year < 1 || year > 9999) return undefined;
    // setUTCFullYear rolls an invalid month or day over; a roll means invalid.
    const d = new Date(0);
    d.setUTCFullYear(year, month - 1, day);
    if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return undefined;
    const pad = (n: number, width: number) => String(n).padStart(width, '0');
    return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** The security's UUID, or undefined when it has none or it is not 16 bytes. */
function objectIdOf(proto: SecurityProto): UUID | undefined {
    const raw = proto.getUuid()?.getRawUuid_asU8();
    return raw && raw.length === 16 ? UUID.fromU8Array(raw) : undefined;
}
