package common.models.strategy;

import fintekkers.models.util.ObjectTypeProto;
import common.util.ObjectTypes;
import common.models.RawDataModelObject;
import fintekkers.models.strategy.StrategyProto;
import fintekkers.models.strategy.StrategyRoleProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.time.ZonedDateTime;
import java.util.UUID;

/**
 * Proto-backed wrapper around {@link StrategyProto}. Mirrors the pattern
 * established by Transaction (#340) and Security (#338): the wrapper holds
 * the proto and reads getters directly from it, so there's no second
 * source-of-truth for {@code asOf} or any other field.
 *
 * <p>Constructor validation rejects missing required fields explicitly —
 * no sentinel defaults — so a caller passing {@code null} surfaces as an
 * {@link IllegalArgumentException} at the call site rather than as an NPE
 * deep in serialize, where the data lineage is lost.
 *
 * <p>No {@code is_link} support: Strategy has no service to resolve from,
 * so link semantics are out of scope.
 *
 * <p>{@code role} (LM-652) is optional and never defaulted: unset reads as
 * {@code UNKNOWN_STRATEGY_ROLE}. The StrategyRoleProto comment defines each
 * role; see docs/adr/strategy_role.md.
 */
public class Strategy extends RawDataModelObject {

    private final StrategyProto proto;

    /**
     * Wrap an existing proto. Required fields ({@code uuid}, {@code as_of},
     * {@code strategy_name}) MUST be set or this throws.
     */
    public Strategy(StrategyProto proto) {
        super(extractId(proto), extractAsOf(proto));
        // Same required fields as StrategyRules.validate (keep the two in
        // step). These messages are callers' contract (StrategyTest), so the
        // constructor does not throw StrategyRules' ModelValidationException.
        if (!proto.hasUuid()) {
            throw new IllegalArgumentException("StrategyProto.uuid is required");
        }
        if (!proto.hasAsOf()) {
            throw new IllegalArgumentException("StrategyProto.as_of is required");
        }
        if (proto.getStrategyName() == null || proto.getStrategyName().isEmpty()) {
            throw new IllegalArgumentException("StrategyProto.strategy_name is required");
        }
        this.proto = proto;
    }

    /**
     * POJO-args constructor. Validates non-null inputs; {@code parent} is
     * optional. Builds the underlying proto and delegates to the proto
     * constructor for invariant enforcement. Sets no role: it reads as
     * {@code UNKNOWN_STRATEGY_ROLE}.
     */
    public Strategy(UUID id, String strategyName, Strategy parent, ZonedDateTime asOf) {
        this(id, strategyName, parent, asOf, null);
    }

    /**
     * As the 4-arg constructor, with a role (LM-652). A {@code null} role
     * leaves {@code role} unset, so it reads as {@code UNKNOWN_STRATEGY_ROLE}.
     */
    public Strategy(UUID id, String strategyName, Strategy parent, ZonedDateTime asOf, StrategyRoleProto role) {
        this(buildProto(id, strategyName, parent, asOf, role));
    }

    private static StrategyProto buildProto(UUID id, String strategyName, Strategy parent, ZonedDateTime asOf,
                                            StrategyRoleProto role) {
        if (id == null) {
            throw new IllegalArgumentException("Strategy.id is required");
        }
        if (strategyName == null || strategyName.isEmpty()) {
            throw new IllegalArgumentException("Strategy.strategyName is required");
        }
        if (asOf == null) {
            throw new IllegalArgumentException("Strategy.asOf is required");
        }
        StrategyProto.Builder b = ObjectTypes.stamp(StrategyProto.newBuilder(), ObjectTypeProto.OBJECT_TYPE_STRATEGY)
                .setUuid(ProtoSerializationUtil.serializeUUID(id))
                .setAsOf(ProtoSerializationUtil.serializeTimestamp(asOf))
                .setStrategyName(strategyName);
        if (parent != null) {
            b.setParent(parent.getProto());
        }
        if (role != null) {
            b.setRole(role);
        }
        return b.build();
    }

    private static UUID extractId(StrategyProto p) {
        return p.hasUuid() ? ProtoSerializationUtil.deserializeUUID(p.getUuid()) : null;
    }

    private static ZonedDateTime extractAsOf(StrategyProto p) {
        return p.hasAsOf() ? ProtoSerializationUtil.deserializeTimestamp(p.getAsOf()) : null;
    }

    public StrategyProto getProto() {
        return proto;
    }

    public String getStrategyName() {
        return proto.getStrategyName();
    }

    /**
     * The declared role, or {@code UNKNOWN_STRATEGY_ROLE} when none was set.
     * A number this version does not know reads as {@code UNRECOGNIZED}.
     * Not inherited from the parent.
     */
    public StrategyRoleProto getRole() {
        return proto.getRole();
    }

    public Strategy getParent() {
        return proto.hasParent() ? new Strategy(proto.getParent()) : null;
    }

    public String getFullyQualifiedStrategyName() {
        StringBuilder buffer = new StringBuilder();
        buffer.append(getStrategyName());

        Strategy tmp = getParent();
        while (tmp != null) {
            buffer.insert(0, "/");
            buffer.insert(0, tmp.getStrategyName());
            tmp = tmp.getParent();
        }
        return buffer.toString();
    }

    @Override
    public String toString() {
        return String.format("ID[%s], Strategy[%s]", getID(), getFullyQualifiedStrategyName());
    }

    @Override
    public int hashCode() {
        return getID().hashCode();
    }

    @Override
    public boolean equals(Object obj) {
        if (obj instanceof Strategy) {
            return ((Strategy) obj).getID().equals(getID());
        }
        return false;
    }
}
