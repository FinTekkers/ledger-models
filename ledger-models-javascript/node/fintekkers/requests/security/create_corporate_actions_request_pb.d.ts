// package: fintekkers.requests.security
// file: fintekkers/requests/security/create_corporate_actions_request.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_security_corporate_action_dividend_pb from "../../../fintekkers/models/security/corporate_action/dividend_pb";
import * as fintekkers_models_security_corporate_action_split_pb from "../../../fintekkers/models/security/corporate_action/split_pb";
import * as fintekkers_models_util_local_timestamp_pb from "../../../fintekkers/models/util/local_timestamp_pb";
import * as fintekkers_models_util_object_type_pb from "../../../fintekkers/models/util/object_type_pb";
import * as fintekkers_models_util_version_pb from "../../../fintekkers/models/util/version_pb";
import * as fintekkers_requests_util_operation_pb from "../../../fintekkers/requests/util/operation_pb";

export class CreateCorporateActionsRequestProto extends jspb.Message { 
    getObjectType(): fintekkers_models_util_object_type_pb.ObjectTypeProto;
    setObjectType(value: fintekkers_models_util_object_type_pb.ObjectTypeProto): CreateCorporateActionsRequestProto;

    hasVersion(): boolean;
    clearVersion(): void;
    getVersion(): fintekkers_models_util_version_pb.VersionProto | undefined;
    setVersion(value?: fintekkers_models_util_version_pb.VersionProto): CreateCorporateActionsRequestProto;
    getOperationType(): fintekkers_requests_util_operation_pb.RequestOperationTypeProto;
    setOperationType(value: fintekkers_requests_util_operation_pb.RequestOperationTypeProto): CreateCorporateActionsRequestProto;
    clearDividendsList(): void;
    getDividendsList(): Array<fintekkers_models_security_corporate_action_dividend_pb.DividendProto>;
    setDividendsList(value: Array<fintekkers_models_security_corporate_action_dividend_pb.DividendProto>): CreateCorporateActionsRequestProto;
    addDividends(value?: fintekkers_models_security_corporate_action_dividend_pb.DividendProto, index?: number): fintekkers_models_security_corporate_action_dividend_pb.DividendProto;
    clearSplitsList(): void;
    getSplitsList(): Array<fintekkers_models_security_corporate_action_split_pb.SplitProto>;
    setSplitsList(value: Array<fintekkers_models_security_corporate_action_split_pb.SplitProto>): CreateCorporateActionsRequestProto;
    addSplits(value?: fintekkers_models_security_corporate_action_split_pb.SplitProto, index?: number): fintekkers_models_security_corporate_action_split_pb.SplitProto;

    hasAsOf(): boolean;
    clearAsOf(): void;
    getAsOf(): fintekkers_models_util_local_timestamp_pb.LocalTimestampProto | undefined;
    setAsOf(value?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto): CreateCorporateActionsRequestProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): CreateCorporateActionsRequestProto.AsObject;
    static toObject(includeInstance: boolean, msg: CreateCorporateActionsRequestProto): CreateCorporateActionsRequestProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: CreateCorporateActionsRequestProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): CreateCorporateActionsRequestProto;
    static deserializeBinaryFromReader(message: CreateCorporateActionsRequestProto, reader: jspb.BinaryReader): CreateCorporateActionsRequestProto;
}

export namespace CreateCorporateActionsRequestProto {
    export type AsObject = {
        objectType: fintekkers_models_util_object_type_pb.ObjectTypeProto,
        version?: fintekkers_models_util_version_pb.VersionProto.AsObject,
        operationType: fintekkers_requests_util_operation_pb.RequestOperationTypeProto,
        dividendsList: Array<fintekkers_models_security_corporate_action_dividend_pb.DividendProto.AsObject>,
        splitsList: Array<fintekkers_models_security_corporate_action_split_pb.SplitProto.AsObject>,
        asOf?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.AsObject,
    }
}
