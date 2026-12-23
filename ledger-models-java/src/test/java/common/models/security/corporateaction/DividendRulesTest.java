package common.models.security.corporateaction;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.protobuf.ByteString;
import common.models.errors.ModelValidationException;
import fintekkers.models.security.corporate_action.DividendProto;
import fintekkers.models.security.corporate_action.DividendTaxSplitProto;
import fintekkers.models.security.corporate_action.DividendTaxTypeProto;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import fintekkers.models.util.Uuid.UUIDProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;
import testutil.Decimals;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-676 metric 2: DividendRules returns the exact field-level violations of
 * every case in ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json,
 * with exact decimal maths. Parity with Python test_dividend_rules.py, Rust
 * dividend_rules_test.rs and JS dividend_rules.test.ts.
 */
class DividendRulesTest {

    private static final UUID ID = UUID.fromString("00000000-0000-4000-8000-000000000676");

    private static JsonArray cases() {
        try {
            return JsonParser.parseString(Files.readString(
                    Path.of("..", "ledger-models-protos", "fixtures", "dividend_tax_split_golden_cases.json")))
                    .getAsJsonObject().getAsJsonArray("cases");
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private static DividendProto build(JsonObject c) {
        DividendProto.Builder b = DividendProto.newBuilder().setUuid(ProtoSerializationUtil.serializeUUID(ID));
        if (!c.get("amount").isJsonNull()) b.setAmount(Decimals.decimal(c.get("amount").getAsString()));
        for (JsonElement s : c.getAsJsonArray("splits")) {
            DividendTaxSplitProto.Builder split = DividendTaxSplitProto.newBuilder().setTaxType(DividendTaxTypeProto.ORDINARY);
            if (!s.isJsonNull()) split.setAmountPerShare(Decimals.decimal(s.getAsString()));
            b.addTaxSplits(split);
        }
        return b.build();
    }

    private static List<String> fields(List<FieldViolationProto> violations) {
        return violations.stream().map(FieldViolationProto::getField).toList();
    }

    @Test
    void everyGoldenCaseGivesItsExactViolations() {
        JsonArray cases = cases();
        int ran = 0;
        for (JsonElement e : cases) {
            JsonObject c = e.getAsJsonObject();
            List<String> expected = new ArrayList<>();
            c.getAsJsonArray("violations").forEach(v -> expected.add(v.getAsString()));
            List<FieldViolationProto> actual = DividendRules.validate(build(c));
            assertEquals(expected, fields(actual), c.get("name").getAsString());
            for (FieldViolationProto v : actual) {
                assertEquals(ID, ProtoSerializationUtil.deserializeUUID(v.getObjectId()), c.get("name").getAsString());
            }
            ran++;
        }
        assertEquals(cases.size(), ran);
        assertTrue(ran >= 10);
    }

    @Test
    void nullAndEmptyAreValid() {
        assertEquals(List.of(), DividendRules.validate(null));
        assertEquals(List.of(), DividendRules.validate(DividendProto.getDefaultInstance()));
        DividendRules.requireValid(null);
    }

    @Test
    void requireValidThrowsTheTypedInputErrorWithEveryViolation() {
        DividendProto proto = DividendProto.newBuilder()
                .addTaxSplits(DividendTaxSplitProto.newBuilder().setAmountPerShare(Decimals.decimal("0.30")))
                .addTaxSplits(DividendTaxSplitProto.getDefaultInstance())
                .build();
        ModelValidationException e = assertThrows(ModelValidationException.class, () -> DividendRules.requireValid(proto));
        assertEquals(List.of(DividendRules.AMOUNT, DividendRules.amountPerShare(1)), fields(e.getViolations()));
    }

    @Test
    void anUnreadableDecimalIsAViolationNeverAThrow() {
        DecimalValueProto overScale = DecimalValueProto.newBuilder()
                .setUnscaledValue(ByteString.copyFrom(new byte[] {1})).setScale(5000).build();
        DividendProto proto = DividendProto.newBuilder().setAmount(overScale)
                .addTaxSplits(DividendTaxSplitProto.newBuilder().setAmountPerShare(overScale))
                .setUuid(UUIDProto.newBuilder().setRawUuid(ByteString.EMPTY))
                .build();
        List<FieldViolationProto> violations = DividendRules.validate(proto);
        assertEquals(List.of(DividendRules.AMOUNT, DividendRules.amountPerShare(0)), fields(violations));
        assertFalse(violations.get(0).hasObjectId());
    }
}
