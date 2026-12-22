/**
 * LM-636: ValuationService through the real gRPC client, with an API key,
 * against an in-memory Valuation server on 127.0.0.1 (valuation_fake_server.ts).
 * Never the live broker or valuation-service.
 *
 * Golden case (Quant sub-step): the wrapper does no maths, so the check is
 * that one fixed ValuationRequestProto arrives byte for byte as the committed
 * GOLDEN_HEX. Its inputs are test-fixtures/product-inputs/bond.json's.
 *
 * Lives directly under services/: jest.config.js skips tests in
 * services/<name>/ folders (they need live services).
 */
import * as grpc from '@grpc/grpc-js';
import { MeasureProto } from '../../fintekkers/models/position/measure_pb';
import { PositionProto } from '../../fintekkers/models/position/position_pb';
import { PriceSeriesBasisProto } from '../../fintekkers/models/price/price_series_pb';
import { LocalTimestampProto } from '../../fintekkers/models/util/local_timestamp_pb';
import { ObjectTypeProto } from '../../fintekkers/models/util/object_type_pb';
import { CurveRequestProto } from '../../fintekkers/requests/valuation/curve_request_pb';
import { PriceSeriesInputProto } from '../../fintekkers/requests/valuation/price_series_input_pb';
import { ProductInput } from '../../fintekkers/requests/valuation/product_inputs_pb';
import { ValuationRequestProto } from '../../fintekkers/requests/valuation/valuation_request_pb';
import { ValuationRequests } from '../requests/valuation/ValuationRequests';
import { UUID } from '../models/utils/uuid';
import { stampOwn } from '../util/object-types';
import { ValuationService } from './valuation-service/ValuationService';
import { FakeValuationServer } from './valuation_fake_server';

const KEY = 'test-key';

// bond.json's typed asof and position, and its bond ProductInput for
// security 00000000-0000-0000-0000-000000000001.
const ASOF_HEX = '0a06088080bfd6061210416d65726963612f4e65775f596f726b';
const POSITION_HEX = '5801a20107080112035a0164';
const PRODUCT_INPUT_HEX = '0a500a462a120a10000000000000000000000000000000015002620746697874757265c20c240a065a0201a96002100118022a045a0203e8320708e80f1001180f3a0708f20f1001180f12065a0226f76002';
const SECURITY_UUID = '00000000-0000-0000-0000-000000000001';
const MEASURES = [MeasureProto.MARKET_VALUE, MeasureProto.YIELD_TO_MATURITY];

/** ValuationRequests.typed(ASOF, PRODUCT_INPUT, POSITION, MEASURES), serialized. Committed, never rebuilt here. */
const GOLDEN_HEX =
  '08840112021801f201020207aa010c5801a20107080112035a0164ba011a0a06088080bfd6061210416d65726963612f4e65775f596f726b'
  + 'b204520a500a462a120a10000000000000000000000000000000015002620746697874757265c20c240a065a0201a96002100118022a045a'
  + '0203e8320708e80f1001180f3a0708f20f1001180f12065a0226f76002';

// Every variable the VALUATION address lookup reads; each test sets only the fake's.
const LOOKUP_VARS = ['BROKER_HOST', 'API_URL', 'VALUATION_SERVICE_HOST', 'VALUATION_SERVICE_PORT'];
let saved: Array<string | undefined>;
let fake: FakeValuationServer;

const bytes = (hex: string): Uint8Array => Uint8Array.from(Buffer.from(hex, 'hex'));
const hexOf = (b: Uint8Array): string => Buffer.from(b).toString('hex');

function setEnv(name: string, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

function goldenRequest(): ValuationRequestProto {
  return ValuationRequests.typed(LocalTimestampProto.deserializeBinary(bytes(ASOF_HEX)),
    ProductInput.deserializeBinary(bytes(PRODUCT_INPUT_HEX)), PositionProto.deserializeBinary(bytes(POSITION_HEX)), MEASURES);
}

beforeEach(async () => {
  saved = LOOKUP_VARS.map(k => process.env[k]);
  LOOKUP_VARS.forEach(k => setEnv(k, undefined));
  fake = await FakeValuationServer.start();
  setEnv('VALUATION_SERVICE_HOST', '127.0.0.1');
  setEnv('VALUATION_SERVICE_PORT', String(fake.port));
});

afterEach(async () => {
  await fake.stop();
  LOOKUP_VARS.forEach((k, i) => setEnv(k, saved[i]));
  jest.restoreAllMocks();
});

describe('ValuationService', () => {
  test('runValuation sends the measures, the security and x-api-key', async () => {
    const response = await new ValuationService(KEY).runValuation(goldenRequest());

    expect(response.getObjectType()).toBe(ObjectTypeProto.OBJECT_TYPE_VALUATION_RESPONSE);
    expect(fake.calls.map(c => c.rpc)).toEqual(['RunValuation']);
    const received = ValuationRequestProto.deserializeBinary(fake.calls[0].bytes);
    expect(received.getMeasuresList()).toEqual(MEASURES);
    const security = received.getProductInput()!.getBond()!.getSecurity()!;
    expect(UUID.fromUUIDProto(security.getUuid())!.toString()).toBe(SECURITY_UUID);
    expect(received.hasPositionInput()).toBe(true);
    expect(fake.calls[0].metadata.get('x-api-key')).toEqual([KEY]);
  });

  test('golden case: the request arrives byte for byte as the committed literal', async () => {
    await new ValuationService(KEY).runValuation(goldenRequest());

    expect(fake.calls).toHaveLength(1);
    expect(hexOf(fake.calls[0].bytes)).toBe(GOLDEN_HEX);
  });

  test('runPriceSeries reaches RunPriceSeries with x-api-key', async () => {
    const input = stampOwn(new PriceSeriesInputProto())
      .setSecurityId(new UUID(UUID.fromString(SECURITY_UUID)).toUUIDProto())
      .setBasesList([PriceSeriesBasisProto.RAW]);

    const response = await new ValuationService(KEY).runPriceSeries(input);

    expect(response.getObjectType()).toBe(ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_RESPONSE);
    expect(fake.calls.map(c => c.rpc)).toEqual(['RunPriceSeries']);
    expect(hexOf(fake.calls[0].bytes)).toBe(hexOf(input.serializeBinary()));
    expect(fake.calls[0].metadata.get('x-api-key')).toEqual([KEY]);
  });

  test('runCurve reaches RunCurve with x-api-key', async () => {
    const request = stampOwn(new CurveRequestProto())
      .setAsofDatetime(LocalTimestampProto.deserializeBinary(bytes(ASOF_HEX)));

    const response = await new ValuationService(KEY).runCurve(request);

    expect(response.getObjectType()).toBe(ObjectTypeProto.OBJECT_TYPE_CURVE_RESPONSE);
    expect(fake.calls.map(c => c.rpc)).toEqual(['RunCurve']);
    expect(hexOf(fake.calls[0].bytes)).toBe(hexOf(request.serializeBinary()));
    expect(fake.calls[0].metadata.get('x-api-key')).toEqual([KEY]);
  });

  test('a failed runValuation never puts the key in the error or the console', async () => {
    fake.failWith = grpc.status.UNAVAILABLE;
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const)
      .map(level => jest.spyOn(console, level).mockImplementation(() => undefined));

    const err = await new ValuationService(KEY).runValuation(goldenRequest())
      .then(() => { throw new Error('expected a failure'); }, (e: grpc.ServiceError) => e);

    expect(err.code).toBe(grpc.status.UNAVAILABLE);
    expect(fake.calls[0].metadata.get('x-api-key')).toEqual([KEY]);
    expect(err.message).not.toContain(KEY);
    expect(JSON.stringify(err)).not.toContain(KEY);
    for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain(KEY);
  });
});
