import BondSecurity, { type BondPricerInputs } from './BondSecurity';
import { SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { AgencyProto } from '../../../fintekkers/models/security/bond/agency_pb';
import { MbsProgramProto } from '../../../fintekkers/models/security/mbs_program_pb';
import type { Decimal } from 'decimal.js';
import { type MbsProgramConvention } from './mbs_program';
/**
 * MBS-specific accessors layered on top of BondSecurity. Pool-level fields
 * (agency, WAC, WAM, pass-through rate, factors, balances, PSA) live in
 * the parallel mbs_extension sub-message; bond_details still carries the
 * canonical coupon/dates/face value.
 */
declare class MortgageBackedSecurity extends BondSecurity {
    constructor(proto: SecurityProto);
    private getMbsExtension;
    /** Pool identifier (e.g. "FN AS1234"). */
    getPoolNumber(): string;
    /** Issuing agency (FNMA / FHLMC / GNMA). */
    getAgency(): AgencyProto;
    /**
     * Agency MBS program (UMBS / FNMA / FHLMC_GOLD / GNMA_I / GNMA_II, LM-588);
     * UNKNOWN_MBS_PROGRAM when unset. Never derived from the agency.
     */
    getProgram(): MbsProgramProto;
    /**
     * The program's payment delay, record-date rule and day count from
     * hierarchy.json. Throws ModelValidationError when the program is unset,
     * unknown or has no row; there is no agency fallback.
     */
    getProgramConvention(): MbsProgramConvention;
    /** Weighted Average Coupon across underlying loans. */
    getWac(): Decimal | null;
    /** Weighted Average Maturity, in months. */
    getWam(): number;
    /** Pass-through rate paid to investors (net of servicing/guarantee fees). */
    getPassThroughRate(): Decimal | null;
    /** Current pool factor (remaining UPB / original face). */
    getCurrentFactor(): Decimal | null;
    /** Original face value at issuance. */
    getOriginalFaceValue(): Decimal | null;
    /** Current Unpaid Principal Balance. */
    getCurrentUpb(): Decimal | null;
    /** PSA prepayment speed assumption. */
    getPsaSpeed(): Decimal | null;
    /**
     * Build a fresh SecurityProto for an agency MBS pass-through. product_type
     * is set to MORTGAGE_BACKED so Security.create routes back to this wrapper.
     */
    static fromPricerInputs(args: BondPricerInputs & {
        poolNumber: string;
        agency: AgencyProto;
        wac: Decimal;
        wam: number;
        passThroughRate: Decimal;
        currentFactor: Decimal;
        originalFaceValue: Decimal;
        currentUpb: Decimal;
        psaSpeed: Decimal;
    }): SecurityProto;
}
export default MortgageBackedSecurity;
