import { CallScheduleEntryProto, CallTypeProto } from "../../../fintekkers/models/security/bond/call_schedule_pb";
import type Decimal from "decimal.js";
/**
 * One call provision of a bond (LM-550): an immutable value over
 * CallScheduleEntryProto. Read and write a bond's schedule with
 * `Security.getCallSchedule()` / `setCallSchedule()`.
 *
 * Store and return only: no sorting, validation or pricing. The street
 * convention for pricing a call is in the proto comments
 * (bond/call_schedule.proto).
 *
 * `null` means the proto field is unset. An unset `makeWholeSpreadBps` stays
 * `null`, never 0. A decimal.js `Decimal` keeps no trailing zeros, so a
 * stored `100.000` reads back as `100`.
 */
export declare class CallScheduleEntry {
    /** First date the call can be exercised. */
    readonly startDate: Date | null;
    /** Clean call price per 100 face. */
    readonly price: Decimal | null;
    readonly type: CallTypeProto;
    /** MAKE_WHOLE only: spread over the reference Treasury, in basis points. */
    readonly makeWholeSpreadBps: Decimal | null;
    constructor(startDate: Date | null, price: Decimal | null, type: CallTypeProto, makeWholeSpreadBps?: Decimal | null);
    toProto(): CallScheduleEntryProto;
    /** Unset fields read back as null. */
    static fromProto(p: CallScheduleEntryProto): CallScheduleEntry;
    private static toDecimal;
}
