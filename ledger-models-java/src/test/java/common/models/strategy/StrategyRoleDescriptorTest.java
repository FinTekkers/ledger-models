package common.models.strategy;

import com.google.protobuf.Descriptors.EnumDescriptor;
import com.google.protobuf.Descriptors.EnumValueDescriptor;
import com.google.protobuf.Descriptors.FieldDescriptor;
import fintekkers.models.strategy.StrategyProto;
import fintekkers.models.strategy.StrategyRoleProto;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;

/**
 * LM-652: StrategyProto has one new field, role = 12, of enum type
 * StrategyRoleProto with exactly UNKNOWN_STRATEGY_ROLE = 0 (the unset value),
 * CUSTOMER_PRINCIPAL = 1 and BUSINESS_INCOME = 2. Every earlier field keeps
 * its number and name.
 */
class StrategyRoleDescriptorTest {

    @Test
    void roleIsField12OfTypeStrategyRoleProto() {
        FieldDescriptor role = StrategyProto.getDescriptor().findFieldByName("role");
        assertNotNull(role, "StrategyProto has no role field");
        assertEquals(12, role.getNumber());
        assertEquals(FieldDescriptor.Type.ENUM, role.getType());
        assertEquals("fintekkers.models.strategy.StrategyRoleProto", role.getEnumType().getFullName());
        assertFalse(role.isRepeated());
        // Plain proto3 enum: 0 is unset, no presence bit.
        assertFalse(role.hasPresence());
        assertEquals(StrategyRoleProto.UNKNOWN_STRATEGY_ROLE.getValueDescriptor(), role.getDefaultValue());
    }

    @Test
    void roleEnumHasExactlyThreeValues() {
        EnumDescriptor e = StrategyRoleProto.getDescriptor();
        Map<Integer, String> values = e.getValues().stream()
                .collect(Collectors.toMap(EnumValueDescriptor::getNumber, EnumValueDescriptor::getName,
                        (a, b) -> a, LinkedHashMap::new));
        assertEquals(Map.of(0, "UNKNOWN_STRATEGY_ROLE", 1, "CUSTOMER_PRINCIPAL", 2, "BUSINESS_INCOME"), values);
        assertEquals(3, e.getValues().size());
    }

    @Test
    void earlierFieldsKeepTheirNumbersAndNames() {
        Map<Integer, String> expected = new LinkedHashMap<>();
        expected.put(1, "object_type");
        expected.put(2, "version");
        expected.put(5, "uuid");
        expected.put(6, "as_of");
        expected.put(7, "is_link");
        expected.put(8, "valid_from");
        expected.put(9, "valid_to");
        expected.put(10, "strategy_name");
        expected.put(11, "parent");
        expected.put(12, "role");

        List<FieldDescriptor> fields = StrategyProto.getDescriptor().getFields();
        Map<Integer, String> actual = fields.stream()
                .collect(Collectors.toMap(FieldDescriptor::getNumber, FieldDescriptor::getName,
                        (a, b) -> a, LinkedHashMap::new));
        assertEquals(expected, actual);
    }
}
