// package: fintekkers.models.price
// file: fintekkers/models/price/price_series.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_util_decimal_value_pb from "../../../fintekkers/models/util/decimal_value_pb";
import * as fintekkers_models_util_local_date_pb from "../../../fintekkers/models/util/local_date_pb";

export class PriceSeriesProto extends jspb.Message { 
    getBasis(): PriceSeriesBasisProto;
    setBasis(value: PriceSeriesBasisProto): PriceSeriesProto;
    clearPointsList(): void;
    getPointsList(): Array<PriceSeriesPointProto>;
    setPointsList(value: Array<PriceSeriesPointProto>): PriceSeriesProto;
    addPoints(value?: PriceSeriesPointProto, index?: number): PriceSeriesPointProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): PriceSeriesProto.AsObject;
    static toObject(includeInstance: boolean, msg: PriceSeriesProto): PriceSeriesProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: PriceSeriesProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): PriceSeriesProto;
    static deserializeBinaryFromReader(message: PriceSeriesProto, reader: jspb.BinaryReader): PriceSeriesProto;
}

export namespace PriceSeriesProto {
    export type AsObject = {
        basis: PriceSeriesBasisProto,
        pointsList: Array<PriceSeriesPointProto.AsObject>,
    }
}

export class PriceSeriesPointProto extends jspb.Message { 

    hasDate(): boolean;
    clearDate(): void;
    getDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): PriceSeriesPointProto;

    hasValue(): boolean;
    clearValue(): void;
    getValue(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setValue(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): PriceSeriesPointProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): PriceSeriesPointProto.AsObject;
    static toObject(includeInstance: boolean, msg: PriceSeriesPointProto): PriceSeriesPointProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: PriceSeriesPointProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): PriceSeriesPointProto;
    static deserializeBinaryFromReader(message: PriceSeriesPointProto, reader: jspb.BinaryReader): PriceSeriesPointProto;
}

export namespace PriceSeriesPointProto {
    export type AsObject = {
        date?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
    }
}

export enum PriceSeriesBasisProto {
    UNKNOWN_PRICE_SERIES_BASIS = 0,
    RAW = 1,
    PRICE_RETURN = 2,
    TOTAL_RETURN = 3,
}
