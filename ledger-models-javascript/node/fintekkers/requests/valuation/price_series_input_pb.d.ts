// package: fintekkers.requests.valuation
// file: fintekkers/requests/valuation/price_series_input.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_price_price_series_pb from "../../../fintekkers/models/price/price_series_pb";
import * as fintekkers_models_security_corporate_action_dividend_pb from "../../../fintekkers/models/security/corporate_action/dividend_pb";
import * as fintekkers_models_security_corporate_action_split_pb from "../../../fintekkers/models/security/corporate_action/split_pb";
import * as fintekkers_models_util_local_date_pb from "../../../fintekkers/models/util/local_date_pb";
import * as fintekkers_models_util_local_timestamp_pb from "../../../fintekkers/models/util/local_timestamp_pb";
import * as fintekkers_models_util_object_type_pb from "../../../fintekkers/models/util/object_type_pb";
import * as fintekkers_models_util_uuid_pb from "../../../fintekkers/models/util/uuid_pb";
import * as fintekkers_models_util_version_pb from "../../../fintekkers/models/util/version_pb";

export class PriceSeriesInputProto extends jspb.Message { 
    getObjectType(): fintekkers_models_util_object_type_pb.ObjectTypeProto;
    setObjectType(value: fintekkers_models_util_object_type_pb.ObjectTypeProto): PriceSeriesInputProto;

    hasVersion(): boolean;
    clearVersion(): void;
    getVersion(): fintekkers_models_util_version_pb.VersionProto | undefined;
    setVersion(value?: fintekkers_models_util_version_pb.VersionProto): PriceSeriesInputProto;

    hasSecurityId(): boolean;
    clearSecurityId(): void;
    getSecurityId(): fintekkers_models_util_uuid_pb.UUIDProto | undefined;
    setSecurityId(value?: fintekkers_models_util_uuid_pb.UUIDProto): PriceSeriesInputProto;

    hasStartDate(): boolean;
    clearStartDate(): void;
    getStartDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setStartDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): PriceSeriesInputProto;

    hasEndDate(): boolean;
    clearEndDate(): void;
    getEndDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setEndDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): PriceSeriesInputProto;
    clearBasesList(): void;
    getBasesList(): Array<fintekkers_models_price_price_series_pb.PriceSeriesBasisProto>;
    setBasesList(value: Array<fintekkers_models_price_price_series_pb.PriceSeriesBasisProto>): PriceSeriesInputProto;
    addBases(value: fintekkers_models_price_price_series_pb.PriceSeriesBasisProto, index?: number): fintekkers_models_price_price_series_pb.PriceSeriesBasisProto;

    hasAsOf(): boolean;
    clearAsOf(): void;
    getAsOf(): fintekkers_models_util_local_timestamp_pb.LocalTimestampProto | undefined;
    setAsOf(value?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto): PriceSeriesInputProto;
    clearClosesList(): void;
    getClosesList(): Array<fintekkers_models_price_price_series_pb.PriceSeriesPointProto>;
    setClosesList(value: Array<fintekkers_models_price_price_series_pb.PriceSeriesPointProto>): PriceSeriesInputProto;
    addCloses(value?: fintekkers_models_price_price_series_pb.PriceSeriesPointProto, index?: number): fintekkers_models_price_price_series_pb.PriceSeriesPointProto;
    clearDividendsList(): void;
    getDividendsList(): Array<fintekkers_models_security_corporate_action_dividend_pb.DividendProto>;
    setDividendsList(value: Array<fintekkers_models_security_corporate_action_dividend_pb.DividendProto>): PriceSeriesInputProto;
    addDividends(value?: fintekkers_models_security_corporate_action_dividend_pb.DividendProto, index?: number): fintekkers_models_security_corporate_action_dividend_pb.DividendProto;
    clearSplitsList(): void;
    getSplitsList(): Array<fintekkers_models_security_corporate_action_split_pb.SplitProto>;
    setSplitsList(value: Array<fintekkers_models_security_corporate_action_split_pb.SplitProto>): PriceSeriesInputProto;
    addSplits(value?: fintekkers_models_security_corporate_action_split_pb.SplitProto, index?: number): fintekkers_models_security_corporate_action_split_pb.SplitProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): PriceSeriesInputProto.AsObject;
    static toObject(includeInstance: boolean, msg: PriceSeriesInputProto): PriceSeriesInputProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: PriceSeriesInputProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): PriceSeriesInputProto;
    static deserializeBinaryFromReader(message: PriceSeriesInputProto, reader: jspb.BinaryReader): PriceSeriesInputProto;
}

export namespace PriceSeriesInputProto {
    export type AsObject = {
        objectType: fintekkers_models_util_object_type_pb.ObjectTypeProto,
        version?: fintekkers_models_util_version_pb.VersionProto.AsObject,
        securityId?: fintekkers_models_util_uuid_pb.UUIDProto.AsObject,
        startDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        endDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        basesList: Array<fintekkers_models_price_price_series_pb.PriceSeriesBasisProto>,
        asOf?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.AsObject,
        closesList: Array<fintekkers_models_price_price_series_pb.PriceSeriesPointProto.AsObject>,
        dividendsList: Array<fintekkers_models_security_corporate_action_dividend_pb.DividendProto.AsObject>,
        splitsList: Array<fintekkers_models_security_corporate_action_split_pb.SplitProto.AsObject>,
    }
}
