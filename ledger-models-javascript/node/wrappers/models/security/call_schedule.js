"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CallScheduleEntry = void 0;
const call_schedule_pb_1 = require("../../../fintekkers/models/security/bond/call_schedule_pb");
const date_1 = require("../utils/date");
const decimal_1 = require("../utils/decimal");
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
class CallScheduleEntry {
    constructor(startDate, price, type, makeWholeSpreadBps = null) {
        this.startDate = startDate;
        this.price = price;
        this.type = type;
        this.makeWholeSpreadBps = makeWholeSpreadBps;
        Object.freeze(this);
    }
    toProto() {
        const p = new call_schedule_pb_1.CallScheduleEntryProto().setType(this.type);
        if (this.startDate)
            p.setStartDate((0, date_1.dateToLocalDateProto)(this.startDate));
        if (this.price)
            p.setPrice((0, decimal_1.encodeDecimal)((0, decimal_1.fromDecimalJs)(this.price)));
        if (this.makeWholeSpreadBps)
            p.setMakeWholeSpreadBps((0, decimal_1.encodeDecimal)((0, decimal_1.fromDecimalJs)(this.makeWholeSpreadBps)));
        return p;
    }
    /** Unset fields read back as null. */
    static fromProto(p) {
        return new CallScheduleEntry((0, date_1.localDateProtoToDate)(p.getStartDate()), CallScheduleEntry.toDecimal(p.getPrice()), p.getType(), CallScheduleEntry.toDecimal(p.getMakeWholeSpreadBps()));
    }
    static toDecimal(value) {
        if (!value || (0, decimal_1.isUnsetDecimal)(value))
            return null;
        return (0, decimal_1.toDecimalJs)((0, decimal_1.decodeDecimal)(value));
    }
}
exports.CallScheduleEntry = CallScheduleEntry;
//# sourceMappingURL=call_schedule.js.map