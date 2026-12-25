// package: fintekkers.requests.security
// file: fintekkers/requests/security/security_valuation_response.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_price_price_pb from "../../../fintekkers/models/price/price_pb";
import * as fintekkers_models_util_object_type_pb from "../../../fintekkers/models/util/object_type_pb";
import * as fintekkers_models_util_version_pb from "../../../fintekkers/models/util/version_pb";
import * as fintekkers_requests_valuation_valuation_response_pb from "../../../fintekkers/requests/valuation/valuation_response_pb";

export class SecurityValuationResponseProto extends jspb.Message { 
    getObjectType(): fintekkers_models_util_object_type_pb.ObjectTypeProto;
    setObjectType(value: fintekkers_models_util_object_type_pb.ObjectTypeProto): SecurityValuationResponseProto;

    hasVersion(): boolean;
    clearVersion(): void;
    getVersion(): fintekkers_models_util_version_pb.VersionProto | undefined;
    setVersion(value?: fintekkers_models_util_version_pb.VersionProto): SecurityValuationResponseProto;

    hasValuation(): boolean;
    clearValuation(): void;
    getValuation(): fintekkers_requests_valuation_valuation_response_pb.ValuationResponseProto | undefined;
    setValuation(value?: fintekkers_requests_valuation_valuation_response_pb.ValuationResponseProto): SecurityValuationResponseProto;

    hasSecurityPrice(): boolean;
    clearSecurityPrice(): void;
    getSecurityPrice(): fintekkers_models_price_price_pb.PriceProto | undefined;
    setSecurityPrice(value?: fintekkers_models_price_price_pb.PriceProto): SecurityValuationResponseProto;

    hasUnderlierPrice(): boolean;
    clearUnderlierPrice(): void;
    getUnderlierPrice(): fintekkers_models_price_price_pb.PriceProto | undefined;
    setUnderlierPrice(value?: fintekkers_models_price_price_pb.PriceProto): SecurityValuationResponseProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): SecurityValuationResponseProto.AsObject;
    static toObject(includeInstance: boolean, msg: SecurityValuationResponseProto): SecurityValuationResponseProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: SecurityValuationResponseProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): SecurityValuationResponseProto;
    static deserializeBinaryFromReader(message: SecurityValuationResponseProto, reader: jspb.BinaryReader): SecurityValuationResponseProto;
}

export namespace SecurityValuationResponseProto {
    export type AsObject = {
        objectType: fintekkers_models_util_object_type_pb.ObjectTypeProto,
        version?: fintekkers_models_util_version_pb.VersionProto.AsObject,
        valuation?: fintekkers_requests_valuation_valuation_response_pb.ValuationResponseProto.AsObject,
        securityPrice?: fintekkers_models_price_price_pb.PriceProto.AsObject,
        underlierPrice?: fintekkers_models_price_price_pb.PriceProto.AsObject,
    }
}
