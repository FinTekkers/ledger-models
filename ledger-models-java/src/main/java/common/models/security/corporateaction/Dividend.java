package common.models.security.corporateaction;

import common.models.errors.InvalidFieldException;
import common.util.ObjectTypes;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.security.corporate_action.DividendProto;
import fintekkers.models.security.corporate_action.DividendTypeProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.Optional;
import java.util.UUID;

import static common.models.security.corporateaction.CorporateActionFields.*;

/**
 * One cash dividend (LM-591): a plain record with getters and serialization
 * only. {@code amount} is gross per pre-split share as of {@code ex_date}, in
 * {@code settlement_currency}. See docs/adr/dividend.md.
 *
 * <p>Absent means unknown, never 0 or a default date: an unset optional field
 * is {@link Optional#empty()}. An unset required field throws
 * {@link InvalidFieldException} naming it.
 */
public final class Dividend {
    private final DividendProto proto;

    private Dividend(DividendProto proto) {
        this.proto = proto;
    }

    public static Dividend fromProto(DividendProto proto) {
        return new Dividend(proto);
    }

    /** A copy of the proto, stamped with its own object_type and version. */
    public DividendProto toProto() {
        return ObjectTypes.stampOwn(proto.toBuilder()).build();
    }

    public Optional<UUID> getUuid() {
        return uuid(proto.hasUuid(), proto.getUuid());
    }

    /** Knowledge time; empty when unset (the request's as_of applies). */
    public Optional<ZonedDateTime> getAsOf() {
        return proto.hasAsOf()
                ? Optional.of(ProtoSerializationUtil.deserializeTimestamp(proto.getAsOf(), "as_of"))
                : Optional.empty();
    }

    public UUID getSecurityId() {
        return required(uuid(proto.hasSecurityId(), proto.getSecurityId()), "security_id");
    }

    public LocalDate getExDate() {
        return required(date(proto.hasExDate(), proto.getExDate(), "ex_date"), "ex_date");
    }

    public Optional<LocalDate> getRecordDate() {
        return date(proto.hasRecordDate(), proto.getRecordDate(), "record_date");
    }

    /** Empty when unknown: never a default date. */
    public Optional<LocalDate> getPayDate() {
        return date(proto.hasPayDate(), proto.getPayDate(), "pay_date");
    }

    public BigDecimal getAmount() {
        return required(decimal(proto.hasAmount(), proto.getAmount(), "amount"), "amount");
    }

    public SecurityProto getSettlementCurrency() {
        if (!proto.hasSettlementCurrency()) throw InvalidFieldException.unset("settlement_currency");
        return proto.getSettlementCurrency();
    }

    public DividendTypeProto getDividendType() {
        return proto.getDividendType();
    }
}
