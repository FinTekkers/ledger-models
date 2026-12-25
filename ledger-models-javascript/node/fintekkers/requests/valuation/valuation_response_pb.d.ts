// package: fintekkers.requests.valuation
// file: fintekkers/requests/valuation/valuation_response.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_position_position_util_pb from "../../../fintekkers/models/position/position_util_pb";
import * as fintekkers_models_security_bond_call_schedule_pb from "../../../fintekkers/models/security/bond/call_schedule_pb";
import * as fintekkers_models_util_decimal_value_pb from "../../../fintekkers/models/util/decimal_value_pb";
import * as fintekkers_models_util_local_date_pb from "../../../fintekkers/models/util/local_date_pb";
import * as fintekkers_models_valuation_cashflow_pb from "../../../fintekkers/models/valuation/cashflow_pb";
import * as fintekkers_requests_valuation_product_inputs_pb from "../../../fintekkers/requests/valuation/product_inputs_pb";
import * as fintekkers_requests_valuation_valuation_request_pb from "../../../fintekkers/requests/valuation/valuation_request_pb";
import * as fintekkers_requests_util_errors_summary_pb from "../../../fintekkers/requests/util/errors/summary_pb";
import * as fintekkers_models_util_object_type_pb from "../../../fintekkers/models/util/object_type_pb";
import * as fintekkers_models_util_version_pb from "../../../fintekkers/models/util/version_pb";

export class CallYieldProto extends jspb.Message { 

    hasRedemptionDate(): boolean;
    clearRedemptionDate(): void;
    getRedemptionDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setRedemptionDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): CallYieldProto;

    hasPrice(): boolean;
    clearPrice(): void;
    getPrice(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setPrice(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): CallYieldProto;
    getCallType(): fintekkers_models_security_bond_call_schedule_pb.CallTypeProto;
    setCallType(value: fintekkers_models_security_bond_call_schedule_pb.CallTypeProto): CallYieldProto;

    hasRedemptionYield(): boolean;
    clearRedemptionYield(): void;
    getRedemptionYield(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setRedemptionYield(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): CallYieldProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): CallYieldProto.AsObject;
    static toObject(includeInstance: boolean, msg: CallYieldProto): CallYieldProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: CallYieldProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): CallYieldProto;
    static deserializeBinaryFromReader(message: CallYieldProto, reader: jspb.BinaryReader): CallYieldProto;
}

export namespace CallYieldProto {
    export type AsObject = {
        redemptionDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        price?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        callType: fintekkers_models_security_bond_call_schedule_pb.CallTypeProto,
        redemptionYield?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
    }
}

export class LotCostBasisProto extends jspb.Message { 
    getLotIndex(): number;
    setLotIndex(value: number): LotCostBasisProto;

    hasAdjustedCostBasis(): boolean;
    clearAdjustedCostBasis(): void;
    getAdjustedCostBasis(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setAdjustedCostBasis(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): LotCostBasisProto;

    hasUnadjustedCostBasis(): boolean;
    clearUnadjustedCostBasis(): void;
    getUnadjustedCostBasis(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setUnadjustedCostBasis(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): LotCostBasisProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): LotCostBasisProto.AsObject;
    static toObject(includeInstance: boolean, msg: LotCostBasisProto): LotCostBasisProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: LotCostBasisProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): LotCostBasisProto;
    static deserializeBinaryFromReader(message: LotCostBasisProto, reader: jspb.BinaryReader): LotCostBasisProto;
}

export namespace LotCostBasisProto {
    export type AsObject = {
        lotIndex: number,
        adjustedCostBasis?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        unadjustedCostBasis?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
    }
}

export class OptionInputsUsedProto extends jspb.Message { 
    clearDividendsList(): void;
    getDividendsList(): Array<fintekkers_requests_valuation_product_inputs_pb.OptionDividendInput>;
    setDividendsList(value: Array<fintekkers_requests_valuation_product_inputs_pb.OptionDividendInput>): OptionInputsUsedProto;
    addDividends(value?: fintekkers_requests_valuation_product_inputs_pb.OptionDividendInput, index?: number): fintekkers_requests_valuation_product_inputs_pb.OptionDividendInput;

    hasPriceDate(): boolean;
    clearPriceDate(): void;
    getPriceDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setPriceDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): OptionInputsUsedProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): OptionInputsUsedProto.AsObject;
    static toObject(includeInstance: boolean, msg: OptionInputsUsedProto): OptionInputsUsedProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: OptionInputsUsedProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): OptionInputsUsedProto;
    static deserializeBinaryFromReader(message: OptionInputsUsedProto, reader: jspb.BinaryReader): OptionInputsUsedProto;
}

export namespace OptionInputsUsedProto {
    export type AsObject = {
        dividendsList: Array<fintekkers_requests_valuation_product_inputs_pb.OptionDividendInput.AsObject>,
        priceDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
    }
}

export class ValuationResponseProto extends jspb.Message { 
    getObjectType(): fintekkers_models_util_object_type_pb.ObjectTypeProto;
    setObjectType(value: fintekkers_models_util_object_type_pb.ObjectTypeProto): ValuationResponseProto;

    hasVersion(): boolean;
    clearVersion(): void;
    getVersion(): fintekkers_models_util_version_pb.VersionProto | undefined;
    setVersion(value?: fintekkers_models_util_version_pb.VersionProto): ValuationResponseProto;

    hasValuationRequest(): boolean;
    clearValuationRequest(): void;
    getValuationRequest(): fintekkers_requests_valuation_valuation_request_pb.ValuationRequestProto | undefined;
    setValuationRequest(value?: fintekkers_requests_valuation_valuation_request_pb.ValuationRequestProto): ValuationResponseProto;
    clearMeasureResultsList(): void;
    getMeasureResultsList(): Array<fintekkers_models_position_position_util_pb.MeasureMapEntry>;
    setMeasureResultsList(value: Array<fintekkers_models_position_position_util_pb.MeasureMapEntry>): ValuationResponseProto;
    addMeasureResults(value?: fintekkers_models_position_position_util_pb.MeasureMapEntry, index?: number): fintekkers_models_position_position_util_pb.MeasureMapEntry;

    hasSummary(): boolean;
    clearSummary(): void;
    getSummary(): fintekkers_requests_util_errors_summary_pb.SummaryProto | undefined;
    setSummary(value?: fintekkers_requests_util_errors_summary_pb.SummaryProto): ValuationResponseProto;
    clearCashflowsList(): void;
    getCashflowsList(): Array<fintekkers_models_valuation_cashflow_pb.CashflowProto>;
    setCashflowsList(value: Array<fintekkers_models_valuation_cashflow_pb.CashflowProto>): ValuationResponseProto;
    addCashflows(value?: fintekkers_models_valuation_cashflow_pb.CashflowProto, index?: number): fintekkers_models_valuation_cashflow_pb.CashflowProto;

    hasSettlementDate(): boolean;
    clearSettlementDate(): void;
    getSettlementDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setSettlementDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): ValuationResponseProto;

    hasMeasureAsofDate(): boolean;
    clearMeasureAsofDate(): void;
    getMeasureAsofDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setMeasureAsofDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): ValuationResponseProto;
    clearCallYieldsList(): void;
    getCallYieldsList(): Array<CallYieldProto>;
    setCallYieldsList(value: Array<CallYieldProto>): ValuationResponseProto;
    addCallYields(value?: CallYieldProto, index?: number): CallYieldProto;

    hasYieldToWorstDate(): boolean;
    clearYieldToWorstDate(): void;
    getYieldToWorstDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setYieldToWorstDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): ValuationResponseProto;
    clearLotCostBasisList(): void;
    getLotCostBasisList(): Array<LotCostBasisProto>;
    setLotCostBasisList(value: Array<LotCostBasisProto>): ValuationResponseProto;
    addLotCostBasis(value?: LotCostBasisProto, index?: number): LotCostBasisProto;

    hasPsaSpeedUsed(): boolean;
    clearPsaSpeedUsed(): void;
    getPsaSpeedUsed(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setPsaSpeedUsed(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): ValuationResponseProto;

    hasOptionInputsUsed(): boolean;
    clearOptionInputsUsed(): void;
    getOptionInputsUsed(): OptionInputsUsedProto | undefined;
    setOptionInputsUsed(value?: OptionInputsUsedProto): ValuationResponseProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): ValuationResponseProto.AsObject;
    static toObject(includeInstance: boolean, msg: ValuationResponseProto): ValuationResponseProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: ValuationResponseProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): ValuationResponseProto;
    static deserializeBinaryFromReader(message: ValuationResponseProto, reader: jspb.BinaryReader): ValuationResponseProto;
}

export namespace ValuationResponseProto {
    export type AsObject = {
        objectType: fintekkers_models_util_object_type_pb.ObjectTypeProto,
        version?: fintekkers_models_util_version_pb.VersionProto.AsObject,
        valuationRequest?: fintekkers_requests_valuation_valuation_request_pb.ValuationRequestProto.AsObject,
        measureResultsList: Array<fintekkers_models_position_position_util_pb.MeasureMapEntry.AsObject>,
        summary?: fintekkers_requests_util_errors_summary_pb.SummaryProto.AsObject,
        cashflowsList: Array<fintekkers_models_valuation_cashflow_pb.CashflowProto.AsObject>,
        settlementDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        measureAsofDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        callYieldsList: Array<CallYieldProto.AsObject>,
        yieldToWorstDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        lotCostBasisList: Array<LotCostBasisProto.AsObject>,
        psaSpeedUsed?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        optionInputsUsed?: OptionInputsUsedProto.AsObject,
    }
}
