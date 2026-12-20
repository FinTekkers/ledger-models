"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * LM-592: the price-series request, valuation input and response round-trip
 * unchanged. Tolerance is zero: decoded equals the original, decimal scale
 * included. Parity with Java PriceSeriesRoundtripTest, Python
 * test_lm592_price_series.py and Rust price_series_roundtrip_test.rs.
 */
const timestamp_pb_1 = require("google-protobuf/google/protobuf/timestamp_pb");
const price_series_pb_1 = require("../../../fintekkers/models/price/price_series_pb");
const dividend_pb_1 = require("../../../fintekkers/models/security/corporate_action/dividend_pb");
const split_pb_1 = require("../../../fintekkers/models/security/corporate_action/split_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const local_timestamp_pb_1 = require("../../../fintekkers/models/util/local_timestamp_pb");
const object_type_pb_1 = require("../../../fintekkers/models/util/object_type_pb");
const uuid_pb_1 = require("../../../fintekkers/models/util/uuid_pb");
const price_series_request_pb_1 = require("../../../fintekkers/requests/price/price_series_request_pb");
const price_series_response_pb_1 = require("../../../fintekkers/requests/price/price_series_response_pb");
const price_series_input_pb_1 = require("../../../fintekkers/requests/valuation/price_series_input_pb");
const object_types_1 = require("../../util/object-types");
const decimal_1 = require("../utils/decimal");
const uuid_1 = require("../utils/uuid");
const BASES = [price_series_pb_1.PriceSeriesBasisProto.RAW, price_series_pb_1.PriceSeriesBasisProto.PRICE_RETURN, price_series_pb_1.PriceSeriesBasisProto.TOTAL_RETURN];
function uuid(text) {
    return new uuid_pb_1.UUIDProto().setRawUuid(new Uint8Array(uuid_1.UUID.fromString(text)));
}
const SECURITY = '5f0c6a1e-3b8d-4c2a-9e47-1d2b3c4d5e6f';
function asOf() {
    return new local_timestamp_pb_1.LocalTimestampProto()
        .setTimestamp(new timestamp_pb_1.Timestamp().setSeconds(1709683200).setNanos(500))
        .setTimeZone('America/New_York');
}
function day(d) {
    return new local_date_pb_1.LocalDateProto().setYear(2024).setMonth(3).setDay(d);
}
function decimal(text) {
    return (0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(text));
}
function point(d, value) {
    return new price_series_pb_1.PriceSeriesPointProto().setDate(day(d)).setValue(decimal(value));
}
function request() {
    return (0, object_types_1.stampOwn)(new price_series_request_pb_1.PriceSeriesRequestProto()
        .setSecurityId(uuid(SECURITY)).setStartDate(day(1)).setEndDate(day(5))
        .setBasesList(BASES).setAsOf(asOf()));
}
function input() {
    const dividend = new dividend_pb_1.DividendProto()
        .setUuid(uuid('00000000-0000-0000-0000-000000000001')).setAsOf(asOf())
        .setSecurityId(uuid(SECURITY)).setExDate(day(5)).setPayDate(day(20))
        .setAmount(decimal('0.50'))
        .setSettlementCurrency(new security_pb_1.SecurityProto().setIsLink(true).setUuid(uuid('00000000-0000-0000-0000-000000000002')))
        .setDividendType(dividend_pb_1.DividendTypeProto.REGULAR);
    const split = new split_pb_1.SplitProto()
        .setUuid(uuid('00000000-0000-0000-0000-000000000003')).setAsOf(asOf())
        .setSecurityId(uuid(SECURITY)).setExDate(day(4))
        .setFromQuantity(decimal('1')).setToQuantity(decimal('2'));
    return (0, object_types_1.stampOwn)(new price_series_input_pb_1.PriceSeriesInputProto()
        .setSecurityId(uuid(SECURITY)).setStartDate(day(1)).setEndDate(day(5))
        .setBasesList(BASES).setAsOf(asOf())
        .setClosesList([point(1, '100.00'), point(4, '50.50'), point(5, '51.00')])
        .setDividendsList([dividend]).setSplitsList([split]));
}
function series(basis, values) {
    return new price_series_pb_1.PriceSeriesProto().setBasis(basis)
        .setPointsList([point(1, values[0]), point(4, values[1]), point(5, values[2])]);
}
function response() {
    return (0, object_types_1.stampOwn)(new price_series_response_pb_1.PriceSeriesResponseProto().setSecurityId(uuid(SECURITY)).setSeriesList([
        series(price_series_pb_1.PriceSeriesBasisProto.RAW, ['100.00', '50.50', '51.00']),
        series(price_series_pb_1.PriceSeriesBasisProto.PRICE_RETURN, ['50.000000', '50.50', '51.000000']),
        series(price_series_pb_1.PriceSeriesBasisProto.TOTAL_RETURN, ['50.000000', '50.500000', '51.500000']),
    ]));
}
const BASIS_NAMES = Object.fromEntries(Object.entries(price_series_pb_1.PriceSeriesBasisProto).map(([k, v]) => [v, k]));
describe('LM-592 price series round-trip', () => {
    it('request round-trips unchanged', () => {
        const original = request();
        const decoded = price_series_request_pb_1.PriceSeriesRequestProto.deserializeBinary(original.serializeBinary());
        expect(decoded.toObject()).toEqual(original.toObject());
        expect(decoded.serializeBinary()).toEqual(original.serializeBinary());
        expect((0, object_types_1.readType)(decoded)).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_REQUEST);
        expect(decoded.getBasesList()).toEqual(BASES);
    });
    it('input round-trips with a real dividend and split', () => {
        const original = input();
        const decoded = price_series_input_pb_1.PriceSeriesInputProto.deserializeBinary(original.serializeBinary());
        expect(decoded.toObject()).toEqual(original.toObject());
        expect(decoded.serializeBinary()).toEqual(original.serializeBinary());
        expect((0, object_types_1.readType)(decoded)).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_INPUT);
        // All three packed enum values decode (the compile.sh readPackableEnumInto patch).
        expect(decoded.getBasesList()).toEqual(BASES);
        expect(decoded.getDividendsList()).toHaveLength(1);
        expect(decoded.getDividendsList()[0].toObject()).not.toEqual(new dividend_pb_1.DividendProto().toObject());
        expect((0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(decoded.getDividendsList()[0].getAmount()))).toBe('0.50');
        expect(decoded.getSplitsList()).toHaveLength(1);
        expect(decoded.getSplitsList()[0].toObject()).not.toEqual(new split_pb_1.SplitProto().toObject());
        expect((0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(decoded.getSplitsList()[0].getToQuantity()))).toBe('2');
    });
    it('response round-trips with one series per basis', () => {
        const original = response();
        const decoded = price_series_response_pb_1.PriceSeriesResponseProto.deserializeBinary(original.serializeBinary());
        expect(decoded.toObject()).toEqual(original.toObject());
        expect(decoded.serializeBinary()).toEqual(original.serializeBinary());
        expect((0, object_types_1.readType)(decoded)).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_RESPONSE);
        expect(decoded.getSeriesList().map((s) => s.getBasis())).toEqual(BASES);
        const byBasis = new Map(decoded.getSeriesList().map((s) => [BASIS_NAMES[s.getBasis()], s]));
        expect([...byBasis.keys()].sort()).toEqual(['PRICE_RETURN', 'RAW', 'TOTAL_RETURN']);
        for (const s of byBasis.values()) {
            expect(s.getPointsList().length).toBeGreaterThanOrEqual(2);
        }
        // 50.50 keeps scale 2 after decoding.
        const raw = byBasis.get('RAW').getPointsList()[1];
        expect(raw.getValue().getScale()).toBe(2);
        expect((0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(raw.getValue()))).toBe('50.50');
        expect(raw.getDate().toObject()).toEqual({ year: 2024, month: 3, day: 4 });
    });
});
//# sourceMappingURL=lm592_price_series.test.js.map