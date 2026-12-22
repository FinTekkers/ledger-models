"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PositionFilter = void 0;
const position_util_pb_1 = require("../../../fintekkers/models/position/position_util_pb");
const field_pb_1 = require("../../../fintekkers/models/position/field_pb");
const serialization_util_1 = require("../utils/serialization.util");
const position_filter_pb_1 = require("../../../fintekkers/models/position/position_filter_pb");
const object_type_pb_1 = require("../../../fintekkers/models/util/object_type_pb");
const object_types_1 = require("../../util/object-types");
class PositionFilter {
    constructor() {
        this.filters = [];
    }
    /**
     * @param {*} field FieldProto.ASSET_CLASS, as an example
     * @param {*} fieldValueString The appropriate value for the FieldProto, e.g. FieldProto.ASSET_CLASS would have a string fieldValue
     */
    addEqualsStringFilter(field, fieldValueString) {
        return this.addFilter(field, position_util_pb_1.PositionFilterOperator.EQUALS, null, fieldValueString);
    }
    /**
     * @param {*} field FieldProto.ASSET_CLASS, as an example
     * @param {*} fieldValue The appropriate value for the FieldProto, e.g. FieldProto.ASSET_CLASS would have a string fieldValue
     */
    addEqualsFilter(field, fieldValue) {
        if (typeof fieldValue === 'string') {
            return this.addEqualsStringFilter(field, fieldValue);
        }
        else {
            return this.addFilter(field, position_util_pb_1.PositionFilterOperator.EQUALS, fieldValue, undefined);
        }
    }
    /**
     * STRATEGY and TRADE_NAME accept EQUALS and NOT_EQUALS only (LM-654); any other operator
     * throws, matching Java's PositionFilter.addFilter. A STRATEGY value is a strategy UUID
     * or name; see FieldProto.STRATEGY for the matching rule.
     *
     * @param {*} field FieldProto.ASSET_CLASS, as an example
     * @param {*} fieldValue The appropriate value for the FieldProto, e.g. FieldProto.ASSET_CLASS would have a string fieldValue
     */
    addFilter(field, operator, fieldValue, fieldValueString) {
        if ((field === field_pb_1.FieldProto.STRATEGY || field === field_pb_1.FieldProto.TRADE_NAME) &&
            operator !== position_util_pb_1.PositionFilterOperator.EQUALS && operator !== position_util_pb_1.PositionFilterOperator.NOT_EQUALS) {
            throw new Error(`Operator ${operator} is not supported for field ${field}; use EQUALS or NOT_EQUALS`);
        }
        const fieldMapEntry = new position_util_pb_1.FieldMapEntry();
        fieldMapEntry.setField(field);
        fieldMapEntry.setOperator(operator);
        if (fieldValueString)
            fieldMapEntry.setStringValue(fieldValueString);
        else if (fieldValue !== null && fieldValue !== undefined) {
            // Check if it's an enum value (number)
            if (typeof fieldValue === 'number') {
                fieldMapEntry.setEnumValue(fieldValue);
            }
            else {
                fieldMapEntry.setFieldValuePacked((0, serialization_util_1.pack)(fieldValue));
            }
        }
        else {
            throw new Error("Need to provide a string, enum value (number), or object");
        }
        this.filters.push(fieldMapEntry);
        return this;
    }
    //TODO: Add support for other objects
    addObjectFilter(field, object) {
        const fieldMapEntry = new position_util_pb_1.FieldMapEntry();
        fieldMapEntry.setField(field);
        fieldMapEntry.setOperator(position_util_pb_1.PositionFilterOperator.EQUALS);
        fieldMapEntry.setFieldValuePacked((0, serialization_util_1.pack)(object));
        this.filters.push(fieldMapEntry);
        return this;
    }
    /**
     * Every entry, in insertion order; with a field, only that field's entries, in order.
     * A field may carry several entries (e.g. a TRADE_DATE range); all are ANDed (LM-659).
     */
    getFilters(field) {
        if (field === undefined)
            return this.filters;
        return this.filters.filter(entry => entry.getField() === field);
    }
    toProto() {
        const positionFilterProto = new position_filter_pb_1.PositionFilterProto();
        (0, object_types_1.stamp)(positionFilterProto, object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_POSITION_FILTER);
        positionFilterProto.setFiltersList(this.filters);
        return positionFilterProto;
    }
    /**
     * Wraps every entry of `proto`, in order. Repeated fields are kept, never merged
     * or deduped (LM-659).
     */
    static fromProto(proto) {
        const filter = new PositionFilter();
        filter.filters = proto.getFiltersList().slice();
        return filter;
    }
}
exports.PositionFilter = PositionFilter;
//# sourceMappingURL=positionfilter.js.map