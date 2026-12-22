package common.models.strategy;

import common.models.errors.ModelValidationException;
import fintekkers.models.strategy.StrategyProto;
import fintekkers.models.strategy.StrategyRoleProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** LM-652: StrategyRules checks uuid, as_of and strategy_name; role is optional. */
class StrategyRulesTest {

    private static final UUID ID = UUID.fromString("8e3f1a7b-6c2d-4e9f-a0b1-c2d3e4f5a6b7");

    /** A strategy that passes every rule, with no role. */
    private static StrategyProto valid() {
        return new Strategy(ID, "Gift Grove", null, ZonedDateTime.now()).getProto();
    }

    private static List<String> fields(StrategyProto proto) {
        return StrategyRules.validate(proto).stream().map(FieldViolationProto::getField).collect(Collectors.toList());
    }

    @Test
    void strategyWithNoRoleHasNoViolations() {
        StrategyProto p = valid();
        assertEquals(StrategyRoleProto.UNKNOWN_STRATEGY_ROLE, p.getRole());
        assertEquals(List.of(), StrategyRules.validate(p));
        assertDoesNotThrow(() -> StrategyRules.requireValid(p));
    }

    @ParameterizedTest
    @EnumSource(value = StrategyRoleProto.class, names = {"UNKNOWN_STRATEGY_ROLE", "CUSTOMER_PRINCIPAL", "BUSINESS_INCOME"})
    void everyRoleValueIsAccepted(StrategyRoleProto role) {
        List<FieldViolationProto> violations = StrategyRules.validate(valid().toBuilder().setRole(role).build());
        assertEquals(List.of(), violations);
        assertTrue(violations.stream().noneMatch(v -> v.getField().contains("role")));
    }

    @Test
    void emptyNameGivesOneViolationOnStrategyName() {
        StrategyProto p = valid().toBuilder().setStrategyName("").build();
        assertEquals(List.of(StrategyRules.STRATEGY_NAME), fields(p));
        assertEquals(ID, ProtoSerializationUtil.deserializeUUID(StrategyRules.validate(p).get(0).getObjectId()));
        ModelValidationException e = assertThrows(ModelValidationException.class, () -> StrategyRules.requireValid(p));
        assertEquals(StrategyRules.STRATEGY_NAME, e.getField());
    }

    @Test
    void missingUuidAndAsOfGiveOneViolationEach() {
        assertEquals(List.of(StrategyRules.UUID_FIELD), fields(valid().toBuilder().clearUuid().build()));
        assertEquals(List.of(StrategyRules.AS_OF), fields(valid().toBuilder().clearAsOf().build()));
    }

    @Test
    void nullIsCheckedAsAnEmptyStrategy() {
        assertEquals(List.of(StrategyRules.UUID_FIELD, StrategyRules.AS_OF, StrategyRules.STRATEGY_NAME), fields(null));
    }
}
