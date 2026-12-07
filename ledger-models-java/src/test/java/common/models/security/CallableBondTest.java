package common.models.security;

import common.models.postion.Field;
import common.models.security.bonds.CallScheduleEntry;
import fintekkers.models.security.BondDetailsProto;
import fintekkers.models.security.IdentifierProto;
import fintekkers.models.security.IdentifierTypeProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.security.bond.CallScheduleEntryProto;
import fintekkers.models.security.bond.CallTypeProto;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-465: a bond carries callable and its first call_date. The call date is
 * never the maturity date: maturity_date and getField(MATURITY_DATE) stay the
 * legal final maturity.
 *
 * <p>LM-550: call_schedule carries every call provision; call_date is
 * deprecated but still stored and read unchanged, so these tests use it on purpose.
 */
@SuppressWarnings("deprecation")
class CallableBondTest {

    private static final ZonedDateTime AS_OF =
            ZonedDateTime.of(2026, 11, 12, 17, 0, 0, 0, ZoneId.of("America/New_York"));
    // 912810CK2, 10 3/8% Bonds of 2004-2009: called 2004-11-15, legal maturity 2009-11-15.
    private static final LocalDate CALL_DATE = LocalDate.of(2004, 11, 15);
    private static final LocalDate MATURITY = LocalDate.of(2009, 11, 15);
    private static final LocalDate EPOCH = LocalDate.of(1970, 1, 1);

    private static SecurityProto bond(BondDetailsProto.Builder details) {
        return SecurityProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(UUID.randomUUID()))
                .setAsOf(ProtoSerializationUtil.serializeTimestamp(AS_OF))
                .setProductType(ProductTypeProto.TREASURY_BOND)
                .setIssuerName("US Treasury")
                .addIdentifiers(IdentifierProto.newBuilder()
                        .setIdentifierType(IdentifierTypeProto.CUSIP)
                        .setIdentifierValue("912810CK2"))
                .setBondDetails(details.setMaturityDate(ProtoSerializationUtil.serializeLocalDate(MATURITY)))
                .build();
    }

    private static SecurityProto callableBond() {
        return bond(BondDetailsProto.newBuilder()
                .setCallable(true)
                .setCallDate(ProtoSerializationUtil.serializeLocalDate(CALL_DATE)));
    }

    /** Serializes through the wrapper, parses the bytes and wraps them again. */
    private static Security rewrap(Security security) throws Exception {
        return Security.fromProto(SecurityProto.parseFrom(security.getProto().toByteArray()));
    }

    @Test
    void callableBond_wireRoundTrip_keepsAllThreeValues() throws Exception {
        SecurityProto decoded = SecurityProto.parseFrom(callableBond().toByteArray());

        assertTrue(decoded.getBondDetails().getCallable());
        assertTrue(decoded.getBondDetails().hasCallDate());

        BondSecurity bond = assertInstanceOf(BondSecurity.class, Security.fromProto(decoded));
        assertTrue(bond.isCallable());
        assertEquals(CALL_DATE, bond.getCallDate());
        assertEquals(MATURITY, bond.getMaturityDate());
    }

    @Test
    void callableBond_resavedThroughWrapper_keepsAllThreeValues() throws Exception {
        BondSecurity bond = assertInstanceOf(BondSecurity.class, rewrap(Security.fromProto(callableBond())));

        assertTrue(bond.isCallable());
        assertEquals(CALL_DATE, bond.getCallDate());
        assertEquals(MATURITY, bond.getMaturityDate());
    }

    @Test
    void getFieldMaturityDate_isTheLegalMaturity_notTheCallDate() throws Exception {
        Security security = rewrap(Security.fromProto(callableBond()));

        assertEquals(MATURITY, security.getField(Field.MATURITY_DATE));
        assertNotEquals(CALL_DATE, security.getField(Field.MATURITY_DATE));
    }

    @Test
    void setters_roundTripThroughBytes() throws Exception {
        BondSecurity bond = (BondSecurity) Security.fromProto(bond(BondDetailsProto.newBuilder()));
        bond.setCallable(true);
        bond.setCallDate(CALL_DATE);

        BondSecurity decoded = assertInstanceOf(BondSecurity.class, rewrap(bond));
        assertTrue(decoded.isCallable());
        assertEquals(CALL_DATE, decoded.getCallDate());
        assertEquals(MATURITY, decoded.getMaturityDate());
    }

    @Test
    void setCallDateNull_clearsTheField() throws Exception {
        BondSecurity bond = (BondSecurity) Security.fromProto(callableBond());
        bond.setCallDate(null);

        assertFalse(bond.getProto().getBondDetails().hasCallDate());
        assertNull(bond.getCallDate());
        BondSecurity decoded = (BondSecurity) rewrap(bond);
        assertFalse(decoded.getProto().getBondDetails().hasCallDate());
        assertNull(decoded.getCallDate());
    }

    @Test
    void setCallableFalse_keepsCallDate() {
        BondSecurity bond = (BondSecurity) Security.fromProto(callableBond());
        bond.setCallable(false);

        assertFalse(bond.isCallable());
        assertEquals(CALL_DATE, bond.getCallDate());
    }

    @Test
    void nonCallableBond_roundTrip_callDateUnset() throws Exception {
        SecurityProto decoded = SecurityProto.parseFrom(bond(BondDetailsProto.newBuilder()).toByteArray());

        assertFalse(decoded.getBondDetails().getCallable());
        assertFalse(decoded.getBondDetails().hasCallDate());

        BondSecurity bond = assertInstanceOf(BondSecurity.class, rewrap(Security.fromProto(decoded)));
        assertFalse(bond.isCallable());
        assertNull(bond.getCallDate());
        assertNotEquals(EPOCH, bond.getCallDate());
        assertEquals(MATURITY, bond.getMaturityDate());
    }

    // ---- LM-550: call_schedule ---------------------------------------------

    /** CoreWeave 9.25% notes due 2030: make-whole at T+50, then 104.625, 102.313 and par. */
    private static List<CallScheduleEntry> coreWeaveSchedule() {
        return Arrays.asList(
                new CallScheduleEntry(LocalDate.of(2025, 5, 27), new BigDecimal("100"), CallTypeProto.MAKE_WHOLE, new BigDecimal("50")),
                new CallScheduleEntry(LocalDate.of(2027, 6, 1), new BigDecimal("104.625"), CallTypeProto.FROM_DATE, null),
                new CallScheduleEntry(LocalDate.of(2028, 6, 1), new BigDecimal("102.313"), CallTypeProto.FROM_DATE, null),
                new CallScheduleEntry(LocalDate.of(2029, 6, 1), new BigDecimal("100"), CallTypeProto.PAR_CALL, null));
    }

    private static void assertEntry(CallScheduleEntry e, LocalDate start, String price, CallTypeProto type, String spread) {
        assertEquals(start, e.getStartDate());
        // Exact decimal and scale: never through double.
        assertEquals(new BigDecimal(price), e.getPrice());
        assertEquals(type, e.getType());
        if (spread == null) {
            assertNull(e.getMakeWholeSpreadBps(), "spread must stay unset, not 0");
        } else {
            assertEquals(new BigDecimal(spread), e.getMakeWholeSpreadBps());
        }
    }

    @Test
    void callSchedule_roundTrip() throws Exception {
        BondSecurity bond = (BondSecurity) Security.fromProto(bond(BondDetailsProto.newBuilder()));
        bond.setCallSchedule(coreWeaveSchedule());

        BondSecurity decoded = assertInstanceOf(BondSecurity.class, rewrap(bond));
        List<CallScheduleEntry> read = decoded.getCallSchedule();
        assertEquals(4, read.size());
        assertEntry(read.get(0), LocalDate.of(2025, 5, 27), "100", CallTypeProto.MAKE_WHOLE, "50");
        assertEntry(read.get(1), LocalDate.of(2027, 6, 1), "104.625", CallTypeProto.FROM_DATE, null);
        assertEntry(read.get(2), LocalDate.of(2028, 6, 1), "102.313", CallTypeProto.FROM_DATE, null);
        assertEntry(read.get(3), LocalDate.of(2029, 6, 1), "100", CallTypeProto.PAR_CALL, null);
        assertEquals(coreWeaveSchedule(), read);
        for (int i = 1; i < 4; i++) {
            assertFalse(decoded.getProto().getBondDetails().getCallSchedule(i).hasMakeWholeSpreadBps());
        }
    }

    @Test
    void callSchedule_entryWithNoStartDateOrPrice_roundTripsUnset() throws Exception {
        BondSecurity bond = (BondSecurity) Security.fromProto(bond(BondDetailsProto.newBuilder()));
        bond.setCallSchedule(Collections.singletonList(new CallScheduleEntry(null, null, CallTypeProto.ONE_TIME, null)));

        BondSecurity decoded = (BondSecurity) rewrap(bond);
        CallScheduleEntryProto raw = decoded.getProto().getBondDetails().getCallSchedule(0);
        assertFalse(raw.hasStartDate());
        assertFalse(raw.hasPrice());
        assertFalse(raw.hasMakeWholeSpreadBps());
        CallScheduleEntry e = assertDoesNotThrow(() -> decoded.getCallSchedule().get(0));
        assertNull(e.getStartDate());
        assertNull(e.getPrice());
        assertEquals(CallTypeProto.ONE_TIME, e.getType());
        assertNull(e.getMakeWholeSpreadBps());
    }

    @Test
    void setCallSchedule_onLink_writesThroughTheOverlay() throws Exception {
        BondSecurity link = new BondSecurity(Security.linkOf(UUID.randomUUID(), AS_OF));
        assertTrue(link.isLink());
        link.setCallSchedule(coreWeaveSchedule());

        assertEquals(coreWeaveSchedule(), link.getCallSchedule());
        SecurityProto decoded = SecurityProto.parseFrom(link.getProto().toByteArray());
        assertEquals(4, decoded.getBondDetails().getCallScheduleCount());
    }

    @Test
    void legacyCallDateOnly() throws Exception {
        // As stored: the bytes the wrapper writes for a bond with only call_date.
        byte[] original = Security.fromProto(callableBond()).getProto().toByteArray();

        BondSecurity bond = assertInstanceOf(BondSecurity.class, Security.fromProto(SecurityProto.parseFrom(original)));
        assertEquals(CALL_DATE, bond.getCallDate());
        assertTrue(bond.getCallSchedule().isEmpty());
        // Stored bonds read back unchanged: the getters write nothing.
        assertArrayEquals(original, bond.getProto().toByteArray());
    }

    @Test
    void callDateAndCallSchedule_neverDeriveFromEachOther() throws Exception {
        BondSecurity bond = (BondSecurity) Security.fromProto(bond(BondDetailsProto.newBuilder()));
        bond.setCallDate(LocalDate.of(2027, 1, 1));
        bond.setCallSchedule(Collections.singletonList(
                new CallScheduleEntry(LocalDate.of(2028, 6, 1), new BigDecimal("100"), CallTypeProto.PAR_CALL, null)));

        BondSecurity decoded = (BondSecurity) rewrap(bond);
        assertEquals(LocalDate.of(2027, 1, 1), decoded.getCallDate());
        assertEquals(1, decoded.getCallSchedule().size());
        assertEquals(CallTypeProto.PAR_CALL, decoded.getCallSchedule().get(0).getType());
        assertEquals(LocalDate.of(2028, 6, 1), decoded.getCallSchedule().get(0).getStartDate());
    }
}
