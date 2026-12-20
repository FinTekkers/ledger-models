// package: fintekkers.requests.util.errors
// file: fintekkers/requests/util/errors/error.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_position_measure_pb from "../../../../fintekkers/models/position/measure_pb";
import * as fintekkers_requests_util_errors_message_pb from "../../../../fintekkers/requests/util/errors/message_pb";
import * as fintekkers_requests_util_errors_field_violation_pb from "../../../../fintekkers/requests/util/errors/field_violation_pb";

export class ErrorProto extends jspb.Message { 
    getCode(): ErrorCode;
    setCode(value: ErrorCode): ErrorProto;

    hasDetail(): boolean;
    clearDetail(): void;
    getDetail(): fintekkers_requests_util_errors_message_pb.Message | undefined;
    setDetail(value?: fintekkers_requests_util_errors_message_pb.Message): ErrorProto;
    clearViolationsList(): void;
    getViolationsList(): Array<fintekkers_requests_util_errors_field_violation_pb.FieldViolationProto>;
    setViolationsList(value: Array<fintekkers_requests_util_errors_field_violation_pb.FieldViolationProto>): ErrorProto;
    addViolations(value?: fintekkers_requests_util_errors_field_violation_pb.FieldViolationProto, index?: number): fintekkers_requests_util_errors_field_violation_pb.FieldViolationProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): ErrorProto.AsObject;
    static toObject(includeInstance: boolean, msg: ErrorProto): ErrorProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: ErrorProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): ErrorProto;
    static deserializeBinaryFromReader(message: ErrorProto, reader: jspb.BinaryReader): ErrorProto;
}

export namespace ErrorProto {
    export type AsObject = {
        code: ErrorCode,
        detail?: fintekkers_requests_util_errors_message_pb.Message.AsObject,
        violationsList: Array<fintekkers_requests_util_errors_field_violation_pb.FieldViolationProto.AsObject>,
    }
}

export class WarningProto extends jspb.Message { 
    getCode(): ErrorCode;
    setCode(value: ErrorCode): WarningProto;

    hasDetail(): boolean;
    clearDetail(): void;
    getDetail(): fintekkers_requests_util_errors_message_pb.Message | undefined;
    setDetail(value?: fintekkers_requests_util_errors_message_pb.Message): WarningProto;

    hasPositionWarning(): boolean;
    clearPositionWarning(): void;
    getPositionWarning(): PositionWarningProto | undefined;
    setPositionWarning(value?: PositionWarningProto): WarningProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): WarningProto.AsObject;
    static toObject(includeInstance: boolean, msg: WarningProto): WarningProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: WarningProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): WarningProto;
    static deserializeBinaryFromReader(message: WarningProto, reader: jspb.BinaryReader): WarningProto;
}

export namespace WarningProto {
    export type AsObject = {
        code: ErrorCode,
        detail?: fintekkers_requests_util_errors_message_pb.Message.AsObject,
        positionWarning?: PositionWarningProto.AsObject,
    }
}

export class PositionWarningProto extends jspb.Message { 
    getPositionIndex(): number;
    setPositionIndex(value: number): PositionWarningProto;
    getMeasure(): fintekkers_models_position_measure_pb.MeasureProto;
    setMeasure(value: fintekkers_models_position_measure_pb.MeasureProto): PositionWarningProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): PositionWarningProto.AsObject;
    static toObject(includeInstance: boolean, msg: PositionWarningProto): PositionWarningProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: PositionWarningProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): PositionWarningProto;
    static deserializeBinaryFromReader(message: PositionWarningProto, reader: jspb.BinaryReader): PositionWarningProto;
}

export namespace PositionWarningProto {
    export type AsObject = {
        positionIndex: number,
        measure: fintekkers_models_position_measure_pb.MeasureProto,
    }
}

export enum ErrorCode {
    UNKNOWN_ERROR = 0,
    WARNING = 1,
    CALLABLE_WITHOUT_SCHEDULE = 2,
    NO_CALL_AFTER_SETTLEMENT = 3,
    STALE_PRICE = 4,
    NO_PRICE = 5,
    ZERO_COST = 6,
    UNSUPPORTED_IN_VIEW = 7,
    TIPS_NO_CPI = 8,
}
