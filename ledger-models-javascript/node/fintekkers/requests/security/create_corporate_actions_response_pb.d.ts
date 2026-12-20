// package: fintekkers.requests.security
// file: fintekkers/requests/security/create_corporate_actions_response.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_security_corporate_action_dividend_pb from "../../../fintekkers/models/security/corporate_action/dividend_pb";
import * as fintekkers_models_security_corporate_action_split_pb from "../../../fintekkers/models/security/corporate_action/split_pb";
import * as fintekkers_models_util_object_type_pb from "../../../fintekkers/models/util/object_type_pb";
import * as fintekkers_models_util_version_pb from "../../../fintekkers/models/util/version_pb";
import * as fintekkers_requests_security_create_corporate_actions_request_pb from "../../../fintekkers/requests/security/create_corporate_actions_request_pb";
import * as fintekkers_requests_util_errors_summary_pb from "../../../fintekkers/requests/util/errors/summary_pb";

export class CreateCorporateActionsResponseProto extends jspb.Message { 
    getObjectType(): fintekkers_models_util_object_type_pb.ObjectTypeProto;
    setObjectType(value: fintekkers_models_util_object_type_pb.ObjectTypeProto): CreateCorporateActionsResponseProto;

    hasVersion(): boolean;
    clearVersion(): void;
    getVersion(): fintekkers_models_util_version_pb.VersionProto | undefined;
    setVersion(value?: fintekkers_models_util_version_pb.VersionProto): CreateCorporateActionsResponseProto;

    hasCorporateActionsRequest(): boolean;
    clearCorporateActionsRequest(): void;
    getCorporateActionsRequest(): fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto | undefined;
    setCorporateActionsRequest(value?: fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto): CreateCorporateActionsResponseProto;
    clearDividendsList(): void;
    getDividendsList(): Array<fintekkers_models_security_corporate_action_dividend_pb.DividendProto>;
    setDividendsList(value: Array<fintekkers_models_security_corporate_action_dividend_pb.DividendProto>): CreateCorporateActionsResponseProto;
    addDividends(value?: fintekkers_models_security_corporate_action_dividend_pb.DividendProto, index?: number): fintekkers_models_security_corporate_action_dividend_pb.DividendProto;
    clearSplitsList(): void;
    getSplitsList(): Array<fintekkers_models_security_corporate_action_split_pb.SplitProto>;
    setSplitsList(value: Array<fintekkers_models_security_corporate_action_split_pb.SplitProto>): CreateCorporateActionsResponseProto;
    addSplits(value?: fintekkers_models_security_corporate_action_split_pb.SplitProto, index?: number): fintekkers_models_security_corporate_action_split_pb.SplitProto;

    hasErrorsOrWarnings(): boolean;
    clearErrorsOrWarnings(): void;
    getErrorsOrWarnings(): fintekkers_requests_util_errors_summary_pb.SummaryProto | undefined;
    setErrorsOrWarnings(value?: fintekkers_requests_util_errors_summary_pb.SummaryProto): CreateCorporateActionsResponseProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): CreateCorporateActionsResponseProto.AsObject;
    static toObject(includeInstance: boolean, msg: CreateCorporateActionsResponseProto): CreateCorporateActionsResponseProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: CreateCorporateActionsResponseProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): CreateCorporateActionsResponseProto;
    static deserializeBinaryFromReader(message: CreateCorporateActionsResponseProto, reader: jspb.BinaryReader): CreateCorporateActionsResponseProto;
}

export namespace CreateCorporateActionsResponseProto {
    export type AsObject = {
        objectType: fintekkers_models_util_object_type_pb.ObjectTypeProto,
        version?: fintekkers_models_util_version_pb.VersionProto.AsObject,
        corporateActionsRequest?: fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto.AsObject,
        dividendsList: Array<fintekkers_models_security_corporate_action_dividend_pb.DividendProto.AsObject>,
        splitsList: Array<fintekkers_models_security_corporate_action_split_pb.SplitProto.AsObject>,
        errorsOrWarnings?: fintekkers_requests_util_errors_summary_pb.SummaryProto.AsObject,
    }
}
