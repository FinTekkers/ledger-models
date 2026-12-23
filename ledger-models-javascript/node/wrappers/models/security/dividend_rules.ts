import { DividendProto } from '../../../fintekkers/models/security/corporate_action/dividend_pb';
import type { DecimalValueProto } from '../../../fintekkers/models/util/decimal_value_pb';
import type { FieldViolationProto } from '../../../fintekkers/requests/util/errors/field_violation_pb';
import { ModelValidationError, violation } from '../errors';
import { UUID } from '../utils/uuid';
import { compareDecimals, decodeDecimal, isUnsetDecimal, sumDecimals } from '../utils/decimal';
import type { CompactDecimal } from '../utils/decimal';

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

export const AMOUNT = 'amount';
export const TAX_SPLITS = 'tax_splits';

/** The field path of split `index`'s amount_per_share, e.g. `tax_splits[1].amount_per_share`. */
export function amountPerShare(index: number): string {
    return `${TAX_SPLITS}[${index}].amount_per_share`;
}

/** Returns every field-level violation on this dividend, or an empty array when it is valid. */
export function validate(proto: DividendProto | null | undefined): FieldViolationProto[] {
    const p = proto ?? new DividendProto();
    const out: FieldViolationProto[] = [];
    const splits = p.getTaxSplitsList();
    if (splits.length === 0) return out;
    const id = objectIdOf(p);
    const amount = read(p.getAmount());
    if (!amount) {
        out.push(violation(AMOUNT, id, 'amount is required when tax_splits is set'));
    }
    const parts: CompactDecimal[] = [];
    splits.forEach((split, i) => {
        const part = read(split.getAmountPerShare());
        if (part) parts.push(part);
        else out.push(violation(amountPerShare(i), id, 'amount_per_share is required on every tax split'));
    });
    if (amount && parts.length === splits.length && compareDecimals(sumDecimals(parts), amount) !== 0) {
        out.push(violation(TAX_SPLITS, id, 'tax_splits must sum exactly to amount'));
    }
    return out;
}

/** Throws ModelValidationError carrying every violation if `validate` finds any. */
export function requireValid(proto: DividendProto | null | undefined): void {
    const violations = validate(proto);
    if (violations.length > 0) throw new ModelValidationError(violations);
}

/** The exact value, or undefined when the decimal is unset or unreadable, so validate never throws. */
function read(p: DecimalValueProto | undefined): CompactDecimal | undefined {
    if (!p || isUnsetDecimal(p)) return undefined;
    try {
        return decodeDecimal(p);
    } catch (e) {
        if (e instanceof ModelValidationError) return undefined;
        throw e;
    }
}

/** The dividend's UUID, or undefined when it has none or it is not 16 bytes. */
function objectIdOf(proto: DividendProto): UUID | undefined {
    const raw = proto.getUuid()?.getRawUuid_asU8();
    return raw && raw.length === 16 ? UUID.fromU8Array(raw) : undefined;
}
