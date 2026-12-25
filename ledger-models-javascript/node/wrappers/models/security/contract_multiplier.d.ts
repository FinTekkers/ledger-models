import type { SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { Decimal } from 'decimal.js';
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
export declare const OPTION_MULTIPLIER_INVALID = "OPTION_MULTIPLIER_INVALID";
/** The multiplier for `security`: 1 for a non-option, the option's multiplier for an option. */
export declare function contractMultiplier(security: SecurityProto): Decimal;
