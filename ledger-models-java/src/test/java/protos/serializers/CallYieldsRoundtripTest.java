package protos.serializers;

import com.google.protobuf.Descriptors.FieldDescriptor;
import com.google.protobuf.InvalidProtocolBufferException;
import fintekkers.models.position.MeasureMapEntry;
import fintekkers.models.position.MeasureProto;
import fintekkers.models.security.bond.CallTypeProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import fintekkers.requests.util.errors.Error.ErrorCode;
import fintekkers.requests.util.errors.Error.ErrorProto;
import fintekkers.requests.util.errors.Error.WarningProto;
import fintekkers.requests.util.errors.MessageOuterClass.Message;
import fintekkers.requests.util.errors.Summary.SummaryProto;
import fintekkers.requests.valuation.CallYieldProto;
import fintekkers.requests.valuation.ValuationResponseProto;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;
import static testutil.Decimals.decimal;
import static testutil.Decimals.text;

/**
 * LM-551 — the call yields contract.
 *
 * <p>The golden cb7 response (four redemption candidates, maturity last) keeps
 * call_yields (70), every entry's redemption_date, price, call_type and
 * redemption_yield in order, and yield_to_worst_date (71) through a
 * round-trip. A CALLABLE_WITHOUT_SCHEDULE response round-trips with no
 * call_yields and no worst date. ledger-models computes no yield: the values
 * are the approved golden cases, as VS-199 writes them.
 */
class CallYieldsRoundtripTest {

    private static LocalDateProto date(int year, int month, int day) {
        return LocalDateProto.newBuilder().setYear(year).setMonth(month).setDay(day).build();
    }

    private static CallYieldProto entry(LocalDateProto date, String price, CallTypeProto type, String yield) {
        return CallYieldProto.newBuilder()
                .setRedemptionDate(date)
                .setPrice(decimal(price))
                .setCallType(type)
                .setRedemptionYield(decimal(yield))
                .build();
    }

    /** Golden cb7: yields 6.257405%, 5.694154%, 5.53459%, 5.722651% as 0-1 decimals. */
    private static final List<CallYieldProto> CB7 = List.of(
            entry(date(2027, 12, 15), "103.5", CallTypeProto.ONE_TIME, "0.06257405"),
            entry(date(2028, 12, 15), "101.75", CallTypeProto.ONE_TIME, "0.05694154"),
            entry(date(2029, 12, 15), "100", CallTypeProto.ONE_TIME, "0.0553459"),
            entry(date(2030, 6, 15), "100", CallTypeProto.UNKNOWN_CALL_TYPE, "0.05722651"));

    private static final LocalDateProto MATURITY = date(2030, 6, 15);

    private static ValuationResponseProto cb7Response() {
        return ValuationResponseProto.newBuilder()
                .addMeasureResults(MeasureMapEntry.newBuilder()
                        .setMeasure(MeasureProto.YIELD_TO_WORST).setMeasureDecimalValue(decimal("0.0553459")))
                .addMeasureResults(MeasureMapEntry.newBuilder()
                        .setMeasure(MeasureProto.YIELD_TO_NEXT_CALL).setMeasureDecimalValue(decimal("0.06257405")))
                .addAllCallYields(CB7)
                .setYieldToWorstDate(date(2029, 12, 15))
                .setSummary(SummaryProto.newBuilder()
                        .addWarnings(WarningProto.newBuilder().setCode(ErrorCode.NO_CALL_AFTER_SETTLEMENT)))
                .build();
    }

    @Test
    void measureAndErrorCodeNumbers() {
        assertEquals(33, MeasureProto.YIELD_TO_WORST.getNumber());
        assertEquals(34, MeasureProto.YIELD_TO_NEXT_CALL.getNumber());
        assertEquals(MeasureProto.TAX_PROFIT_LOSS, MeasureProto.forNumber(32));
        assertNull(MeasureProto.forNumber(31));
        assertEquals(2, ErrorCode.CALLABLE_WITHOUT_SCHEDULE.getNumber());
        assertEquals(3, ErrorCode.NO_CALL_AFTER_SETTLEMENT.getNumber());
    }

    @Test
    void fieldNumbersAreFixed() {
        List<String> fields = CallYieldProto.getDescriptor().getFields().stream()
                .map(f -> f.getNumber() + " " + f.getName())
                .collect(Collectors.toList());
        assertEquals(List.of("1 redemption_date", "2 price", "3 call_type", "4 redemption_yield"), fields);
        assertSame(CallTypeProto.getDescriptor(),
                CallYieldProto.getDescriptor().findFieldByNumber(3).getEnumType());

        FieldDescriptor callYields = ValuationResponseProto.getDescriptor().findFieldByNumber(70);
        assertEquals("call_yields", callYields.getName());
        assertTrue(callYields.isRepeated());
        assertSame(CallYieldProto.getDescriptor(), callYields.getMessageType());
        FieldDescriptor worstDate = ValuationResponseProto.getDescriptor().findFieldByNumber(71);
        assertEquals("yield_to_worst_date", worstDate.getName());
        assertSame(LocalDateProto.getDescriptor(), worstDate.getMessageType());
    }

    @Test
    void cb7CallYieldsRoundTripInOrderWithMaturityLast() throws InvalidProtocolBufferException {
        ValuationResponseProto response = cb7Response();
        ValuationResponseProto parsed = ValuationResponseProto.parseFrom(response.toByteArray());
        assertEquals(response, parsed);

        assertEquals(4, parsed.getCallYieldsCount());
        String[] dates = {"2027-12-15", "2028-12-15", "2029-12-15", "2030-06-15"};
        String[] prices = {"103.5", "101.75", "100", "100"};
        CallTypeProto[] types = {CallTypeProto.ONE_TIME, CallTypeProto.ONE_TIME, CallTypeProto.ONE_TIME,
                CallTypeProto.UNKNOWN_CALL_TYPE};
        String[] yields = {"0.06257405", "0.05694154", "0.0553459", "0.05722651"};
        for (int i = 0; i < 4; i++) {
            CallYieldProto e = parsed.getCallYields(i);
            LocalDateProto d = e.getRedemptionDate();
            assertEquals(dates[i], String.format("%04d-%02d-%02d", d.getYear(), d.getMonth(), d.getDay()), "date " + i);
            assertEquals(prices[i], text(e.getPrice()), "price " + i);
            assertEquals(types[i], e.getCallType(), "call_type " + i);
            assertEquals(yields[i], text(e.getRedemptionYield()), "redemption_yield " + i);
        }
        assertEquals(MATURITY, parsed.getCallYields(parsed.getCallYieldsCount() - 1).getRedemptionDate());

        assertTrue(parsed.hasYieldToWorstDate());
        assertEquals(date(2029, 12, 15), parsed.getYieldToWorstDate());
        assertEquals(ErrorCode.NO_CALL_AFTER_SETTLEMENT, parsed.getSummary().getWarnings(0).getCode());
    }

    @Test
    void callableWithoutScheduleResponseRoundTrips() throws InvalidProtocolBufferException {
        ValuationResponseProto response = ValuationResponseProto.newBuilder()
                .setSummary(SummaryProto.newBuilder().addErrors(ErrorProto.newBuilder()
                        .setCode(ErrorCode.CALLABLE_WITHOUT_SCHEDULE)
                        .setDetail(Message.newBuilder()
                                .setMessageForDeveloper("callable bond has no usable call schedule"))))
                .build();
        ValuationResponseProto parsed = ValuationResponseProto.parseFrom(response.toByteArray());
        assertEquals(1, parsed.getSummary().getErrorsCount());
        assertEquals(ErrorCode.CALLABLE_WITHOUT_SCHEDULE, parsed.getSummary().getErrors(0).getCode());
        assertEquals(0, parsed.getCallYieldsCount());
        assertEquals(0, parsed.getMeasureResultsCount());
        assertFalse(parsed.hasYieldToWorstDate());
    }
}
