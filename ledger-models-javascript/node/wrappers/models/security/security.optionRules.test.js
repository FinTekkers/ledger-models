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
/**
 * LM-685: option contract rules and the OSI builder, driven by the shared
 * golden cases in test-fixtures/golden/lm-685.json (also read by Java
 * OptionRulesFixtureTest, Python test_option_rules.py and Rust
 * tests/option_rules.rs, so codes and fields agree in all four languages).
 * Every case goes through bytes and the public security_rules `validate`.
 * A missing fixture fails at load; it is never skipped.
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const identifier_pb_1 = require("../../../fintekkers/models/security/identifier/identifier_pb");
const identifier_type_pb_1 = require("../../../fintekkers/models/security/identifier/identifier_type_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const decimal_1 = require("../utils/decimal");
const uuid_1 = require("../utils/uuid");
const optionRules = __importStar(require("./option_rules"));
const product_hierarchy_1 = require("./product_hierarchy");
const security_rules_1 = require("./security_rules");
const FIXTURE_PATH = path.resolve(__dirname, '../../../../../test-fixtures/golden/lm-685.json');
const FIXTURE = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf-8'));
function enumValue(e, name) {
    if (!Object.prototype.hasOwnProperty.call(e, name))
        throw new Error(`no enum value ${name}`);
    return e[name];
}
function date(text) {
    const [year, month, day] = text.split('-').map(Number);
    return new local_date_pb_1.LocalDateProto().setYear(year).setMonth(month).setDay(day);
}
function uuidProto(text) {
    return new uuid_1.UUID(uuid_1.UUID.fromString(text)).toUUIDProto();
}
function option(spec) {
    const o = new security_pb_1.OptionDetailsProto()
        .setOptionType(enumValue(security_pb_1.OptionDetailsProto.OptionType, spec.option_type))
        .setExerciseStyle(enumValue(security_pb_1.OptionDetailsProto.ExerciseStyle, spec.exercise_style))
        .setSettlementType(enumValue(security_pb_1.OptionDetailsProto.SettlementType, spec.settlement_type))
        .setUnderlierProductType(enumValue(product_type_pb_1.ProductTypeProto, spec.underlier_product_type))
        .setRootSymbol(spec.root_symbol);
    if (spec.strike !== null)
        o.setStrike((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(spec.strike)));
    if (spec.multiplier !== null)
        o.setMultiplier((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(spec.multiplier)));
    if (spec.expiry_date !== null)
        o.setExpiryDate(date(spec.expiry_date));
    if (spec.underlier !== null) {
        const link = new security_pb_1.SecurityProto().setIsLink(true);
        if (spec.underlier !== '')
            link.setUuid(uuidProto(spec.underlier));
        o.setUnderlier(link);
    }
    return o;
}
function optionSecurity(c) {
    var _a, _b, _c;
    const base = FIXTURE.base;
    const proto = new security_pb_1.SecurityProto()
        .setUuid(uuidProto(FIXTURE.security_uuid))
        .setProductType(enumValue(product_type_pb_1.ProductTypeProto, (_a = c.product_type) !== null && _a !== void 0 ? _a : base.product_type));
    proto.setIdentifiersList(((_b = c.identifiers) !== null && _b !== void 0 ? _b : base.identifiers).map((i) => new identifier_pb_1.IdentifierProto()
        .setIdentifierType(enumValue(identifier_type_pb_1.IdentifierTypeProto, i.type))
        .setIdentifierValue(i.value)));
    if (c.option === null)
        return proto;
    return proto.setOptionDetails(option(Object.assign(Object.assign({}, base.option), ((_c = c.option) !== null && _c !== void 0 ? _c : {}))));
}
function nonOptionSecurity(c) {
    const proto = new security_pb_1.SecurityProto()
        .setUuid(uuidProto(FIXTURE.security_uuid))
        .setProductType(enumValue(product_type_pb_1.ProductTypeProto, c.product_type));
    if (c.equity)
        proto.setEquityDetails(new security_pb_1.EquityDetailsProto());
    if (c.bond) {
        proto.setBondDetails(new security_pb_1.BondDetailsProto()
            .setFaceValue((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(c.bond.face_value)))
            .setCouponRate((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(c.bond.coupon_rate)))
            .setIssueDate(date(c.bond.issue_date))
            .setMaturityDate(date(c.bond.maturity_date)));
    }
    return proto;
}
const roundTrip = (proto) => security_pb_1.SecurityProto.deserializeBinary(proto.serializeBinary());
function expectExactly(violations, expected) {
    expect(violations.map((v) => ({ code: v.getCode(), field: v.getField() }))).toEqual(expected);
    for (const v of violations) {
        expect(v.getMessage()).not.toBe('');
        expect(uuid_1.UUID.fromU8Array(v.getObjectId().getRawUuid_asU8()).toString()).toBe(FIXTURE.security_uuid);
    }
}
// ---------- guardrail 2: the fixture runs whole, never skipped ----------
test('the fixture counts match the cases run, and every code has a case', () => {
    expect(fs.existsSync(FIXTURE_PATH)).toBe(true);
    expect(FIXTURE.cases).toHaveLength(FIXTURE.case_count);
    expect(FIXTURE.non_option_cases).toHaveLength(FIXTURE.non_option_case_count);
    expect(new Set(FIXTURE.cases.map((c) => c.id)).size).toBe(FIXTURE.cases.length);
    const covered = new Set(FIXTURE.cases.flatMap((c) => c.expected.map((v) => v.code)));
    const codes = Object.values(optionRules)
        .filter((v) => typeof v === 'string' && v.startsWith('OPTION_'));
    expect([...covered].sort()).toEqual([...codes].sort());
});
// ---------- metric 1: the AMZN 265 call ----------
test('the AMZN 265 call round-trips, validates and builds its OSI', () => {
    const amzn = FIXTURE.cases.find((c) => c.id === 'amzn_265c');
    const parsed = roundTrip(optionSecurity(amzn));
    expect(parsed.getNonBondDetailsCase()).toBe(security_pb_1.SecurityProto.NonBondDetailsCase.OPTION_DETAILS);
    expect(parsed.getProductType()).toBe(product_type_pb_1.ProductTypeProto.EQUITY_VANILLA);
    expect((0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(parsed.getOptionDetails().getStrike()))).toBe('265');
    expect((0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(parsed.getOptionDetails().getMultiplier()))).toBe('100');
    expect((0, security_rules_1.validate)(parsed)).toEqual([]);
    expect(optionRules.buildOsiSymbol(parsed.getOptionDetails())).toBe('AMZN  261016C00265000');
});
test('EQUITY_VANILLA is active under OPTION in the loaded hierarchy', () => {
    expect((0, product_hierarchy_1.activeProductTypes)()).toContain('EQUITY_VANILLA');
    expect((0, product_hierarchy_1.isDescendantOf)('EQUITY_VANILLA', 'OPTION')).toBe(true);
});
// ---------- metrics 2 and 3, guardrails 2-4: every golden case ----------
test.each(FIXTURE.cases.map((c) => [c.id, c]))('golden case %s', (_id, c) => {
    var _a;
    const parsed = roundTrip(optionSecurity(c));
    expectExactly((0, security_rules_1.validate)(parsed), c.expected);
    const details = parsed.getOptionDetails();
    if (details)
        expect((_a = optionRules.buildOsiSymbol(details)) !== null && _a !== void 0 ? _a : null).toBe(c.expected_osi);
});
// ---------- guardrail 1: no new rule fires on a non-option ----------
test.each(FIXTURE.non_option_cases.map((c) => [c.id, c]))('non-option case %s is unchanged', (_id, c) => {
    const parsed = roundTrip(nonOptionSecurity(c));
    expect(optionRules.optionViolations(parsed, undefined)).toEqual([]);
    expectExactly((0, security_rules_1.validate)(parsed), c.expected);
});
test('the builder returns undefined for an empty option', () => {
    expect(optionRules.buildOsiSymbol(new security_pb_1.OptionDetailsProto())).toBeUndefined();
});
//# sourceMappingURL=security.optionRules.test.js.map