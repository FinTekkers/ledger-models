// package: fintekkers.requests.price
// file: fintekkers/requests/price/price_series_response.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_price_price_series_pb from "../../../fintekkers/models/price/price_series_pb";
import * as fintekkers_models_util_object_type_pb from "../../../fintekkers/models/util/object_type_pb";
import * as fintekkers_models_util_uuid_pb from "../../../fintekkers/models/util/uuid_pb";
import * as fintekkers_models_util_version_pb from "../../../fintekkers/models/util/version_pb";

export class PriceSeriesResponseProto extends jspb.Message { 
    getObjectType(): fintekkers_models_util_object_type_pb.ObjectTypeProto;
    setObjectType(value: fintekkers_models_util_object_type_pb.ObjectTypeProto): PriceSeriesResponseProto;

    hasVersion(): boolean;
    clearVersion(): void;
    getVersion(): fintekkers_models_util_version_pb.VersionProto | undefined;
    setVersion(value?: fintekkers_models_util_version_pb.VersionProto): PriceSeriesResponseProto;

    hasSecurityId(): boolean;
    clearSecurityId(): void;
    getSecurityId(): fintekkers_models_util_uuid_pb.UUIDProto | undefined;
    setSecurityId(value?: fintekkers_models_util_uuid_pb.UUIDProto): PriceSeriesResponseProto;
    clearSeriesList(): void;
    getSeriesList(): Array<fintekkers_models_price_price_series_pb.PriceSeriesProto>;
    setSeriesList(value: Array<fintekkers_models_price_price_series_pb.PriceSeriesProto>): PriceSeriesResponseProto;
    addSeries(value?: fintekkers_models_price_price_series_pb.PriceSeriesProto, index?: number): fintekkers_models_price_price_series_pb.PriceSeriesProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): PriceSeriesResponseProto.AsObject;
    static toObject(includeInstance: boolean, msg: PriceSeriesResponseProto): PriceSeriesResponseProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: PriceSeriesResponseProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): PriceSeriesResponseProto;
    static deserializeBinaryFromReader(message: PriceSeriesResponseProto, reader: jspb.BinaryReader): PriceSeriesResponseProto;
}

export namespace PriceSeriesResponseProto {
    export type AsObject = {
        objectType: fintekkers_models_util_object_type_pb.ObjectTypeProto,
        version?: fintekkers_models_util_version_pb.VersionProto.AsObject,
        securityId?: fintekkers_models_util_uuid_pb.UUIDProto.AsObject,
        seriesList: Array<fintekkers_models_price_price_series_pb.PriceSeriesProto.AsObject>,
    }
}
