// package: fintekkers.requests.security
// file: fintekkers/requests/security/query_corporate_actions_response.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_security_corporate_action_dividend_pb from "../../../fintekkers/models/security/corporate_action/dividend_pb";
import * as fintekkers_models_security_corporate_action_split_pb from "../../../fintekkers/models/security/corporate_action/split_pb";
import * as fintekkers_models_util_object_type_pb from "../../../fintekkers/models/util/object_type_pb";
import * as fintekkers_models_util_version_pb from "../../../fintekkers/models/util/version_pb";
import * as fintekkers_requests_security_query_corporate_actions_request_pb from "../../../fintekkers/requests/security/query_corporate_actions_request_pb";

export class QueryCorporateActionsResponseProto extends jspb.Message { 
    getObjectType(): fintekkers_models_util_object_type_pb.ObjectTypeProto;
    setObjectType(value: fintekkers_models_util_object_type_pb.ObjectTypeProto): QueryCorporateActionsResponseProto;

    hasVersion(): boolean;
    clearVersion(): void;
    getVersion(): fintekkers_models_util_version_pb.VersionProto | undefined;
    setVersion(value?: fintekkers_models_util_version_pb.VersionProto): QueryCorporateActionsResponseProto;

    hasQueryRequest(): boolean;
    clearQueryRequest(): void;
    getQueryRequest(): fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto | undefined;
    setQueryRequest(value?: fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto): QueryCorporateActionsResponseProto;
    clearDividendsList(): void;
    getDividendsList(): Array<fintekkers_models_security_corporate_action_dividend_pb.DividendProto>;
    setDividendsList(value: Array<fintekkers_models_security_corporate_action_dividend_pb.DividendProto>): QueryCorporateActionsResponseProto;
    addDividends(value?: fintekkers_models_security_corporate_action_dividend_pb.DividendProto, index?: number): fintekkers_models_security_corporate_action_dividend_pb.DividendProto;
    clearSplitsList(): void;
    getSplitsList(): Array<fintekkers_models_security_corporate_action_split_pb.SplitProto>;
    setSplitsList(value: Array<fintekkers_models_security_corporate_action_split_pb.SplitProto>): QueryCorporateActionsResponseProto;
    addSplits(value?: fintekkers_models_security_corporate_action_split_pb.SplitProto, index?: number): fintekkers_models_security_corporate_action_split_pb.SplitProto;
    getNextPageToken(): string;
    setNextPageToken(value: string): QueryCorporateActionsResponseProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): QueryCorporateActionsResponseProto.AsObject;
    static toObject(includeInstance: boolean, msg: QueryCorporateActionsResponseProto): QueryCorporateActionsResponseProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: QueryCorporateActionsResponseProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): QueryCorporateActionsResponseProto;
    static deserializeBinaryFromReader(message: QueryCorporateActionsResponseProto, reader: jspb.BinaryReader): QueryCorporateActionsResponseProto;
}

export namespace QueryCorporateActionsResponseProto {
    export type AsObject = {
        objectType: fintekkers_models_util_object_type_pb.ObjectTypeProto,
        version?: fintekkers_models_util_version_pb.VersionProto.AsObject,
        queryRequest?: fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto.AsObject,
        dividendsList: Array<fintekkers_models_security_corporate_action_dividend_pb.DividendProto.AsObject>,
        splitsList: Array<fintekkers_models_security_corporate_action_split_pb.SplitProto.AsObject>,
        nextPageToken: string,
    }
}
