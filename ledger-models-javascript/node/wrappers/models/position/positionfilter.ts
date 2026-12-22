import { FieldMapEntry, PositionFilterOperator } from '../../../fintekkers/models/position/position_util_pb';
import { FieldProto } from '../../../fintekkers/models/position/field_pb';
import { pack } from '../utils/serialization.util';
import { PositionFilterProto } from '../../../fintekkers/models/position/position_filter_pb';
import type { Identifier } from '../security/identifier';
import { ObjectTypeProto } from '../../../fintekkers/models/util/object_type_pb';
import { stamp } from '../../util/object-types';

export class PositionFilter {
    filters: FieldMapEntry[];

    constructor() {
        this.filters = [];
    }

    /**
     * @param {*} field FieldProto.ASSET_CLASS, as an example
     * @param {*} fieldValueString The appropriate value for the FieldProto, e.g. FieldProto.ASSET_CLASS would have a string fieldValue
     */
    addEqualsStringFilter(field: FieldProto, fieldValueString: string): PositionFilter {
        return this.addFilter(field, PositionFilterOperator.EQUALS, null, fieldValueString);
    }

    /**
     * @param {*} field FieldProto.ASSET_CLASS, as an example
     * @param {*} fieldValue The appropriate value for the FieldProto, e.g. FieldProto.ASSET_CLASS would have a string fieldValue
     */
    addEqualsFilter(field: FieldProto, fieldValue: any): PositionFilter {
        if (typeof fieldValue === 'string') {
            return this.addEqualsStringFilter(field, fieldValue as string);
        } else {
            return this.addFilter(field, PositionFilterOperator.EQUALS, fieldValue, undefined);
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
    addFilter(field: FieldProto, operator: PositionFilterOperator, fieldValue?: any, fieldValueString?: string): PositionFilter {
        if ((field === FieldProto.STRATEGY || field === FieldProto.TRADE_NAME) &&
            operator !== PositionFilterOperator.EQUALS && operator !== PositionFilterOperator.NOT_EQUALS) {
            throw new Error(`Operator ${operator} is not supported for field ${field}; use EQUALS or NOT_EQUALS`);
        }

        const fieldMapEntry = new FieldMapEntry();
        fieldMapEntry.setField(field);
        fieldMapEntry.setOperator(operator);

        if (fieldValueString)
            fieldMapEntry.setStringValue(fieldValueString);
        else if (fieldValue !== null && fieldValue !== undefined) {
            // Check if it's an enum value (number)
            if (typeof fieldValue === 'number') {
                fieldMapEntry.setEnumValue(fieldValue);
            } else {
                fieldMapEntry.setFieldValuePacked(pack(fieldValue));
            }
        } else {
            throw new Error("Need to provide a string, enum value (number), or object");
        }

        this.filters.push(fieldMapEntry);
        return this;
    }

    //TODO: Add support for other objects
    addObjectFilter(field: FieldProto, object: Identifier): PositionFilter {
        const fieldMapEntry = new FieldMapEntry();
        fieldMapEntry.setField(field);
        fieldMapEntry.setOperator(PositionFilterOperator.EQUALS);
        fieldMapEntry.setFieldValuePacked(pack(object));
        this.filters.push(fieldMapEntry);
        return this;
    }

    /**
     * Every entry, in insertion order; with a field, only that field's entries, in order.
     * A field may carry several entries (e.g. a TRADE_DATE range); all are ANDed (LM-659).
     */
    getFilters(field?: FieldProto): Array<FieldMapEntry> {
        if (field === undefined)
            return this.filters;
        return this.filters.filter(entry => entry.getField() === field);
    }

    toProto(): PositionFilterProto {
        const positionFilterProto = new PositionFilterProto();
        stamp(positionFilterProto, ObjectTypeProto.OBJECT_TYPE_POSITION_FILTER);
        positionFilterProto.setFiltersList(this.filters);

        return positionFilterProto;
    }

    /**
     * Wraps every entry of `proto`, in order. Repeated fields are kept, never merged
     * or deduped (LM-659).
     */
    static fromProto(proto: PositionFilterProto): PositionFilter {
        const filter = new PositionFilter();
        filter.filters = proto.getFiltersList().slice();
        return filter;
    }
}
