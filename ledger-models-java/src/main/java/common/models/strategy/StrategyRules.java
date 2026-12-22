package common.models.strategy;

import common.models.errors.ModelValidationException;
import fintekkers.models.strategy.StrategyProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static common.models.errors.ModelValidationException.violation;

/**
 * The one shared rule set for strategy input (LM-652). Services call
 * {@link #validate} / {@link #requireValid} instead of copying the rules.
 *
 * <p>Rules, checked in this order: {@code uuid} is set, {@code as_of} is set
 * and {@code strategy_name} is non-empty. These are the fields the
 * {@link Strategy} constructor already requires; keep the two in step.
 *
 * <p>{@code role} is optional: no rule reads it, so an unset role
 * ({@code UNKNOWN_STRATEGY_ROLE}) and every role value pass. The
 * StrategyRoleProto comment defines the roles.
 *
 * <p>Pure: proto in, violations out. Never throws on bad or unset input; a
 * null proto is checked as an empty one. See docs/adr/strategy_role.md.
 */
public final class StrategyRules {
    public static final String UUID_FIELD = "uuid";
    public static final String AS_OF = "as_of";
    public static final String STRATEGY_NAME = "strategy_name";

    private StrategyRules() {}

    /** Returns every field-level violation on this strategy, or an empty list when it is valid. */
    public static List<FieldViolationProto> validate(StrategyProto proto) {
        StrategyProto p = proto == null ? StrategyProto.getDefaultInstance() : proto;
        UUID id = objectIdOf(p);
        List<FieldViolationProto> out = new ArrayList<>();
        if (!p.hasUuid()) {
            out.add(violation(UUID_FIELD, id, "uuid is required"));
        }
        if (!p.hasAsOf()) {
            out.add(violation(AS_OF, id, "as_of is required"));
        }
        if (p.getStrategyName().isEmpty()) {
            out.add(violation(STRATEGY_NAME, id, "strategy_name is required"));
        }
        return out;
    }

    /** Throws {@link ModelValidationException} carrying every violation if {@link #validate} finds any. */
    public static void requireValid(StrategyProto proto) {
        List<FieldViolationProto> violations = validate(proto);
        if (!violations.isEmpty()) throw new ModelValidationException(violations);
    }

    /** The strategy's UUID, or null when it has none or it is not 16 bytes. */
    private static UUID objectIdOf(StrategyProto proto) {
        if (!proto.hasUuid() || proto.getUuid().getRawUuid().size() != 16) return null;
        return ProtoSerializationUtil.deserializeUUID(proto.getUuid());
    }
}
