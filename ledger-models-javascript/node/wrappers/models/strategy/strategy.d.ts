import { StrategyProto, type StrategyRoleProto } from "../../../fintekkers/models/strategy/strategy_pb";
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
declare class Strategy {
    proto: StrategyProto;
    constructor(proto: StrategyProto);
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
    }): Strategy;
    toString(): string;
    getID(): UUID;
    getStrategyName(): string;
    getParent(): Strategy | undefined;
    /**
     * The declared role, or UNKNOWN_STRATEGY_ROLE when none was set. A number
     * this version does not know is returned as that number. Not inherited
     * from the parent.
     */
    getRole(): StrategyRoleProto;
}
export default Strategy;
