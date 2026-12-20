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
import { LocalDate } from '../utils/date';
import { ZonedDateTime } from '../utils/datetime';
import { type CompactDecimal } from '../utils/decimal';
import { UUID } from '../utils/uuid';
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
export declare class Dividend {
    readonly proto: DividendProto;
    constructor(proto: DividendProto);
    /** A stamped DividendProto. An undefined optional argument leaves the field unset. */
    static create(args: DividendArgs): Dividend;
    /** A copy of the proto, stamped with its own object_type and version. */
    toProto(): DividendProto;
    getUuid(): UUID | undefined;
    /** Knowledge time; undefined when unset (the request's as_of applies). */
    getAsOf(): ZonedDateTime | undefined;
    getSecurityId(): UUID;
    getExDate(): LocalDate;
    getRecordDate(): LocalDate | undefined;
    /** Undefined when unknown: never a default date. */
    getPayDate(): LocalDate | undefined;
    getAmount(): CompactDecimal;
    getSettlementCurrency(): SecurityProto;
    getDividendType(): DividendTypeProto;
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
export declare class Split {
    readonly proto: SplitProto;
    constructor(proto: SplitProto);
    /** A stamped SplitProto. An undefined optional argument leaves the field unset. */
    static create(args: SplitArgs): Split;
    /** A copy of the proto, stamped with its own object_type and version. */
    toProto(): SplitProto;
    getUuid(): UUID | undefined;
    /** Knowledge time; undefined when unset (the request's as_of applies). */
    getAsOf(): ZonedDateTime | undefined;
    getSecurityId(): UUID;
    getExDate(): LocalDate;
    getFromQuantity(): CompactDecimal;
    getToQuantity(): CompactDecimal;
    /** Undefined when no cash in lieu was paid: never 0. */
    getCashInLieu(): CompactDecimal | undefined;
}
