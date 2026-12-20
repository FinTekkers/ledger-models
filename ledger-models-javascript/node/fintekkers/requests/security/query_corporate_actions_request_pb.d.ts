// package: fintekkers.requests.security
// file: fintekkers/requests/security/query_corporate_actions_request.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_util_local_date_pb from "../../../fintekkers/models/util/local_date_pb";
import * as fintekkers_models_util_local_timestamp_pb from "../../../fintekkers/models/util/local_timestamp_pb";
import * as fintekkers_models_util_object_type_pb from "../../../fintekkers/models/util/object_type_pb";
import * as fintekkers_models_util_uuid_pb from "../../../fintekkers/models/util/uuid_pb";
import * as fintekkers_models_util_version_pb from "../../../fintekkers/models/util/version_pb";

export class QueryCorporateActionsRequestProto extends jspb.Message { 
    getObjectType(): fintekkers_models_util_object_type_pb.ObjectTypeProto;
    setObjectType(value: fintekkers_models_util_object_type_pb.ObjectTypeProto): QueryCorporateActionsRequestProto;

    hasVersion(): boolean;
    clearVersion(): void;
    getVersion(): fintekkers_models_util_version_pb.VersionProto | undefined;
    setVersion(value?: fintekkers_models_util_version_pb.VersionProto): QueryCorporateActionsRequestProto;
    clearSecurityIdsList(): void;
    getSecurityIdsList(): Array<fintekkers_models_util_uuid_pb.UUIDProto>;
    setSecurityIdsList(value: Array<fintekkers_models_util_uuid_pb.UUIDProto>): QueryCorporateActionsRequestProto;
    addSecurityIds(value?: fintekkers_models_util_uuid_pb.UUIDProto, index?: number): fintekkers_models_util_uuid_pb.UUIDProto;

    hasExDateFrom(): boolean;
    clearExDateFrom(): void;
    getExDateFrom(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setExDateFrom(value?: fintekkers_models_util_local_date_pb.LocalDateProto): QueryCorporateActionsRequestProto;

    hasExDateTo(): boolean;
    clearExDateTo(): void;
    getExDateTo(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setExDateTo(value?: fintekkers_models_util_local_date_pb.LocalDateProto): QueryCorporateActionsRequestProto;

    hasAsOf(): boolean;
    clearAsOf(): void;
    getAsOf(): fintekkers_models_util_local_timestamp_pb.LocalTimestampProto | undefined;
    setAsOf(value?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto): QueryCorporateActionsRequestProto;
    getLimit(): number;
    setLimit(value: number): QueryCorporateActionsRequestProto;
    getPageToken(): string;
    setPageToken(value: string): QueryCorporateActionsRequestProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): QueryCorporateActionsRequestProto.AsObject;
    static toObject(includeInstance: boolean, msg: QueryCorporateActionsRequestProto): QueryCorporateActionsRequestProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: QueryCorporateActionsRequestProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): QueryCorporateActionsRequestProto;
    static deserializeBinaryFromReader(message: QueryCorporateActionsRequestProto, reader: jspb.BinaryReader): QueryCorporateActionsRequestProto;
}

export namespace QueryCorporateActionsRequestProto {
    export type AsObject = {
        objectType: fintekkers_models_util_object_type_pb.ObjectTypeProto,
        version?: fintekkers_models_util_version_pb.VersionProto.AsObject,
        securityIdsList: Array<fintekkers_models_util_uuid_pb.UUIDProto.AsObject>,
        exDateFrom?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        exDateTo?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        asOf?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.AsObject,
        limit: number,
        pageToken: string,
    }
}
