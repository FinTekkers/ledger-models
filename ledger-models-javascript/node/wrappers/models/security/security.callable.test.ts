// LM-465: a bond carries callable and its first call_date. The call date is
// never the maturity date: maturity_date and getField(MATURITY_DATE) stay the
// legal final maturity.
//
// LM-550: call_schedule carries every call provision; call_date is deprecated
// but still stored and read unchanged.
import Decimal from 'decimal.js';
import Security from './security';
import BondSecurity from './BondSecurity';
import IndexSecurity from './IndexSecurity';

import { SecurityProto, BondDetailsProto } from '../../../fintekkers/models/security/security_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { IdentifierProto } from '../../../fintekkers/models/security/identifier/identifier_pb';
import { IdentifierTypeProto } from '../../../fintekkers/models/security/identifier/identifier_type_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import { FieldProto } from '../../../fintekkers/models/position/field_pb';
import { CallTypeProto } from '../../../fintekkers/models/security/bond/call_schedule_pb';
import { CallScheduleEntry } from './call_schedule';
import { ModelValidationError } from '../errors';
import { UUID } from '../utils/uuid';

// 912810CK2, 10 3/8% Bonds of 2004-2009: called 2004-11-15, legal maturity 2009-11-15.
const CALL_DATE: [number, number, number] = [2004, 11, 15];
const MATURITY: [number, number, number] = [2009, 11, 15];

function localDate([y, m, d]: [number, number, number]): LocalDateProto {
  return new LocalDateProto().setYear(y).setMonth(m).setDay(d);
}

function ymd(d: Date | null): [number, number, number] | null {
  return d ? [d.getFullYear(), d.getMonth() + 1, d.getDate()] : null;
}

function bondProto(callable: boolean): SecurityProto {
  const bd = new BondDetailsProto().setMaturityDate(localDate(MATURITY));
  if (callable) {
    bd.setCallable(true);
    bd.setCallDate(localDate(CALL_DATE));
  }
  const p = new SecurityProto();
  p.setProductType(ProductTypeProto.TREASURY_BOND);
  p.setIssuerName('US Treasury');
  p.addIdentifiers(new IdentifierProto().setIdentifierType(IdentifierTypeProto.CUSIP).setIdentifierValue('912810CK2'));
  p.setBondDetails(bd);
  return p;
}

function decode(proto: SecurityProto): SecurityProto {
  return SecurityProto.deserializeBinary(proto.serializeBinary());
}

// Serializes the wrapper's proto, parses the bytes and wraps them again.
function rewrap(security: Security): Security {
  return Security.create(decode(security.proto));
}

describe('Callable bonds (LM-465)', () => {
  test('callable bond wire round-trip keeps all three values', () => {
    const decoded = decode(bondProto(true));
    expect(decoded.getBondDetails()!.getCallable()).toBe(true);
    expect(decoded.getBondDetails()!.hasCallDate()).toBe(true);

    const bond = Security.create(decoded);
    expect(bond).toBeInstanceOf(BondSecurity);
    expect(bond.isCallable()).toBe(true);
    expect(ymd(bond.getCallDate())).toEqual(CALL_DATE);
    expect(ymd(bond.getMaturityDate())).toEqual(MATURITY);
  });

  test('callable bond re-saved through the wrapper keeps all three values', () => {
    const bond = rewrap(Security.create(bondProto(true)));
    expect(bond).toBeInstanceOf(BondSecurity);
    expect(bond.isCallable()).toBe(true);
    expect(ymd(bond.getCallDate())).toEqual(CALL_DATE);
    expect(ymd(bond.getMaturityDate())).toEqual(MATURITY);
  });

  test('getField(MATURITY_DATE) is the legal maturity, not the call date', () => {
    const bond = rewrap(Security.create(bondProto(true)));
    expect(ymd(bond.getField(FieldProto.MATURITY_DATE))).toEqual(MATURITY);
    expect(ymd(bond.getField(FieldProto.MATURITY_DATE))).not.toEqual(CALL_DATE);
  });

  test('non-callable bond round-trip leaves call_date unset', () => {
    const decoded = decode(bondProto(false));
    expect(decoded.getBondDetails()!.getCallable()).toBe(false);
    expect(decoded.getBondDetails()!.hasCallDate()).toBe(false);

    const bond = rewrap(Security.create(decoded));
    expect(bond.isCallable()).toBe(false);
    expect(bond.getCallDate()).toBeNull();
    expect(ymd(bond.getMaturityDate())).toEqual(MATURITY);
  });

  test.each([
    ['stock', ProductTypeProto.COMMON_STOCK, Security],
    ['cash', ProductTypeProto.CURRENCY, Security],
    ['index', ProductTypeProto.EQUITY_INDEX, IndexSecurity],
  ])('non-bond %s is not callable and has no call date', (_name, productType, cls) => {
    const p = new SecurityProto();
    p.setProductType(productType as ProductTypeProto);
    const security = Security.create(decode(p));
    expect(security).toBeInstanceOf(cls as Function);
    expect(security.isCallable()).toBe(false);
    expect(security.getCallDate()).toBeNull();
  });
});

describe('Call schedule (LM-550)', () => {
  const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);

  // CoreWeave 9.25% notes due 2030: make-whole at T+50, then 104.625, 102.313 and par.
  function coreWeaveSchedule(): CallScheduleEntry[] {
    return [
      new CallScheduleEntry(d(2025, 5, 27), new Decimal('100'), CallTypeProto.MAKE_WHOLE, new Decimal('50')),
      new CallScheduleEntry(d(2027, 6, 1), new Decimal('104.625'), CallTypeProto.FROM_DATE),
      new CallScheduleEntry(d(2028, 6, 1), new Decimal('102.313'), CallTypeProto.FROM_DATE),
      new CallScheduleEntry(d(2029, 6, 1), new Decimal('100'), CallTypeProto.PAR_CALL),
    ];
  }

  test('callSchedule round-trip: every entry reads back equal, by index', () => {
    const bond = Security.create(bondProto(false));
    bond.setCallSchedule(coreWeaveSchedule());

    const decoded = rewrap(bond);
    const read = decoded.getCallSchedule();
    const expected: [[number, number, number], string, CallTypeProto, string | null][] = [
      [[2025, 5, 27], '100', CallTypeProto.MAKE_WHOLE, '50'],
      [[2027, 6, 1], '104.625', CallTypeProto.FROM_DATE, null],
      [[2028, 6, 1], '102.313', CallTypeProto.FROM_DATE, null],
      [[2029, 6, 1], '100', CallTypeProto.PAR_CALL, null],
    ];
    expect(read).toHaveLength(4);
    expected.forEach(([start, price, type, spread], i) => {
      expect(ymd(read[i].startDate)).toEqual(start);
      // Exact decimal, never a float.
      expect(read[i].price!.equals(new Decimal(price))).toBe(true);
      expect(read[i].price!.toString()).toBe(price);
      expect(read[i].type).toBe(type);
      if (spread === null) {
        // Unset stays null, never 0.
        expect(read[i].makeWholeSpreadBps).toBeNull();
        expect(decoded.proto.getBondDetails()!.getCallScheduleList()[i].hasMakeWholeSpreadBps()).toBe(false);
      } else {
        expect(read[i].makeWholeSpreadBps!.equals(new Decimal(spread))).toBe(true);
      }
    });
  });

  test('an entry with no start date or price round-trips unset', () => {
    const bond = Security.create(bondProto(false));
    bond.setCallSchedule([new CallScheduleEntry(null, null, CallTypeProto.ONE_TIME)]);

    const decoded = rewrap(bond);
    const raw = decoded.proto.getBondDetails()!.getCallScheduleList()[0];
    expect(raw.hasStartDate()).toBe(false);
    expect(raw.hasPrice()).toBe(false);
    expect(raw.hasMakeWholeSpreadBps()).toBe(false);
    const [e] = decoded.getCallSchedule();
    expect(e.startDate).toBeNull();
    expect(e.price).toBeNull();
    expect(e.type).toBe(CallTypeProto.ONE_TIME);
    expect(e.makeWholeSpreadBps).toBeNull();
  });

  test('setCallSchedule on an unhydrated link is a typed input error', () => {
    const link = new Security(Security.linkOfLatest(UUID.random()));
    let caught: unknown;
    try {
      link.setCallSchedule(coreWeaveSchedule());
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ModelValidationError);
    expect((caught as ModelValidationError).field).toBe('bond_details.call_schedule');
    // Nothing was written to the link.
    expect(link.proto.hasBondDetails()).toBe(false);
  });

  test('legacyCallDateOnly: call_date reads back, schedule is empty, bytes unchanged', () => {
    const original = bondProto(true).serializeBinary();

    const bond = Security.create(SecurityProto.deserializeBinary(original));
    expect(ymd(bond.getCallDate())).toEqual(CALL_DATE);
    expect(bond.getCallSchedule()).toEqual([]);
    // Stored bonds read back unchanged: the getters write nothing.
    expect(Buffer.from(bond.proto.serializeBinary()).equals(Buffer.from(original))).toBe(true);
  });

  test('call_date and call_schedule never derive from each other', () => {
    const p = bondProto(true);
    p.getBondDetails()!.setCallDate(localDate([2027, 1, 1]));
    const bond = Security.create(p);
    bond.setCallSchedule([new CallScheduleEntry(d(2028, 6, 1), new Decimal('100'), CallTypeProto.PAR_CALL)]);

    const decoded = rewrap(bond);
    expect(ymd(decoded.getCallDate())).toEqual([2027, 1, 1]);
    const schedule = decoded.getCallSchedule();
    expect(schedule).toHaveLength(1);
    expect(schedule[0].type).toBe(CallTypeProto.PAR_CALL);
    expect(ymd(schedule[0].startDate)).toEqual([2028, 6, 1]);
  });
});
