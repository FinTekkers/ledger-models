"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const strategy_pb_1 = require("../../../fintekkers/models/strategy/strategy_pb");
const object_type_pb_1 = require("../../../fintekkers/models/util/object_type_pb");
const object_types_1 = require("../../util/object-types");
const uuid_1 = require("../utils/uuid");
/**
 * Strategy wrapper (LM-652): JS counterpart of Java's
 * common.models.strategy.Strategy. Holds the proto and reads every field
 * from it. No is_link support: Strategy has no service to resolve from.
 *
 * `role` is optional and never defaulted: unset reads as
 * UNKNOWN_STRATEGY_ROLE. The StrategyRoleProto comment defines each role;
 * see docs/adr/strategy_role.md.
 */
class Strategy {
    constructor(proto) {
        this.proto = proto;
    }
    /**
     * A new stamped strategy. An omitted role leaves `role` unset, so it
     * reads as UNKNOWN_STRATEGY_ROLE.
     */
    static create(args) {
        const proto = (0, object_types_1.stamp)(new strategy_pb_1.StrategyProto(), object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_STRATEGY)
            .setUuid(args.id.toUUIDProto())
            .setAsOf(args.asOf.toProto())
            .setStrategyName(args.strategyName);
        if (args.parent)
            proto.setParent(args.parent.proto);
        if (args.role !== undefined)
            proto.setRole(args.role);
        return new Strategy(proto);
    }
    toString() {
        return `ID[${this.getID().toString()}], Strategy[${this.getStrategyName()}]`;
    }
    getID() {
        const uuid = this.proto.getUuid();
        if (!uuid)
            throw new Error('Strategy UUID is undefined');
        return uuid_1.UUID.fromU8Array(uuid.getRawUuid_asU8());
    }
    getStrategyName() {
        return this.proto.getStrategyName();
    }
    getParent() {
        const parent = this.proto.getParent();
        return parent ? new Strategy(parent) : undefined;
    }
    /**
     * The declared role, or UNKNOWN_STRATEGY_ROLE when none was set. A number
     * this version does not know is returned as that number. Not inherited
     * from the parent.
     */
    getRole() {
        return this.proto.getRole();
    }
}
exports.default = Strategy;
//# sourceMappingURL=strategy.js.map