// LM-652: strategy_rules checks uuid, as_of and strategy_name; role is optional.

import { StrategyProto, StrategyRoleProto } from '../../../fintekkers/models/strategy/strategy_pb';
import { ModelValidationError } from '../errors';
import { ZonedDateTime } from '../utils/datetime';
import { UUID } from '../utils/uuid';
import Strategy from './strategy';
import { AS_OF, STRATEGY_NAME, UUID_FIELD, requireValid, validate } from './strategy_rules';

const STRATEGY_ID = '8e3f1a7b-6c2d-4e9f-a0b1-c2d3e4f5a6b7';

/** A strategy that passes every rule, with no role. */
function valid(): StrategyProto {
    return Strategy.create({
        id: new UUID(UUID.fromString(STRATEGY_ID)),
        strategyName: 'Gift Grove',
        asOf: ZonedDateTime.now(),
    }).proto;
}

function fields(proto: StrategyProto | null | undefined): string[] {
    return validate(proto).map(v => v.getField());
}

describe('strategy_rules.validate', () => {
    test('a strategy with no role has no violations', () => {
        const proto = valid();
        expect(proto.getRole()).toBe(StrategyRoleProto.UNKNOWN_STRATEGY_ROLE);
        expect(validate(proto)).toEqual([]);
        expect(() => requireValid(proto)).not.toThrow();
    });

    test.each([
        StrategyRoleProto.UNKNOWN_STRATEGY_ROLE,
        StrategyRoleProto.CUSTOMER_PRINCIPAL,
        StrategyRoleProto.BUSINESS_INCOME,
    ])('role %s is accepted', role => {
        const violations = validate(valid().setRole(role));
        expect(violations).toEqual([]);
        expect(violations.some(v => v.getField().includes('role'))).toBe(false);
    });

    test('an empty name gives one violation on strategy_name', () => {
        const proto = valid().setStrategyName('');
        const violations = validate(proto);
        expect(violations.map(v => v.getField())).toEqual([STRATEGY_NAME]);
        expect(UUID.fromU8Array(violations[0].getObjectId()!.getRawUuid_asU8()).toString()).toBe(STRATEGY_ID);
        expect(() => requireValid(proto)).toThrow(ModelValidationError);
    });

    test('missing uuid and as_of give one violation each', () => {
        const noUuid = valid();
        noUuid.clearUuid();
        expect(fields(noUuid)).toEqual([UUID_FIELD]);
        const noAsOf = valid();
        noAsOf.clearAsOf();
        expect(fields(noAsOf)).toEqual([AS_OF]);
    });

    test('null is checked as an empty strategy', () => {
        expect(fields(null)).toEqual([UUID_FIELD, AS_OF, STRATEGY_NAME]);
    });
});
