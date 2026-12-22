package common.models.strategy;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import fintekkers.models.strategy.StrategyProto;
import fintekkers.models.strategy.StrategyRoleProto;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.ZonedDateTime;
import java.util.HexFormat;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;

/**
 * LM-652: Strategy reads and writes role. Each role survives serialize then
 * parse; a strategy saved before field 12 existed loads with role unset
 * (UNKNOWN_STRATEGY_ROLE) and saves back byte for byte. No constructor
 * defaults a role.
 */
class StrategyRoleTest {

    private static final Path NO_ROLE = Path.of("..", "test-fixtures", "strategy", "no-role.json");
    private static final ZonedDateTime AS_OF = ZonedDateTime.now();

    private static JsonObject fixture() throws Exception {
        return JsonParser.parseString(Files.readString(NO_ROLE)).getAsJsonObject();
    }

    private static byte[] fixtureBytes(JsonObject fx) {
        return HexFormat.of().parseHex(fx.get("strategy_proto_hex").getAsString());
    }

    @ParameterizedTest
    @EnumSource(value = StrategyRoleProto.class, names = {"CUSTOMER_PRINCIPAL", "BUSINESS_INCOME"})
    void eachRoleSurvivesARoundTrip(StrategyRoleProto role) throws Exception {
        Strategy s = new Strategy(UUID.randomUUID(), "Gift Grove", null, AS_OF, role);
        assertEquals(role, s.getRole());

        byte[] bytes = s.getProto().toByteArray();
        Strategy back = new Strategy(StrategyProto.parseFrom(bytes));
        assertEquals(role, back.getRole());
    }

    @Test
    void fourArgConstructorLeavesRoleUnset() throws Exception {
        Strategy s = new Strategy(UUID.randomUUID(), "Gift Grove", null, AS_OF);
        assertEquals(StrategyRoleProto.UNKNOWN_STRATEGY_ROLE, s.getRole());
        assertEquals(0, s.getProto().getRoleValue());
        Strategy back = new Strategy(StrategyProto.parseFrom(s.getProto().toByteArray()));
        assertEquals(StrategyRoleProto.UNKNOWN_STRATEGY_ROLE, back.getRole());
    }

    @Test
    void nullRoleLeavesRoleUnset() {
        Strategy s = new Strategy(UUID.randomUUID(), "Gift Grove", null, AS_OF, null);
        assertEquals(StrategyRoleProto.UNKNOWN_STRATEGY_ROLE, s.getRole());
    }

    @Test
    void roleIsNotInheritedFromParent() {
        Strategy parent = new Strategy(UUID.randomUUID(), "Gift Grove", null, AS_OF, StrategyRoleProto.BUSINESS_INCOME);
        Strategy child = new Strategy(UUID.randomUUID(), "Fees", parent, AS_OF);
        assertEquals(StrategyRoleProto.UNKNOWN_STRATEGY_ROLE, child.getRole());
        assertEquals(StrategyRoleProto.BUSINESS_INCOME, child.getParent().getRole());
    }

    @Test
    void strategySavedWithoutRoleLoadsAsUnset() throws Exception {
        JsonObject fx = fixture();
        Strategy s = new Strategy(StrategyProto.parseFrom(fixtureBytes(fx)));

        assertEquals(StrategyRoleProto.UNKNOWN_STRATEGY_ROLE, s.getRole());
        assertFalse(s.getRole() == StrategyRoleProto.CUSTOMER_PRINCIPAL || s.getRole() == StrategyRoleProto.BUSINESS_INCOME);
        // A real load, not empty bytes: the other fields decode.
        assertEquals(fx.get("strategy_name").getAsString(), s.getStrategyName());
        assertEquals(UUID.fromString(fx.get("uuid").getAsString()), s.getID());
        assertNotNull(s.getParent());
        assertEquals(fx.get("parent_strategy_name").getAsString(), s.getParent().getStrategyName());
        assertEquals(UUID.fromString(fx.get("parent_uuid").getAsString()), s.getParent().getID());
        assertEquals(StrategyRoleProto.UNKNOWN_STRATEGY_ROLE, s.getParent().getRole());
    }

    @Test
    void strategySavedWithoutRoleSavesBackUnchanged() throws Exception {
        byte[] bytes = fixtureBytes(fixture());
        Strategy s = new Strategy(StrategyProto.parseFrom(bytes));
        assertArrayEquals(bytes, s.getProto().toByteArray());
    }
}
