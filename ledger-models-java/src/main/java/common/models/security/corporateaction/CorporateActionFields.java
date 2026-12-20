package common.models.security.corporateaction;

import common.models.errors.InvalidFieldException;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import fintekkers.models.util.Uuid.UUIDProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

/**
 * Field readers shared by {@link Dividend} and {@link Split} (LM-591). Unset
 * reads as empty; a required getter turns empty into
 * {@link InvalidFieldException#unset(String)}. Never an NPE.
 */
final class CorporateActionFields {
    private CorporateActionFields() {
    }

    static Optional<UUID> uuid(boolean has, UUIDProto value) {
        return has ? Optional.ofNullable(ProtoSerializationUtil.deserializeUUID(value)) : Optional.empty();
    }

    static Optional<LocalDate> date(boolean has, LocalDateProto value, String field) {
        return has ? Optional.ofNullable(ProtoSerializationUtil.deserializeOptionalLocalDate(value, field))
                : Optional.empty();
    }

    static Optional<BigDecimal> decimal(boolean has, DecimalValueProto value, String field) {
        if (!has || ProtoSerializationUtil.isUnsetDecimal(value)) {
            return Optional.empty();
        }
        try {
            return Optional.of(ProtoSerializationUtil.deserializeBigDecimal(value));
        } catch (IllegalArgumentException e) {
            throw new InvalidFieldException(field, e.getMessage(), e);
        }
    }

    static <T> T required(Optional<T> value, String field) {
        return value.orElseThrow(() -> InvalidFieldException.unset(field));
    }
}
