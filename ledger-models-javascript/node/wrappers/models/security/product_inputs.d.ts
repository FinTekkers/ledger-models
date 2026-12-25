/**
 * Which ProductInput input type values a security, and which market data that
 * input type needs. Backed by the valuation_input_types section of
 * ledger-models-protos/hierarchy.json; there is no mapping table in code.
 * Same rule in Java / Rust / Python / JS-TS. See docs/adr/valuation_input_types.md.
 *
 * Resolution walks from the security's product_type up its parent chain. At
 * each node a coupon_types entry matching bond_details.coupon_type wins, then
 * the node's plain entry, then an unpriced listing. The first node with any
 * match decides. No match, or an unpriced match, throws
 * UnmappedProductTypeError: there is no default input type. A broken section throws
 * a plain Error at load, like product_hierarchy.
 *
 * forSecurity builds the ProductInput for that input type from a security, its
 * price and its market data; checkProductInput checks a ProductInput against the
 * same rule (LM-410). See docs/adr/product_input_builders.md. For an MBS,
 * forSecurity's mbs argument adds the pool history, prepayment assumption and
 * MbsTerms (LM-590, docs/adr/mbs_pool_history_and_prepayment.md).
 *
 * measuresForInputType lists the measures valuation-service computes for an
 * input type, read from the bundled catalog/measures.json through the same
 * lookup (LM-427). There is no measure list in code.
 *
 * LM-418 renamed "arm" to "input type". The arm-named exports stay one release
 * as deprecated aliases, and hierarchy.json still loads with the legacy
 * valuation_arms / arm keys.
 */
import { MeasureProto } from '../../../fintekkers/models/position/measure_pb';
import { MbsProgramProto } from '../../../fintekkers/models/security/mbs_program_pb';
import type { PriceProto } from '../../../fintekkers/models/price/price_pb';
import { SecurityProto } from '../../../fintekkers/models/security/security_pb';
import type { DecimalValueProto } from '../../../fintekkers/models/util/decimal_value_pb';
import { InflationIndexInput, type PoolMonthProto, type PrepaymentAssumptionProto, ProductInput, ReferenceRateFixingProto, YieldCurveInput } from '../../../fintekkers/requests/valuation/product_inputs_pb';
/**
 * The closed requires vocabulary: market data an input type needs beyond the
 * price, or takes without requiring it (an entry's accepts list, LM-691).
 */
export type MarketDataKind = 'CPI_U' | 'FRN_FIXINGS' | 'FRN_CURVE' | 'MBS_POOL_HISTORY' | 'PREPAYMENT_ASSUMPTION' | 'UNDERLIER_PRICE' | 'RATE_CURVE' | 'DIVIDENDS';
/**
 * MBS_POOL_HISTORY (MbsInput.history) and PREPAYMENT_ASSUMPTION
 * (MbsInput.prepayment) are LM-590's; they come from forSecurity's mbs
 * argument, not MarketData. UNDERLIER_PRICE, RATE_CURVE and DIVIDENDS are
 * OptionInput's underlier_price, rate_curve and dividends (LM-691), listed in
 * the option entry's accepts, never requires. Exported for tests.
 */
export declare const MARKET_DATA_KINDS: ReadonlyArray<MarketDataKind>;
interface InputTypeEntry {
    readonly inputType: string;
    /** @deprecated Use inputType. Removed in a later release (LM-418). */
    readonly arm: string;
    readonly requires: ReadonlyArray<MarketDataKind>;
    /** Taken but never required (LM-691); empty when the entry has no accepts. */
    readonly accepts: ReadonlyArray<MarketDataKind>;
}
/** A parsed, checked valuation_input_types section. */
export declare class ValuationInputTypes {
    private readonly entries;
    private readonly unpriced;
    /** @param entries node -> coupon type name (or '' for the plain entry) -> input type */
    constructor(entries: Map<string, Map<string, InputTypeEntry>>, unpriced: ReadonlySet<string>);
    /** The deepest matching node's input type, or null when unmapped or unpriced. */
    resolve(productType: string, couponType: string): InputTypeEntry | null;
    require(productType: string, couponType: string): InputTypeEntry;
    /** Leaf product types (active and planned) with neither an entry nor an unpriced listing. */
    uncoveredLeaves(): string[];
    private covers;
}
/**
 * Parses and checks a valuation_input_types section against the shipped
 * product_types tree, the ProductInput oneof and the CouponTypeProto /
 * MarketDataKind vocabularies. Throws on any failure. Exported for tests.
 */
export declare function parseValuationInputTypes(section: unknown): ValuationInputTypes;
/**
 * Parses and checks the valuation_input_types section of a whole
 * hierarchy.json `root`. For one release a root with the legacy
 * valuation_arms key instead loads the same way (LM-418); a root with both
 * keys, or neither, throws. Exported for tests.
 */
export declare function valuationInputTypesFromHierarchy(root: unknown): ValuationInputTypes;
/** The shipped valuation_input_types section, parsed and checked on first use. Exported for tests. */
export declare function shippedValuationInputTypes(): ValuationInputTypes;
/** Name of the ProductInput.input oneof field that values `security`, e.g. 'tips'. */
export declare function inputTypeFor(security: SecurityProto): string;
/** @deprecated Use inputTypeFor. Removed in a later release (LM-418). */
export declare function armFor(security: SecurityProto): string;
/** Market data the security's input type needs, in file order. A fresh array; empty when none. */
export declare function requiredMarketData(security: SecurityProto): MarketDataKind[];
/**
 * LM-691: every kind of market data the security's input type can take: its
 * requires list, then its accepts list, each in file order. Only requires is
 * enforced: checkProductInput and forSecurity never throw for a missing
 * accepts kind. For an option this is UNDERLIER_PRICE, RATE_CURVE and
 * DIVIDENDS. A fresh array.
 */
export declare function marketDataFor(security: SecurityProto): MarketDataKind[];
/**
 * The measures valuation-service computes for `inputType` (e.g. 'frn'), in catalog
 * order: entries of the bundled catalog/measures.json with computed_by
 * valuation-service and implemented true whose applies_to names a leaf product
 * type the input type values, or an ancestor of one, and whose
 * not_implemented_for names none of them (LM-595). Throws
 * UnmappedProductTypeError(inputType, 'UNKNOWN_COUPON_TYPE') when no leaf maps
 * to `inputType`. A fresh array.
 */
export declare function measuresForInputType(inputType: string): MeasureProto[];
/** @deprecated Use measuresForInputType. Removed in a later release (LM-418). */
export declare function measuresForArm(arm: string): MeasureProto[];
/**
 * measuresForInputType over a given `measures` list. Exported for tests.
 * @internal
 */
export declare function measuresForInputTypeIn(measures: ReadonlyArray<unknown>, inputType: string): MeasureProto[];
/**
 * The bundled catalog's measures list. Not exported from the package index.
 * @internal
 */
export declare function shippedMeasures(): ReadonlyArray<unknown>;
/**
 * True when the catalog entry `m`'s applies_to names any of `nodes`. Throws
 * when applies_to is not a list. Not exported from the package index.
 * @internal
 */
export declare function appliesToAny(m: Record<string, unknown>, nodes: ReadonlySet<string>): boolean;
/**
 * True when the catalog entry `m`'s optional not_implemented_for names any of
 * `nodes` (LM-595); false when the key is absent. Throws when it is not a list
 * of names, or names one that applies_to does not cover (the name, or an
 * ancestor of it). Not exported from the package index.
 * @internal
 */
export declare function notImplementedForAny(m: Record<string, unknown>, nodes: ReadonlySet<string>): boolean;
/**
 * `node` and its ancestors in hierarchy.json. Not exported from the package index.
 * @internal
 */
export declare function lineage(node: string): Set<string>;
/**
 * @deprecated Use measuresForInputTypeIn. Removed in a later release (LM-418).
 * @internal
 */
export declare function measuresForArmIn(measures: ReadonlyArray<unknown>, arm: string): MeasureProto[];
/** @deprecated Use ValuationInputTypes. Removed in a later release (LM-418). */
export declare const ValuationArms: typeof ValuationInputTypes;
/** @deprecated Use ValuationInputTypes. Removed in a later release (LM-418). */
export type ValuationArms = ValuationInputTypes;
/** @deprecated Use parseValuationInputTypes. Removed in a later release (LM-418). */
export declare function parseValuationArms(section: unknown): ValuationInputTypes;
/** @deprecated Use shippedValuationInputTypes. Removed in a later release (LM-418). */
export declare function shippedValuationArms(): ValuationInputTypes;
/**
 * Market data for forSecurity, one field per MarketDataKind: CPI_U is `cpi`,
 * FRN_FIXINGS is `fixings`, FRN_CURVE is `curve`. Each is copied to the input type
 * field of the same name (TipsInput.cpi, FrnInput.fixings, FrnInput.curve)
 * when the input type has one; the others are ignored. The MBS kinds
 * (MBS_POOL_HISTORY, PREPAYMENT_ASSUMPTION) are not here: they are forSecurity's
 * mbs argument (LM-590).
 */
export interface MarketData {
    cpi?: InflationIndexInput;
    fixings?: ReferenceRateFixingProto[];
    curve?: YieldCurveInput;
}
/**
 * The ProductInput for `security`, in the input type inputTypeFor picks.
 *
 * Sets the input type's security and puts the price's resolved value into
 * clean_price (bond, tips, frn, mbs) or unit_price (equity, cash, option). LM-508:
 * the value is the PriceProto comment's order: price if set; else the bid/ask
 * midpoint when both are set; else the one side that is set, so a bid-only
 * quote is valued at its bid. Price, bid or ask is set as is; only the midpoint
 * is a new decimal. With none set the price field is left unset. Never sets
 * cost_basis. Throws UnmappedProductTypeError when the type has no input type and
 * MissingMarketDataError when `marketData` lacks a kind the input type requires.
 * The caller's protos are set as they are, not copied or stamped (LM-322).
 *
 * LM-590: with `mbs`, builds the mbs input for an agency MBS and copies
 * `mbs.history` to MbsInput.history (10), `mbs.prepayment` to prepayment (11)
 * and `mbs.terms` to fields 12-15, as they are: nothing is derived or
 * defaulted. To derive a PSA speed from the history, call
 * prepayment.derivedPsa first. Throws ModelValidationError on
 * product_input.mbs when the mbs input type does not value `security`;
 * MissingMarketDataError when the history is empty (MBS_POOL_HISTORY) or the
 * prepayment is unset (PREPAYMENT_ASSUMPTION); ModelValidationError naming the
 * field for a month with no month or factor, an UNKNOWN or speedless
 * prepayment, a missing term, or no price and no model_yield (mbs.model_yield).
 * Without `mbs` an MBS throws MissingMarketDataError naming mbs.history.
 */
export declare function forSecurity(security: SecurityProto, price: PriceProto, marketData?: MarketData | null, mbs?: MbsInputs): ProductInput;
/**
 * LM-590: the four scalar MbsInput terms for forSecurity's mbs argument,
 * copied to fields 12-15 as they are. An unset term (or UNKNOWN_MBS_PROGRAM)
 * leaves the field unset, and checkProductInput then rejects it: there is no
 * default. passThroughRate and modelYield are PERCENTAGES like coupon_rate
 * (4.5 = 4.5%); paymentDelayDays is days after the accrual month end (24 for
 * UMBS 30-year). modelYield is needed only when the price resolves to nothing.
 * See docs/adr/mbs_pool_history_and_prepayment.md.
 */
export interface MbsTerms {
    passThroughRate?: DecimalValueProto;
    paymentDelayDays?: number;
    program?: MbsProgramProto;
    modelYield?: DecimalValueProto;
}
/** LM-590: the MBS-only inputs of forSecurity: pool history, prepayment assumption and terms. */
export interface MbsInputs {
    history: ReadonlyArray<PoolMonthProto>;
    prepayment?: PrepaymentAssumptionProto | null;
    terms: MbsTerms;
}
/**
 * Checks `productInput` is the input type inputTypeFor picks for its security, and holds
 * every market-data kind that input type requires. Throws ModelValidationError (no
 * input type, the wrong input type, or a bond with both clean_price and yield_to_maturity
 * set, LM-571), UnmappedProductTypeError or MissingMarketDataError.
 * An mbs input must then also pass the LM-590 field rules: ModelValidationError
 * with one violation per bad field. `measures` (LM-586) are the measures the
 * request asks for: when there is at least one and every one is
 * WEIGHTED_AVERAGE_LIFE, an mbs input needs no clean_price or model_yield.
 * Omitted or empty keeps the price rule.
 */
export declare function checkProductInput(productInput: ProductInput, measures?: readonly MeasureProto[]): void;
/** The ProductInput input type field (and MarketData field) that holds each kind. Exported for tests. */
export declare const FIELD_OF: Readonly<Record<MarketDataKind, string>>;
/**
 * Whether `input` holds `kind`. A cpi with neither readings nor reference_cpi
 * does not count. A set prepayment counts, valid or not: checkProductInput then
 * checks its fields (LM-590). A dividends wrapper with no entries counts: the
 * caller expects none (LM-691). Exported for tests.
 */
export declare function has(input: ProductInput, kind: MarketDataKind): boolean;
export {};
