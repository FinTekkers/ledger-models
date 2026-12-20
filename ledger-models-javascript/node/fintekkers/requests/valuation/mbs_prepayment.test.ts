/**
 * LM-597 — MbsInput psa_speed_override = 10 and model_yield = 11, and
 * ValuationResponseProto psa_speed_used = 90, all DecimalValueProto. WAL is
 * LM-595's WEIGHTED_AVERAGE_LIFE: MeasureProto has exactly one average-life
 * measure. The wrapper builder never sets the new inputs (no default speed).
 * Parity with Python test_lm597_mbs_prepayment.py, Java
 * MbsPrepaymentInputsRoundtripTest and Rust mbs_prepayment_roundtrip_test.rs.
 *
 * google-protobuf has no runtime descriptors, so field numbers and types are
 * read from the wire: a message with one field set encodes as that field's
 * tag, and its payload decodes as a DecimalValueProto.
 */

import * as jspb from 'google-protobuf';
import { CostBasisInput, MbsInput, ProductInput } from './product_inputs_pb';
import { ValuationResponseProto } from './valuation_response_pb';
import { MeasureProto } from '../../../fintekkers/models/position/measure_pb';
import { PriceProto } from '../../../fintekkers/models/price/price_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { MbsExtensionProto, SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { DecimalValueProto } from '../../../fintekkers/models/util/decimal_value_pb';
import { forSecurity } from '../../../wrappers/models/security/product_inputs';
import { decodeDecimal, encodeDecimal, parseDecimalString, toCanonicalString } from '../../../wrappers/models/utils/decimal';

const DELIMITED = 2;

function decimal(value: string): DecimalValueProto {
    return encodeDecimal(parseDecimalString(value));
}

function text(d: DecimalValueProto | undefined): string {
    expect(d).toBeDefined();
    return toCanonicalString(decodeDecimal(d!));
}

function mbsSecurity(): SecurityProto {
    return new SecurityProto()
        .setProductType(ProductTypeProto.MORTGAGE_BACKED)
        .setMbsExtension(new MbsExtensionProto().setPoolNumber('FN AS1234').setCurrentFactor(decimal('0.8125')));
}

/** The number of the one field in bytes; asserts it is length-delimited and its payload is a DecimalValueProto. */
function onlyDecimalField(bytes: Uint8Array, value: string): number {
    const reader = new jspb.BinaryReader(bytes);
    expect(reader.nextField()).toBe(true);
    const number = reader.getFieldNumber();
    expect(reader.getWireType()).toBe(DELIMITED);
    expect(text(DecimalValueProto.deserializeBinary(reader.readBytes()))).toBe(value);
    expect(reader.nextField()).toBe(false);
    return number;
}

// ---------- metric 1: both inputs round-trip, numbered in 10-19 ----------

test('MbsInput psa_speed_override and model_yield round-trip and are numbered 10-19', () => {
    const original = new ProductInput().setMbs(new MbsInput()
        .setSecurity(mbsSecurity())
        .setCleanPrice(decimal('101.5'))
        .setPsaSpeedOverride(decimal('150'))
        .setModelYield(decimal('0.045')));

    const parsed = ProductInput.deserializeBinary(original.serializeBinary());

    expect(text(parsed.getMbs()!.getPsaSpeedOverride())).toBe('150');
    expect(text(parsed.getMbs()!.getModelYield())).toBe('0.045');
    expect(parsed.toObject()).toEqual(original.toObject());
    const speed = onlyDecimalField(new MbsInput().setPsaSpeedOverride(decimal('150')).serializeBinary(), '150');
    const yld = onlyDecimalField(new MbsInput().setModelYield(decimal('0.045')).serializeBinary(), '0.045');
    expect(speed).toBeGreaterThanOrEqual(10);
    expect(speed).toBeLessThanOrEqual(19);
    expect(yld).toBeGreaterThanOrEqual(10);
    expect(yld).toBeLessThanOrEqual(19);
});

// ---------- R3: exact numbers and types; existing numbers unchanged ----------

test('new fields are DecimalValueProto at 10, 11 and 90', () => {
    expect(onlyDecimalField(new MbsInput().setPsaSpeedOverride(decimal('150')).serializeBinary(), '150')).toBe(10);
    expect(onlyDecimalField(new MbsInput().setModelYield(decimal('0.045')).serializeBinary(), '0.045')).toBe(11);
    expect(onlyDecimalField(new ValuationResponseProto().setPsaSpeedUsed(decimal('150')).serializeBinary(), '150'))
        .toBe(90);
});

test('MbsInput security = 1, clean_price = 2 and cost_basis = 20 are unchanged', () => {
    expect(onlyDecimalField(new MbsInput().setCleanPrice(decimal('101.5')).serializeBinary(), '101.5')).toBe(2);
    const fields = (m: MbsInput): number[] => {
        const reader = new jspb.BinaryReader(m.serializeBinary());
        const out: number[] = [];
        while (reader.nextField()) {
            out.push(reader.getFieldNumber());
            reader.skipField();
        }
        return out;
    };
    expect(fields(new MbsInput().setSecurity(new SecurityProto()))).toEqual([1]);
    expect(fields(new MbsInput().setCostBasis(new CostBasisInput()))).toEqual([20]);
    expect(Object.keys(new MbsInput().toObject()).sort())
        .toEqual(['cleanPrice', 'costBasis', 'modelYield', 'psaSpeedOverride', 'security']);
});

// ---------- metric 2: psa_speed_used round-trips unchanged ----------

test('ValuationResponseProto psa_speed_used round-trips unchanged', () => {
    const original = new ValuationResponseProto().setPsaSpeedUsed(decimal('150'));

    const parsed = ValuationResponseProto.deserializeBinary(original.serializeBinary());

    expect(parsed.hasPsaSpeedUsed()).toBe(true);
    expect(text(parsed.getPsaSpeedUsed())).toBe('150');
    expect(parsed.toObject()).toEqual(original.toObject());
});

// ---------- R4: unset stays unset (no default speed or yield) ----------

test('the mbs builder leaves psa_speed_override and model_yield unset', () => {
    const out = forSecurity(mbsSecurity(), new PriceProto().setPrice(decimal('101.5')));

    const parsed = ProductInput.deserializeBinary(out.serializeBinary());

    expect(parsed.getInputCase()).toBe(ProductInput.InputCase.MBS);
    expect(text(parsed.getMbs()!.getCleanPrice())).toBe('101.5');
    expect(parsed.getMbs()!.hasPsaSpeedOverride()).toBe(false);
    expect(parsed.getMbs()!.hasModelYield()).toBe(false);
});

test('a fresh ValuationResponseProto has no psa_speed_used', () => {
    const parsed = ValuationResponseProto.deserializeBinary(new ValuationResponseProto().serializeBinary());

    expect(parsed.hasPsaSpeedUsed()).toBe(false);
});

// ---------- metric 3 + R5: WAL is LM-595's WEIGHTED_AVERAGE_LIFE ----------

test('MeasureProto has exactly one average-life measure, WEIGHTED_AVERAGE_LIFE', () => {
    const names = Object.keys(MeasureProto).filter((n) => n.includes('AVERAGE_LIFE') || n.includes('WAL'));
    expect(names).toEqual(['WEIGHTED_AVERAGE_LIFE']);
});
