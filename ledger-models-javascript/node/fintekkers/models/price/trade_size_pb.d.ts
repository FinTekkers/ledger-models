// package: fintekkers.models.price
// file: fintekkers/models/price/trade_size.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_util_decimal_value_pb from "../../../fintekkers/models/util/decimal_value_pb";

export class TradeSizeProto extends jspb.Message { 

    hasQuantity(): boolean;
    clearQuantity(): void;
    getQuantity(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setQuantity(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): TradeSizeProto;
    getIsCapped(): boolean;
    setIsCapped(value: boolean): TradeSizeProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): TradeSizeProto.AsObject;
    static toObject(includeInstance: boolean, msg: TradeSizeProto): TradeSizeProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: TradeSizeProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): TradeSizeProto;
    static deserializeBinaryFromReader(message: TradeSizeProto, reader: jspb.BinaryReader): TradeSizeProto;
}

export namespace TradeSizeProto {
    export type AsObject = {
        quantity?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        isCapped: boolean,
    }
}
