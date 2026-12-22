import { FieldMapEntry, PositionFilterOperator } from '../../../fintekkers/models/position/position_util_pb';
import { FieldProto } from '../../../fintekkers/models/position/field_pb';
import { PositionFilterProto } from '../../../fintekkers/models/position/position_filter_pb';
import type { Identifier } from '../security/identifier';
export declare class PositionFilter {
    filters: FieldMapEntry[];
    constructor();
    /**
     * @param {*} field FieldProto.ASSET_CLASS, as an example
     * @param {*} fieldValueString The appropriate value for the FieldProto, e.g. FieldProto.ASSET_CLASS would have a string fieldValue
     */
    addEqualsStringFilter(field: FieldProto, fieldValueString: string): PositionFilter;
    /**
     * @param {*} field FieldProto.ASSET_CLASS, as an example
     * @param {*} fieldValue The appropriate value for the FieldProto, e.g. FieldProto.ASSET_CLASS would have a string fieldValue
     */
    addEqualsFilter(field: FieldProto, fieldValue: any): PositionFilter;
    /**
     * STRATEGY and TRADE_NAME accept EQUALS and NOT_EQUALS only (LM-654); any other operator
     * throws, matching Java's PositionFilter.addFilter. A STRATEGY value is a strategy UUID
     * or name; see FieldProto.STRATEGY for the matching rule.
     *
     * @param {*} field FieldProto.ASSET_CLASS, as an example
     * @param {*} fieldValue The appropriate value for the FieldProto, e.g. FieldProto.ASSET_CLASS would have a string fieldValue
     */
    addFilter(field: FieldProto, operator: PositionFilterOperator, fieldValue?: any, fieldValueString?: string): PositionFilter;
    addObjectFilter(field: FieldProto, object: Identifier): PositionFilter;
    /**
     * Every entry, in insertion order; with a field, only that field's entries, in order.
     * A field may carry several entries (e.g. a TRADE_DATE range); all are ANDed (LM-659).
     */
    getFilters(field?: FieldProto): Array<FieldMapEntry>;
    toProto(): PositionFilterProto;
    /**
     * Wraps every entry of `proto`, in order. Repeated fields are kept, never merged
     * or deduped (LM-659).
     */
    static fromProto(proto: PositionFilterProto): PositionFilter;
}
