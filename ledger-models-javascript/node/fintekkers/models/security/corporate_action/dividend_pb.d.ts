// package: fintekkers.models.security.corporate_action
// file: fintekkers/models/security/corporate_action/dividend.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_security_security_pb from "../../../../fintekkers/models/security/security_pb";
import * as fintekkers_models_util_decimal_value_pb from "../../../../fintekkers/models/util/decimal_value_pb";
import * as fintekkers_models_util_local_date_pb from "../../../../fintekkers/models/util/local_date_pb";
import * as fintekkers_models_util_local_timestamp_pb from "../../../../fintekkers/models/util/local_timestamp_pb";
import * as fintekkers_models_util_object_type_pb from "../../../../fintekkers/models/util/object_type_pb";
import * as fintekkers_models_util_uuid_pb from "../../../../fintekkers/models/util/uuid_pb";
import * as fintekkers_models_util_version_pb from "../../../../fintekkers/models/util/version_pb";

export class DividendProto extends jspb.Message { 
    getObjectType(): fintekkers_models_util_object_type_pb.ObjectTypeProto;
    setObjectType(value: fintekkers_models_util_object_type_pb.ObjectTypeProto): DividendProto;

    hasVersion(): boolean;
    clearVersion(): void;
    getVersion(): fintekkers_models_util_version_pb.VersionProto | undefined;
    setVersion(value?: fintekkers_models_util_version_pb.VersionProto): DividendProto;

    hasUuid(): boolean;
    clearUuid(): void;
    getUuid(): fintekkers_models_util_uuid_pb.UUIDProto | undefined;
    setUuid(value?: fintekkers_models_util_uuid_pb.UUIDProto): DividendProto;

    hasAsOf(): boolean;
    clearAsOf(): void;
    getAsOf(): fintekkers_models_util_local_timestamp_pb.LocalTimestampProto | undefined;
    setAsOf(value?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto): DividendProto;

    hasSecurityId(): boolean;
    clearSecurityId(): void;
    getSecurityId(): fintekkers_models_util_uuid_pb.UUIDProto | undefined;
    setSecurityId(value?: fintekkers_models_util_uuid_pb.UUIDProto): DividendProto;

    hasExDate(): boolean;
    clearExDate(): void;
    getExDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setExDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): DividendProto;

    hasRecordDate(): boolean;
    clearRecordDate(): void;
    getRecordDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setRecordDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): DividendProto;

    hasPayDate(): boolean;
    clearPayDate(): void;
    getPayDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setPayDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): DividendProto;

    hasAmount(): boolean;
    clearAmount(): void;
    getAmount(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setAmount(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): DividendProto;

    hasSettlementCurrency(): boolean;
    clearSettlementCurrency(): void;
    getSettlementCurrency(): fintekkers_models_security_security_pb.SecurityProto | undefined;
    setSettlementCurrency(value?: fintekkers_models_security_security_pb.SecurityProto): DividendProto;
    getDividendType(): DividendTypeProto;
    setDividendType(value: DividendTypeProto): DividendProto;
    clearTaxSplitsList(): void;
    getTaxSplitsList(): Array<DividendTaxSplitProto>;
    setTaxSplitsList(value: Array<DividendTaxSplitProto>): DividendProto;
    addTaxSplits(value?: DividendTaxSplitProto, index?: number): DividendTaxSplitProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): DividendProto.AsObject;
    static toObject(includeInstance: boolean, msg: DividendProto): DividendProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: DividendProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): DividendProto;
    static deserializeBinaryFromReader(message: DividendProto, reader: jspb.BinaryReader): DividendProto;
}

export namespace DividendProto {
    export type AsObject = {
        objectType: fintekkers_models_util_object_type_pb.ObjectTypeProto,
        version?: fintekkers_models_util_version_pb.VersionProto.AsObject,
        uuid?: fintekkers_models_util_uuid_pb.UUIDProto.AsObject,
        asOf?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.AsObject,
        securityId?: fintekkers_models_util_uuid_pb.UUIDProto.AsObject,
        exDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        recordDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        payDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        amount?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        settlementCurrency?: fintekkers_models_security_security_pb.SecurityProto.AsObject,
        dividendType: DividendTypeProto,
        taxSplitsList: Array<DividendTaxSplitProto.AsObject>,
    }
}

export class DividendTaxSplitProto extends jspb.Message { 
    getTaxType(): DividendTaxTypeProto;
    setTaxType(value: DividendTaxTypeProto): DividendTaxSplitProto;

    hasAmountPerShare(): boolean;
    clearAmountPerShare(): void;
    getAmountPerShare(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setAmountPerShare(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): DividendTaxSplitProto;
    getStatus(): DividendTaxSplitStatusProto;
    setStatus(value: DividendTaxSplitStatusProto): DividendTaxSplitProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): DividendTaxSplitProto.AsObject;
    static toObject(includeInstance: boolean, msg: DividendTaxSplitProto): DividendTaxSplitProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: DividendTaxSplitProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): DividendTaxSplitProto;
    static deserializeBinaryFromReader(message: DividendTaxSplitProto, reader: jspb.BinaryReader): DividendTaxSplitProto;
}

export namespace DividendTaxSplitProto {
    export type AsObject = {
        taxType: DividendTaxTypeProto,
        amountPerShare?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        status: DividendTaxSplitStatusProto,
    }
}

export enum DividendTypeProto {
    UNKNOWN_DIVIDEND_TYPE = 0,
    REGULAR = 1,
    SPECIAL = 2,
}

export enum DividendTaxTypeProto {
    UNKNOWN_DIVIDEND_TAX_TYPE = 0,
    QUALIFIED = 1,
    ORDINARY = 2,
    RETURN_OF_CAPITAL = 3,
    CAPITAL_GAIN = 4,
}

export enum DividendTaxSplitStatusProto {
    UNKNOWN_TAX_SPLIT_STATUS = 0,
    ESTIMATED = 1,
    FINAL = 2,
}
