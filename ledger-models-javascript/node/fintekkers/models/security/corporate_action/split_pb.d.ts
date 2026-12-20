// package: fintekkers.models.security.corporate_action
// file: fintekkers/models/security/corporate_action/split.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_util_decimal_value_pb from "../../../../fintekkers/models/util/decimal_value_pb";
import * as fintekkers_models_util_local_date_pb from "../../../../fintekkers/models/util/local_date_pb";
import * as fintekkers_models_util_local_timestamp_pb from "../../../../fintekkers/models/util/local_timestamp_pb";
import * as fintekkers_models_util_object_type_pb from "../../../../fintekkers/models/util/object_type_pb";
import * as fintekkers_models_util_uuid_pb from "../../../../fintekkers/models/util/uuid_pb";
import * as fintekkers_models_util_version_pb from "../../../../fintekkers/models/util/version_pb";

export class SplitProto extends jspb.Message { 
    getObjectType(): fintekkers_models_util_object_type_pb.ObjectTypeProto;
    setObjectType(value: fintekkers_models_util_object_type_pb.ObjectTypeProto): SplitProto;

    hasVersion(): boolean;
    clearVersion(): void;
    getVersion(): fintekkers_models_util_version_pb.VersionProto | undefined;
    setVersion(value?: fintekkers_models_util_version_pb.VersionProto): SplitProto;

    hasUuid(): boolean;
    clearUuid(): void;
    getUuid(): fintekkers_models_util_uuid_pb.UUIDProto | undefined;
    setUuid(value?: fintekkers_models_util_uuid_pb.UUIDProto): SplitProto;

    hasAsOf(): boolean;
    clearAsOf(): void;
    getAsOf(): fintekkers_models_util_local_timestamp_pb.LocalTimestampProto | undefined;
    setAsOf(value?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto): SplitProto;

    hasSecurityId(): boolean;
    clearSecurityId(): void;
    getSecurityId(): fintekkers_models_util_uuid_pb.UUIDProto | undefined;
    setSecurityId(value?: fintekkers_models_util_uuid_pb.UUIDProto): SplitProto;

    hasExDate(): boolean;
    clearExDate(): void;
    getExDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setExDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): SplitProto;

    hasFromQuantity(): boolean;
    clearFromQuantity(): void;
    getFromQuantity(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setFromQuantity(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): SplitProto;

    hasToQuantity(): boolean;
    clearToQuantity(): void;
    getToQuantity(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setToQuantity(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): SplitProto;

    hasCashInLieu(): boolean;
    clearCashInLieu(): void;
    getCashInLieu(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setCashInLieu(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): SplitProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): SplitProto.AsObject;
    static toObject(includeInstance: boolean, msg: SplitProto): SplitProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: SplitProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): SplitProto;
    static deserializeBinaryFromReader(message: SplitProto, reader: jspb.BinaryReader): SplitProto;
}

export namespace SplitProto {
    export type AsObject = {
        objectType: fintekkers_models_util_object_type_pb.ObjectTypeProto,
        version?: fintekkers_models_util_version_pb.VersionProto.AsObject,
        uuid?: fintekkers_models_util_uuid_pb.UUIDProto.AsObject,
        asOf?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.AsObject,
        securityId?: fintekkers_models_util_uuid_pb.UUIDProto.AsObject,
        exDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        fromQuantity?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        toQuantity?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        cashInLieu?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
    }
}
