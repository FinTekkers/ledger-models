import type { SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { Decimal } from 'decimal.js';
import { ModelValidationError, violation } from '../errors';
import { UUID } from '../utils/uuid';
import { decodeDecimal, isUnsetDecimal, toDecimalJs, type CompactDecimal } from '../utils/decimal';
import { isOption, MULTIPLIER, OPTION_MULTIPLIER_MISSING } from './option_rules';

/**
 * The contract multiplier (LM-686, docs/adr/option_contract.md): JS
 * counterpart of Java's ContractMultiplier, the same in all four languages.
 *
 * `contractMultiplier` is the only code that reads
 * OptionDetailsProto.multiplier for maths; callers (the cash leg, realised P&L
 * and valuation) multiply by what it returns, and no other code multiplies by
 * the multiplier.
 *
 * - Not an option (`isOption` false): exactly `new Decimal(1)`.
 * - An option: option_details.multiplier, shares per contract, e.g. 100.
 * - An option whose multiplier is unset: ModelValidationError with one
 *   violation on option_details.multiplier, code OPTION_MULTIPLIER_MISSING.
 *   Zero, negative or undecodable: the same, with code
 *   OPTION_MULTIPLIER_INVALID. Never a guessed 100.
 */

export const OPTION_MULTIPLIER_INVALID = 'OPTION_MULTIPLIER_INVALID';

/** The multiplier for `security`: 1 for a non-option, the option's multiplier for an option. */
export function contractMultiplier(security: SecurityProto): Decimal {
    if (!isOption(security)) return new Decimal(1);
    const id = objectIdOf(security);
    const raw = security.getOptionDetails()?.getMultiplier();
    if (!raw || isUnsetDecimal(raw)) {
        throw invalid(id, 'multiplier is required for an option: shares per contract, e.g. 100', OPTION_MULTIPLIER_MISSING);
    }
    let compact: CompactDecimal;
    try {
        compact = decodeDecimal(raw);
    } catch (e) {
        if (e instanceof ModelValidationError) {
            throw invalid(id, `multiplier is not a valid decimal: ${e.message}`, OPTION_MULTIPLIER_INVALID);
        }
        throw e;
    }
    const multiplier = toDecimalJs(compact);
    if (multiplier.lte(0)) {
        throw invalid(id, `multiplier must be positive: multiplier=${multiplier.toFixed()}`, OPTION_MULTIPLIER_INVALID);
    }
    return multiplier;
}

function invalid(id: UUID | undefined, message: string, code: string): ModelValidationError {
    return new ModelValidationError([violation(MULTIPLIER, id, message, code)]);
}

/** The security's UUID, or undefined when it has none or it is not 16 bytes. */
function objectIdOf(security: SecurityProto): UUID | undefined {
    const raw = security.getUuid()?.getRawUuid_asU8();
    return raw && raw.length === 16 ? UUID.fromU8Array(raw) : undefined;
}
