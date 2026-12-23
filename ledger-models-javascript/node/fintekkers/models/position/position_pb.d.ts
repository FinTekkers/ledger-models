// package: fintekkers.models.position
// file: fintekkers/models/position/position.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_position_position_util_pb from "../../../fintekkers/models/position/position_util_pb";
import * as fintekkers_models_security_security_pb from "../../../fintekkers/models/security/security_pb";
import * as fintekkers_models_util_object_type_pb from "../../../fintekkers/models/util/object_type_pb";
import * as fintekkers_models_util_version_pb from "../../../fintekkers/models/util/version_pb";
import * as fintekkers_requests_util_errors_error_pb from "../../../fintekkers/requests/util/errors/error_pb";

export class PositionProto extends jspb.Message { 
    getObjectType(): fintekkers_models_util_object_type_pb.ObjectTypeProto;
    setObjectType(value: fintekkers_models_util_object_type_pb.ObjectTypeProto): PositionProto;

    hasVersion(): boolean;
    clearVersion(): void;
    getVersion(): fintekkers_models_util_version_pb.VersionProto | undefined;
    setVersion(value?: fintekkers_models_util_version_pb.VersionProto): PositionProto;
    getPositionView(): PositionViewProto;
    setPositionView(value: PositionViewProto): PositionProto;
    getPositionType(): PositionTypeProto;
    setPositionType(value: PositionTypeProto): PositionProto;
    clearMeasuresList(): void;
    getMeasuresList(): Array<fintekkers_models_position_position_util_pb.MeasureMapEntry>;
    setMeasuresList(value: Array<fintekkers_models_position_position_util_pb.MeasureMapEntry>): PositionProto;
    addMeasures(value?: fintekkers_models_position_position_util_pb.MeasureMapEntry, index?: number): fintekkers_models_position_position_util_pb.MeasureMapEntry;
    clearFieldsList(): void;
    getFieldsList(): Array<fintekkers_models_position_position_util_pb.FieldMapEntry>;
    setFieldsList(value: Array<fintekkers_models_position_position_util_pb.FieldMapEntry>): PositionProto;
    addFields(value?: fintekkers_models_position_position_util_pb.FieldMapEntry, index?: number): fintekkers_models_position_position_util_pb.FieldMapEntry;

    hasReportingCurrency(): boolean;
    clearReportingCurrency(): void;
    getReportingCurrency(): fintekkers_models_security_security_pb.SecurityProto | undefined;
    setReportingCurrency(value?: fintekkers_models_security_security_pb.SecurityProto): PositionProto;

    hasLookthrough(): boolean;
    clearLookthrough(): void;
    getLookthrough(): PositionLookthroughProto | undefined;
    setLookthrough(value?: PositionLookthroughProto): PositionProto;
    clearWarningsList(): void;
    getWarningsList(): Array<fintekkers_requests_util_errors_error_pb.WarningProto>;
    setWarningsList(value: Array<fintekkers_requests_util_errors_error_pb.WarningProto>): PositionProto;
    addWarnings(value?: fintekkers_requests_util_errors_error_pb.WarningProto, index?: number): fintekkers_requests_util_errors_error_pb.WarningProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): PositionProto.AsObject;
    static toObject(includeInstance: boolean, msg: PositionProto): PositionProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: PositionProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): PositionProto;
    static deserializeBinaryFromReader(message: PositionProto, reader: jspb.BinaryReader): PositionProto;
}

export namespace PositionProto {
    export type AsObject = {
        objectType: fintekkers_models_util_object_type_pb.ObjectTypeProto,
        version?: fintekkers_models_util_version_pb.VersionProto.AsObject,
        positionView: PositionViewProto,
        positionType: PositionTypeProto,
        measuresList: Array<fintekkers_models_position_position_util_pb.MeasureMapEntry.AsObject>,
        fieldsList: Array<fintekkers_models_position_position_util_pb.FieldMapEntry.AsObject>,
        reportingCurrency?: fintekkers_models_security_security_pb.SecurityProto.AsObject,
        lookthrough?: PositionLookthroughProto.AsObject,
        warningsList: Array<fintekkers_requests_util_errors_error_pb.WarningProto.AsObject>,
    }
}

export class PositionLookthroughProto extends jspb.Message { 

    hasViaSecurity(): boolean;
    clearViaSecurity(): void;
    getViaSecurity(): fintekkers_models_security_security_pb.SecurityProto | undefined;
    setViaSecurity(value?: fintekkers_models_security_security_pb.SecurityProto): PositionLookthroughProto;
    getLineKind(): LookthroughLineKindProto;
    setLineKind(value: LookthroughLineKindProto): PositionLookthroughProto;
    getExcludedReason(): LookthroughExclusionReasonProto;
    setExcludedReason(value: LookthroughExclusionReasonProto): PositionLookthroughProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): PositionLookthroughProto.AsObject;
    static toObject(includeInstance: boolean, msg: PositionLookthroughProto): PositionLookthroughProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: PositionLookthroughProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): PositionLookthroughProto;
    static deserializeBinaryFromReader(message: PositionLookthroughProto, reader: jspb.BinaryReader): PositionLookthroughProto;
}

export namespace PositionLookthroughProto {
    export type AsObject = {
        viaSecurity?: fintekkers_models_security_security_pb.SecurityProto.AsObject,
        lineKind: LookthroughLineKindProto,
        excludedReason: LookthroughExclusionReasonProto,
    }
}

export enum PositionViewProto {
    UNKNOWN_POSITION_VIEW = 0,
    DEFAULT_VIEW = 1,
    STRATEGY_VIEW = 2,
}

export enum PositionTypeProto {
    UNKNOWN_POSITION_TYPE = 0,
    TRANSACTION = 1,
    TAX_LOT = 2,
}

export enum LookthroughExclusionReasonProto {
    UNKNOWN_EXCLUSION_REASON = 0,
    UNRESOLVED_HOLDING = 1,
    UNSUPPORTED_INSTRUMENT = 2,
}

export enum LookthroughLineKindProto {
    UNKNOWN_LINE_KIND = 0,
    DIRECT = 1,
    DERIVED = 2,
    CASH_AND_OTHER = 3,
    PREMIUM_DISCOUNT = 4,
    EXCLUDED = 5,
}
