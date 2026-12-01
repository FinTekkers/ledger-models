package common.models.price;

import com.google.protobuf.ByteString;
import common.models.errors.ModelValidationException;
import fintekkers.models.price.PriceProto;
import fintekkers.models.price.PriceSourceProto;
import fintekkers.models.price.PriceTypeProto;
import fintekkers.models.price.TradeSideProto;
import fintekkers.models.price.TradeSizeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import fintekkers.models.util.LocalTimestamp.LocalTimestampProto;
import fintekkers.models.util.Uuid.UUIDProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import testutil.Decimals;

import static org.junit.jupiter.api.Assertions.*;

/** LM-289: the shared price rule set. The same table runs in Rust, Python and JS. */
class PriceRulesTest {

    private static final UUID PRICE_ID = UUID.randomUUID();
    private static final LocalTimestampProto TRADE_TIME =
            ProtoSerializationUtil.serializeTimestamp(ZonedDateTime.parse("2026-12-01T15:00:00Z[UTC]"));

    /** A price that passes every rule. */
    private static PriceProto.Builder valid() {
        return PriceProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(PRICE_ID))
                .setSecurity(SecurityProto.newBuilder()
                        .setUuid(ProtoSerializationUtil.serializeUUID(UUID.randomUUID())))
                .setPrice(Decimals.decimal("100.25"))
                .setPriceType(PriceTypeProto.PERCENTAGE);
    }

    private static List<String> fields(List<FieldViolationProto> violations) {
        return violations.stream().map(FieldViolationProto::getField).collect(Collectors.toList());
    }

    @Test
    void securityAbsent_oneViolationOnSecurity() {
        assertEquals(List.of("security"), fields(PriceRules.validate(valid().clearSecurity().build())));
    }

    @Test
    void securityUuidEmpty_oneViolationOnSecurity() {
        PriceProto p = valid().setSecurity(SecurityProto.newBuilder().setUuid(UUIDProto.newBuilder())).build();
        assertEquals(List.of("security"), fields(PriceRules.validate(p)));
    }

    @Test
    void securityUuidUnset_oneViolationOnSecurity() {
        PriceProto p = valid().setSecurity(SecurityProto.newBuilder()).build();
        assertEquals(List.of("security"), fields(PriceRules.validate(p)));
    }

    @Test
    void priceAbsent_oneViolationOnPrice() {
        assertEquals(List.of("price"), fields(PriceRules.validate(valid().clearPrice().build())));
    }

    @Test
    void priceEmpty_oneViolationOnPrice() {
        PriceProto p = valid().setPrice(DecimalValueProto.newBuilder()).build();
        assertEquals(List.of("price"), fields(PriceRules.validate(p)));
    }

    @Test
    void priceZero_isValid() {
        PriceProto p = valid().setPrice(Decimals.decimal("0")).build();
        assertEquals(List.of(), PriceRules.validate(p));
    }

    @Test
    void priceValueIsNotChecked() {
        DecimalValueProto overCap = DecimalValueProto.newBuilder()
                .setUnscaledValue(ByteString.copyFrom(new byte[]{1})).setScale(5000).build();
        for (DecimalValueProto value : List.of(Decimals.decimal("-1"), overCap)) {
            PriceProto p = valid().setPrice(value).build();
            assertEquals(List.of(), PriceRules.validate(p), value.toString());
        }
    }

    @Test
    void unknownPriceType_oneViolationOnPriceType() {
        PriceProto p = valid().setPriceType(PriceTypeProto.UNKNOWN_PRICE_TYPE).build();
        assertEquals(List.of("price_type"), fields(PriceRules.validate(p)));
    }

    @Test
    void unrecognisedPriceType_isValid() {
        PriceProto p = valid().setPriceTypeValue(99).build();
        assertEquals(List.of(), PriceRules.validate(p));
    }

    @Test
    void allThreeProblems_threeViolationsInFieldOrder() {
        PriceProto p = valid().clearSecurity().clearPrice().setPriceType(PriceTypeProto.UNKNOWN_PRICE_TYPE).build();
        List<FieldViolationProto> violations = PriceRules.validate(p);
        assertEquals(List.of("security", "price", "price_type"), fields(violations));
        for (FieldViolationProto v : violations) {
            assertEquals(PRICE_ID, ProtoSerializationUtil.deserializeUUID(v.getObjectId()));
        }
    }

    @Test
    void everyKnownPriceType_isValid() {
        boolean sawPercentage = false;
        for (PriceTypeProto type : PriceTypeProto.values()) {
            if (type == PriceTypeProto.UNKNOWN_PRICE_TYPE || type == PriceTypeProto.UNRECOGNIZED) continue;
            sawPercentage |= type == PriceTypeProto.PERCENTAGE;
            assertEquals(List.of(), PriceRules.validate(valid().setPriceType(type).build()), type.name());
        }
        assertTrue(sawPercentage, "PERCENTAGE must be in the loop");
    }

    @Test
    void emptyOrNullProto_threeViolationsWithoutThrowing() {
        List<String> expected = List.of("security", "price", "price_type");
        assertEquals(expected, fields(PriceRules.validate(PriceProto.getDefaultInstance())));
        assertEquals(expected, fields(PriceRules.validate(null)));
        assertFalse(PriceRules.validate(null).get(0).hasObjectId());
    }

    @Test
    void requireValid_throwsTypedErrorCarryingViolations() {
        PriceProto p = valid().clearPrice().build();
        ModelValidationException e = assertThrows(ModelValidationException.class, () -> PriceRules.requireValid(p));
        assertEquals(PriceRules.validate(p), e.getViolations());
        assertDoesNotThrow(() -> PriceRules.requireValid(valid().build()));
    }

    @Test
    void marketPriceWhenSourceUnset_tradeIsNot() throws Exception {
        // LM-395: a price serialised before price_source existed reads as unset, which is market.
        PriceProto old = PriceProto.parseFrom(valid().build().toByteArray());
        assertEquals(PriceSourceProto.UNKNOWN_PRICE_SOURCE, old.getPriceSource());
        assertTrue(PriceRules.isMarketPrice(old));
        assertTrue(PriceRules.isMarketPrice(null));

        PriceProto trade = PriceProto.parseFrom(
                valid().setPriceSource(PriceSourceProto.TRADE).build().toByteArray());
        assertFalse(PriceRules.isMarketPrice(trade));
    }

    @Test
    void tradeSideOnQuote_oneViolationOnTradeSide() {
        // LM-532: trade fields 17-19 belong to TRADE_REPORT prices only.
        PriceProto p = valid().setPriceSource(PriceSourceProto.QUOTE).setTradeSide(TradeSideProto.CUSTOMER_BUY).build();
        assertEquals(List.of("trade_side"), fields(PriceRules.validate(p)));
    }

    @Test
    void tradeFieldsOnTradeReport_isValid() {
        PriceProto p = valid().setPriceSource(PriceSourceProto.TRADE_REPORT)
                .setTradeSide(TradeSideProto.INTER_DEALER)
                .setTradeSize(TradeSizeProto.newBuilder().setQuantity(Decimals.decimal("1000000")).setIsCapped(true))
                .setTradeTime(TRADE_TIME)
                .build();
        assertEquals(List.of(), PriceRules.validate(p));
    }

    @Test
    void allTradeFieldsOnUnsetSource_oneViolationPerFieldInOrder() {
        PriceProto p = valid()
                .setTradeSide(TradeSideProto.CUSTOMER_SELL)
                .setTradeSize(TradeSizeProto.newBuilder().setQuantity(Decimals.decimal("5")))
                .setTradeTime(TRADE_TIME)
                .build();
        assertEquals(List.of("trade_side", "trade_size", "trade_time"), fields(PriceRules.validate(p)));
    }
}
