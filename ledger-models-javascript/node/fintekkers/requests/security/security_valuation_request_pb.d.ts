// package: fintekkers.requests.security
// file: fintekkers/requests/security/security_valuation_request.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_position_measure_pb from "../../../fintekkers/models/position/measure_pb";
import * as fintekkers_models_util_local_timestamp_pb from "../../../fintekkers/models/util/local_timestamp_pb";
import * as fintekkers_models_util_object_type_pb from "../../../fintekkers/models/util/object_type_pb";
import * as fintekkers_models_util_uuid_pb from "../../../fintekkers/models/util/uuid_pb";
import * as fintekkers_models_util_version_pb from "../../../fintekkers/models/util/version_pb";

export class SecurityValuationRequestProto extends jspb.Message { 
    getObjectType(): fintekkers_models_util_object_type_pb.ObjectTypeProto;
    setObjectType(value: fintekkers_models_util_object_type_pb.ObjectTypeProto): SecurityValuationRequestProto;

    hasVersion(): boolean;
    clearVersion(): void;
    getVersion(): fintekkers_models_util_version_pb.VersionProto | undefined;
    setVersion(value?: fintekkers_models_util_version_pb.VersionProto): SecurityValuationRequestProto;

    hasSecurityId(): boolean;
    clearSecurityId(): void;
    getSecurityId(): fintekkers_models_util_uuid_pb.UUIDProto | undefined;
    setSecurityId(value?: fintekkers_models_util_uuid_pb.UUIDProto): SecurityValuationRequestProto;

    hasAsofDatetime(): boolean;
    clearAsofDatetime(): void;
    getAsofDatetime(): fintekkers_models_util_local_timestamp_pb.LocalTimestampProto | undefined;
    setAsofDatetime(value?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto): SecurityValuationRequestProto;
    clearMeasuresList(): void;
    getMeasuresList(): Array<fintekkers_models_position_measure_pb.MeasureProto>;
    setMeasuresList(value: Array<fintekkers_models_position_measure_pb.MeasureProto>): SecurityValuationRequestProto;
    addMeasures(value: fintekkers_models_position_measure_pb.MeasureProto, index?: number): fintekkers_models_position_measure_pb.MeasureProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): SecurityValuationRequestProto.AsObject;
    static toObject(includeInstance: boolean, msg: SecurityValuationRequestProto): SecurityValuationRequestProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: SecurityValuationRequestProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): SecurityValuationRequestProto;
    static deserializeBinaryFromReader(message: SecurityValuationRequestProto, reader: jspb.BinaryReader): SecurityValuationRequestProto;
}

export namespace SecurityValuationRequestProto {
    export type AsObject = {
        objectType: fintekkers_models_util_object_type_pb.ObjectTypeProto,
        version?: fintekkers_models_util_version_pb.VersionProto.AsObject,
        securityId?: fintekkers_models_util_uuid_pb.UUIDProto.AsObject,
        asofDatetime?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.AsObject,
        measuresList: Array<fintekkers_models_position_measure_pb.MeasureProto>,
    }
}
