"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
const BondSecurity_1 = __importStar(require("./BondSecurity"));
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const agency_pb_1 = require("../../../fintekkers/models/security/bond/agency_pb");
const mbs_program_pb_1 = require("../../../fintekkers/models/security/mbs_program_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const decimal_1 = require("../utils/decimal");
const object_types_1 = require("../../util/object-types");
const mbs_program_1 = require("./mbs_program");
/**
 * MBS-specific accessors layered on top of BondSecurity. Pool-level fields
 * (agency, WAC, WAM, pass-through rate, factors, balances, PSA) live in
 * the parallel mbs_extension sub-message; bond_details still carries the
 * canonical coupon/dates/face value.
 */
class MortgageBackedSecurity extends BondSecurity_1.default {
    constructor(proto) {
        super(proto);
    }
    getMbsExtension() {
        var _a;
        return (_a = this.proto.getMbsExtension()) !== null && _a !== void 0 ? _a : undefined;
    }
    /** Pool identifier (e.g. "FN AS1234"). */
    getPoolNumber() {
        const ext = this.getMbsExtension();
        return ext ? ext.getPoolNumber() : '';
    }
    /** Issuing agency (FNMA / FHLMC / GNMA). */
    getAgency() {
        const ext = this.getMbsExtension();
        return ext ? ext.getAgency() : agency_pb_1.AgencyProto.AGENCY_UNKNOWN;
    }
    /**
     * Agency MBS program (UMBS / FNMA / FHLMC_GOLD / GNMA_I / GNMA_II, LM-588);
     * UNKNOWN_MBS_PROGRAM when unset. Never derived from the agency.
     */
    getProgram() {
        const ext = this.getMbsExtension();
        return ext ? ext.getProgram() : mbs_program_pb_1.MbsProgramProto.UNKNOWN_MBS_PROGRAM;
    }
    /**
     * The program's payment delay, record-date rule and day count from
     * hierarchy.json. Throws ModelValidationError when the program is unset,
     * unknown or has no row; there is no agency fallback.
     */
    getProgramConvention() {
        return (0, mbs_program_1.conventionForSecurity)(this.proto);
    }
    /** Weighted Average Coupon across underlying loans. */
    getWac() {
        const ext = this.getMbsExtension();
        const v = ext ? ext.getWac() : undefined;
        if (!v)
            return null;
        return (0, decimal_1.toDecimalJs)((0, decimal_1.withField)('mbs_extension.wac', () => (0, decimal_1.decodeDecimal)(v)));
    }
    /** Weighted Average Maturity, in months. */
    getWam() {
        const ext = this.getMbsExtension();
        return ext ? ext.getWam() : 0;
    }
    /** Pass-through rate paid to investors (net of servicing/guarantee fees). */
    getPassThroughRate() {
        const ext = this.getMbsExtension();
        const v = ext ? ext.getPassThroughRate() : undefined;
        if (!v)
            return null;
        return (0, decimal_1.toDecimalJs)((0, decimal_1.withField)('mbs_extension.pass_through_rate', () => (0, decimal_1.decodeDecimal)(v)));
    }
    /** Current pool factor (remaining UPB / original face). */
    getCurrentFactor() {
        const ext = this.getMbsExtension();
        const v = ext ? ext.getCurrentFactor() : undefined;
        if (!v)
            return null;
        return (0, decimal_1.toDecimalJs)((0, decimal_1.withField)('mbs_extension.current_factor', () => (0, decimal_1.decodeDecimal)(v)));
    }
    /** Original face value at issuance. */
    getOriginalFaceValue() {
        const ext = this.getMbsExtension();
        const v = ext ? ext.getOriginalFaceValue() : undefined;
        if (!v)
            return null;
        return (0, decimal_1.toDecimalJs)((0, decimal_1.withField)('mbs_extension.original_face_value', () => (0, decimal_1.decodeDecimal)(v)));
    }
    /** Current Unpaid Principal Balance. */
    getCurrentUpb() {
        const ext = this.getMbsExtension();
        const v = ext ? ext.getCurrentUpb() : undefined;
        if (!v)
            return null;
        return (0, decimal_1.toDecimalJs)((0, decimal_1.withField)('mbs_extension.current_upb', () => (0, decimal_1.decodeDecimal)(v)));
    }
    /** PSA prepayment speed assumption. */
    getPsaSpeed() {
        const ext = this.getMbsExtension();
        const v = ext ? ext.getPsaSpeed() : undefined;
        if (!v)
            return null;
        return (0, decimal_1.toDecimalJs)((0, decimal_1.withField)('mbs_extension.psa_speed', () => (0, decimal_1.decodeDecimal)(v)));
    }
    /**
     * Build a fresh SecurityProto for an agency MBS pass-through. product_type
     * is set to MORTGAGE_BACKED so Security.create routes back to this wrapper.
     */
    static fromPricerInputs(args) {
        const bond = (0, BondSecurity_1.buildBondDetails)(args);
        const mbs = new security_pb_1.MbsExtensionProto()
            .setPoolNumber(args.poolNumber)
            .setAgency(args.agency)
            .setWac((0, BondSecurity_1.decimalToProto)(args.wac))
            .setWam(args.wam)
            .setPassThroughRate((0, BondSecurity_1.decimalToProto)(args.passThroughRate))
            .setCurrentFactor((0, BondSecurity_1.decimalToProto)(args.currentFactor))
            .setOriginalFaceValue((0, BondSecurity_1.decimalToProto)(args.originalFaceValue))
            .setCurrentUpb((0, BondSecurity_1.decimalToProto)(args.currentUpb))
            .setPsaSpeed((0, BondSecurity_1.decimalToProto)(args.psaSpeed));
        return (0, object_types_1.stampOwn)(new security_pb_1.SecurityProto()
            .setProductType(product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED)
            .setBondDetails(bond)
            .setMbsExtension(mbs));
    }
}
exports.default = MortgageBackedSecurity;
//# sourceMappingURL=MortgageBackedSecurity.js.map