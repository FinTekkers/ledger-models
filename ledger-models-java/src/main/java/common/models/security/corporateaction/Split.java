package common.models.security.corporateaction;

import common.models.errors.InvalidFieldException;
import common.util.ObjectTypes;
import fintekkers.models.security.corporate_action.SplitProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.Optional;
import java.util.UUID;

import static common.models.security.corporateaction.CorporateActionFields.*;

/**
 * One split (LM-591): {@code from_quantity} old shares become
 * {@code to_quantity} new shares. A plain record with getters and
 * serialization only. See docs/adr/split.md.
 *
 * <p>An unset optional field is {@link Optional#empty()}. An unset required
 * field throws {@link InvalidFieldException} naming it.
 */
public final class Split {
    private final SplitProto proto;

    private Split(SplitProto proto) {
        this.proto = proto;
    }

    public static Split fromProto(SplitProto proto) {
        return new Split(proto);
    }

    /** A copy of the proto, stamped with its own object_type and version. */
    public SplitProto toProto() {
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

    public BigDecimal getFromQuantity() {
        return required(decimal(proto.hasFromQuantity(), proto.getFromQuantity(), "from_quantity"), "from_quantity");
    }

    public BigDecimal getToQuantity() {
        return required(decimal(proto.hasToQuantity(), proto.getToQuantity(), "to_quantity"), "to_quantity");
    }

    /** Empty when no cash in lieu was paid: never 0. */
    public Optional<BigDecimal> getCashInLieu() {
        return decimal(proto.hasCashInLieu(), proto.getCashInLieu(), "cash_in_lieu");
    }
}
