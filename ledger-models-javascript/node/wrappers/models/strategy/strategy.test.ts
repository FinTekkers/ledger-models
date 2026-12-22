// LM-652: the Strategy wrapper reads and writes role. Each role survives
// serialize then parse; a strategy saved before field 12 existed
// (test-fixtures/strategy/no-role.json, shared with Java, Python and Rust)
// loads with role unset and serializes back byte for byte. create never
// defaults a role.

import * as fs from 'fs';
import * as path from 'path';
import { StrategyProto, StrategyRoleProto } from '../../../fintekkers/models/strategy/strategy_pb';
import { ZonedDateTime } from '../utils/datetime';
import { UUID } from '../utils/uuid';
import Strategy from './strategy';

const ROOT = path.resolve(__dirname, '../../../../..');
const NO_ROLE = JSON.parse(fs.readFileSync(path.join(ROOT, 'test-fixtures/strategy/no-role.json'), 'utf-8'));
const ROLES = [StrategyRoleProto.CUSTOMER_PRINCIPAL, StrategyRoleProto.BUSINESS_INCOME];

function fixtureBytes(): Uint8Array {
    return new Uint8Array(Buffer.from(NO_ROLE.strategy_proto_hex, 'hex'));
}

function create(role?: StrategyRoleProto, parent?: Strategy): Strategy {
    return Strategy.create({ id: UUID.random(), strategyName: 'Gift Grove', asOf: ZonedDateTime.now(), parent, role });
}

describe('Strategy role', () => {
    test.each(ROLES)('role %s survives a round trip', role => {
        const strategy = create(role);
        expect(strategy.getRole()).toBe(role);

        const back = new Strategy(StrategyProto.deserializeBinary(strategy.proto.serializeBinary()));
        expect(back.getRole()).toBe(role);
    });

    test('create without a role leaves it unset', () => {
        const strategy = create();
        expect(strategy.getRole()).toBe(StrategyRoleProto.UNKNOWN_STRATEGY_ROLE);
        const back = new Strategy(StrategyProto.deserializeBinary(strategy.proto.serializeBinary()));
        expect(back.getRole()).toBe(StrategyRoleProto.UNKNOWN_STRATEGY_ROLE);
    });

    test('role is not inherited from the parent', () => {
        const child = create(undefined, create(StrategyRoleProto.BUSINESS_INCOME));
        expect(child.getRole()).toBe(StrategyRoleProto.UNKNOWN_STRATEGY_ROLE);
        expect(child.getParent()?.getRole()).toBe(StrategyRoleProto.BUSINESS_INCOME);
    });

    test('a strategy saved without a role loads as unset', () => {
        const strategy = new Strategy(StrategyProto.deserializeBinary(fixtureBytes()));

        expect(strategy.getRole()).toBe(StrategyRoleProto.UNKNOWN_STRATEGY_ROLE);
        expect(ROLES).not.toContain(strategy.getRole());
        // A real load, not empty bytes: the other fields decode.
        expect(strategy.getStrategyName()).toBe(NO_ROLE.strategy_name);
        expect(strategy.getID().toString()).toBe(NO_ROLE.uuid);
        const parent = strategy.getParent();
        expect(parent).toBeDefined();
        expect(parent!.getStrategyName()).toBe(NO_ROLE.parent_strategy_name);
        expect(parent!.getID().toString()).toBe(NO_ROLE.parent_uuid);
        expect(parent!.getRole()).toBe(StrategyRoleProto.UNKNOWN_STRATEGY_ROLE);
    });

    test('a strategy saved without a role saves back unchanged', () => {
        const bytes = fixtureBytes();
        const strategy = new Strategy(StrategyProto.deserializeBinary(bytes));
        expect(Buffer.from(strategy.proto.serializeBinary()).toString('hex')).toBe(NO_ROLE.strategy_proto_hex);
    });
});
