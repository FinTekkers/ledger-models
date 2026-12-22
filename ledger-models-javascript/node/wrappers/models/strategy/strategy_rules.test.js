"use strict";
// LM-652: strategy_rules checks uuid, as_of and strategy_name; role is optional.
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strategy_pb_1 = require("../../../fintekkers/models/strategy/strategy_pb");
const errors_1 = require("../errors");
const datetime_1 = require("../utils/datetime");
const uuid_1 = require("../utils/uuid");
const strategy_1 = __importDefault(require("./strategy"));
const strategy_rules_1 = require("./strategy_rules");
const STRATEGY_ID = '8e3f1a7b-6c2d-4e9f-a0b1-c2d3e4f5a6b7';
/** A strategy that passes every rule, with no role. */
function valid() {
    return strategy_1.default.create({
        id: new uuid_1.UUID(uuid_1.UUID.fromString(STRATEGY_ID)),
        strategyName: 'Gift Grove',
        asOf: datetime_1.ZonedDateTime.now(),
    }).proto;
}
function fields(proto) {
    return (0, strategy_rules_1.validate)(proto).map(v => v.getField());
}
describe('strategy_rules.validate', () => {
    test('a strategy with no role has no violations', () => {
        const proto = valid();
        expect(proto.getRole()).toBe(strategy_pb_1.StrategyRoleProto.UNKNOWN_STRATEGY_ROLE);
        expect((0, strategy_rules_1.validate)(proto)).toEqual([]);
        expect(() => (0, strategy_rules_1.requireValid)(proto)).not.toThrow();
    });
    test.each([
        strategy_pb_1.StrategyRoleProto.UNKNOWN_STRATEGY_ROLE,
        strategy_pb_1.StrategyRoleProto.CUSTOMER_PRINCIPAL,
        strategy_pb_1.StrategyRoleProto.BUSINESS_INCOME,
    ])('role %s is accepted', role => {
        const violations = (0, strategy_rules_1.validate)(valid().setRole(role));
        expect(violations).toEqual([]);
        expect(violations.some(v => v.getField().includes('role'))).toBe(false);
    });
    test('an empty name gives one violation on strategy_name', () => {
        const proto = valid().setStrategyName('');
        const violations = (0, strategy_rules_1.validate)(proto);
        expect(violations.map(v => v.getField())).toEqual([strategy_rules_1.STRATEGY_NAME]);
        expect(uuid_1.UUID.fromU8Array(violations[0].getObjectId().getRawUuid_asU8()).toString()).toBe(STRATEGY_ID);
        expect(() => (0, strategy_rules_1.requireValid)(proto)).toThrow(errors_1.ModelValidationError);
    });
    test('missing uuid and as_of give one violation each', () => {
        const noUuid = valid();
        noUuid.clearUuid();
        expect(fields(noUuid)).toEqual([strategy_rules_1.UUID_FIELD]);
        const noAsOf = valid();
        noAsOf.clearAsOf();
        expect(fields(noAsOf)).toEqual([strategy_rules_1.AS_OF]);
    });
    test('null is checked as an empty strategy', () => {
        expect(fields(null)).toEqual([strategy_rules_1.UUID_FIELD, strategy_rules_1.AS_OF, strategy_rules_1.STRATEGY_NAME]);
    });
});
//# sourceMappingURL=strategy_rules.test.js.map