// package: fintekkers.models.security.bond
// file: fintekkers/models/security/bond/call_schedule.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_util_decimal_value_pb from "../../../../fintekkers/models/util/decimal_value_pb";
import * as fintekkers_models_util_local_date_pb from "../../../../fintekkers/models/util/local_date_pb";

export class CallScheduleEntryProto extends jspb.Message { 

    hasStartDate(): boolean;
    clearStartDate(): void;
    getStartDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setStartDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): CallScheduleEntryProto;

    hasPrice(): boolean;
    clearPrice(): void;
    getPrice(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setPrice(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): CallScheduleEntryProto;
    getType(): CallTypeProto;
    setType(value: CallTypeProto): CallScheduleEntryProto;

    hasMakeWholeSpreadBps(): boolean;
    clearMakeWholeSpreadBps(): void;
    getMakeWholeSpreadBps(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setMakeWholeSpreadBps(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): CallScheduleEntryProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): CallScheduleEntryProto.AsObject;
    static toObject(includeInstance: boolean, msg: CallScheduleEntryProto): CallScheduleEntryProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: CallScheduleEntryProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): CallScheduleEntryProto;
    static deserializeBinaryFromReader(message: CallScheduleEntryProto, reader: jspb.BinaryReader): CallScheduleEntryProto;
}

export namespace CallScheduleEntryProto {
    export type AsObject = {
        startDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        price?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        type: CallTypeProto,
        makeWholeSpreadBps?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
    }
}

export enum CallTypeProto {
    UNKNOWN_CALL_TYPE = 0,
    ONE_TIME = 1,
    FROM_DATE = 2,
    PAR_CALL = 3,
    MAKE_WHOLE = 4,
}
