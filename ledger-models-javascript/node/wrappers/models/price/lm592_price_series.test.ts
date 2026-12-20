/**
 * LM-592: the price-series request, valuation input and response round-trip
 * unchanged. Tolerance is zero: decoded equals the original, decimal scale
 * included. Parity with Java PriceSeriesRoundtripTest, Python
 * test_lm592_price_series.py and Rust price_series_roundtrip_test.rs.
 */
import { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';
import {
  PriceSeriesBasisProto, PriceSeriesPointProto, PriceSeriesProto,
} from '../../../fintekkers/models/price/price_series_pb';
import { DividendProto, DividendTypeProto } from '../../../fintekkers/models/security/corporate_action/dividend_pb';
import { SplitProto } from '../../../fintekkers/models/security/corporate_action/split_pb';
import { SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import { ObjectTypeProto } from '../../../fintekkers/models/util/object_type_pb';
import { UUIDProto } from '../../../fintekkers/models/util/uuid_pb';
import { PriceSeriesRequestProto } from '../../../fintekkers/requests/price/price_series_request_pb';
import { PriceSeriesResponseProto } from '../../../fintekkers/requests/price/price_series_response_pb';
import { PriceSeriesInputProto } from '../../../fintekkers/requests/valuation/price_series_input_pb';
import { readType, stampOwn } from '../../util/object-types';
import { decodeDecimal, encodeDecimal, parseDecimalString, toCanonicalString } from '../utils/decimal';
import { UUID } from '../utils/uuid';

const BASES = [PriceSeriesBasisProto.RAW, PriceSeriesBasisProto.PRICE_RETURN, PriceSeriesBasisProto.TOTAL_RETURN];

function uuid(text: string): UUIDProto {
  return new UUIDProto().setRawUuid(new Uint8Array(UUID.fromString(text)));
}

const SECURITY = '5f0c6a1e-3b8d-4c2a-9e47-1d2b3c4d5e6f';

function asOf(): LocalTimestampProto {
  return new LocalTimestampProto()
    .setTimestamp(new Timestamp().setSeconds(1709683200).setNanos(500))
    .setTimeZone('America/New_York');
}

function day(d: number): LocalDateProto {
  return new LocalDateProto().setYear(2024).setMonth(3).setDay(d);
}

function decimal(text: string) {
  return encodeDecimal(parseDecimalString(text));
}

function point(d: number, value: string): PriceSeriesPointProto {
  return new PriceSeriesPointProto().setDate(day(d)).setValue(decimal(value));
}

function request(): PriceSeriesRequestProto {
  return stampOwn(new PriceSeriesRequestProto()
    .setSecurityId(uuid(SECURITY)).setStartDate(day(1)).setEndDate(day(5))
    .setBasesList(BASES).setAsOf(asOf()));
}

function input(): PriceSeriesInputProto {
  const dividend = new DividendProto()
    .setUuid(uuid('00000000-0000-0000-0000-000000000001')).setAsOf(asOf())
    .setSecurityId(uuid(SECURITY)).setExDate(day(5)).setPayDate(day(20))
    .setAmount(decimal('0.50'))
    .setSettlementCurrency(new SecurityProto().setIsLink(true).setUuid(uuid('00000000-0000-0000-0000-000000000002')))
    .setDividendType(DividendTypeProto.REGULAR);
  const split = new SplitProto()
    .setUuid(uuid('00000000-0000-0000-0000-000000000003')).setAsOf(asOf())
    .setSecurityId(uuid(SECURITY)).setExDate(day(4))
    .setFromQuantity(decimal('1')).setToQuantity(decimal('2'));
  return stampOwn(new PriceSeriesInputProto()
    .setSecurityId(uuid(SECURITY)).setStartDate(day(1)).setEndDate(day(5))
    .setBasesList(BASES).setAsOf(asOf())
    .setClosesList([point(1, '100.00'), point(4, '50.50'), point(5, '51.00')])
    .setDividendsList([dividend]).setSplitsList([split]));
}

function series(basis: PriceSeriesBasisProto, values: [string, string, string]): PriceSeriesProto {
  return new PriceSeriesProto().setBasis(basis)
    .setPointsList([point(1, values[0]), point(4, values[1]), point(5, values[2])]);
}

function response(): PriceSeriesResponseProto {
  return stampOwn(new PriceSeriesResponseProto().setSecurityId(uuid(SECURITY)).setSeriesList([
    series(PriceSeriesBasisProto.RAW, ['100.00', '50.50', '51.00']),
    series(PriceSeriesBasisProto.PRICE_RETURN, ['50.000000', '50.50', '51.000000']),
    series(PriceSeriesBasisProto.TOTAL_RETURN, ['50.000000', '50.500000', '51.500000']),
  ]));
}

const BASIS_NAMES = Object.fromEntries(Object.entries(PriceSeriesBasisProto).map(([k, v]) => [v, k]));

describe('LM-592 price series round-trip', () => {
  it('request round-trips unchanged', () => {
    const original = request();
    const decoded = PriceSeriesRequestProto.deserializeBinary(original.serializeBinary());
    expect(decoded.toObject()).toEqual(original.toObject());
    expect(decoded.serializeBinary()).toEqual(original.serializeBinary());
    expect(readType(decoded)).toBe(ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_REQUEST);
    expect(decoded.getBasesList()).toEqual(BASES);
  });

  it('input round-trips with a real dividend and split', () => {
    const original = input();
    const decoded = PriceSeriesInputProto.deserializeBinary(original.serializeBinary());
    expect(decoded.toObject()).toEqual(original.toObject());
    expect(decoded.serializeBinary()).toEqual(original.serializeBinary());
    expect(readType(decoded)).toBe(ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_INPUT);
    // All three packed enum values decode (the compile.sh readPackableEnumInto patch).
    expect(decoded.getBasesList()).toEqual(BASES);
    expect(decoded.getDividendsList()).toHaveLength(1);
    expect(decoded.getDividendsList()[0].toObject()).not.toEqual(new DividendProto().toObject());
    expect(toCanonicalString(decodeDecimal(decoded.getDividendsList()[0].getAmount()!))).toBe('0.50');
    expect(decoded.getSplitsList()).toHaveLength(1);
    expect(decoded.getSplitsList()[0].toObject()).not.toEqual(new SplitProto().toObject());
    expect(toCanonicalString(decodeDecimal(decoded.getSplitsList()[0].getToQuantity()!))).toBe('2');
  });

  it('response round-trips with one series per basis', () => {
    const original = response();
    const decoded = PriceSeriesResponseProto.deserializeBinary(original.serializeBinary());
    expect(decoded.toObject()).toEqual(original.toObject());
    expect(decoded.serializeBinary()).toEqual(original.serializeBinary());
    expect(readType(decoded)).toBe(ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_RESPONSE);

    expect(decoded.getSeriesList().map((s) => s.getBasis())).toEqual(BASES);
    const byBasis = new Map(decoded.getSeriesList().map((s) => [BASIS_NAMES[s.getBasis()], s]));
    expect([...byBasis.keys()].sort()).toEqual(['PRICE_RETURN', 'RAW', 'TOTAL_RETURN']);
    for (const s of byBasis.values()) {
      expect(s.getPointsList().length).toBeGreaterThanOrEqual(2);
    }

    // 50.50 keeps scale 2 after decoding.
    const raw = byBasis.get('RAW')!.getPointsList()[1];
    expect(raw.getValue()!.getScale()).toBe(2);
    expect(toCanonicalString(decodeDecimal(raw.getValue()!))).toBe('50.50');
    expect(raw.getDate()!.toObject()).toEqual({ year: 2024, month: 3, day: 4 });
  });
});
