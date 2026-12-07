"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// LM-465: a bond carries callable and its first call_date. The call date is
// never the maturity date: maturity_date and getField(MATURITY_DATE) stay the
// legal final maturity.
//
// LM-550: call_schedule carries every call provision; call_date is deprecated
// but still stored and read unchanged.
const decimal_js_1 = __importDefault(require("decimal.js"));
const security_1 = __importDefault(require("./security"));
const BondSecurity_1 = __importDefault(require("./BondSecurity"));
const IndexSecurity_1 = __importDefault(require("./IndexSecurity"));
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const identifier_pb_1 = require("../../../fintekkers/models/security/identifier/identifier_pb");
const identifier_type_pb_1 = require("../../../fintekkers/models/security/identifier/identifier_type_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const field_pb_1 = require("../../../fintekkers/models/position/field_pb");
const call_schedule_pb_1 = require("../../../fintekkers/models/security/bond/call_schedule_pb");
const call_schedule_1 = require("./call_schedule");
const errors_1 = require("../errors");
const uuid_1 = require("../utils/uuid");
// 912810CK2, 10 3/8% Bonds of 2004-2009: called 2004-11-15, legal maturity 2009-11-15.
const CALL_DATE = [2004, 11, 15];
const MATURITY = [2009, 11, 15];
function localDate([y, m, d]) {
    return new local_date_pb_1.LocalDateProto().setYear(y).setMonth(m).setDay(d);
}
function ymd(d) {
    return d ? [d.getFullYear(), d.getMonth() + 1, d.getDate()] : null;
}
function bondProto(callable) {
    const bd = new security_pb_1.BondDetailsProto().setMaturityDate(localDate(MATURITY));
    if (callable) {
        bd.setCallable(true);
        bd.setCallDate(localDate(CALL_DATE));
    }
    const p = new security_pb_1.SecurityProto();
    p.setProductType(product_type_pb_1.ProductTypeProto.TREASURY_BOND);
    p.setIssuerName('US Treasury');
    p.addIdentifiers(new identifier_pb_1.IdentifierProto().setIdentifierType(identifier_type_pb_1.IdentifierTypeProto.CUSIP).setIdentifierValue('912810CK2'));
    p.setBondDetails(bd);
    return p;
}
function decode(proto) {
    return security_pb_1.SecurityProto.deserializeBinary(proto.serializeBinary());
}
// Serializes the wrapper's proto, parses the bytes and wraps them again.
function rewrap(security) {
    return security_1.default.create(decode(security.proto));
}
describe('Callable bonds (LM-465)', () => {
    test('callable bond wire round-trip keeps all three values', () => {
        const decoded = decode(bondProto(true));
        expect(decoded.getBondDetails().getCallable()).toBe(true);
        expect(decoded.getBondDetails().hasCallDate()).toBe(true);
        const bond = security_1.default.create(decoded);
        expect(bond).toBeInstanceOf(BondSecurity_1.default);
        expect(bond.isCallable()).toBe(true);
        expect(ymd(bond.getCallDate())).toEqual(CALL_DATE);
        expect(ymd(bond.getMaturityDate())).toEqual(MATURITY);
    });
    test('callable bond re-saved through the wrapper keeps all three values', () => {
        const bond = rewrap(security_1.default.create(bondProto(true)));
        expect(bond).toBeInstanceOf(BondSecurity_1.default);
        expect(bond.isCallable()).toBe(true);
        expect(ymd(bond.getCallDate())).toEqual(CALL_DATE);
        expect(ymd(bond.getMaturityDate())).toEqual(MATURITY);
    });
    test('getField(MATURITY_DATE) is the legal maturity, not the call date', () => {
        const bond = rewrap(security_1.default.create(bondProto(true)));
        expect(ymd(bond.getField(field_pb_1.FieldProto.MATURITY_DATE))).toEqual(MATURITY);
        expect(ymd(bond.getField(field_pb_1.FieldProto.MATURITY_DATE))).not.toEqual(CALL_DATE);
    });
    test('non-callable bond round-trip leaves call_date unset', () => {
        const decoded = decode(bondProto(false));
        expect(decoded.getBondDetails().getCallable()).toBe(false);
        expect(decoded.getBondDetails().hasCallDate()).toBe(false);
        const bond = rewrap(security_1.default.create(decoded));
        expect(bond.isCallable()).toBe(false);
        expect(bond.getCallDate()).toBeNull();
        expect(ymd(bond.getMaturityDate())).toEqual(MATURITY);
    });
    test.each([
        ['stock', product_type_pb_1.ProductTypeProto.COMMON_STOCK, security_1.default],
        ['cash', product_type_pb_1.ProductTypeProto.CURRENCY, security_1.default],
        ['index', product_type_pb_1.ProductTypeProto.EQUITY_INDEX, IndexSecurity_1.default],
    ])('non-bond %s is not callable and has no call date', (_name, productType, cls) => {
        const p = new security_pb_1.SecurityProto();
        p.setProductType(productType);
        const security = security_1.default.create(decode(p));
        expect(security).toBeInstanceOf(cls);
        expect(security.isCallable()).toBe(false);
        expect(security.getCallDate()).toBeNull();
    });
});
describe('Call schedule (LM-550)', () => {
    const d = (y, m, day) => new Date(y, m - 1, day);
    // CoreWeave 9.25% notes due 2030: make-whole at T+50, then 104.625, 102.313 and par.
    function coreWeaveSchedule() {
        return [
            new call_schedule_1.CallScheduleEntry(d(2025, 5, 27), new decimal_js_1.default('100'), call_schedule_pb_1.CallTypeProto.MAKE_WHOLE, new decimal_js_1.default('50')),
            new call_schedule_1.CallScheduleEntry(d(2027, 6, 1), new decimal_js_1.default('104.625'), call_schedule_pb_1.CallTypeProto.FROM_DATE),
            new call_schedule_1.CallScheduleEntry(d(2028, 6, 1), new decimal_js_1.default('102.313'), call_schedule_pb_1.CallTypeProto.FROM_DATE),
            new call_schedule_1.CallScheduleEntry(d(2029, 6, 1), new decimal_js_1.default('100'), call_schedule_pb_1.CallTypeProto.PAR_CALL),
        ];
    }
    test('callSchedule round-trip: every entry reads back equal, by index', () => {
        const bond = security_1.default.create(bondProto(false));
        bond.setCallSchedule(coreWeaveSchedule());
        const decoded = rewrap(bond);
        const read = decoded.getCallSchedule();
        const expected = [
            [[2025, 5, 27], '100', call_schedule_pb_1.CallTypeProto.MAKE_WHOLE, '50'],
            [[2027, 6, 1], '104.625', call_schedule_pb_1.CallTypeProto.FROM_DATE, null],
            [[2028, 6, 1], '102.313', call_schedule_pb_1.CallTypeProto.FROM_DATE, null],
            [[2029, 6, 1], '100', call_schedule_pb_1.CallTypeProto.PAR_CALL, null],
        ];
        expect(read).toHaveLength(4);
        expected.forEach(([start, price, type, spread], i) => {
            expect(ymd(read[i].startDate)).toEqual(start);
            // Exact decimal, never a float.
            expect(read[i].price.equals(new decimal_js_1.default(price))).toBe(true);
            expect(read[i].price.toString()).toBe(price);
            expect(read[i].type).toBe(type);
            if (spread === null) {
                // Unset stays null, never 0.
                expect(read[i].makeWholeSpreadBps).toBeNull();
                expect(decoded.proto.getBondDetails().getCallScheduleList()[i].hasMakeWholeSpreadBps()).toBe(false);
            }
            else {
                expect(read[i].makeWholeSpreadBps.equals(new decimal_js_1.default(spread))).toBe(true);
            }
        });
    });
    test('an entry with no start date or price round-trips unset', () => {
        const bond = security_1.default.create(bondProto(false));
        bond.setCallSchedule([new call_schedule_1.CallScheduleEntry(null, null, call_schedule_pb_1.CallTypeProto.ONE_TIME)]);
        const decoded = rewrap(bond);
        const raw = decoded.proto.getBondDetails().getCallScheduleList()[0];
        expect(raw.hasStartDate()).toBe(false);
        expect(raw.hasPrice()).toBe(false);
        expect(raw.hasMakeWholeSpreadBps()).toBe(false);
        const [e] = decoded.getCallSchedule();
        expect(e.startDate).toBeNull();
        expect(e.price).toBeNull();
        expect(e.type).toBe(call_schedule_pb_1.CallTypeProto.ONE_TIME);
        expect(e.makeWholeSpreadBps).toBeNull();
    });
    test('setCallSchedule on an unhydrated link is a typed input error', () => {
        const link = new security_1.default(security_1.default.linkOfLatest(uuid_1.UUID.random()));
        let caught;
        try {
            link.setCallSchedule(coreWeaveSchedule());
        }
        catch (e) {
            caught = e;
        }
        expect(caught).toBeInstanceOf(errors_1.ModelValidationError);
        expect(caught.field).toBe('bond_details.call_schedule');
        // Nothing was written to the link.
        expect(link.proto.hasBondDetails()).toBe(false);
    });
    test('legacyCallDateOnly: call_date reads back, schedule is empty, bytes unchanged', () => {
        const original = bondProto(true).serializeBinary();
        const bond = security_1.default.create(security_pb_1.SecurityProto.deserializeBinary(original));
        expect(ymd(bond.getCallDate())).toEqual(CALL_DATE);
        expect(bond.getCallSchedule()).toEqual([]);
        // Stored bonds read back unchanged: the getters write nothing.
        expect(Buffer.from(bond.proto.serializeBinary()).equals(Buffer.from(original))).toBe(true);
    });
    test('call_date and call_schedule never derive from each other', () => {
        const p = bondProto(true);
        p.getBondDetails().setCallDate(localDate([2027, 1, 1]));
        const bond = security_1.default.create(p);
        bond.setCallSchedule([new call_schedule_1.CallScheduleEntry(d(2028, 6, 1), new decimal_js_1.default('100'), call_schedule_pb_1.CallTypeProto.PAR_CALL)]);
        const decoded = rewrap(bond);
        expect(ymd(decoded.getCallDate())).toEqual([2027, 1, 1]);
        const schedule = decoded.getCallSchedule();
        expect(schedule).toHaveLength(1);
        expect(schedule[0].type).toBe(call_schedule_pb_1.CallTypeProto.PAR_CALL);
        expect(ymd(schedule[0].startDate)).toEqual([2028, 6, 1]);
    });
});
//# sourceMappingURL=security.callable.test.js.map