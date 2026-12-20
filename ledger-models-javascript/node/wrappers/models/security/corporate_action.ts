/**
 * Dividend and Split wrappers (LM-591): plain records for DividendProto and
 * SplitProto, with getters and serialization only.
 *
 * No maths here: a split restates lot quantity and per-share cost in the
 * ledger, and price series come only from Valuation.RunPriceSeries, served by
 * Security.GetPriceSeries. See docs/adr/dividend.md and docs/adr/split.md.
 *
 * Absent means unknown, never 0 or a default date: an unset optional field
 * reads as undefined. An unset required field throws ModelValidationError
 * naming it. Decimals are CompactDecimal, which keeps the scale: a decimal.js
 * Decimal would read `10.0` back as `10`.
 */
import { DividendProto, DividendTypeProto } from '../../../fintekkers/models/security/corporate_action/dividend_pb';
import { SplitProto } from '../../../fintekkers/models/security/corporate_action/split_pb';
import type { SecurityProto } from '../../../fintekkers/models/security/security_pb';
import type { DecimalValueProto } from '../../../fintekkers/models/util/decimal_value_pb';
import type { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import type { UUIDProto } from '../../../fintekkers/models/util/uuid_pb';
import { stampOwn } from '../../util/object-types';
import { ModelValidationError, violation } from '../errors';
import { LocalDate } from '../utils/date';
import { ZonedDateTime } from '../utils/datetime';
import { type CompactDecimal, decodeDecimal, encodeDecimal, isUnsetDecimal, withField } from '../utils/decimal';
import { UUID } from '../utils/uuid';

function unset(owner: UUIDProto | undefined, field: string): ModelValidationError {
  return new ModelValidationError([violation(field, safeUuid(owner), `${field} is required but unset`)]);
}

function safeUuid(proto: UUIDProto | undefined): UUID | undefined {
  const raw = proto?.getRawUuid_asU8();
  return raw && raw.length === 16 ? UUID.fromU8Array(raw) : undefined;
}

function optionalUuid(value: UUIDProto | undefined, field: string): UUID | undefined {
  return withField(field, () => UUID.fromUUIDProto(value));
}

/** An unset or all-zero date is unset, as Java's isUnsetLocalDate. */
function optionalDate(value: LocalDateProto | undefined): LocalDate | undefined {
  if (!value || (value.getYear() === 0 && value.getMonth() === 0 && value.getDay() === 0)) return undefined;
  return new LocalDate(value);
}

function optionalDecimal(value: DecimalValueProto | undefined, field: string): CompactDecimal | undefined {
  if (!value || isUnsetDecimal(value)) return undefined;
  return withField(field, () => decodeDecimal(value));
}

function required<T>(value: T | undefined, owner: UUIDProto | undefined, field: string): T {
  if (value === undefined) throw unset(owner, field);
  return value;
}

export interface DividendArgs {
  securityId: UUID;
  exDate: LocalDate;
  amount: CompactDecimal;
  settlementCurrency: SecurityProto;
  dividendType: DividendTypeProto;
  asOf?: ZonedDateTime;
  payDate?: LocalDate;
  recordDate?: LocalDate;
  uuid?: UUID;
}

/**
 * One cash dividend. `amount` is gross per pre-split share as of ex_date, in
 * settlement_currency.
 */
export class Dividend {
  readonly proto: DividendProto;

  constructor(proto: DividendProto) {
    this.proto = proto;
  }

  /** A stamped DividendProto. An undefined optional argument leaves the field unset. */
  static create(args: DividendArgs): Dividend {
    const proto = new DividendProto()
      .setSecurityId(args.securityId.toUUIDProto())
      .setExDate(args.exDate.toProto())
      .setAmount(encodeDecimal(args.amount))
      .setSettlementCurrency(args.settlementCurrency)
      .setDividendType(args.dividendType);
    if (args.asOf) proto.setAsOf(args.asOf.toProto());
    if (args.payDate) proto.setPayDate(args.payDate.toProto());
    if (args.recordDate) proto.setRecordDate(args.recordDate.toProto());
    if (args.uuid) proto.setUuid(args.uuid.toUUIDProto());
    return new Dividend(stampOwn(proto));
  }

  /** A copy of the proto, stamped with its own object_type and version. */
  toProto(): DividendProto {
    return stampOwn(this.proto.cloneMessage());
  }

  getUuid(): UUID | undefined {
    return optionalUuid(this.proto.getUuid(), 'uuid');
  }

  /** Knowledge time; undefined when unset (the request's as_of applies). */
  getAsOf(): ZonedDateTime | undefined {
    return this.proto.hasAsOf() ? ZonedDateTime.fromRequired(this.proto.getAsOf(), 'as_of') : undefined;
  }

  getSecurityId(): UUID {
    return required(optionalUuid(this.proto.getSecurityId(), 'security_id'), this.proto.getUuid(), 'security_id');
  }

  getExDate(): LocalDate {
    return required(optionalDate(this.proto.getExDate()), this.proto.getUuid(), 'ex_date');
  }

  getRecordDate(): LocalDate | undefined {
    return optionalDate(this.proto.getRecordDate());
  }

  /** Undefined when unknown: never a default date. */
  getPayDate(): LocalDate | undefined {
    return optionalDate(this.proto.getPayDate());
  }

  getAmount(): CompactDecimal {
    return required(optionalDecimal(this.proto.getAmount(), 'amount'), this.proto.getUuid(), 'amount');
  }

  getSettlementCurrency(): SecurityProto {
    return required(this.proto.getSettlementCurrency(), this.proto.getUuid(), 'settlement_currency');
  }

  getDividendType(): DividendTypeProto {
    return this.proto.getDividendType();
  }
}

export interface SplitArgs {
  securityId: UUID;
  exDate: LocalDate;
  fromQuantity: CompactDecimal;
  toQuantity: CompactDecimal;
  asOf?: ZonedDateTime;
  cashInLieu?: CompactDecimal;
  uuid?: UUID;
}

/** One split: fromQuantity old shares become toQuantity new shares. */
export class Split {
  readonly proto: SplitProto;

  constructor(proto: SplitProto) {
    this.proto = proto;
  }

  /** A stamped SplitProto. An undefined optional argument leaves the field unset. */
  static create(args: SplitArgs): Split {
    const proto = new SplitProto()
      .setSecurityId(args.securityId.toUUIDProto())
      .setExDate(args.exDate.toProto())
      .setFromQuantity(encodeDecimal(args.fromQuantity))
      .setToQuantity(encodeDecimal(args.toQuantity));
    if (args.asOf) proto.setAsOf(args.asOf.toProto());
    if (args.cashInLieu) proto.setCashInLieu(encodeDecimal(args.cashInLieu));
    if (args.uuid) proto.setUuid(args.uuid.toUUIDProto());
    return new Split(stampOwn(proto));
  }

  /** A copy of the proto, stamped with its own object_type and version. */
  toProto(): SplitProto {
    return stampOwn(this.proto.cloneMessage());
  }

  getUuid(): UUID | undefined {
    return optionalUuid(this.proto.getUuid(), 'uuid');
  }

  /** Knowledge time; undefined when unset (the request's as_of applies). */
  getAsOf(): ZonedDateTime | undefined {
    return this.proto.hasAsOf() ? ZonedDateTime.fromRequired(this.proto.getAsOf(), 'as_of') : undefined;
  }

  getSecurityId(): UUID {
    return required(optionalUuid(this.proto.getSecurityId(), 'security_id'), this.proto.getUuid(), 'security_id');
  }

  getExDate(): LocalDate {
    return required(optionalDate(this.proto.getExDate()), this.proto.getUuid(), 'ex_date');
  }

  getFromQuantity(): CompactDecimal {
    return required(optionalDecimal(this.proto.getFromQuantity(), 'from_quantity'), this.proto.getUuid(), 'from_quantity');
  }

  getToQuantity(): CompactDecimal {
    return required(optionalDecimal(this.proto.getToQuantity(), 'to_quantity'), this.proto.getUuid(), 'to_quantity');
  }

  /** Undefined when no cash in lieu was paid: never 0. */
  getCashInLieu(): CompactDecimal | undefined {
    return optionalDecimal(this.proto.getCashInLieu(), 'cash_in_lieu');
  }
}
