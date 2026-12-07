package common.models.security.bonds;

import fintekkers.models.security.bond.CallScheduleEntryProto;
import fintekkers.models.security.bond.CallTypeProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Objects;

/**
 * One call provision of a bond (LM-550): an immutable value over
 * {@link CallScheduleEntryProto}. Read and write a bond's schedule with
 * {@code BondSecurity.getCallSchedule()} / {@code setCallSchedule(List)}.
 *
 * <p>Store and return only: no sorting, validation or pricing. The street
 * convention for pricing a call is in the proto comments
 * ({@code bond/call_schedule.proto}).
 *
 * <p>Every field is nullable; {@code null} means the proto field is unset. An
 * unset {@code makeWholeSpreadBps} stays {@code null}, never zero.
 * {@link #equals} compares decimals with {@link BigDecimal#equals}, so
 * {@code 100} and {@code 100.000} differ; a round trip keeps the scale.
 */
public final class CallScheduleEntry {
    private final LocalDate startDate;
    private final BigDecimal price;
    private final CallTypeProto type;
    private final BigDecimal makeWholeSpreadBps;

    /**
     * @param startDate          first date the call can be exercised
     * @param price              clean call price per 100 face
     * @param type               the call type; {@code null} is {@code UNKNOWN_CALL_TYPE}
     * @param makeWholeSpreadBps MAKE_WHOLE only: spread over the reference Treasury, in bps
     */
    public CallScheduleEntry(LocalDate startDate, BigDecimal price, CallTypeProto type, BigDecimal makeWholeSpreadBps) {
        this.startDate = startDate;
        this.price = price;
        // UNRECOGNIZED (a type number this version does not know) reads as unknown.
        this.type = type == null || type == CallTypeProto.UNRECOGNIZED ? CallTypeProto.UNKNOWN_CALL_TYPE : type;
        this.makeWholeSpreadBps = makeWholeSpreadBps;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public BigDecimal getPrice() {
        return price;
    }

    public CallTypeProto getType() {
        return type;
    }

    public BigDecimal getMakeWholeSpreadBps() {
        return makeWholeSpreadBps;
    }

    public CallScheduleEntryProto toProto() {
        CallScheduleEntryProto.Builder b = CallScheduleEntryProto.newBuilder();
        if (startDate != null) b.setStartDate(ProtoSerializationUtil.serializeLocalDate(startDate));
        if (price != null) b.setPrice(ProtoSerializationUtil.serializeBigDecimal(price));
        b.setType(type);
        if (makeWholeSpreadBps != null) {
            b.setMakeWholeSpreadBps(ProtoSerializationUtil.serializeBigDecimal(makeWholeSpreadBps));
        }
        return b.build();
    }

    /**
     * Unset fields read back as {@code null}.
     *
     * @throws common.models.errors.InvalidFieldException naming the field if a stored date is invalid
     */
    public static CallScheduleEntry fromProto(CallScheduleEntryProto p) {
        LocalDate start = p.hasStartDate()
                ? ProtoSerializationUtil.deserializeOptionalLocalDate(p.getStartDate(), "bond_details.call_schedule.start_date")
                : null;
        BigDecimal price = p.hasPrice() && !ProtoSerializationUtil.isUnsetDecimal(p.getPrice())
                ? ProtoSerializationUtil.deserializeBigDecimal(p.getPrice())
                : null;
        BigDecimal spread = p.hasMakeWholeSpreadBps() && !ProtoSerializationUtil.isUnsetDecimal(p.getMakeWholeSpreadBps())
                ? ProtoSerializationUtil.deserializeBigDecimal(p.getMakeWholeSpreadBps())
                : null;
        return new CallScheduleEntry(start, price, p.getType(), spread);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof CallScheduleEntry)) return false;
        CallScheduleEntry other = (CallScheduleEntry) o;
        return Objects.equals(startDate, other.startDate)
                && Objects.equals(price, other.price)
                && type == other.type
                && Objects.equals(makeWholeSpreadBps, other.makeWholeSpreadBps);
    }

    @Override
    public int hashCode() {
        return Objects.hash(startDate, price, type, makeWholeSpreadBps);
    }

    @Override
    public String toString() {
        return "CallScheduleEntry{" + type + " " + startDate + " @ " + price
                + (makeWholeSpreadBps == null ? "" : " T+" + makeWholeSpreadBps) + "}";
    }
}
