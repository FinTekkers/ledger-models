"use strict";
/**
 * LM-587 — ETF look-through contract. Parity with Python
 * test_lm587_lookthrough.py, Java EtfLookthroughContractTest and Rust
 * etf_lookthrough_test.rs.
 *
 * IndexConstituentProto keeps fields 1-3 and adds shares_held = 4; a
 * composition with an ETF owner round-trips. QueryPositionRequestProto.lookthrough
 * is bool 34 and PositionProto.lookthrough is message 24; LookthroughLineKindProto
 * is 0-4. google-protobuf JS has no runtime descriptors: the field numbers and
 * wire types are checked on the wire bytes instead. With look-through unset, a
 * request, a response and an index composition serialize byte-identical to
 * main before LM-587; setting it changes the bytes. The golden cases match the
 * method in the lookthrough comment, computed with decimal.js. LM-647: every
 * constituent with a price_type holds the shares_held unit rule (PERCENTAGE:
 * shares_held = face_held ÷ 100; shares_held × price = fund_mv with no extra
 * divisor).
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const jspb = __importStar(require("google-protobuf"));
const decimal_js_1 = require("decimal.js");
const any_pb_1 = require("google-protobuf/google/protobuf/any_pb");
const timestamp_pb_1 = require("google-protobuf/google/protobuf/timestamp_pb");
const field_pb_1 = require("./field_pb");
const measure_pb_1 = require("./measure_pb");
const position_filter_pb_1 = require("./position_filter_pb");
const position_pb_1 = require("./position_pb");
const position_util_pb_1 = require("./position_util_pb");
const identifier_pb_1 = require("../security/identifier/identifier_pb");
const identifier_type_pb_1 = require("../security/identifier/identifier_type_pb");
const index_composition_pb_1 = require("../security/index_composition_pb");
const product_type_pb_1 = require("../security/product_type_pb");
const security_pb_1 = require("../security/security_pb");
const decimal_value_pb_1 = require("../util/decimal_value_pb");
const local_date_pb_1 = require("../util/local_date_pb");
const local_timestamp_pb_1 = require("../util/local_timestamp_pb");
const query_position_request_pb_1 = require("../../requests/position/query_position_request_pb");
const query_position_response_pb_1 = require("../../requests/position/query_position_response_pb");
const error_pb_1 = require("../../requests/util/errors/error_pb");
const message_pb_1 = require("../../requests/util/errors/message_pb");
const summary_pb_1 = require("../../requests/util/errors/summary_pb");
const decimal_1 = require("../../../wrappers/models/utils/decimal");
// Serialized on main at 2072cdb7, before LM-587, from the builders below
// (the same builders as test_lm587_lookthrough.py).
const REQUEST_ON_MAIN = 'a00102a80101f201020c34fa01010282020daa010a08343203455446a001018a021a0a0608808e8cd2061210416d65726963612f'
    + '4e65775f596f726b';
const RESPONSE_ON_MAIN = 'f2017450015802a2010b080212075a0303d4786002aa0150080c224c0a3c747970652e676f6f676c65617069732e636f6d2f6669'
    + '6e74656b6b6572732e6d6f64656c732e73656375726974792e536563757269747950726f746f120c5017d202072a035350593001'
    + 'b2010c5028d202072a035553443001f2017550015802a2010b080212075a030186a06002aa0151080c224d0a3c747970652e676f'
    + '6f676c65617069732e636f6d2f66696e74656b6b6572732e6d6f64656c732e73656375726974792e536563757269747950726f74'
    + '6f120d5014d202082a044141504c3001b2010c5028d202072a035553443001c2023312310801122d0a2b6e6f20686f6c64696e67'
    + '7320666f7220515151206f6e206f72206265666f726520323032362d30362d3330';
const COMPOSITION_ON_MAIN = '520c501ed202072a0353505830015a0708ea0f1006181ea2011d0a0d5014d202082a044141504c300112065a0201f460041a045a'
    + '02c350';
const GOLDEN = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../../../ledger-models-protos/fixtures/etf_lookthrough_golden_cases.json'), 'utf8'));
const hex = (bytes) => Buffer.from(bytes).toString('hex');
const unhex = (s) => new Uint8Array(Buffer.from(s, 'hex'));
// Wire types from the protobuf encoding spec. google-protobuf v4 does not
// export BinaryConstants at runtime.
const VARINT = 0;
const DELIMITED = 2;
/** [field number, wire type] of each field in bytes, in order. */
function wireFields(bytes) {
    const reader = new jspb.BinaryReader(bytes);
    const out = [];
    while (reader.nextField() && !reader.isEndGroup()) {
        out.push([reader.getFieldNumber(), reader.getWireType()]);
        reader.skipField();
    }
    return out;
}
function dec(unscaledHex, scale) {
    return new decimal_value_pb_1.DecimalValueProto().setUnscaledValue(unhex(unscaledHex)).setScale(scale);
}
function ticker(t, productType) {
    const id = new identifier_pb_1.IdentifierProto().setIdentifierValue(t).setIdentifierType(identifier_type_pb_1.IdentifierTypeProto.EXCH_TICKER);
    return new security_pb_1.SecurityProto().setProductType(productType).setIdentifiersList([id]);
}
function request() {
    const filter = new position_util_pb_1.FieldMapEntry().setField(field_pb_1.FieldProto.PRODUCT_TYPE).setStringValue('ETF')
        .setOperator(position_util_pb_1.PositionFilterOperator.EQUALS);
    return new query_position_request_pb_1.QueryPositionRequestProto()
        .setPositionType(position_pb_1.PositionTypeProto.TAX_LOT)
        .setPositionView(position_pb_1.PositionViewProto.DEFAULT_VIEW)
        .setFieldsList([field_pb_1.FieldProto.SECURITY, field_pb_1.FieldProto.PRODUCT_TYPE])
        .setMeasuresList([measure_pb_1.MeasureProto.MARKET_VALUE])
        .setFilterFields(new position_filter_pb_1.PositionFilterProto().setFiltersList([filter]))
        .setAsOf(new local_timestamp_pb_1.LocalTimestampProto()
        .setTimestamp(new timestamp_pb_1.Timestamp().setSeconds(1782777600))
        .setTimeZone('America/New_York'));
}
function row(t, productType, mvHex) {
    const security = new any_pb_1.Any();
    security.setTypeUrl('type.googleapis.com/fintekkers.models.security.SecurityProto');
    security.setValue(ticker(t, productType).serializeBinary());
    return new position_pb_1.PositionProto()
        .setPositionView(position_pb_1.PositionViewProto.DEFAULT_VIEW)
        .setPositionType(position_pb_1.PositionTypeProto.TAX_LOT)
        .setMeasuresList([new position_util_pb_1.MeasureMapEntry().setMeasure(measure_pb_1.MeasureProto.MARKET_VALUE)
            .setMeasureDecimalValue(dec(mvHex, 2))])
        .setFieldsList([new position_util_pb_1.FieldMapEntry().setField(field_pb_1.FieldProto.SECURITY).setFieldValuePacked(security)])
        .setReportingCurrency(ticker('USD', product_type_pb_1.ProductTypeProto.CURRENCY));
}
function response() {
    const warning = new error_pb_1.WarningProto().setCode(error_pb_1.ErrorCode.WARNING)
        .setDetail(new message_pb_1.Message().setMessageForUser('no holdings for QQQ on or before 2026-06-30'));
    return new query_position_response_pb_1.QueryPositionResponseProto()
        .setPositionsList([row('SPY', product_type_pb_1.ProductTypeProto.ETF, '03d478'), row('AAPL', product_type_pb_1.ProductTypeProto.COMMON_STOCK, '0186a0')])
        .setErrorsOrWarnings(new summary_pb_1.SummaryProto().setWarningsList([warning]));
}
function composition(owner, constituent) {
    return new index_composition_pb_1.IndexCompositionProto()
        .setIndexSecurity(owner)
        .setEffectiveDate(new local_date_pb_1.LocalDateProto().setYear(2026).setMonth(6).setDay(30))
        .setConstituentsList([constituent.setSecurity(ticker('AAPL', product_type_pb_1.ProductTypeProto.COMMON_STOCK))]);
}
describe('IndexConstituentProto (LM-587, metric 1)', () => {
    test('fields 1-3 keep their numbers and are messages', () => {
        expect(wireFields(new index_composition_pb_1.IndexConstituentProto().setSecurity(new security_pb_1.SecurityProto().setIssuerName('x')).serializeBinary()))
            .toEqual([[1, DELIMITED]]);
        expect(wireFields(new index_composition_pb_1.IndexConstituentProto().setWeight(dec('01f4', 4)).serializeBinary())).toEqual([[2, DELIMITED]]);
        expect(wireFields(new index_composition_pb_1.IndexConstituentProto().setSharesInIndex(dec('c350', 0)).serializeBinary()))
            .toEqual([[3, DELIMITED]]);
    });
    test('shares_held is decimal field 4', () => {
        const c = new index_composition_pb_1.IndexConstituentProto().setSharesHeld(dec('c350', 0));
        expect(wireFields(c.serializeBinary())).toEqual([[4, DELIMITED]]);
        expect(c.getSharesHeld()).toBeInstanceOf(decimal_value_pb_1.DecimalValueProto);
    });
    test('a composition with an ETF owner round-trips', () => {
        const sent = composition(ticker('SPY', product_type_pb_1.ProductTypeProto.ETF), new index_composition_pb_1.IndexConstituentProto().setSharesHeld((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('50000'))));
        const back = index_composition_pb_1.IndexCompositionProto.deserializeBinary(sent.serializeBinary());
        expect(back.toObject()).toEqual(sent.toObject());
        expect(back.getIndexSecurity().getProductType()).toBe(product_type_pb_1.ProductTypeProto.ETF);
        expect((0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(back.getConstituentsList()[0].getSharesHeld()))).toBe('50000');
    });
    test('an index composition without shares_held is byte-identical to main', () => {
        const c = composition(ticker('SPX', product_type_pb_1.ProductTypeProto.EQUITY_INDEX), new index_composition_pb_1.IndexConstituentProto().setWeight(dec('01f4', 4)).setSharesInIndex(dec('c350', 0)));
        expect(hex(c.serializeBinary())).toBe(COMPOSITION_ON_MAIN);
        expect(c.getConstituentsList()[0].hasSharesHeld()).toBe(false);
    });
});
describe('QueryPositionRequestProto.lookthrough (LM-587, metric 2)', () => {
    test('a request without lookthrough is byte-identical to main', () => {
        const r = request();
        expect(hex(r.serializeBinary())).toBe(REQUEST_ON_MAIN);
        expect(r.getLookthrough()).toBe(false);
    });
    test('setting lookthrough changes the request bytes', () => {
        const flagged = hex(request().setLookthrough(true).serializeBinary());
        expect(flagged).not.toBe(REQUEST_ON_MAIN);
        expect(flagged).toBe(REQUEST_ON_MAIN + '900201');
    });
    test('lookthrough is bool field 34', () => {
        expect(wireFields(new query_position_request_pb_1.QueryPositionRequestProto().setLookthrough(true).serializeBinary())).toEqual([[34, VARINT]]);
    });
    test('PositionProto.lookthrough is message field 24 with via_security = 1 and line_kind = 2', () => {
        const tag = new position_pb_1.PositionLookthroughProto()
            .setViaSecurity(ticker('SPY', product_type_pb_1.ProductTypeProto.ETF))
            .setLineKind(position_pb_1.LookthroughLineKindProto.DERIVED);
        expect(wireFields(tag.serializeBinary())).toEqual([[1, DELIMITED], [2, VARINT]]);
        expect(wireFields(new position_pb_1.PositionProto().setLookthrough(tag).serializeBinary())).toEqual([[24, DELIMITED]]);
    });
});
describe('line kinds and the response (LM-587, metric 3)', () => {
    test('LookthroughLineKindProto is 0-5', () => {
        // LM-676 appends EXCLUDED = 5; 0-4 keep their number and name.
        expect(Object.assign({}, position_pb_1.LookthroughLineKindProto)).toEqual({
            UNKNOWN_LINE_KIND: 0, DIRECT: 1, DERIVED: 2, CASH_AND_OTHER: 3, PREMIUM_DISCOUNT: 4, EXCLUDED: 5,
        });
    });
    test('the response on main re-serialises byte-identical, with no tag 24', () => {
        expect(hex(response().serializeBinary())).toBe(RESPONSE_ON_MAIN);
        const parsed = query_position_response_pb_1.QueryPositionResponseProto.deserializeBinary(unhex(RESPONSE_ON_MAIN));
        expect(hex(parsed.serializeBinary())).toBe(RESPONSE_ON_MAIN);
        expect(parsed.getPositionsList()).toHaveLength(2);
        expect(parsed.getPositionsList().every((p) => !p.hasLookthrough())).toBe(true);
        expect(parsed.getErrorsOrWarnings().getWarningsList()[0].getDetail().getMessageForUser())
            .toBe('no holdings for QQQ on or before 2026-06-30');
    });
    test('setting PositionProto.lookthrough changes the response bytes', () => {
        const r = response();
        r.getPositionsList()[0].setLookthrough(new position_pb_1.PositionLookthroughProto().setLineKind(position_pb_1.LookthroughLineKindProto.DIRECT));
        expect(hex(r.serializeBinary())).not.toBe(RESPONSE_ON_MAIN);
    });
});
const CASES = GOLDEN.cases;
const cent = (x) => x.toDecimalPlaces(2, decimal_js_1.Decimal.ROUND_HALF_EVEN);
// Enough precision that only the explicit rounding to 12 places and cents applies.
const D = decimal_js_1.Decimal.clone({ precision: 60 });
describe('ETF look-through golden cases (LM-587, metric 4)', () => {
    test('there are seven cases', () => {
        expect(CASES).toHaveLength(7);
    });
    test.each(CASES.map((c) => [c.name, c]))('%s', (_name, c) => {
        const qty = new D(c.etf_qty);
        const price = new D(c.etf_price);
        const nav = new D(c.nav);
        const outstanding = new D(c.shares_outstanding);
        expect(['SPY', 'BIL']).toContain(c.etf);
        expect(c.expected.derived.map((d) => d.ticker)).toEqual(c.constituents.map((k) => k.ticker));
        let sumDerived = new D(0);
        c.constituents.forEach((k, i) => {
            const want = c.expected.derived[i];
            const q = qty.times(k.shares_held).dividedBy(outstanding).toDecimalPlaces(12, decimal_js_1.Decimal.ROUND_HALF_EVEN);
            expect(q.equals(want.qty)).toBe(true);
            const mv = cent(q.times(k.price));
            expect(mv.equals(want.mv)).toBe(true);
            sumDerived = sumDerived.plus(mv);
        });
        const etfMv = cent(qty.times(price));
        const premiumDiscount = cent(qty.times(price.minus(nav)));
        const cashAndOther = etfMv.minus(premiumDiscount).minus(sumDerived);
        expect(etfMv.toFixed(2)).toBe(c.expected.etf_mv);
        expect(premiumDiscount.toFixed(2)).toBe(c.expected.premium_discount);
        expect(cashAndOther.toFixed(2)).toBe(c.expected.cash_and_other);
        // Cash & other = ETF qty × NAV − Σ derived MV, within a cent of the unrounded formula.
        expect(cashAndOther.minus(qty.times(nav).minus(sumDerived)).abs().lte('0.01')).toBe(true);
        // All lines sum to the ETF MV to the cent.
        const total = c.expected.derived.reduce((s, d) => s.plus(d.mv), new D(c.expected.cash_and_other))
            .plus(c.expected.premium_discount);
        expect(total.equals(c.expected.etf_mv)).toBe(true);
    });
});
describe('shares_held units (LM-647)', () => {
    // The numbers come only from the fixture.
    test('every constituent with a price_type holds the unit rule', () => {
        const checked = { PERCENTAGE: 0, ABSOLUTE: 0 };
        for (const c of CASES) {
            for (const k of c.constituents) {
                const label = `${c.name} ${k.ticker}`;
                if (k.price_type === undefined) {
                    expect({ label, face_held: k.face_held, fund_mv: k.fund_mv })
                        .toEqual({ label, face_held: undefined, fund_mv: undefined });
                    continue;
                }
                expect(Object.keys(checked)).toContain(k.price_type);
                expect({ label, fund_mv: k.fund_mv !== undefined }).toEqual({ label, fund_mv: true });
                if (k.price_type === 'PERCENTAGE') {
                    expect({ label, face_held: k.face_held !== undefined }).toEqual({ label, face_held: true });
                    expect({ label, ok: new D(k.face_held).dividedBy(100).equals(k.shares_held) })
                        .toEqual({ label, ok: true });
                }
                else {
                    expect({ label, face_held: k.face_held }).toEqual({ label, face_held: undefined });
                }
                expect({ label, ok: new D(k.shares_held).times(k.price).equals(k.fund_mv) })
                    .toEqual({ label, ok: true });
                checked[k.price_type] += 1;
            }
        }
        expect(checked.PERCENTAGE).toBeGreaterThanOrEqual(1);
        expect(checked.ABSOLUTE).toBeGreaterThanOrEqual(1);
    });
    test('the TBILL case is PERCENTAGE with face_held and the equity case is ABSOLUTE without', () => {
        const only = (name) => {
            const c = CASES.find((x) => x.name === name);
            expect(c === null || c === void 0 ? void 0 : c.constituents).toHaveLength(1);
            return c.constituents[0];
        };
        const tbill = only('BIL TBILL per 100 face');
        expect(tbill.price_type).toBe('PERCENTAGE');
        expect(tbill.face_held).toBeDefined();
        const equity = only('SPY equity shares_held unchanged');
        expect(equity.price_type).toBe('ABSOLUTE');
        expect(equity.face_held).toBeUndefined();
    });
});
describe('EXCLUDED lines (LM-676, metric 4)', () => {
    const PRE_CHANGE = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../../../ledger-models-protos/fixtures/lm676_pre_change_payloads.json'), 'utf8'));
    test('LookthroughExclusionReasonProto is 0-2 and excluded_reason is field 3', () => {
        expect(Object.assign({}, position_pb_1.LookthroughExclusionReasonProto)).toEqual({
            UNKNOWN_EXCLUSION_REASON: 0, UNRESOLVED_HOLDING: 1, UNSUPPORTED_INSTRUMENT: 2,
        });
        const tag = new position_pb_1.PositionLookthroughProto().setExcludedReason(position_pb_1.LookthroughExclusionReasonProto.UNRESOLVED_HOLDING);
        expect(wireFields(tag.serializeBinary())).toEqual([[3, VARINT]]);
    });
    test('an EXCLUDED line keeps its kind, its reason and its own MARKET_VALUE total', () => {
        const original = new position_pb_1.PositionProto()
            .setPositionView(position_pb_1.PositionViewProto.DEFAULT_VIEW).setPositionType(position_pb_1.PositionTypeProto.TAX_LOT)
            .setMeasuresList([new position_util_pb_1.MeasureMapEntry().setMeasure(measure_pb_1.MeasureProto.MARKET_VALUE)
                .setMeasureDecimalValue((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('1234567.89')))])
            .setLookthrough(new position_pb_1.PositionLookthroughProto()
            .setViaSecurity(ticker('JEPI', product_type_pb_1.ProductTypeProto.ETF))
            .setLineKind(position_pb_1.LookthroughLineKindProto.EXCLUDED)
            .setExcludedReason(position_pb_1.LookthroughExclusionReasonProto.UNSUPPORTED_INSTRUMENT));
        const parsed = position_pb_1.PositionProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        const tag = parsed.getLookthrough();
        expect(tag.getLineKind()).toBe(position_pb_1.LookthroughLineKindProto.EXCLUDED);
        expect(tag.getExcludedReason()).toBe(position_pb_1.LookthroughExclusionReasonProto.UNSUPPORTED_INSTRUMENT);
        expect(tag.getViaSecurity().getIdentifiersList()[0].getIdentifierValue()).toBe('JEPI');
        const measures = parsed.getMeasuresList();
        expect(measures.map((m) => m.getMeasure())).toEqual([measure_pb_1.MeasureProto.MARKET_VALUE]);
        expect((0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(measures[0].getMeasureDecimalValue()))).toBe('1234567.89');
    });
    test('a non-EXCLUDED line reads its reason as unset', () => {
        const derived = new position_pb_1.PositionLookthroughProto()
            .setViaSecurity(ticker('JEPI', product_type_pb_1.ProductTypeProto.ETF)).setLineKind(position_pb_1.LookthroughLineKindProto.DERIVED);
        const parsed = position_pb_1.PositionLookthroughProto.deserializeBinary(derived.serializeBinary());
        expect(parsed.getExcludedReason()).toBe(position_pb_1.LookthroughExclusionReasonProto.UNKNOWN_EXCLUSION_REASON);
    });
    test('a look-through tag from before LM-676 decodes unchanged', () => {
        const c = PRE_CHANGE.lookthrough;
        const parsed = position_pb_1.PositionLookthroughProto.deserializeBinary(unhex(c.hex));
        expect(parsed.getLineKind()).toBe(position_pb_1.LookthroughLineKindProto[c.line_kind]);
        expect(parsed.getViaSecurity().getIdentifiersList()[0].getIdentifierValue()).toBe(c.via_ticker);
        expect(parsed.getExcludedReason()).toBe(position_pb_1.LookthroughExclusionReasonProto.UNKNOWN_EXCLUSION_REASON);
        expect(hex(parsed.serializeBinary())).toBe(c.hex);
    });
});
describe('IndexCompositionProto.excluded_holdings (LM-676, metric 5)', () => {
    const holding = (reason, description, marketValue) => new index_composition_pb_1.IndexExcludedHoldingProto().setReason(reason).setDescription(description)
        .setMarketValue((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(marketValue)));
    test('excluded_holdings is field 22 and IndexExcludedHoldingProto is reason 1, description 2, market_value 3', () => {
        const c = new index_composition_pb_1.IndexCompositionProto().setExcludedHoldingsList([new index_composition_pb_1.IndexExcludedHoldingProto()]);
        expect(wireFields(c.serializeBinary())).toEqual([[22, DELIMITED]]);
        const h = holding(position_pb_1.LookthroughExclusionReasonProto.UNRESOLVED_HOLDING, 'ZZZQ', '1');
        expect(wireFields(h.serializeBinary())).toEqual([[1, VARINT], [2, DELIMITED], [3, DELIMITED]]);
    });
    test('a composition with two excluded holdings round-trips', () => {
        const sent = composition(ticker('JEPI', product_type_pb_1.ProductTypeProto.ETF), new index_composition_pb_1.IndexConstituentProto().setSharesHeld((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('50000'))))
            .setExcludedHoldingsList([
            holding(position_pb_1.LookthroughExclusionReasonProto.UNSUPPORTED_INSTRUMENT, 'Equity-linked note basket', '2500000000.00'),
            holding(position_pb_1.LookthroughExclusionReasonProto.UNRESOLVED_HOLDING, 'ZZZQ', '1234567.89'),
        ]);
        const back = index_composition_pb_1.IndexCompositionProto.deserializeBinary(sent.serializeBinary());
        expect(back.toObject()).toEqual(sent.toObject());
        expect(back.getExcludedHoldingsList().map((h) => [
            h.getReason(), h.getDescription(), (0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(h.getMarketValue())),
        ])).toEqual([
            [position_pb_1.LookthroughExclusionReasonProto.UNSUPPORTED_INSTRUMENT, 'Equity-linked note basket', '2500000000.00'],
            [position_pb_1.LookthroughExclusionReasonProto.UNRESOLVED_HOLDING, 'ZZZQ', '1234567.89'],
        ]);
    });
    test('a composition without excluded holdings decodes as an empty list', () => {
        const sent = composition(ticker('SPY', product_type_pb_1.ProductTypeProto.ETF), new index_composition_pb_1.IndexConstituentProto().setSharesHeld((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('50000'))));
        const back = index_composition_pb_1.IndexCompositionProto.deserializeBinary(sent.serializeBinary());
        expect(back.getExcludedHoldingsList()).toEqual([]);
    });
});
//# sourceMappingURL=etf_lookthrough.test.js.map