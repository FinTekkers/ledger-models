// package: fintekkers.requests.valuation
// file: fintekkers/requests/valuation/product_inputs.proto

/* tslint:disable */
/* eslint-disable */

import * as jspb from "google-protobuf";
import * as fintekkers_models_portfolio_amortisation_elections_pb from "../../../fintekkers/models/portfolio/amortisation_elections_pb";
import * as fintekkers_models_position_tax_lot_pb from "../../../fintekkers/models/position/tax_lot_pb";
import * as fintekkers_models_security_corporate_action_dividend_pb from "../../../fintekkers/models/security/corporate_action/dividend_pb";
import * as fintekkers_models_security_mbs_program_pb from "../../../fintekkers/models/security/mbs_program_pb";
import * as fintekkers_models_security_security_pb from "../../../fintekkers/models/security/security_pb";
import * as fintekkers_models_security_index_index_type_pb from "../../../fintekkers/models/security/index/index_type_pb";
import * as fintekkers_models_util_decimal_value_pb from "../../../fintekkers/models/util/decimal_value_pb";
import * as fintekkers_models_util_local_date_pb from "../../../fintekkers/models/util/local_date_pb";

export class ProductInput extends jspb.Message { 

    hasBond(): boolean;
    clearBond(): void;
    getBond(): BondInput | undefined;
    setBond(value?: BondInput): ProductInput;

    hasTips(): boolean;
    clearTips(): void;
    getTips(): TipsInput | undefined;
    setTips(value?: TipsInput): ProductInput;

    hasFrn(): boolean;
    clearFrn(): void;
    getFrn(): FrnInput | undefined;
    setFrn(value?: FrnInput): ProductInput;

    hasMbs(): boolean;
    clearMbs(): void;
    getMbs(): MbsInput | undefined;
    setMbs(value?: MbsInput): ProductInput;

    hasEquity(): boolean;
    clearEquity(): void;
    getEquity(): EquityInput | undefined;
    setEquity(value?: EquityInput): ProductInput;

    hasCash(): boolean;
    clearCash(): void;
    getCash(): CashInput | undefined;
    setCash(value?: CashInput): ProductInput;

    hasOption(): boolean;
    clearOption(): void;
    getOption(): OptionInput | undefined;
    setOption(value?: OptionInput): ProductInput;

    getInputCase(): ProductInput.InputCase;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): ProductInput.AsObject;
    static toObject(includeInstance: boolean, msg: ProductInput): ProductInput.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: ProductInput, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): ProductInput;
    static deserializeBinaryFromReader(message: ProductInput, reader: jspb.BinaryReader): ProductInput;
}

export namespace ProductInput {
    export type AsObject = {
        bond?: BondInput.AsObject,
        tips?: TipsInput.AsObject,
        frn?: FrnInput.AsObject,
        mbs?: MbsInput.AsObject,
        equity?: EquityInput.AsObject,
        cash?: CashInput.AsObject,
        option?: OptionInput.AsObject,
    }

    export enum InputCase {
        INPUT_NOT_SET = 0,
        BOND = 1,
        TIPS = 2,
        FRN = 8,
        MBS = 13,
        EQUITY = 14,
        CASH = 15,
        OPTION = 16,
    }

}

export class BondInput extends jspb.Message { 

    hasSecurity(): boolean;
    clearSecurity(): void;
    getSecurity(): fintekkers_models_security_security_pb.SecurityProto | undefined;
    setSecurity(value?: fintekkers_models_security_security_pb.SecurityProto): BondInput;

    hasCleanPrice(): boolean;
    clearCleanPrice(): void;
    getCleanPrice(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setCleanPrice(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): BondInput;

    hasYieldToMaturity(): boolean;
    clearYieldToMaturity(): void;
    getYieldToMaturity(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setYieldToMaturity(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): BondInput;

    hasBenchmarkCurve(): boolean;
    clearBenchmarkCurve(): void;
    getBenchmarkCurve(): SecurityBasedCurveInput | undefined;
    setBenchmarkCurve(value?: SecurityBasedCurveInput): BondInput;

    hasCostBasis(): boolean;
    clearCostBasis(): void;
    getCostBasis(): CostBasisInput | undefined;
    setCostBasis(value?: CostBasisInput): BondInput;
    getYieldConvention(): YieldConventionProto;
    setYieldConvention(value: YieldConventionProto): BondInput;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): BondInput.AsObject;
    static toObject(includeInstance: boolean, msg: BondInput): BondInput.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: BondInput, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): BondInput;
    static deserializeBinaryFromReader(message: BondInput, reader: jspb.BinaryReader): BondInput;
}

export namespace BondInput {
    export type AsObject = {
        security?: fintekkers_models_security_security_pb.SecurityProto.AsObject,
        cleanPrice?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        yieldToMaturity?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        benchmarkCurve?: SecurityBasedCurveInput.AsObject,
        costBasis?: CostBasisInput.AsObject,
        yieldConvention: YieldConventionProto,
    }
}

export class TipsInput extends jspb.Message { 

    hasSecurity(): boolean;
    clearSecurity(): void;
    getSecurity(): fintekkers_models_security_security_pb.SecurityProto | undefined;
    setSecurity(value?: fintekkers_models_security_security_pb.SecurityProto): TipsInput;

    hasCleanPrice(): boolean;
    clearCleanPrice(): void;
    getCleanPrice(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setCleanPrice(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): TipsInput;

    hasCpi(): boolean;
    clearCpi(): void;
    getCpi(): InflationIndexInput | undefined;
    setCpi(value?: InflationIndexInput): TipsInput;

    hasAssumedInflationRate(): boolean;
    clearAssumedInflationRate(): void;
    getAssumedInflationRate(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setAssumedInflationRate(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): TipsInput;

    hasCostBasis(): boolean;
    clearCostBasis(): void;
    getCostBasis(): CostBasisInput | undefined;
    setCostBasis(value?: CostBasisInput): TipsInput;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): TipsInput.AsObject;
    static toObject(includeInstance: boolean, msg: TipsInput): TipsInput.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: TipsInput, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): TipsInput;
    static deserializeBinaryFromReader(message: TipsInput, reader: jspb.BinaryReader): TipsInput;
}

export namespace TipsInput {
    export type AsObject = {
        security?: fintekkers_models_security_security_pb.SecurityProto.AsObject,
        cleanPrice?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        cpi?: InflationIndexInput.AsObject,
        assumedInflationRate?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        costBasis?: CostBasisInput.AsObject,
    }
}

export class CostBasisInput extends jspb.Message { 

    hasElections(): boolean;
    clearElections(): void;
    getElections(): fintekkers_models_portfolio_amortisation_elections_pb.AmortisationElectionsProto | undefined;
    setElections(value?: fintekkers_models_portfolio_amortisation_elections_pb.AmortisationElectionsProto): CostBasisInput;
    clearLotsList(): void;
    getLotsList(): Array<fintekkers_models_position_tax_lot_pb.TaxLotProto>;
    setLotsList(value: Array<fintekkers_models_position_tax_lot_pb.TaxLotProto>): CostBasisInput;
    addLots(value?: fintekkers_models_position_tax_lot_pb.TaxLotProto, index?: number): fintekkers_models_position_tax_lot_pb.TaxLotProto;
    getIncludeLotBreakdown(): boolean;
    setIncludeLotBreakdown(value: boolean): CostBasisInput;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): CostBasisInput.AsObject;
    static toObject(includeInstance: boolean, msg: CostBasisInput): CostBasisInput.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: CostBasisInput, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): CostBasisInput;
    static deserializeBinaryFromReader(message: CostBasisInput, reader: jspb.BinaryReader): CostBasisInput;
}

export namespace CostBasisInput {
    export type AsObject = {
        elections?: fintekkers_models_portfolio_amortisation_elections_pb.AmortisationElectionsProto.AsObject,
        lotsList: Array<fintekkers_models_position_tax_lot_pb.TaxLotProto.AsObject>,
        includeLotBreakdown: boolean,
    }
}

export class InflationIndexInput extends jspb.Message { 

    hasIndex(): boolean;
    clearIndex(): void;
    getIndex(): fintekkers_models_security_security_pb.SecurityProto | undefined;
    setIndex(value?: fintekkers_models_security_security_pb.SecurityProto): InflationIndexInput;

    hasReadings(): boolean;
    clearReadings(): void;
    getReadings(): MonthlyIndexReadings | undefined;
    setReadings(value?: MonthlyIndexReadings): InflationIndexInput;

    hasReferenceCpi(): boolean;
    clearReferenceCpi(): void;
    getReferenceCpi(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setReferenceCpi(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): InflationIndexInput;

    getCpiCase(): InflationIndexInput.CpiCase;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): InflationIndexInput.AsObject;
    static toObject(includeInstance: boolean, msg: InflationIndexInput): InflationIndexInput.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: InflationIndexInput, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): InflationIndexInput;
    static deserializeBinaryFromReader(message: InflationIndexInput, reader: jspb.BinaryReader): InflationIndexInput;
}

export namespace InflationIndexInput {
    export type AsObject = {
        index?: fintekkers_models_security_security_pb.SecurityProto.AsObject,
        readings?: MonthlyIndexReadings.AsObject,
        referenceCpi?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
    }

    export enum CpiCase {
        CPI_NOT_SET = 0,
        READINGS = 2,
        REFERENCE_CPI = 3,
    }

}

export class MonthlyIndexReadings extends jspb.Message { 
    clearReadingsList(): void;
    getReadingsList(): Array<MonthlyIndexReading>;
    setReadingsList(value: Array<MonthlyIndexReading>): MonthlyIndexReadings;
    addReadings(value?: MonthlyIndexReading, index?: number): MonthlyIndexReading;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): MonthlyIndexReadings.AsObject;
    static toObject(includeInstance: boolean, msg: MonthlyIndexReadings): MonthlyIndexReadings.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: MonthlyIndexReadings, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): MonthlyIndexReadings;
    static deserializeBinaryFromReader(message: MonthlyIndexReadings, reader: jspb.BinaryReader): MonthlyIndexReadings;
}

export namespace MonthlyIndexReadings {
    export type AsObject = {
        readingsList: Array<MonthlyIndexReading.AsObject>,
    }
}

export class MonthlyIndexReading extends jspb.Message { 
    getYear(): number;
    setYear(value: number): MonthlyIndexReading;
    getMonth(): number;
    setMonth(value: number): MonthlyIndexReading;

    hasValue(): boolean;
    clearValue(): void;
    getValue(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setValue(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): MonthlyIndexReading;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): MonthlyIndexReading.AsObject;
    static toObject(includeInstance: boolean, msg: MonthlyIndexReading): MonthlyIndexReading.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: MonthlyIndexReading, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): MonthlyIndexReading;
    static deserializeBinaryFromReader(message: MonthlyIndexReading, reader: jspb.BinaryReader): MonthlyIndexReading;
}

export namespace MonthlyIndexReading {
    export type AsObject = {
        year: number,
        month: number,
        value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
    }
}

export class FrnInput extends jspb.Message { 

    hasSecurity(): boolean;
    clearSecurity(): void;
    getSecurity(): fintekkers_models_security_security_pb.SecurityProto | undefined;
    setSecurity(value?: fintekkers_models_security_security_pb.SecurityProto): FrnInput;

    hasCleanPrice(): boolean;
    clearCleanPrice(): void;
    getCleanPrice(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setCleanPrice(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): FrnInput;

    hasCurve(): boolean;
    clearCurve(): void;
    getCurve(): YieldCurveInput | undefined;
    setCurve(value?: YieldCurveInput): FrnInput;
    clearFixingsList(): void;
    getFixingsList(): Array<ReferenceRateFixingProto>;
    setFixingsList(value: Array<ReferenceRateFixingProto>): FrnInput;
    addFixings(value?: ReferenceRateFixingProto, index?: number): ReferenceRateFixingProto;

    hasCostBasis(): boolean;
    clearCostBasis(): void;
    getCostBasis(): CostBasisInput | undefined;
    setCostBasis(value?: CostBasisInput): FrnInput;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): FrnInput.AsObject;
    static toObject(includeInstance: boolean, msg: FrnInput): FrnInput.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: FrnInput, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): FrnInput;
    static deserializeBinaryFromReader(message: FrnInput, reader: jspb.BinaryReader): FrnInput;
}

export namespace FrnInput {
    export type AsObject = {
        security?: fintekkers_models_security_security_pb.SecurityProto.AsObject,
        cleanPrice?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        curve?: YieldCurveInput.AsObject,
        fixingsList: Array<ReferenceRateFixingProto.AsObject>,
        costBasis?: CostBasisInput.AsObject,
    }
}

export class ReferenceRateFixingProto extends jspb.Message { 
    getIndex(): fintekkers_models_security_index_index_type_pb.IndexTypeProto;
    setIndex(value: fintekkers_models_security_index_index_type_pb.IndexTypeProto): ReferenceRateFixingProto;

    hasFixingDate(): boolean;
    clearFixingDate(): void;
    getFixingDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setFixingDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): ReferenceRateFixingProto;

    hasRate(): boolean;
    clearRate(): void;
    getRate(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setRate(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): ReferenceRateFixingProto;

    hasBillMaturityDate(): boolean;
    clearBillMaturityDate(): void;
    getBillMaturityDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setBillMaturityDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): ReferenceRateFixingProto;

    hasBillIssueDate(): boolean;
    clearBillIssueDate(): void;
    getBillIssueDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setBillIssueDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): ReferenceRateFixingProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): ReferenceRateFixingProto.AsObject;
    static toObject(includeInstance: boolean, msg: ReferenceRateFixingProto): ReferenceRateFixingProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: ReferenceRateFixingProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): ReferenceRateFixingProto;
    static deserializeBinaryFromReader(message: ReferenceRateFixingProto, reader: jspb.BinaryReader): ReferenceRateFixingProto;
}

export namespace ReferenceRateFixingProto {
    export type AsObject = {
        index: fintekkers_models_security_index_index_type_pb.IndexTypeProto,
        fixingDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        rate?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        billMaturityDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        billIssueDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
    }
}

export class MbsInput extends jspb.Message { 

    hasSecurity(): boolean;
    clearSecurity(): void;
    getSecurity(): fintekkers_models_security_security_pb.SecurityProto | undefined;
    setSecurity(value?: fintekkers_models_security_security_pb.SecurityProto): MbsInput;

    hasCleanPrice(): boolean;
    clearCleanPrice(): void;
    getCleanPrice(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setCleanPrice(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): MbsInput;
    clearHistoryList(): void;
    getHistoryList(): Array<PoolMonthProto>;
    setHistoryList(value: Array<PoolMonthProto>): MbsInput;
    addHistory(value?: PoolMonthProto, index?: number): PoolMonthProto;

    hasPrepayment(): boolean;
    clearPrepayment(): void;
    getPrepayment(): PrepaymentAssumptionProto | undefined;
    setPrepayment(value?: PrepaymentAssumptionProto): MbsInput;

    hasPassThroughRate(): boolean;
    clearPassThroughRate(): void;
    getPassThroughRate(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setPassThroughRate(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): MbsInput;

    hasPaymentDelayDays(): boolean;
    clearPaymentDelayDays(): void;
    getPaymentDelayDays(): number | undefined;
    setPaymentDelayDays(value: number): MbsInput;
    getProgram(): fintekkers_models_security_mbs_program_pb.MbsProgramProto;
    setProgram(value: fintekkers_models_security_mbs_program_pb.MbsProgramProto): MbsInput;

    hasModelYield(): boolean;
    clearModelYield(): void;
    getModelYield(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setModelYield(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): MbsInput;

    hasCostBasis(): boolean;
    clearCostBasis(): void;
    getCostBasis(): CostBasisInput | undefined;
    setCostBasis(value?: CostBasisInput): MbsInput;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): MbsInput.AsObject;
    static toObject(includeInstance: boolean, msg: MbsInput): MbsInput.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: MbsInput, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): MbsInput;
    static deserializeBinaryFromReader(message: MbsInput, reader: jspb.BinaryReader): MbsInput;
}

export namespace MbsInput {
    export type AsObject = {
        security?: fintekkers_models_security_security_pb.SecurityProto.AsObject,
        cleanPrice?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        historyList: Array<PoolMonthProto.AsObject>,
        prepayment?: PrepaymentAssumptionProto.AsObject,
        passThroughRate?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        paymentDelayDays?: number,
        program: fintekkers_models_security_mbs_program_pb.MbsProgramProto,
        modelYield?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        costBasis?: CostBasisInput.AsObject,
    }
}

export class PoolMonthProto extends jspb.Message { 

    hasMonth(): boolean;
    clearMonth(): void;
    getMonth(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setMonth(value?: fintekkers_models_util_local_date_pb.LocalDateProto): PoolMonthProto;

    hasFactor(): boolean;
    clearFactor(): void;
    getFactor(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setFactor(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): PoolMonthProto;

    hasCpr(): boolean;
    clearCpr(): void;
    getCpr(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setCpr(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): PoolMonthProto;
    getWala(): number;
    setWala(value: number): PoolMonthProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): PoolMonthProto.AsObject;
    static toObject(includeInstance: boolean, msg: PoolMonthProto): PoolMonthProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: PoolMonthProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): PoolMonthProto;
    static deserializeBinaryFromReader(message: PoolMonthProto, reader: jspb.BinaryReader): PoolMonthProto;
}

export namespace PoolMonthProto {
    export type AsObject = {
        month?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        factor?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        cpr?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        wala: number,
    }
}

export class PrepaymentAssumptionProto extends jspb.Message { 
    getConvention(): PrepaymentConventionProto;
    setConvention(value: PrepaymentConventionProto): PrepaymentAssumptionProto;

    hasSpeed(): boolean;
    clearSpeed(): void;
    getSpeed(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setSpeed(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): PrepaymentAssumptionProto;
    getSource(): PrepaymentSourceProto;
    setSource(value: PrepaymentSourceProto): PrepaymentAssumptionProto;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): PrepaymentAssumptionProto.AsObject;
    static toObject(includeInstance: boolean, msg: PrepaymentAssumptionProto): PrepaymentAssumptionProto.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: PrepaymentAssumptionProto, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): PrepaymentAssumptionProto;
    static deserializeBinaryFromReader(message: PrepaymentAssumptionProto, reader: jspb.BinaryReader): PrepaymentAssumptionProto;
}

export namespace PrepaymentAssumptionProto {
    export type AsObject = {
        convention: PrepaymentConventionProto,
        speed?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        source: PrepaymentSourceProto,
    }
}

export class EquityInput extends jspb.Message { 

    hasSecurity(): boolean;
    clearSecurity(): void;
    getSecurity(): fintekkers_models_security_security_pb.SecurityProto | undefined;
    setSecurity(value?: fintekkers_models_security_security_pb.SecurityProto): EquityInput;

    hasUnitPrice(): boolean;
    clearUnitPrice(): void;
    getUnitPrice(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setUnitPrice(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): EquityInput;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): EquityInput.AsObject;
    static toObject(includeInstance: boolean, msg: EquityInput): EquityInput.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: EquityInput, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): EquityInput;
    static deserializeBinaryFromReader(message: EquityInput, reader: jspb.BinaryReader): EquityInput;
}

export namespace EquityInput {
    export type AsObject = {
        security?: fintekkers_models_security_security_pb.SecurityProto.AsObject,
        unitPrice?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
    }
}

export class CashInput extends jspb.Message { 

    hasSecurity(): boolean;
    clearSecurity(): void;
    getSecurity(): fintekkers_models_security_security_pb.SecurityProto | undefined;
    setSecurity(value?: fintekkers_models_security_security_pb.SecurityProto): CashInput;

    hasUnitPrice(): boolean;
    clearUnitPrice(): void;
    getUnitPrice(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setUnitPrice(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): CashInput;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): CashInput.AsObject;
    static toObject(includeInstance: boolean, msg: CashInput): CashInput.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: CashInput, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): CashInput;
    static deserializeBinaryFromReader(message: CashInput, reader: jspb.BinaryReader): CashInput;
}

export namespace CashInput {
    export type AsObject = {
        security?: fintekkers_models_security_security_pb.SecurityProto.AsObject,
        unitPrice?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
    }
}

export class OptionInput extends jspb.Message { 

    hasSecurity(): boolean;
    clearSecurity(): void;
    getSecurity(): fintekkers_models_security_security_pb.SecurityProto | undefined;
    setSecurity(value?: fintekkers_models_security_security_pb.SecurityProto): OptionInput;

    hasUnitPrice(): boolean;
    clearUnitPrice(): void;
    getUnitPrice(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setUnitPrice(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): OptionInput;

    hasUnderlierPrice(): boolean;
    clearUnderlierPrice(): void;
    getUnderlierPrice(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setUnderlierPrice(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): OptionInput;

    hasRateCurve(): boolean;
    clearRateCurve(): void;
    getRateCurve(): SecurityBasedCurveInput | undefined;
    setRateCurve(value?: SecurityBasedCurveInput): OptionInput;

    hasDividends(): boolean;
    clearDividends(): void;
    getDividends(): OptionDividendsInput | undefined;
    setDividends(value?: OptionDividendsInput): OptionInput;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): OptionInput.AsObject;
    static toObject(includeInstance: boolean, msg: OptionInput): OptionInput.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: OptionInput, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): OptionInput;
    static deserializeBinaryFromReader(message: OptionInput, reader: jspb.BinaryReader): OptionInput;
}

export namespace OptionInput {
    export type AsObject = {
        security?: fintekkers_models_security_security_pb.SecurityProto.AsObject,
        unitPrice?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        underlierPrice?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        rateCurve?: SecurityBasedCurveInput.AsObject,
        dividends?: OptionDividendsInput.AsObject,
    }
}

export class OptionDividendsInput extends jspb.Message { 
    clearDividendsList(): void;
    getDividendsList(): Array<OptionDividendInput>;
    setDividendsList(value: Array<OptionDividendInput>): OptionDividendsInput;
    addDividends(value?: OptionDividendInput, index?: number): OptionDividendInput;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): OptionDividendsInput.AsObject;
    static toObject(includeInstance: boolean, msg: OptionDividendsInput): OptionDividendsInput.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: OptionDividendsInput, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): OptionDividendsInput;
    static deserializeBinaryFromReader(message: OptionDividendsInput, reader: jspb.BinaryReader): OptionDividendsInput;
}

export namespace OptionDividendsInput {
    export type AsObject = {
        dividendsList: Array<OptionDividendInput.AsObject>,
    }
}

export class OptionDividendInput extends jspb.Message { 

    hasDividend(): boolean;
    clearDividend(): void;
    getDividend(): fintekkers_models_security_corporate_action_dividend_pb.DividendProto | undefined;
    setDividend(value?: fintekkers_models_security_corporate_action_dividend_pb.DividendProto): OptionDividendInput;
    getProjected(): boolean;
    setProjected(value: boolean): OptionDividendInput;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): OptionDividendInput.AsObject;
    static toObject(includeInstance: boolean, msg: OptionDividendInput): OptionDividendInput.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: OptionDividendInput, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): OptionDividendInput;
    static deserializeBinaryFromReader(message: OptionDividendInput, reader: jspb.BinaryReader): OptionDividendInput;
}

export namespace OptionDividendInput {
    export type AsObject = {
        dividend?: fintekkers_models_security_corporate_action_dividend_pb.DividendProto.AsObject,
        projected: boolean,
    }
}

export class YieldCurveInput extends jspb.Message { 
    getIndex(): fintekkers_models_security_index_index_type_pb.IndexTypeProto;
    setIndex(value: fintekkers_models_security_index_index_type_pb.IndexTypeProto): YieldCurveInput;

    hasReferenceDate(): boolean;
    clearReferenceDate(): void;
    getReferenceDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setReferenceDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): YieldCurveInput;
    clearPointsList(): void;
    getPointsList(): Array<CurvePoint>;
    setPointsList(value: Array<CurvePoint>): YieldCurveInput;
    addPoints(value?: CurvePoint, index?: number): CurvePoint;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): YieldCurveInput.AsObject;
    static toObject(includeInstance: boolean, msg: YieldCurveInput): YieldCurveInput.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: YieldCurveInput, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): YieldCurveInput;
    static deserializeBinaryFromReader(message: YieldCurveInput, reader: jspb.BinaryReader): YieldCurveInput;
}

export namespace YieldCurveInput {
    export type AsObject = {
        index: fintekkers_models_security_index_index_type_pb.IndexTypeProto,
        referenceDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        pointsList: Array<CurvePoint.AsObject>,
    }
}

export class CurvePoint extends jspb.Message { 

    hasTenor(): boolean;
    clearTenor(): void;
    getTenor(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setTenor(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): CurvePoint;

    hasRate(): boolean;
    clearRate(): void;
    getRate(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setRate(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): CurvePoint;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): CurvePoint.AsObject;
    static toObject(includeInstance: boolean, msg: CurvePoint): CurvePoint.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: CurvePoint, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): CurvePoint;
    static deserializeBinaryFromReader(message: CurvePoint, reader: jspb.BinaryReader): CurvePoint;
}

export namespace CurvePoint {
    export type AsObject = {
        tenor?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
        rate?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
    }
}

export class SecurityBasedCurveInput extends jspb.Message { 
    getIndex(): fintekkers_models_security_index_index_type_pb.IndexTypeProto;
    setIndex(value: fintekkers_models_security_index_index_type_pb.IndexTypeProto): SecurityBasedCurveInput;

    hasReferenceDate(): boolean;
    clearReferenceDate(): void;
    getReferenceDate(): fintekkers_models_util_local_date_pb.LocalDateProto | undefined;
    setReferenceDate(value?: fintekkers_models_util_local_date_pb.LocalDateProto): SecurityBasedCurveInput;
    clearPointsList(): void;
    getPointsList(): Array<SecurityCurvePoint>;
    setPointsList(value: Array<SecurityCurvePoint>): SecurityBasedCurveInput;
    addPoints(value?: SecurityCurvePoint, index?: number): SecurityCurvePoint;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): SecurityBasedCurveInput.AsObject;
    static toObject(includeInstance: boolean, msg: SecurityBasedCurveInput): SecurityBasedCurveInput.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: SecurityBasedCurveInput, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): SecurityBasedCurveInput;
    static deserializeBinaryFromReader(message: SecurityBasedCurveInput, reader: jspb.BinaryReader): SecurityBasedCurveInput;
}

export namespace SecurityBasedCurveInput {
    export type AsObject = {
        index: fintekkers_models_security_index_index_type_pb.IndexTypeProto,
        referenceDate?: fintekkers_models_util_local_date_pb.LocalDateProto.AsObject,
        pointsList: Array<SecurityCurvePoint.AsObject>,
    }
}

export class SecurityCurvePoint extends jspb.Message { 

    hasSecurity(): boolean;
    clearSecurity(): void;
    getSecurity(): fintekkers_models_security_security_pb.SecurityProto | undefined;
    setSecurity(value?: fintekkers_models_security_security_pb.SecurityProto): SecurityCurvePoint;

    hasCleanPrice(): boolean;
    clearCleanPrice(): void;
    getCleanPrice(): fintekkers_models_util_decimal_value_pb.DecimalValueProto | undefined;
    setCleanPrice(value?: fintekkers_models_util_decimal_value_pb.DecimalValueProto): SecurityCurvePoint;

    serializeBinary(): Uint8Array;
    toObject(includeInstance?: boolean): SecurityCurvePoint.AsObject;
    static toObject(includeInstance: boolean, msg: SecurityCurvePoint): SecurityCurvePoint.AsObject;
    static extensions: {[key: number]: jspb.ExtensionFieldInfo<jspb.Message>};
    static extensionsBinary: {[key: number]: jspb.ExtensionFieldBinaryInfo<jspb.Message>};
    static serializeBinaryToWriter(message: SecurityCurvePoint, writer: jspb.BinaryWriter): void;
    static deserializeBinary(bytes: Uint8Array): SecurityCurvePoint;
    static deserializeBinaryFromReader(message: SecurityCurvePoint, reader: jspb.BinaryReader): SecurityCurvePoint;
}

export namespace SecurityCurvePoint {
    export type AsObject = {
        security?: fintekkers_models_security_security_pb.SecurityProto.AsObject,
        cleanPrice?: fintekkers_models_util_decimal_value_pb.DecimalValueProto.AsObject,
    }
}

export enum YieldConventionProto {
    COMPOUNDED = 0,
    STREET = 1,
}

export enum PrepaymentConventionProto {
    UNKNOWN_PREPAYMENT_CONVENTION = 0,
    PSA = 1,
    CPR = 2,
}

export enum PrepaymentSourceProto {
    UNKNOWN_PREPAYMENT_SOURCE = 0,
    DERIVED = 1,
    USER = 2,
}
