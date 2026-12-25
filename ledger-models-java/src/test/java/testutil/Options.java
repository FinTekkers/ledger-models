package testutil;

import fintekkers.models.security.OptionDetailsProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.util.UUID;

/** LM-686 test options: the Amazon 265 call expiring 2026-10-16 (docs/adr/option_contract.md). */
public final class Options {

    private Options() {
    }

    /** The AMZN 265 call's contract terms with multiplier 100. */
    public static OptionDetailsProto.Builder amazonCallDetails() {
        return OptionDetailsProto.newBuilder()
                .setOptionType(OptionDetailsProto.OptionType.CALL)
                .setStrike(Decimals.decimal("265"))
                .setExpiryDate(LocalDateProto.newBuilder().setYear(2026).setMonth(10).setDay(16))
                .setExerciseStyle(OptionDetailsProto.ExerciseStyle.AMERICAN)
                .setMultiplier(Decimals.decimal("100"))
                .setSettlementType(OptionDetailsProto.SettlementType.PHYSICAL)
                .setUnderlier(SecurityProto.newBuilder().setIsLink(true)
                        .setUuid(ProtoSerializationUtil.serializeUUID(UUID.randomUUID())))
                .setRootSymbol("AMZN")
                .setUnderlierProductType(ProductTypeProto.COMMON_STOCK);
    }

    /** An EQUITY_VANILLA security holding {@code details}. */
    public static SecurityProto option(OptionDetailsProto.Builder details) {
        return SecurityProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(UUID.randomUUID()))
                .setProductType(ProductTypeProto.EQUITY_VANILLA)
                .setIssuerName("AMZN 261016C00265000")
                .setOptionDetails(details)
                .build();
    }

    /** The AMZN 265 call, multiplier 100. */
    public static SecurityProto amazonCall() {
        return option(amazonCallDetails());
    }
}
