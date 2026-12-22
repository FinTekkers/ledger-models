"use strict";
// LM-652: the Strategy wrapper reads and writes role. Each role survives
// serialize then parse; a strategy saved before field 12 existed
// (test-fixtures/strategy/no-role.json, shared with Java, Python and Rust)
// loads with role unset and serializes back byte for byte. create never
// defaults a role.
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const strategy_pb_1 = require("../../../fintekkers/models/strategy/strategy_pb");
const datetime_1 = require("../utils/datetime");
const uuid_1 = require("../utils/uuid");
const strategy_1 = __importDefault(require("./strategy"));
const ROOT = path.resolve(__dirname, '../../../../..');
const NO_ROLE = JSON.parse(fs.readFileSync(path.join(ROOT, 'test-fixtures/strategy/no-role.json'), 'utf-8'));
const ROLES = [strategy_pb_1.StrategyRoleProto.CUSTOMER_PRINCIPAL, strategy_pb_1.StrategyRoleProto.BUSINESS_INCOME];
function fixtureBytes() {
    return new Uint8Array(Buffer.from(NO_ROLE.strategy_proto_hex, 'hex'));
}
function create(role, parent) {
    return strategy_1.default.create({ id: uuid_1.UUID.random(), strategyName: 'Gift Grove', asOf: datetime_1.ZonedDateTime.now(), parent, role });
}
describe('Strategy role', () => {
    test.each(ROLES)('role %s survives a round trip', role => {
        const strategy = create(role);
        expect(strategy.getRole()).toBe(role);
        const back = new strategy_1.default(strategy_pb_1.StrategyProto.deserializeBinary(strategy.proto.serializeBinary()));
        expect(back.getRole()).toBe(role);
    });
    test('create without a role leaves it unset', () => {
        const strategy = create();
        expect(strategy.getRole()).toBe(strategy_pb_1.StrategyRoleProto.UNKNOWN_STRATEGY_ROLE);
        const back = new strategy_1.default(strategy_pb_1.StrategyProto.deserializeBinary(strategy.proto.serializeBinary()));
        expect(back.getRole()).toBe(strategy_pb_1.StrategyRoleProto.UNKNOWN_STRATEGY_ROLE);
    });
    test('role is not inherited from the parent', () => {
        var _a;
        const child = create(undefined, create(strategy_pb_1.StrategyRoleProto.BUSINESS_INCOME));
        expect(child.getRole()).toBe(strategy_pb_1.StrategyRoleProto.UNKNOWN_STRATEGY_ROLE);
        expect((_a = child.getParent()) === null || _a === void 0 ? void 0 : _a.getRole()).toBe(strategy_pb_1.StrategyRoleProto.BUSINESS_INCOME);
    });
    test('a strategy saved without a role loads as unset', () => {
        const strategy = new strategy_1.default(strategy_pb_1.StrategyProto.deserializeBinary(fixtureBytes()));
        expect(strategy.getRole()).toBe(strategy_pb_1.StrategyRoleProto.UNKNOWN_STRATEGY_ROLE);
        expect(ROLES).not.toContain(strategy.getRole());
        // A real load, not empty bytes: the other fields decode.
        expect(strategy.getStrategyName()).toBe(NO_ROLE.strategy_name);
        expect(strategy.getID().toString()).toBe(NO_ROLE.uuid);
        const parent = strategy.getParent();
        expect(parent).toBeDefined();
        expect(parent.getStrategyName()).toBe(NO_ROLE.parent_strategy_name);
        expect(parent.getID().toString()).toBe(NO_ROLE.parent_uuid);
        expect(parent.getRole()).toBe(strategy_pb_1.StrategyRoleProto.UNKNOWN_STRATEGY_ROLE);
    });
    test('a strategy saved without a role saves back unchanged', () => {
        const bytes = fixtureBytes();
        const strategy = new strategy_1.default(strategy_pb_1.StrategyProto.deserializeBinary(bytes));
        expect(Buffer.from(strategy.proto.serializeBinary()).toString('hex')).toBe(NO_ROLE.strategy_proto_hex);
    });
});
//# sourceMappingURL=strategy.test.js.map