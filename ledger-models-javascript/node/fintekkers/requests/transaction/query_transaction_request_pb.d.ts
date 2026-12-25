// package: fintekkers.requests.transaction
// file: fintekkers/requests/transaction/query_transaction_request.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_util_uuid_pb from "../../../fintekkers/models/util/uuid_pb";
import * as fintekkers_models_util_local_timestamp_pb from "../../../fintekkers/models/util/local_timestamp_pb";
import * as fintekkers_models_position_position_filter_pb from "../../../fintekkers/models/position/position_filter_pb";
import * as fintekkers_models_util_object_type_pb from "../../../fintekkers/models/util/object_type_pb";
import * as fintekkers_models_util_version_pb from "../../../fintekkers/models/util/version_pb";
import * as fintekkers_requests_transaction_transaction_order_by_pb from "../../../fintekkers/requests/transaction/transaction_order_by_pb";

export class QueryTransactionRequestProto extends jspb.Message { 
    getObjectType(): fintekkers_models_util_object_type_pb.ObjectTypeProto;
    setObjectType(value: fintekkers_models_util_object_type_pb.ObjectTypeProto): QueryTransactionRequestProto;

    hasVersion(): boolean;
    clearVersion(): void;
    getVersion(): fintekkers_models_util_version_pb.VersionProto | undefined;
    setVersion(value?: fintekkers_models_util_version_pb.VersionProto): QueryTransactionRequestProto;
    clearUuidsList(): void;
    getUuidsList(): Array<fintekkers_models_util_uuid_pb.UUIDProto>;
    setUuidsList(value: Array<fintekkers_models_util_uuid_pb.UUIDProto>): QueryTransactionRequestProto;
    addUuids(value?: fintekkers_models_util_uuid_pb.UUIDProto, index?: number): fintekkers_models_util_uuid_pb.UUIDProto;

    hasSearchTransactionInput(): boolean;
    clearSearchTransactionInput(): void;
    getSearchTransactionInput(): fintekkers_models_position_position_filter_pb.PositionFilterProto | undefined;
    setSearchTransactionInput(value?: fintekkers_models_position_position_filter_pb.PositionFilterProto): QueryTransactionRequestProto;

    hasAsOf(): boolean;
    clearAsOf(): void;
    getAsOf(): fintekkers_models_util_local_timestamp_pb.LocalTimestampProto | undefined;
    setAsOf(value?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto): QueryTransactionRequestProto;
    getLimit(): number;
    setLimit(value: number): QueryTransactionRequestProto;
    getPageToken(): string;
    setPageToken(value: string): QueryTransactionRequestProto;
    getOrderBy(): fintekkers_requests_transaction_transaction_order_by_pb.TransactionOrderByProto;
    setOrderBy(value: fintekkers_requests_transaction_transaction_order_by_pb.TransactionOrderByProto): QueryTransactionRequestProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): QueryTransactionRequestProto.AsObject;
    static toObject(includeInstance: boolean, msg: QueryTransactionRequestProto): QueryTransactionRequestProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: QueryTransactionRequestProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): QueryTransactionRequestProto;
    static deserializeBinaryFromReader(message: QueryTransactionRequestProto, reader: jspb.BinaryReader): QueryTransactionRequestProto;
}

export namespace QueryTransactionRequestProto {
    export type AsObject = {
        objectType: fintekkers_models_util_object_type_pb.ObjectTypeProto,
        version?: fintekkers_models_util_version_pb.VersionProto.AsObject,
        uuidsList: Array<fintekkers_models_util_uuid_pb.UUIDProto.AsObject>,
        searchTransactionInput?: fintekkers_models_position_position_filter_pb.PositionFilterProto.AsObject,
        asOf?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.AsObject,
        limit: number,
        pageToken: string,
        orderBy: fintekkers_requests_transaction_transaction_order_by_pb.TransactionOrderByProto,
    }
}
