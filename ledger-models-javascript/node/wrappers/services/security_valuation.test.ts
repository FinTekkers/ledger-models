/**
 * LM-704: Security.GetValuation, SecurityValuationRequestProto and
 * SecurityValuationResponseProto. The messages round-trip unchanged, with
 * both stored prices set and with both unset; unset reads back absent
 * (has* is false), never a default PriceProto. The generated typings and
 * stubs carry getValuation as a unary call: the generated SecurityClient
 * calls an in-memory Security server on 127.0.0.1, never the live broker or
 * ledger. Parity with Java SecurityValuationRoundtripTest, Python
 * test_lm704_security_valuation.py and Rust security_valuation_roundtrip_test.rs.
 *
 * Lives directly under services/: jest.config.js skips tests in
 * services/<name>/ folders (they need live services).
 */
import * as grpc from '@grpc/grpc-js';
import { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';
import { MeasureProto } from '../../fintekkers/models/position/measure_pb';
import { MeasureMapEntry } from '../../fintekkers/models/position/position_util_pb';
import { PriceProto } from '../../fintekkers/models/price/price_pb';
import { SecurityProto } from '../../fintekkers/models/security/security_pb';
import { LocalDateProto } from '../../fintekkers/models/util/local_date_pb';
import { LocalTimestampProto } from '../../fintekkers/models/util/local_timestamp_pb';
import { ObjectTypeProto } from '../../fintekkers/models/util/object_type_pb';
import { UUIDProto } from '../../fintekkers/models/util/uuid_pb';
import { SecurityValuationRequestProto } from '../../fintekkers/requests/security/security_valuation_request_pb';
import { SecurityValuationResponseProto } from '../../fintekkers/requests/security/security_valuation_response_pb';
import { SummaryProto } from '../../fintekkers/requests/util/errors/summary_pb';
import { OptionInputsUsedProto, ValuationResponseProto } from '../../fintekkers/requests/valuation/valuation_response_pb';
import {
  ISecurityServer, SecurityClient, SecurityService as SecurityServiceDefinition,
} from '../../fintekkers/services/security-service/security_service_grpc_pb';
import { decodeDecimal, encodeDecimal, parseDecimalString, toCanonicalString } from '../models/utils/decimal';
import { UUID } from '../models/utils/uuid';
import { readType, stampOwn } from '../util/object-types';

const OPTION = new UUID(UUID.fromString('7a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d')).toUUIDProto();
const UNDERLIER = new UUID(UUID.fromString('00000000-0000-0000-0000-000000000003')).toUUIDProto();
const MEASURES = [MeasureProto.MARKET_VALUE, MeasureProto.DELTA, MeasureProto.GAMMA];

function at(seconds: number): LocalTimestampProto {
  return new LocalTimestampProto().setTimestamp(new Timestamp().setSeconds(seconds)).setTimeZone('America/New_York');
}

const VALUATION_SECONDS = 1798934400;
const PRICE_SECONDS = 1798848000;

function request(): SecurityValuationRequestProto {
  return stampOwn(new SecurityValuationRequestProto()
    .setSecurityId(OPTION).setAsofDatetime(at(VALUATION_SECONDS)).setMeasuresList(MEASURES));
}

/** A stored price whose security is a link: is_link and uuid only. */
function storedPrice(security: UUIDProto, value: string): PriceProto {
  return new PriceProto().setAsOf(at(PRICE_SECONDS)).setPrice(encodeDecimal(parseDecimalString(value)))
    .setSecurity(new SecurityProto().setIsLink(true).setUuid(security));
}

function responseWithPrices(): SecurityValuationResponseProto {
  const valuation = stampOwn(new ValuationResponseProto()
    .setMeasureResultsList([new MeasureMapEntry().setMeasure(MeasureProto.DELTA)
      .setMeasureDecimalValue(encodeDecimal(parseDecimalString('0.54')))])
    .setSummary(new SummaryProto())
    .setOptionInputsUsed(new OptionInputsUsedProto()
      .setPriceDate(new LocalDateProto().setYear(2026).setMonth(12).setDay(24))));
  return stampOwn(new SecurityValuationResponseProto()
    .setValuation(valuation)
    .setSecurityPrice(storedPrice(OPTION, '1.42'))
    .setUnderlierPrice(storedPrice(UNDERLIER, '265.10')));
}

function canonical(price: PriceProto | undefined): string {
  return toCanonicalString(decodeDecimal(price!.getPrice()!));
}

describe('LM-704 round-trips (metric 1)', () => {
  test('the request round-trips unchanged', () => {
    const original = request();
    const decoded = SecurityValuationRequestProto.deserializeBinary(original.serializeBinary());
    expect(decoded.toObject()).toEqual(original.toObject());
    expect(readType(decoded)).toBe(ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_REQUEST);
    expect(decoded.getSecurityId()!.getRawUuid_asB64()).toBe(OPTION.getRawUuid_asB64());
    expect(decoded.getAsofDatetime()!.getTimestamp()!.getSeconds()).toBe(VALUATION_SECONDS);
    expect(decoded.getMeasuresList()).toEqual(MEASURES);
  });

  test('a response with both prices round-trips unchanged', () => {
    const original = responseWithPrices();
    const decoded = SecurityValuationResponseProto.deserializeBinary(original.serializeBinary());
    expect(decoded.toObject()).toEqual(original.toObject());
    expect(readType(decoded)).toBe(ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_RESPONSE);
    expect(decoded.hasSecurityPrice()).toBe(true);
    expect(decoded.hasUnderlierPrice()).toBe(true);
    expect(canonical(decoded.getSecurityPrice())).toBe('1.42');
    expect(canonical(decoded.getUnderlierPrice())).toBe('265.10');
    expect(decoded.getSecurityPrice()!.getAsOf()!.getTimestamp()!.getSeconds()).toBe(PRICE_SECONDS);
    const link = decoded.getUnderlierPrice()!.getSecurity()!;
    expect(link.getIsLink()).toBe(true);
    expect(link.getUuid()!.getRawUuid_asB64()).toBe(UNDERLIER.getRawUuid_asB64());
    expect(decoded.getValuation()!.getMeasureResultsList().map(m => m.getMeasure())).toEqual([MeasureProto.DELTA]);
  });

  test('a response with both prices unset reads them back absent', () => {
    const original = stampOwn(new SecurityValuationResponseProto());
    const decoded = SecurityValuationResponseProto.deserializeBinary(original.serializeBinary());
    expect(decoded.toObject()).toEqual(original.toObject());
    expect(readType(decoded)).toBe(ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_RESPONSE);
    expect(decoded.hasSecurityPrice()).toBe(false);
    expect(decoded.hasUnderlierPrice()).toBe(false);
    expect(decoded.hasValuation()).toBe(false);
    expect(decoded.getSecurityPrice()).toBeUndefined();
    expect(decoded.getUnderlierPrice()).toBeUndefined();
  });
});

describe('LM-704 Security.GetValuation (metric 2)', () => {
  test('the service definition declares a unary GetValuation with the new types', () => {
    // Typed through the .d.ts: this fails to compile if the declaration is
    // missing or its path or stream flags change.
    const definition: {
      path: '/fintekkers.services.security_service.Security/GetValuation';
      requestStream: false;
      responseStream: false;
      requestSerialize: grpc.serialize<SecurityValuationRequestProto>;
      responseDeserialize: grpc.deserialize<SecurityValuationResponseProto>;
    } = SecurityServiceDefinition.getValuation;
    expect(definition.path).toBe('/fintekkers.services.security_service.Security/GetValuation');
    expect(definition.requestStream).toBe(false);
    expect(definition.responseStream).toBe(false);
    const bytes = Buffer.from(request().serializeBinary());
    expect(definition.requestSerialize(request())).toEqual(bytes);
    const response = responseWithPrices();
    expect(definition.responseDeserialize(Buffer.from(response.serializeBinary())).toObject()).toEqual(response.toObject());
  });

  test('the generated client calls getValuation on a server typed by ISecurityServer', async () => {
    const received: SecurityValuationRequestProto[] = [];
    const getValuation: ISecurityServer['getValuation'] = (call, callback) => {
      received.push(call.request);
      callback(null, stampOwn(new SecurityValuationResponseProto().setSecurityPrice(storedPrice(OPTION, '1.42'))));
    };
    const server = new grpc.Server();
    const port = await new Promise<number>((resolve, reject) => {
      server.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(), (err, p) => (err ? reject(err) : resolve(p)));
    });
    server.addService(SecurityServiceDefinition, { getValuation });
    // grpc-js 1.8 (this package's lockfile) serves only after start().
    server.start();
    const client = new SecurityClient(`127.0.0.1:${port}`, grpc.credentials.createInsecure());
    try {
      const response = await new Promise<SecurityValuationResponseProto>((resolve, reject) => {
        client.getValuation(request(), (err, res) => (err ? reject(err) : resolve(res)));
      });
      expect(received.map(r => r.toObject())).toEqual([request().toObject()]);
      expect(readType(response)).toBe(ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_RESPONSE);
      expect(response.hasSecurityPrice()).toBe(true);
      expect(response.hasUnderlierPrice()).toBe(false);
      expect(response.hasValuation()).toBe(false);
    } finally {
      client.close();
      await new Promise<void>(resolve => server.tryShutdown(() => resolve()));
    }
  });
});
