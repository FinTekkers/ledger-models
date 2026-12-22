import { StrategyProto, type StrategyRoleProto } from "../../../fintekkers/models/strategy/strategy_pb";
import { ObjectTypeProto } from "../../../fintekkers/models/util/object_type_pb";
import { stamp } from "../../util/object-types";
import type { ZonedDateTime } from "../utils/datetime";
import { UUID } from "../utils/uuid";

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
    proto: StrategyProto;

    constructor(proto: StrategyProto) {
        this.proto = proto;
    }

    /**
     * A new stamped strategy. An omitted role leaves `role` unset, so it
     * reads as UNKNOWN_STRATEGY_ROLE.
     */
    static create(args: {
        id: UUID;
        strategyName: string;
        asOf: ZonedDateTime;
        parent?: Strategy;
        role?: StrategyRoleProto;
    }): Strategy {
        const proto = stamp(new StrategyProto(), ObjectTypeProto.OBJECT_TYPE_STRATEGY)
            .setUuid(args.id.toUUIDProto())
            .setAsOf(args.asOf.toProto())
            .setStrategyName(args.strategyName);
        if (args.parent) proto.setParent(args.parent.proto);
        if (args.role !== undefined) proto.setRole(args.role);
        return new Strategy(proto);
    }

    toString(): string {
        return `ID[${this.getID().toString()}], Strategy[${this.getStrategyName()}]`;
    }

    getID(): UUID {
        const uuid = this.proto.getUuid();
        if (!uuid) throw new Error('Strategy UUID is undefined');
        return UUID.fromU8Array(uuid.getRawUuid_asU8());
    }

    getStrategyName(): string {
        return this.proto.getStrategyName();
    }

    getParent(): Strategy | undefined {
        const parent = this.proto.getParent();
        return parent ? new Strategy(parent) : undefined;
    }

    /**
     * The declared role, or UNKNOWN_STRATEGY_ROLE when none was set. A number
     * this version does not know is returned as that number. Not inherited
     * from the parent.
     */
    getRole(): StrategyRoleProto {
        return this.proto.getRole();
    }
}

export default Strategy;
