// package: fintekkers.models.security
// file: fintekkers/models/security/security.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_util_decimal_value_pb from "../../../fintekkers/models/util/decimal_value_pb";
import * as fintekkers_models_util_local_date_pb from "../../../fintekkers/models/util/local_date_pb";
import * as fintekkers_models_util_local_timestamp_pb from "../../../fintekkers/models/util/local_timestamp_pb";
import * as fintekkers_models_util_uuid_pb from "../../../fintekkers/models/util/uuid_pb";
import * as fintekkers_models_security_identifier_identifier_pb from "../../../fintekkers/models/security/identifier/identifier_pb";
import * as fintekkers_models_security_bond_agency_pb from "../../../fintekkers/models/security/bond/agency_pb";
import * as fintekkers_models_security_bond_issuance_pb from "../../../fintekkers/models/security/bond/issuance_pb";
import * as fintekkers_models_security_bond_call_schedule_pb from "../../../fintekkers/models/security/bond/call_schedule_pb";
import * as fintekkers_models_security_product_type_pb from "../../../fintekkers/models/security/product_type_pb";
import * as fintekkers_models_security_instrument_type_pb from "../../../fintekkers/models/security/instrument_type_pb";
import * as fintekkers_models_security_security_quantity_type_pb from "../../../fintekkers/models/security/security_quantity_type_pb";
import * as fintekkers_models_security_coupon_frequency_pb from "../../../fintekkers/models/security/coupon_frequency_pb";
import * as fintekkers_models_security_coupon_type_pb from "../../../fintekkers/models/security/coupon_type_pb";
import * as fintekkers_models_security_day_count_convention_pb from "../../../fintekkers/models/security/day_count_convention_pb";
import * as fintekkers_models_security_mbs_program_pb from "../../../fintekkers/models/security/mbs_program_pb";
import * as fintekkers_models_security_index_index_type_pb from "../../../fintekkers/models/security/index/index_type_pb";
import * as fintekkers_models_util_object_type_pb from "../../../fintekkers/models/util/object_type_pb";
import * as fintekkers_models_util_version_pb from "../../../fintekkers/models/util/version_pb";

export class SecurityProto extends jspb.Message { 
    getObjectType(): fintekkers_models_util_object_type_pb.ObjectTypeProto;
    setObjectType(value: fintekkers_models_util_object_type_pb.ObjectTypeProto): SecurityProto;

    hasVersion(): boolean;
    clearVersion(): void;
    getVersion(): fintekkers_models_util_version_pb.VersionProto | undefined;
    setVersion(value?: fintekkers_models_util_version_pb.VersionProto): SecurityProto;

    hasUuid(): boolean;
    clearUuid(): void;
    getUuid(): fintekkers_models_util_uuid_pb.UUIDProto | undefined;
    setUuid(value?: fintekkers_models_util_uuid_pb.UUIDProto): SecurityProto;

    hasAsOf(): boolean;
    clearAsOf(): void;
    getAsOf(): fintekkers_models_util_local_timestamp_pb.LocalTimestampProto | undefined;
    setAsOf(value?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto): SecurityProto;
    getIsLink(): boolean;
    setIsLink(value: boolean): SecurityProto;

    hasValidFrom(): boolean;
    clearValidFrom(): void;
    getValidFrom(): fintekkers_models_util_local_timestamp_pb.LocalTimestampProto | undefined;
    setValidFrom(value?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto): SecurityProto;

    hasValidTo(): boolean;
    clearValidTo(): void;
    getValidTo(): fintekkers_models_util_local_timestamp_pb.LocalTimestampProto | undefined;
    setValidTo(value?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto): SecurityProto;
    getProductType(): fintekkers_models_security_product_type_pb.ProductTypeProto;
    setProductType(value: fintekkers_models_security_product_type_pb.ProductTypeProto): SecurityProto;
    getInstrumentType(): fintekkers_models_security_instrument_type_pb.InstrumentTypeProto;
    setInstrumentType(value: fintekkers_models_security_instrument_type_pb.InstrumentTypeProto): SecurityProto;
    clearLegsList(): void;
    getLegsList(): Array<SecurityProto>;
    setLegsList(value: Array<SecurityProto>): SecurityProto;
    addLegs(value?: SecurityProto, index?: number): SecurityProto;
    getAssetClass(): string;
    setAssetClass(value: string): SecurityProto;
    getIssuerName(): string;
    setIssuerName(value: string): SecurityProto;

    hasSettlementCurrency(): boolean;
    clearSettlementCurrency(): void;
    getSettlementCurrency(): SecurityProto | undefined;
    setSettlementCurrency(value?: SecurityProto): SecurityProto;
    getQuantityType(): fintekkers_models_security_security_quantity_type_pb.SecurityQuantityTypeProto;
    setQuantityType(value: fintekkers_models_security_security_quantity_type_pb.SecurityQuantityTypeProto): SecurityProto;
    getDescription(): string;
    setDescription(value: string): SecurityProto;
    clearIdentifiersList(): void;
    getIdentifiersList(): Array<fintekkers_models_security_identifier_identifier_pb.IdentifierProto>;
    setIdentifiersList(value: Array<fintekkers_models_security_identifier_identifier_pb.IdentifierProto>): SecurityProto;
    addIdentifiers(value?: fintekkers_models_security_identifier_identifier_pb.IdentifierProto, index?: number): fintekkers_models_security_identifier_identifier_pb.IdentifierProto;

    hasBondDetails(): boolean;
    clearBondDetails(): void;
    getBondDetails(): BondDetailsProto | undefined;
    setBondDetails(value?: BondDetailsProto): SecurityProto;

    hasTipsExtension(): boolean;
    clearTipsExtension(): void;
    getTipsExtension(): TipsExtensionProto | undefined;
    setTipsExtension(value?: TipsExtensionProto): SecurityProto;

    hasFrnExtension(): boolean;
    clearFrnExtension(): void;
    getFrnExtension(): FrnExtensionProto | undefined;
    setFrnExtension(value?: FrnExtensionProto): SecurityProto;

    hasIndexDetails(): boolean;
    clearIndexDetails(): void;
    getIndexDetails(): IndexDetailsProto | undefined;
    setIndexDetails(value?: IndexDetailsProto): SecurityProto;

    hasEquityDetails(): boolean;
    clearEquityDetails(): void;
    getEquityDetails(): EquityDetailsProto | undefined;
    setEquityDetails(value?: EquityDetailsProto): SecurityProto;

    hasCashDetails(): boolean;
    clearCashDetails(): void;
    getCashDetails(): CashDetailsProto | undefined;
    setCashDetails(value?: CashDetailsProto): SecurityProto;

    hasFxSpotDetails(): boolean;
    clearFxSpotDetails(): void;
    getFxSpotDetails(): FxSpotDetailsProto | undefined;
    setFxSpotDetails(value?: FxSpotDetailsProto): SecurityProto;

    hasOptionDetails(): boolean;
    clearOptionDetails(): void;
    getOptionDetails(): OptionDetailsProto | undefined;
    setOptionDetails(value?: OptionDetailsProto): SecurityProto;

    hasMbsExtension(): boolean;
    clearMbsExtension(): void;
    getMbsExtension(): MbsExtensionProto | undefined;
    setMbsExtension(value?: MbsExtensionProto): SecurityProto;

    getNonBondDetailsCase(): SecurityProto.NonBondDetailsCase;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): SecurityProto.AsObject;
    static toObject(includeInstance: boolean, msg: SecurityProto): SecurityProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: SecurityProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): SecurityProto;
    static deserializeBinaryFromReader(message: SecurityProto, reader: jspb.BinaryReader): SecurityProto;
}

export namespace SecurityProto {
    export type AsObject = {
        objectType: fintekkers_models_util_object_type_pb.ObjectTypeProto,
        version?: fintekkers_models_util_version_pb.VersionProto.AsObject,
        uuid?: fintekkers_models_util_uuid_pb.UUIDProto.AsObject,
        asOf?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.AsObject,
        isLink: boolean,
        validFrom?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.AsObject,
        validTo?: fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.AsObject,
        productType: fintekkers_models_security_product_type_pb.ProductTypeProto,
        instrumentType: fintekkers_models_security_instrument_type_pb.InstrumentTypeProto,
        legsList: Array<SecurityProto.AsObject>,
        assetClass: string,
        issuerName: string,
        settlementCurrency?: SecurityProto.AsObject,
        quantityType: fintekkers_models_security_security_quantity_type_pb.SecurityQuantityTypeProto,
        description: string,
        identifiersList: Array<fintekkers_models_security_identifier_identifier_pb.IdentifierProto.AsObject>,
        bondDetails?: BondDetailsProto.AsObject,
        tipsExtension?: TipsExtensionProto.AsObject,
        frnExtension?: FrnExtensionProto.AsObject,
        indexDetails?: IndexDetailsProto.AsObject,
        equityDetails?: EquityDetailsProto.AsObject,
        cashDetails?: CashDetailsProto.AsObject,
        fxSpotDetails?: FxSpotDetailsProto.AsObject,
        optionDetails?: OptionDetailsProto.AsObject,
        mbsExtension?: MbsExtensionProto.AsObject,
    }

    export enum NonBondDetailsCase {
        NON_BOND_DETAILS_NOT_SET = 0,
        INDEX_DETAILS = 203,
        EQUITY_DETAILS = 204,
        CASH_DETAILS = 205,
        FX_SPOT_DETAILS = 206,
        OPTION_DETAILS = 208,
    }

}

export class BondDetailsProto extends jspb.Message { 

    hasCouponRate(): boolean;
    clearCouponRate(): void;
    getCouponRate(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setCouponRate(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): BondDetailsProto;
    getCouponType(): fintekkers_models_security_coupon_type_pb.CouponTypeProto;
    setCouponType(value: fintekkers_models_security_coupon_type_pb.CouponTypeProto): BondDetailsProto;
    getCouponFrequency(): fintekkers_models_security_coupon_frequency_pb.CouponFrequencyProto;
    setCouponFrequency(value: fintekkers_models_security_coupon_frequency_pb.CouponFrequencyProto): BondDetailsProto;

    hasDatedDate(): boolean;
    clearDatedDate(): void;
    getDatedDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setDatedDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): BondDetailsProto;

    hasFaceValue(): boolean;
    clearFaceValue(): void;
    getFaceValue(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setFaceValue(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): BondDetailsProto;

    hasIssueDate(): boolean;
    clearIssueDate(): void;
    getIssueDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setIssueDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): BondDetailsProto;

    hasMaturityDate(): boolean;
    clearMaturityDate(): void;
    getMaturityDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setMaturityDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): BondDetailsProto;
    clearIssuanceInfoList(): void;
    getIssuanceInfoList(): Array<fintekkers_models_security_bond_issuance_pb.IssuanceProto>;
    setIssuanceInfoList(value: Array<fintekkers_models_security_bond_issuance_pb.IssuanceProto>): BondDetailsProto;
    addIssuanceInfo(value?: fintekkers_models_security_bond_issuance_pb.IssuanceProto, index?: number): fintekkers_models_security_bond_issuance_pb.IssuanceProto;
    getCallable(): boolean;
    setCallable(value: boolean): BondDetailsProto;

    hasCallDate(): boolean;
    clearCallDate(): void;
    getCallDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setCallDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): BondDetailsProto;

    hasDayCount(): boolean;
    clearDayCount(): void;
    getDayCount(): fintekkers_models_security_day_count_convention_pb.DayCountConventionProto | undefined;
    setDayCount(value: fintekkers_models_security_day_count_convention_pb.DayCountConventionProto): BondDetailsProto;
    clearCallScheduleList(): void;
    getCallScheduleList(): Array<fintekkers_models_security_bond_call_schedule_pb.CallScheduleEntryProto>;
    setCallScheduleList(value: Array<fintekkers_models_security_bond_call_schedule_pb.CallScheduleEntryProto>): BondDetailsProto;
    addCallSchedule(value?: fintekkers_models_security_bond_call_schedule_pb.CallScheduleEntryProto, index?: number): fintekkers_models_security_bond_call_schedule_pb.CallScheduleEntryProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): BondDetailsProto.AsObject;
    static toObject(includeInstance: boolean, msg: BondDetailsProto): BondDetailsProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: BondDetailsProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): BondDetailsProto;
    static deserializeBinaryFromReader(message: BondDetailsProto, reader: jspb.BinaryReader): BondDetailsProto;
}

export namespace BondDetailsProto {
    export type AsObject = {
        couponRate?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        couponType: fintekkers_models_security_coupon_type_pb.CouponTypeProto,
        couponFrequency: fintekkers_models_security_coupon_frequency_pb.CouponFrequencyProto,
        datedDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        faceValue?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        issueDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        maturityDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        issuanceInfoList: Array<fintekkers_models_security_bond_issuance_pb.IssuanceProto.AsObject>,
        callable: boolean,
        callDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        dayCount?: fintekkers_models_security_day_count_convention_pb.DayCountConventionProto,
        callScheduleList: Array<fintekkers_models_security_bond_call_schedule_pb.CallScheduleEntryProto.AsObject>,
    }
}

export class TipsExtensionProto extends jspb.Message { 

    hasBaseCpi(): boolean;
    clearBaseCpi(): void;
    getBaseCpi(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setBaseCpi(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): TipsExtensionProto;

    hasIndexDate(): boolean;
    clearIndexDate(): void;
    getIndexDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setIndexDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): TipsExtensionProto;
    getInflationIndexType(): fintekkers_models_security_index_index_type_pb.IndexTypeProto;
    setInflationIndexType(value: fintekkers_models_security_index_index_type_pb.IndexTypeProto): TipsExtensionProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): TipsExtensionProto.AsObject;
    static toObject(includeInstance: boolean, msg: TipsExtensionProto): TipsExtensionProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: TipsExtensionProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): TipsExtensionProto;
    static deserializeBinaryFromReader(message: TipsExtensionProto, reader: jspb.BinaryReader): TipsExtensionProto;
}

export namespace TipsExtensionProto {
    export type AsObject = {
        baseCpi?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        indexDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        inflationIndexType: fintekkers_models_security_index_index_type_pb.IndexTypeProto,
    }
}

export class FrnExtensionProto extends jspb.Message { 

    hasSpread(): boolean;
    clearSpread(): void;
    getSpread(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setSpread(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): FrnExtensionProto;
    getReferenceRateIndex(): fintekkers_models_security_index_index_type_pb.IndexTypeProto;
    setReferenceRateIndex(value: fintekkers_models_security_index_index_type_pb.IndexTypeProto): FrnExtensionProto;
    getResetFrequency(): fintekkers_models_security_coupon_frequency_pb.CouponFrequencyProto;
    setResetFrequency(value: fintekkers_models_security_coupon_frequency_pb.CouponFrequencyProto): FrnExtensionProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): FrnExtensionProto.AsObject;
    static toObject(includeInstance: boolean, msg: FrnExtensionProto): FrnExtensionProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: FrnExtensionProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): FrnExtensionProto;
    static deserializeBinaryFromReader(message: FrnExtensionProto, reader: jspb.BinaryReader): FrnExtensionProto;
}

export namespace FrnExtensionProto {
    export type AsObject = {
        spread?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        referenceRateIndex: fintekkers_models_security_index_index_type_pb.IndexTypeProto,
        resetFrequency: fintekkers_models_security_coupon_frequency_pb.CouponFrequencyProto,
    }
}

export class MbsExtensionProto extends jspb.Message { 
    getPoolNumber(): string;
    setPoolNumber(value: string): MbsExtensionProto;
    getAgency(): fintekkers_models_security_bond_agency_pb.AgencyProto;
    setAgency(value: fintekkers_models_security_bond_agency_pb.AgencyProto): MbsExtensionProto;

    hasWac(): boolean;
    clearWac(): void;
    getWac(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setWac(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): MbsExtensionProto;
    getWam(): number;
    setWam(value: number): MbsExtensionProto;

    hasPassThroughRate(): boolean;
    clearPassThroughRate(): void;
    getPassThroughRate(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setPassThroughRate(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): MbsExtensionProto;

    hasCurrentFactor(): boolean;
    clearCurrentFactor(): void;
    getCurrentFactor(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setCurrentFactor(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): MbsExtensionProto;

    hasOriginalFaceValue(): boolean;
    clearOriginalFaceValue(): void;
    getOriginalFaceValue(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setOriginalFaceValue(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): MbsExtensionProto;

    hasCurrentUpb(): boolean;
    clearCurrentUpb(): void;
    getCurrentUpb(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setCurrentUpb(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): MbsExtensionProto;

    hasPsaSpeed(): boolean;
    clearPsaSpeed(): void;
    getPsaSpeed(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setPsaSpeed(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): MbsExtensionProto;
    getProgram(): fintekkers_models_security_mbs_program_pb.MbsProgramProto;
    setProgram(value: fintekkers_models_security_mbs_program_pb.MbsProgramProto): MbsExtensionProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): MbsExtensionProto.AsObject;
    static toObject(includeInstance: boolean, msg: MbsExtensionProto): MbsExtensionProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: MbsExtensionProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): MbsExtensionProto;
    static deserializeBinaryFromReader(message: MbsExtensionProto, reader: jspb.BinaryReader): MbsExtensionProto;
}

export namespace MbsExtensionProto {
    export type AsObject = {
        poolNumber: string,
        agency: fintekkers_models_security_bond_agency_pb.AgencyProto,
        wac?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        wam: number,
        passThroughRate?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        currentFactor?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        originalFaceValue?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        currentUpb?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        psaSpeed?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        program: fintekkers_models_security_mbs_program_pb.MbsProgramProto,
    }
}

export class IndexDetailsProto extends jspb.Message { 
    getIndexType(): fintekkers_models_security_index_index_type_pb.IndexTypeProto;
    setIndexType(value: fintekkers_models_security_index_index_type_pb.IndexTypeProto): IndexDetailsProto;
    clearConstituentsList(): void;
    getConstituentsList(): Array<SecurityProto>;
    setConstituentsList(value: Array<SecurityProto>): IndexDetailsProto;
    addConstituents(value?: SecurityProto, index?: number): SecurityProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): IndexDetailsProto.AsObject;
    static toObject(includeInstance: boolean, msg: IndexDetailsProto): IndexDetailsProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: IndexDetailsProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): IndexDetailsProto;
    static deserializeBinaryFromReader(message: IndexDetailsProto, reader: jspb.BinaryReader): IndexDetailsProto;
}

export namespace IndexDetailsProto {
    export type AsObject = {
        indexType: fintekkers_models_security_index_index_type_pb.IndexTypeProto,
        constituentsList: Array<SecurityProto.AsObject>,
    }
}

export class EquityDetailsProto extends jspb.Message { 

    hasFirstTradeDate(): boolean;
    clearFirstTradeDate(): void;
    getFirstTradeDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setFirstTradeDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): EquityDetailsProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): EquityDetailsProto.AsObject;
    static toObject(includeInstance: boolean, msg: EquityDetailsProto): EquityDetailsProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: EquityDetailsProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): EquityDetailsProto;
    static deserializeBinaryFromReader(message: EquityDetailsProto, reader: jspb.BinaryReader): EquityDetailsProto;
}

export namespace EquityDetailsProto {
    export type AsObject = {
        firstTradeDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
    }
}

export class CashDetailsProto extends jspb.Message { 
    getCashId(): string;
    setCashId(value: string): CashDetailsProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): CashDetailsProto.AsObject;
    static toObject(includeInstance: boolean, msg: CashDetailsProto): CashDetailsProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: CashDetailsProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): CashDetailsProto;
    static deserializeBinaryFromReader(message: CashDetailsProto, reader: jspb.BinaryReader): CashDetailsProto;
}

export namespace CashDetailsProto {
    export type AsObject = {
        cashId: string,
    }
}

export class FxSpotDetailsProto extends jspb.Message { 

    hasBaseCurrency(): boolean;
    clearBaseCurrency(): void;
    getBaseCurrency(): SecurityProto | undefined;
    setBaseCurrency(value?: SecurityProto): FxSpotDetailsProto;

    hasQuoteCurrency(): boolean;
    clearQuoteCurrency(): void;
    getQuoteCurrency(): SecurityProto | undefined;
    setQuoteCurrency(value?: SecurityProto): FxSpotDetailsProto;
    getConvention(): string;
    setConvention(value: string): FxSpotDetailsProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): FxSpotDetailsProto.AsObject;
    static toObject(includeInstance: boolean, msg: FxSpotDetailsProto): FxSpotDetailsProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: FxSpotDetailsProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): FxSpotDetailsProto;
    static deserializeBinaryFromReader(message: FxSpotDetailsProto, reader: jspb.BinaryReader): FxSpotDetailsProto;
}

export namespace FxSpotDetailsProto {
    export type AsObject = {
        baseCurrency?: SecurityProto.AsObject,
        quoteCurrency?: SecurityProto.AsObject,
        convention: string,
    }
}

export class OptionDetailsProto extends jspb.Message { 
    getOptionType(): OptionDetailsProto.OptionType;
    setOptionType(value: OptionDetailsProto.OptionType): OptionDetailsProto;

    hasStrike(): boolean;
    clearStrike(): void;
    getStrike(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setStrike(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): OptionDetailsProto;

    hasExpiryDate(): boolean;
    clearExpiryDate(): void;
    getExpiryDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setExpiryDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): OptionDetailsProto;
    getExerciseStyle(): OptionDetailsProto.ExerciseStyle;
    setExerciseStyle(value: OptionDetailsProto.ExerciseStyle): OptionDetailsProto;

    hasMultiplier(): boolean;
    clearMultiplier(): void;
    getMultiplier(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setMultiplier(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): OptionDetailsProto;
    getSettlementType(): OptionDetailsProto.SettlementType;
    setSettlementType(value: OptionDetailsProto.SettlementType): OptionDetailsProto;

    hasUnderlier(): boolean;
    clearUnderlier(): void;
    getUnderlier(): SecurityProto | undefined;
    setUnderlier(value?: SecurityProto): OptionDetailsProto;
    getRootSymbol(): string;
    setRootSymbol(value: string): OptionDetailsProto;
    getUnderlierProductType(): fintekkers_models_security_product_type_pb.ProductTypeProto;
    setUnderlierProductType(value: fintekkers_models_security_product_type_pb.ProductTypeProto): OptionDetailsProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): OptionDetailsProto.AsObject;
    static toObject(includeInstance: boolean, msg: OptionDetailsProto): OptionDetailsProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: OptionDetailsProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): OptionDetailsProto;
    static deserializeBinaryFromReader(message: OptionDetailsProto, reader: jspb.BinaryReader): OptionDetailsProto;
}

export namespace OptionDetailsProto {
    export type AsObject = {
        optionType: OptionDetailsProto.OptionType,
        strike?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        expiryDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        exerciseStyle: OptionDetailsProto.ExerciseStyle,
        multiplier?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        settlementType: OptionDetailsProto.SettlementType,
        underlier?: SecurityProto.AsObject,
        rootSymbol: string,
        underlierProductType: fintekkers_models_security_product_type_pb.ProductTypeProto,
    }

    export enum OptionType {
    OPTION_TYPE_UNKNOWN = 0,
    CALL = 1,
    PUT = 2,
    }

    export enum ExerciseStyle {
    EXERCISE_STYLE_UNKNOWN = 0,
    AMERICAN = 1,
    EUROPEAN = 2,
    }

    export enum SettlementType {
    SETTLEMENT_TYPE_UNKNOWN = 0,
    PHYSICAL = 1,
    CASH_SETTLED = 2,
    }

}
