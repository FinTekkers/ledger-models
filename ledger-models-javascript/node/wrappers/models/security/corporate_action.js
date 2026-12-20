"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Split = exports.Dividend = void 0;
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
const dividend_pb_1 = require("../../../fintekkers/models/security/corporate_action/dividend_pb");
const split_pb_1 = require("../../../fintekkers/models/security/corporate_action/split_pb");
const object_types_1 = require("../../util/object-types");
const errors_1 = require("../errors");
const date_1 = require("../utils/date");
const datetime_1 = require("../utils/datetime");
const decimal_1 = require("../utils/decimal");
const uuid_1 = require("../utils/uuid");
function unset(owner, field) {
    return new errors_1.ModelValidationError([(0, errors_1.violation)(field, safeUuid(owner), `${field} is required but unset`)]);
}
function safeUuid(proto) {
    const raw = proto === null || proto === void 0 ? void 0 : proto.getRawUuid_asU8();
    return raw && raw.length === 16 ? uuid_1.UUID.fromU8Array(raw) : undefined;
}
function optionalUuid(value, field) {
    return (0, decimal_1.withField)(field, () => uuid_1.UUID.fromUUIDProto(value));
}
/** An unset or all-zero date is unset, as Java's isUnsetLocalDate. */
function optionalDate(value) {
    if (!value || (value.getYear() === 0 && value.getMonth() === 0 && value.getDay() === 0))
        return undefined;
    return new date_1.LocalDate(value);
}
function optionalDecimal(value, field) {
    if (!value || (0, decimal_1.isUnsetDecimal)(value))
        return undefined;
    return (0, decimal_1.withField)(field, () => (0, decimal_1.decodeDecimal)(value));
}
function required(value, owner, field) {
    if (value === undefined)
        throw unset(owner, field);
    return value;
}
/**
 * One cash dividend. `amount` is gross per pre-split share as of ex_date, in
 * settlement_currency.
 */
class Dividend {
    constructor(proto) {
        this.proto = proto;
    }
    /** A stamped DividendProto. An undefined optional argument leaves the field unset. */
    static create(args) {
        const proto = new dividend_pb_1.DividendProto()
            .setSecurityId(args.securityId.toUUIDProto())
            .setExDate(args.exDate.toProto())
            .setAmount((0, decimal_1.encodeDecimal)(args.amount))
            .setSettlementCurrency(args.settlementCurrency)
            .setDividendType(args.dividendType);
        if (args.asOf)
            proto.setAsOf(args.asOf.toProto());
        if (args.payDate)
            proto.setPayDate(args.payDate.toProto());
        if (args.recordDate)
            proto.setRecordDate(args.recordDate.toProto());
        if (args.uuid)
            proto.setUuid(args.uuid.toUUIDProto());
        return new Dividend((0, object_types_1.stampOwn)(proto));
    }
    /** A copy of the proto, stamped with its own object_type and version. */
    toProto() {
        return (0, object_types_1.stampOwn)(this.proto.cloneMessage());
    }
    getUuid() {
        return optionalUuid(this.proto.getUuid(), 'uuid');
    }
    /** Knowledge time; undefined when unset (the request's as_of applies). */
    getAsOf() {
        return this.proto.hasAsOf() ? datetime_1.ZonedDateTime.fromRequired(this.proto.getAsOf(), 'as_of') : undefined;
    }
    getSecurityId() {
        return required(optionalUuid(this.proto.getSecurityId(), 'security_id'), this.proto.getUuid(), 'security_id');
    }
    getExDate() {
        return required(optionalDate(this.proto.getExDate()), this.proto.getUuid(), 'ex_date');
    }
    getRecordDate() {
        return optionalDate(this.proto.getRecordDate());
    }
    /** Undefined when unknown: never a default date. */
    getPayDate() {
        return optionalDate(this.proto.getPayDate());
    }
    getAmount() {
        return required(optionalDecimal(this.proto.getAmount(), 'amount'), this.proto.getUuid(), 'amount');
    }
    getSettlementCurrency() {
        return required(this.proto.getSettlementCurrency(), this.proto.getUuid(), 'settlement_currency');
    }
    getDividendType() {
        return this.proto.getDividendType();
    }
}
exports.Dividend = Dividend;
/** One split: fromQuantity old shares become toQuantity new shares. */
class Split {
    constructor(proto) {
        this.proto = proto;
    }
    /** A stamped SplitProto. An undefined optional argument leaves the field unset. */
    static create(args) {
        const proto = new split_pb_1.SplitProto()
            .setSecurityId(args.securityId.toUUIDProto())
            .setExDate(args.exDate.toProto())
            .setFromQuantity((0, decimal_1.encodeDecimal)(args.fromQuantity))
            .setToQuantity((0, decimal_1.encodeDecimal)(args.toQuantity));
        if (args.asOf)
            proto.setAsOf(args.asOf.toProto());
        if (args.cashInLieu)
            proto.setCashInLieu((0, decimal_1.encodeDecimal)(args.cashInLieu));
        if (args.uuid)
            proto.setUuid(args.uuid.toUUIDProto());
        return new Split((0, object_types_1.stampOwn)(proto));
    }
    /** A copy of the proto, stamped with its own object_type and version. */
    toProto() {
        return (0, object_types_1.stampOwn)(this.proto.cloneMessage());
    }
    getUuid() {
        return optionalUuid(this.proto.getUuid(), 'uuid');
    }
    /** Knowledge time; undefined when unset (the request's as_of applies). */
    getAsOf() {
        return this.proto.hasAsOf() ? datetime_1.ZonedDateTime.fromRequired(this.proto.getAsOf(), 'as_of') : undefined;
    }
    getSecurityId() {
        return required(optionalUuid(this.proto.getSecurityId(), 'security_id'), this.proto.getUuid(), 'security_id');
    }
    getExDate() {
        return required(optionalDate(this.proto.getExDate()), this.proto.getUuid(), 'ex_date');
    }
    getFromQuantity() {
        return required(optionalDecimal(this.proto.getFromQuantity(), 'from_quantity'), this.proto.getUuid(), 'from_quantity');
    }
    getToQuantity() {
        return required(optionalDecimal(this.proto.getToQuantity(), 'to_quantity'), this.proto.getUuid(), 'to_quantity');
    }
    /** Undefined when no cash in lieu was paid: never 0. */
    getCashInLieu() {
        return optionalDecimal(this.proto.getCashInLieu(), 'cash_in_lieu');
    }
}
exports.Split = Split;
//# sourceMappingURL=corporate_action.js.map