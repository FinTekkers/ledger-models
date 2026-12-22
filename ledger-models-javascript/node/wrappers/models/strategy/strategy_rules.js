"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireValid = exports.validate = exports.STRATEGY_NAME = exports.AS_OF = exports.UUID_FIELD = void 0;
const strategy_pb_1 = require("../../../fintekkers/models/strategy/strategy_pb");
const errors_1 = require("../errors");
const uuid_1 = require("../utils/uuid");
/**
 * Strategy input rules (LM-652): JS counterpart of Java's StrategyRules
 * (docs/adr/strategy_role.md). Pure: proto in, violations out.
 *
 * Rules, checked in this order: `uuid` is set, `as_of` is set and
 * `strategy_name` is non-empty: the fields Java's Strategy constructor
 * requires. `role` is optional: no rule reads it, so an unset role
 * (UNKNOWN_STRATEGY_ROLE) and every role value pass. The StrategyRoleProto
 * comment defines the roles. Never throws on bad or unset input; null or
 * undefined is checked as an empty StrategyProto. The Strategy wrapper does
 * not call these rules.
 */
exports.UUID_FIELD = 'uuid';
exports.AS_OF = 'as_of';
exports.STRATEGY_NAME = 'strategy_name';
/** Returns every field-level violation on this strategy, or an empty array when it is valid. */
function validate(proto) {
    const p = proto !== null && proto !== void 0 ? proto : new strategy_pb_1.StrategyProto();
    const id = objectIdOf(p);
    const out = [];
    if (!p.hasUuid()) {
        out.push((0, errors_1.violation)(exports.UUID_FIELD, id, 'uuid is required'));
    }
    if (!p.hasAsOf()) {
        out.push((0, errors_1.violation)(exports.AS_OF, id, 'as_of is required'));
    }
    if (!p.getStrategyName()) {
        out.push((0, errors_1.violation)(exports.STRATEGY_NAME, id, 'strategy_name is required'));
    }
    return out;
}
exports.validate = validate;
/** Throws ModelValidationError carrying every violation if `validate` finds any. */
function requireValid(proto) {
    const violations = validate(proto);
    if (violations.length > 0)
        throw new errors_1.ModelValidationError(violations);
}
exports.requireValid = requireValid;
/** The strategy's UUID, or undefined when it has none or it is not 16 bytes. */
function objectIdOf(proto) {
    var _a;
    const raw = (_a = proto.getUuid()) === null || _a === void 0 ? void 0 : _a.getRawUuid_asU8();
    return raw && raw.length === 16 ? uuid_1.UUID.fromU8Array(raw) : undefined;
}
//# sourceMappingURL=strategy_rules.js.map