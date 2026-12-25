"use strict";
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.has = exports.FIELD_OF = exports.checkProductInput = exports.forSecurity = exports.shippedValuationArms = exports.parseValuationArms = exports.ValuationArms = exports.measuresForArmIn = exports.lineage = exports.notImplementedForAny = exports.appliesToAny = exports.shippedMeasures = exports.measuresForInputTypeIn = exports.measuresForArm = exports.measuresForInputType = exports.marketDataFor = exports.requiredMarketData = exports.armFor = exports.inputTypeFor = exports.shippedValuationInputTypes = exports.valuationInputTypesFromHierarchy = exports.parseValuationInputTypes = exports.ValuationInputTypes = exports.MARKET_DATA_KINDS = void 0;
const hierarchy_json_1 = __importDefault(require("../../../../hierarchy.json"));
const measures_json_1 = __importDefault(require("../../../../catalog/measures.json"));
const measure_pb_1 = require("../../../fintekkers/models/position/measure_pb");
const coupon_type_pb_1 = require("../../../fintekkers/models/security/coupon_type_pb");
const mbs_program_pb_1 = require("../../../fintekkers/models/security/mbs_program_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const product_inputs_pb_1 = require("../../../fintekkers/requests/valuation/product_inputs_pb");
const errors_1 = require("../errors");
const uuid_1 = require("../utils/uuid");
const product_hierarchy_1 = require("./product_hierarchy");
const Price_1 = require("../price/Price");
const decimal_1 = require("../utils/decimal");
/**
 * MBS_POOL_HISTORY (MbsInput.history) and PREPAYMENT_ASSUMPTION
 * (MbsInput.prepayment) are LM-590's; they come from forSecurity's mbs
 * argument, not MarketData. UNDERLIER_PRICE, RATE_CURVE and DIVIDENDS are
 * OptionInput's underlier_price, rate_curve and dividends (LM-691), listed in
 * the option entry's accepts, never requires. Exported for tests.
 */
exports.MARKET_DATA_KINDS = [
    'CPI_U', 'FRN_FIXINGS', 'FRN_CURVE', 'MBS_POOL_HISTORY', 'PREPAYMENT_ASSUMPTION',
    'UNDERLIER_PRICE', 'RATE_CURVE', 'DIVIDENDS',
];
function isMarketDataKind(value) {
    return exports.MARKET_DATA_KINDS.includes(value);
}
/** Map key for a node's entry with no coupon_types. */
const ANY_COUPON = '';
const SECTION = 'valuation_input_types';
const ENTRY_KEY = 'input_type';
/** Legacy names, still read for one release (LM-418). */
const LEGACY_SECTION = 'valuation_arms';
const LEGACY_ENTRY_KEY = 'arm';
function hasOwn(o, key) {
    return Object.prototype.hasOwnProperty.call(o, key);
}
function enumName(e, value) {
    for (const [k, v] of Object.entries(e)) {
        if (v === value)
            return k;
    }
    return String(value);
}
/** A parsed, checked valuation_input_types section. */
class ValuationInputTypes {
    /** @param entries node -> coupon type name (or '' for the plain entry) -> input type */
    constructor(entries, unpriced) {
        this.entries = entries;
        this.unpriced = unpriced;
    }
    /** The deepest matching node's input type, or null when unmapped or unpriced. */
    resolve(productType, couponType) {
        var _a;
        for (let node = productType; node !== null; node = (0, product_hierarchy_1.parentOf)(node)) {
            const byCoupon = this.entries.get(node);
            const entry = (_a = byCoupon === null || byCoupon === void 0 ? void 0 : byCoupon.get(couponType)) !== null && _a !== void 0 ? _a : byCoupon === null || byCoupon === void 0 ? void 0 : byCoupon.get(ANY_COUPON);
            if (entry)
                return entry;
            if (this.unpriced.has(node))
                return null;
        }
        return null;
    }
    require(productType, couponType) {
        const entry = this.resolve(productType, couponType);
        if (!entry)
            throw new errors_1.UnmappedProductTypeError(productType, couponType);
        return entry;
    }
    /** Leaf product types (active and planned) with neither an entry nor an unpriced listing. */
    uncoveredLeaves() {
        return (0, product_hierarchy_1.allProductTypes)().filter(n => (0, product_hierarchy_1.descendantsOf)(n).length === 0 && !this.covers(n));
    }
    covers(productType) {
        for (let node = productType; node !== null; node = (0, product_hierarchy_1.parentOf)(node)) {
            if (this.entries.has(node) || this.unpriced.has(node))
                return true;
        }
        return false;
    }
}
exports.ValuationInputTypes = ValuationInputTypes;
function bad(detail) {
    return new Error(`hierarchy.json ${SECTION}: ${detail}`);
}
function stringOf(body, key) {
    const v = body[key];
    if (typeof v !== 'string')
        throw bad(`'${key}' must be a string in ${JSON.stringify(body)}`);
    return v;
}
function stringsOf(body, key) {
    const v = body[key];
    if (!Array.isArray(v) || !v.every(x => typeof x === 'string')) {
        throw bad(`'${key}' must be a list of strings in ${JSON.stringify(body)}`);
    }
    return v;
}
/**
 * Parses and checks a valuation_input_types section against the shipped
 * product_types tree, the ProductInput oneof and the CouponTypeProto /
 * MarketDataKind vocabularies. Throws on any failure. Exported for tests.
 */
function parseValuationInputTypes(section) {
    if (typeof section !== 'object' || section === null || Array.isArray(section)) {
        throw bad('section must be an object');
    }
    const s = section;
    const productTypes = new Set((0, product_hierarchy_1.allProductTypes)());
    const inputTypes = new Set(Object.keys(product_inputs_pb_1.ProductInput.InputCase)
        .filter(k => k !== 'INPUT_NOT_SET')
        .map(k => k.toLowerCase()));
    if (!Array.isArray(s.entries))
        throw bad("'entries' must be a list");
    const entries = new Map();
    for (const raw of s.entries) {
        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
            throw bad(`entry must be an object, got ${JSON.stringify(raw)}`);
        }
        const body = raw;
        const node = stringOf(body, 'node');
        if (!productTypes.has(node))
            throw bad(`node '${node}' is not in product_types`);
        const inputType = stringOf(body, inputTypeKey(body));
        if (!inputTypes.has(inputType))
            throw bad(`input_type '${inputType}' is not a ProductInput.input field`);
        const requires = marketDataKinds(body, 'requires');
        // LM-691: optional, never enforced; missing reads as empty.
        const accepts = hasOwn(body, 'accepts') ? marketDataKinds(body, 'accepts') : [];
        const both = accepts.find(k => requires.includes(k));
        if (both !== undefined)
            throw bad(`node ${node} lists ${both} in both requires and accepts`);
        let coupons = [ANY_COUPON];
        if (hasOwn(body, 'coupon_types')) {
            coupons = stringsOf(body, 'coupon_types');
            for (const c of coupons) {
                if (!hasOwn(coupon_type_pb_1.CouponTypeProto, c))
                    throw bad(`coupon_types value '${c}' is not a CouponTypeProto name`);
            }
        }
        let byCoupon = entries.get(node);
        if (!byCoupon) {
            byCoupon = new Map();
            entries.set(node, byCoupon);
        }
        const value = Object.freeze({
            inputType,
            get arm() { return inputType; },
            requires: Object.freeze(requires),
            accepts: Object.freeze(accepts),
        });
        for (const c of coupons) {
            if (byCoupon.has(c))
                throw bad(`duplicate entry for node ${node}${c ? `, coupon_type ${c}` : ''}`);
            byCoupon.set(c, value);
        }
    }
    const unpriced = new Set();
    for (const node of stringsOf(s, 'unpriced')) {
        if (!productTypes.has(node))
            throw bad(`node '${node}' is not in product_types`);
        if (entries.has(node))
            throw bad(`node ${node} is both mapped and unpriced`);
        unpriced.add(node);
    }
    return new ValuationInputTypes(entries, unpriced);
}
exports.parseValuationInputTypes = parseValuationInputTypes;
/** The MarketDataKinds named by body[key] (requires or accepts). */
function marketDataKinds(body, key) {
    return stringsOf(body, key).map(r => {
        if (!isMarketDataKind(r))
            throw bad(`${key} value '${r}' is not one of ${exports.MARKET_DATA_KINDS.join(', ')}`);
        return r;
    });
}
/**
 * The key that names an entry's input type: input_type, or for one release
 * the legacy arm (LM-418). An entry with both throws.
 */
function inputTypeKey(body) {
    if (hasOwn(body, ENTRY_KEY) && hasOwn(body, LEGACY_ENTRY_KEY)) {
        throw bad(`entry has both ${ENTRY_KEY} and ${LEGACY_ENTRY_KEY}: ${JSON.stringify(body)}`);
    }
    return hasOwn(body, LEGACY_ENTRY_KEY) ? LEGACY_ENTRY_KEY : ENTRY_KEY;
}
/**
 * Parses and checks the valuation_input_types section of a whole
 * hierarchy.json `root`. For one release a root with the legacy
 * valuation_arms key instead loads the same way (LM-418); a root with both
 * keys, or neither, throws. Exported for tests.
 */
function valuationInputTypesFromHierarchy(root) {
    if (typeof root !== 'object' || root === null || Array.isArray(root)) {
        throw bad('hierarchy.json root must be an object');
    }
    const current = hasOwn(root, SECTION);
    const legacy = hasOwn(root, LEGACY_SECTION);
    if (current && legacy)
        throw bad(`both ${SECTION} and ${LEGACY_SECTION} present`);
    if (!current && !legacy)
        throw bad('section missing from hierarchy.json');
    return parseValuationInputTypes(root[current ? SECTION : LEGACY_SECTION]);
}
exports.valuationInputTypesFromHierarchy = valuationInputTypesFromHierarchy;
let shippedInputTypes;
/** The shipped valuation_input_types section, parsed and checked on first use. Exported for tests. */
function shippedValuationInputTypes() {
    if (!shippedInputTypes)
        shippedInputTypes = valuationInputTypesFromHierarchy(hierarchy_json_1.default);
    return shippedInputTypes;
}
exports.shippedValuationInputTypes = shippedValuationInputTypes;
function productTypeOf(security) {
    return enumName(product_type_pb_1.ProductTypeProto, security.getProductType());
}
/** Read from the proto field only; unset bond_details reads as UNKNOWN_COUPON_TYPE. */
function couponTypeOf(security) {
    const details = security.getBondDetails();
    return details ? enumName(coupon_type_pb_1.CouponTypeProto, details.getCouponType()) : 'UNKNOWN_COUPON_TYPE';
}
/** Name of the ProductInput.input oneof field that values `security`, e.g. 'tips'. */
function inputTypeFor(security) {
    return shippedValuationInputTypes().require(productTypeOf(security), couponTypeOf(security)).inputType;
}
exports.inputTypeFor = inputTypeFor;
/** @deprecated Use inputTypeFor. Removed in a later release (LM-418). */
function armFor(security) {
    return inputTypeFor(security);
}
exports.armFor = armFor;
/** Market data the security's input type needs, in file order. A fresh array; empty when none. */
function requiredMarketData(security) {
    return [...shippedValuationInputTypes().require(productTypeOf(security), couponTypeOf(security)).requires];
}
exports.requiredMarketData = requiredMarketData;
/**
 * LM-691: every kind of market data the security's input type can take: its
 * requires list, then its accepts list, each in file order. Only requires is
 * enforced: checkProductInput and forSecurity never throw for a missing
 * accepts kind. For an option this is UNDERLIER_PRICE, RATE_CURVE and
 * DIVIDENDS. A fresh array.
 */
function marketDataFor(security) {
    const entry = shippedValuationInputTypes().require(productTypeOf(security), couponTypeOf(security));
    return [...entry.requires, ...entry.accepts];
}
exports.marketDataFor = marketDataFor;
/**
 * The measures valuation-service computes for `inputType` (e.g. 'frn'), in catalog
 * order: entries of the bundled catalog/measures.json with computed_by
 * valuation-service and implemented true whose applies_to names a leaf product
 * type the input type values, or an ancestor of one, and whose
 * not_implemented_for names none of them (LM-595). Throws
 * UnmappedProductTypeError(inputType, 'UNKNOWN_COUPON_TYPE') when no leaf maps
 * to `inputType`. A fresh array.
 */
function measuresForInputType(inputType) {
    return measuresForInputTypeIn(shippedMeasures(), inputType);
}
exports.measuresForInputType = measuresForInputType;
/** @deprecated Use measuresForInputType. Removed in a later release (LM-418). */
function measuresForArm(arm) {
    return measuresForInputType(arm);
}
exports.measuresForArm = measuresForArm;
/**
 * measuresForInputType over a given `measures` list. Exported for tests.
 * @internal
 */
function measuresForInputTypeIn(measures, inputType) {
    var _a;
    const inputTypes = shippedValuationInputTypes();
    const lineage = new Set();
    for (const leaf of (0, product_hierarchy_1.allProductTypes)()) {
        if ((0, product_hierarchy_1.descendantsOf)(leaf).length > 0 || !hasOwn(product_type_pb_1.ProductTypeProto, leaf))
            continue;
        // Leaves resolve with no coupon type, as inputTypeFor does with no bond_details:
        // the BOND + FLOAT entry is ignored on purpose (docs/adr/valuation_input_types.md).
        if (((_a = inputTypes.resolve(leaf, 'UNKNOWN_COUPON_TYPE')) === null || _a === void 0 ? void 0 : _a.inputType) !== inputType)
            continue;
        for (let node = leaf; node !== null; node = (0, product_hierarchy_1.parentOf)(node))
            lineage.add(node);
    }
    if (lineage.size === 0)
        throw new errors_1.UnmappedProductTypeError(inputType, 'UNKNOWN_COUPON_TYPE');
    const out = [];
    for (const raw of measures) {
        const m = raw;
        // Checked for every entry, so a malformed not_implemented_for fails here.
        const notImplemented = notImplementedForAny(m, lineage);
        if (m.computed_by !== 'valuation-service' || m.implemented !== true)
            continue;
        if (!appliesToAny(m, lineage) || notImplemented)
            continue;
        const name = m.name;
        if (typeof name !== 'string' || !hasOwn(measure_pb_1.MeasureProto, name)) {
            throw new Error(`catalog/measures.json: '${String(name)}' is not a MeasureProto name`);
        }
        const measure = measure_pb_1.MeasureProto[name];
        if (!out.includes(measure))
            out.push(measure);
    }
    return out;
}
exports.measuresForInputTypeIn = measuresForInputTypeIn;
/**
 * The bundled catalog's measures list. Not exported from the package index.
 * @internal
 */
function shippedMeasures() {
    const measures = measures_json_1.default.measures;
    if (!Array.isArray(measures))
        throw new Error('catalog/measures.json has no measures list');
    return measures;
}
exports.shippedMeasures = shippedMeasures;
/**
 * True when the catalog entry `m`'s applies_to names any of `nodes`. Throws
 * when applies_to is not a list. Not exported from the package index.
 * @internal
 */
function appliesToAny(m, nodes) {
    if (!Array.isArray(m.applies_to)) {
        throw new Error(`catalog/measures.json: 'applies_to' must be a list in ${JSON.stringify(m)}`);
    }
    return m.applies_to.some(n => typeof n === 'string' && nodes.has(n));
}
exports.appliesToAny = appliesToAny;
/**
 * True when the catalog entry `m`'s optional not_implemented_for names any of
 * `nodes` (LM-595); false when the key is absent. Throws when it is not a list
 * of names, or names one that applies_to does not cover (the name, or an
 * ancestor of it). Not exported from the package index.
 * @internal
 */
function notImplementedForAny(m, nodes) {
    if (!hasOwn(m, 'not_implemented_for'))
        return false;
    const listed = m.not_implemented_for;
    if (!Array.isArray(listed) || !listed.every(n => typeof n === 'string')) {
        throw new Error(`catalog/measures.json: 'not_implemented_for' must be a list of names in ${JSON.stringify(m)}`);
    }
    for (const name of listed) {
        if (!appliesToAny(m, lineage(name))) {
            throw new Error(`catalog/measures.json: not_implemented_for names ${name}, which applies_to does not cover, in ${JSON.stringify(m)}`);
        }
    }
    return listed.some(n => nodes.has(n));
}
exports.notImplementedForAny = notImplementedForAny;
/**
 * `node` and its ancestors in hierarchy.json. Not exported from the package index.
 * @internal
 */
function lineage(node) {
    const out = new Set();
    for (let n = node; n !== null; n = (0, product_hierarchy_1.parentOf)(n))
        out.add(n);
    return out;
}
exports.lineage = lineage;
/**
 * @deprecated Use measuresForInputTypeIn. Removed in a later release (LM-418).
 * @internal
 */
function measuresForArmIn(measures, arm) {
    return measuresForInputTypeIn(measures, arm);
}
exports.measuresForArmIn = measuresForArmIn;
/** @deprecated Use ValuationInputTypes. Removed in a later release (LM-418). */
exports.ValuationArms = ValuationInputTypes;
/** @deprecated Use parseValuationInputTypes. Removed in a later release (LM-418). */
function parseValuationArms(section) {
    return parseValuationInputTypes(section);
}
exports.parseValuationArms = parseValuationArms;
/** @deprecated Use shippedValuationInputTypes. Removed in a later release (LM-418). */
function shippedValuationArms() {
    return shippedValuationInputTypes();
}
exports.shippedValuationArms = shippedValuationArms;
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
function forSecurity(security, price, marketData, mbs) {
    var _a, _b;
    const out = build(security, price, marketData);
    if (mbs) {
        const body = out.getMbs();
        if (!body) {
            throw new errors_1.ModelValidationError([(0, errors_1.violation)('product_input.mbs', uuidOf(security), `forSecurity's mbs argument needs a security the mbs input type values; product_type `
                    + `${productTypeOf(security)} has input type ${inputTypeFor(security)}`)]);
        }
        const terms = mbs.terms;
        body.setHistoryList([...mbs.history]);
        body.setPrepayment((_a = mbs.prepayment) !== null && _a !== void 0 ? _a : undefined);
        body.setPassThroughRate(terms.passThroughRate);
        if (terms.paymentDelayDays !== undefined)
            body.setPaymentDelayDays(terms.paymentDelayDays);
        body.setProgram((_b = terms.program) !== null && _b !== void 0 ? _b : mbs_program_pb_1.MbsProgramProto.UNKNOWN_MBS_PROGRAM);
        body.setModelYield(terms.modelYield);
    }
    checkProductInput(out);
    return out;
}
exports.forSecurity = forSecurity;
/** The unchecked ProductInput forSecurity returns. */
function build(security, price, marketData) {
    var _a;
    const md = marketData !== null && marketData !== void 0 ? marketData : {};
    const inputType = inputTypeFor(security);
    const p = (0, Price_1.resolvedPriceDecimal)(price);
    const out = new product_inputs_pb_1.ProductInput();
    switch (inputType) {
        case 'bond':
            out.setBond(new product_inputs_pb_1.BondInput().setSecurity(security).setCleanPrice(p));
            break;
        case 'tips':
            out.setTips(new product_inputs_pb_1.TipsInput().setSecurity(security).setCleanPrice(p).setCpi(md.cpi));
            break;
        case 'frn':
            out.setFrn(new product_inputs_pb_1.FrnInput().setSecurity(security).setCleanPrice(p).setCurve(md.curve)
                .setFixingsList([...((_a = md.fixings) !== null && _a !== void 0 ? _a : [])]));
            break;
        case 'mbs':
            out.setMbs(new product_inputs_pb_1.MbsInput().setSecurity(security).setCleanPrice(p));
            break;
        case 'equity':
            out.setEquity(new product_inputs_pb_1.EquityInput().setSecurity(security).setUnitPrice(p));
            break;
        case 'cash':
            out.setCash(new product_inputs_pb_1.CashInput().setSecurity(security).setUnitPrice(p));
            break;
        case 'option':
            // LM-686: unit_price per share; the multiplier stays on the security.
            out.setOption(new product_inputs_pb_1.OptionInput().setSecurity(security).setUnitPrice(p));
            break;
        default:
            throw new Error(`forSecurity has no builder for input type ${inputType}`);
    }
    return out;
}
/**
 * LM-586 (owner ruling, 21 Dec): measures that use no price. An mbs input
 * whose request asks only for these needs neither clean_price nor model_yield.
 */
const PRICE_INDEPENDENT_MEASURES = new Set([measure_pb_1.MeasureProto.WEIGHTED_AVERAGE_LIFE]);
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
function checkProductInput(productInput, measures = []) {
    var _a;
    const [inputType, body] = inputTypeOf(productInput);
    if (!body)
        throw new errors_1.ModelValidationError([(0, errors_1.violation)('product_input', undefined, 'no ProductInput input type is set')]);
    const security = (_a = body.getSecurity()) !== null && _a !== void 0 ? _a : new security_pb_1.SecurityProto();
    const productType = productTypeOf(security);
    const resolved = shippedValuationInputTypes().require(productType, couponTypeOf(security));
    if (resolved.inputType !== inputType) {
        throw new errors_1.ModelValidationError([(0, errors_1.violation)(`product_input.${inputType}`, uuidOf(security), `input type ${inputType} does not match input type ${resolved.inputType} for product_type ${productType}`)]);
    }
    // LM-571: a price or a yield, never both; presence, not value, decides.
    const bond = productInput.getBond();
    if (bond !== undefined && bond.hasCleanPrice() && bond.hasYieldToMaturity()) {
        throw new errors_1.ModelValidationError([(0, errors_1.violation)('product_input.bond.yield_to_maturity', uuidOf(security), 'clean_price and yield_to_maturity are both set; send one')]);
    }
    for (const kind of resolved.requires) {
        if (!has(productInput, kind))
            throw new errors_1.MissingMarketDataError(inputType, kind, `${inputType}.${exports.FIELD_OF[kind]}`, uuidOf(security));
    }
    const mbs = productInput.getMbs();
    if (mbs) {
        const priceNeeded = measures.length === 0 || !measures.every(m => PRICE_INDEPENDENT_MEASURES.has(m));
        const bad = mbsViolations(mbs, uuidOf(security), priceNeeded);
        if (bad.length > 0)
            throw new errors_1.ModelValidationError(bad);
    }
}
exports.checkProductInput = checkProductInput;
function decimalSet(d) {
    return d !== undefined && !(0, decimal_1.isUnsetDecimal)(d);
}
/**
 * LM-590: no hidden defaults on MbsInput. One violation per bad field, in
 * field order: a history month with no month or factor, an UNKNOWN convention
 * or unset speed (both on mbs.prepayment.speed: a speed has no unit without
 * its convention), an UNKNOWN source, a missing pass_through_rate,
 * payment_delay_days (or a negative one) or program, and neither clean_price
 * nor model_yield (mbs.model_yield) when `priceNeeded`.
 */
function mbsViolations(mbs, id, priceNeeded) {
    var _a, _b;
    const out = [];
    mbs.getHistoryList().forEach((month, i) => {
        if (!month.hasMonth())
            out.push((0, errors_1.violation)(`mbs.history[${i}].month`, id, 'month is required'));
        if (!decimalSet(month.getFactor()))
            out.push((0, errors_1.violation)(`mbs.history[${i}].factor`, id, 'factor is required'));
    });
    const prepayment = mbs.getPrepayment();
    const convention = (_a = prepayment === null || prepayment === void 0 ? void 0 : prepayment.getConvention()) !== null && _a !== void 0 ? _a : product_inputs_pb_1.PrepaymentConventionProto.UNKNOWN_PREPAYMENT_CONVENTION;
    if (convention === product_inputs_pb_1.PrepaymentConventionProto.UNKNOWN_PREPAYMENT_CONVENTION) {
        out.push((0, errors_1.violation)('mbs.prepayment.speed', id, 'convention is UNKNOWN_PREPAYMENT_CONVENTION: send PSA or CPR'));
    }
    if (!decimalSet(prepayment === null || prepayment === void 0 ? void 0 : prepayment.getSpeed()))
        out.push((0, errors_1.violation)('mbs.prepayment.speed', id, 'speed is required'));
    const source = (_b = prepayment === null || prepayment === void 0 ? void 0 : prepayment.getSource()) !== null && _b !== void 0 ? _b : product_inputs_pb_1.PrepaymentSourceProto.UNKNOWN_PREPAYMENT_SOURCE;
    if (source === product_inputs_pb_1.PrepaymentSourceProto.UNKNOWN_PREPAYMENT_SOURCE) {
        out.push((0, errors_1.violation)('mbs.prepayment.source', id, 'source is UNKNOWN_PREPAYMENT_SOURCE: send DERIVED or USER'));
    }
    if (!decimalSet(mbs.getPassThroughRate())) {
        out.push((0, errors_1.violation)('mbs.pass_through_rate', id, 'pass_through_rate is required'));
    }
    if (!mbs.hasPaymentDelayDays()) {
        out.push((0, errors_1.violation)('mbs.payment_delay_days', id, 'payment_delay_days is required'));
    }
    else if (mbs.getPaymentDelayDays() < 0) {
        out.push((0, errors_1.violation)('mbs.payment_delay_days', id, `payment_delay_days must not be negative, got ${mbs.getPaymentDelayDays()}`));
    }
    if (mbs.getProgram() === mbs_program_pb_1.MbsProgramProto.UNKNOWN_MBS_PROGRAM) {
        out.push((0, errors_1.violation)('mbs.program', id, 'program is required: UNKNOWN_MBS_PROGRAM is invalid'));
    }
    if (priceNeeded && !decimalSet(mbs.getCleanPrice()) && !decimalSet(mbs.getModelYield())) {
        out.push((0, errors_1.violation)('mbs.model_yield', id, 'a clean_price or a model_yield is required'));
    }
    return out;
}
/** The set input type's name and message, or [undefined, undefined] when none is set. */
function inputTypeOf(input) {
    switch (input.getInputCase()) {
        case product_inputs_pb_1.ProductInput.InputCase.BOND: return ['bond', input.getBond()];
        case product_inputs_pb_1.ProductInput.InputCase.TIPS: return ['tips', input.getTips()];
        case product_inputs_pb_1.ProductInput.InputCase.FRN: return ['frn', input.getFrn()];
        case product_inputs_pb_1.ProductInput.InputCase.MBS: return ['mbs', input.getMbs()];
        case product_inputs_pb_1.ProductInput.InputCase.EQUITY: return ['equity', input.getEquity()];
        case product_inputs_pb_1.ProductInput.InputCase.CASH: return ['cash', input.getCash()];
        case product_inputs_pb_1.ProductInput.InputCase.OPTION: return ['option', input.getOption()];
        default: return [undefined, undefined];
    }
}
/** The ProductInput input type field (and MarketData field) that holds each kind. Exported for tests. */
exports.FIELD_OF = {
    CPI_U: 'cpi', FRN_FIXINGS: 'fixings', FRN_CURVE: 'curve', MBS_POOL_HISTORY: 'history', PREPAYMENT_ASSUMPTION: 'prepayment',
    UNDERLIER_PRICE: 'underlier_price', RATE_CURVE: 'rate_curve', DIVIDENDS: 'dividends',
};
/**
 * Whether `input` holds `kind`. A cpi with neither readings nor reference_cpi
 * does not count. A set prepayment counts, valid or not: checkProductInput then
 * checks its fields (LM-590). A dividends wrapper with no entries counts: the
 * caller expects none (LM-691). Exported for tests.
 */
function has(input, kind) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q;
    switch (kind) {
        case 'CPI_U': {
            const cpi = (_a = input.getTips()) === null || _a === void 0 ? void 0 : _a.getCpi();
            return cpi !== undefined && cpi.getCpiCase() !== product_inputs_pb_1.InflationIndexInput.CpiCase.CPI_NOT_SET;
        }
        case 'FRN_FIXINGS': return ((_c = (_b = input.getFrn()) === null || _b === void 0 ? void 0 : _b.getFixingsList().length) !== null && _c !== void 0 ? _c : 0) > 0;
        case 'FRN_CURVE': return (_e = (_d = input.getFrn()) === null || _d === void 0 ? void 0 : _d.hasCurve()) !== null && _e !== void 0 ? _e : false;
        case 'MBS_POOL_HISTORY': return ((_g = (_f = input.getMbs()) === null || _f === void 0 ? void 0 : _f.getHistoryList().length) !== null && _g !== void 0 ? _g : 0) > 0;
        case 'PREPAYMENT_ASSUMPTION': return (_j = (_h = input.getMbs()) === null || _h === void 0 ? void 0 : _h.hasPrepayment()) !== null && _j !== void 0 ? _j : false;
        case 'UNDERLIER_PRICE': return (_l = (_k = input.getOption()) === null || _k === void 0 ? void 0 : _k.hasUnderlierPrice()) !== null && _l !== void 0 ? _l : false;
        case 'RATE_CURVE': return (_o = (_m = input.getOption()) === null || _m === void 0 ? void 0 : _m.hasRateCurve()) !== null && _o !== void 0 ? _o : false;
        case 'DIVIDENDS': return (_q = (_p = input.getOption()) === null || _p === void 0 ? void 0 : _p.hasDividends()) !== null && _q !== void 0 ? _q : false;
    }
}
exports.has = has;
function uuidOf(security) {
    var _a;
    const raw = (_a = security.getUuid()) === null || _a === void 0 ? void 0 : _a.getRawUuid_asU8();
    return raw && raw.length === 16 ? uuid_1.UUID.fromU8Array(raw) : undefined;
}
//# sourceMappingURL=product_inputs.js.map