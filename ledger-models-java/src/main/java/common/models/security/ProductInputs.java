package common.models.security;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import com.google.protobuf.Descriptors.FieldDescriptor;
import com.google.protobuf.Descriptors.OneofDescriptor;
import com.google.protobuf.Message;
import common.models.errors.MissingMarketDataError;
import common.models.errors.ModelValidationException;
import common.models.errors.UnmappedProductTypeError;
import common.models.price.PriceQuote;
import common.models.security.mbs.MbsTerms;
import fintekkers.models.position.MeasureProto;
import fintekkers.models.price.PriceProto;
import fintekkers.models.security.CouponTypeProto;
import fintekkers.models.security.MbsProgramProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import fintekkers.requests.valuation.BondInput;
import fintekkers.requests.valuation.CashInput;
import fintekkers.requests.valuation.EquityInput;
import fintekkers.requests.valuation.FrnInput;
import fintekkers.requests.valuation.InflationIndexInput;
import fintekkers.requests.valuation.MbsInput;
import fintekkers.requests.valuation.OptionInput;
import fintekkers.requests.valuation.PoolMonthProto;
import fintekkers.requests.valuation.PrepaymentAssumptionProto;
import fintekkers.requests.valuation.PrepaymentConventionProto;
import fintekkers.requests.valuation.PrepaymentSourceProto;
import fintekkers.requests.valuation.ProductInput;
import fintekkers.requests.valuation.TipsInput;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;

/**
 * Which {@code ProductInput} input type values a security, and which market
 * data that input type needs. Backed by the {@code valuation_input_types}
 * section of ledger-models-protos/hierarchy.json; there is no mapping table in
 * code. Same rule in Java / Rust / Python / JS-TS. See
 * docs/adr/valuation_input_types.md.
 *
 * <p>Resolution walks from the security's {@code product_type} up its parent
 * chain. At each node a {@code coupon_types} entry matching
 * {@code bond_details.coupon_type} wins, then the node's plain entry, then an
 * {@code unpriced} listing. The first node with any match decides. No match,
 * or an {@code unpriced} match, throws {@link UnmappedProductTypeError}:
 * there is no default input type.
 *
 * <p>{@link #forSecurity} builds the {@code ProductInput} for that input type from a
 * security, its price and its market data; {@link #checkProductInput} checks
 * a {@code ProductInput} against the same rule (LM-410, see
 * docs/adr/product_input_builders.md). The MBS overload of {@code forSecurity}
 * also takes the pool history, prepayment assumption and {@link MbsTerms}
 * (LM-590, docs/adr/mbs_pool_history_and_prepayment.md).
 *
 * <p>{@link #measuresForInputType} lists the measures valuation-service computes
 * for an input type, read from the bundled {@code /catalog/measures.json} through the
 * same lookup (LM-427). There is no measure list in code.
 *
 * <p>Reads {@code /hierarchy.json} itself rather than through
 * {@link ProductHierarchy}, so the existing loader stays unchanged.
 */
public final class ProductInputs {

    /** Map key for a node's entry with no {@code coupon_types}. */
    private static final String ANY_COUPON = "";
    private static final String UNKNOWN_COUPON = CouponTypeProto.UNKNOWN_COUPON_TYPE.name();

    private static final String SECTION = "valuation_input_types";
    private static final String ENTRY_KEY = "input_type";
    /** Legacy names, still read for one release (LM-418). */
    private static final String LEGACY_SECTION = "valuation_arms";
    private static final String LEGACY_ENTRY_KEY = "arm";

    /**
     * One resolved input type, the market data it requires and the market data
     * it accepts but never requires (LM-691), each in file order.
     */
    static final class InputTypeEntry {
        final String inputType;
        final List<MarketDataKind> requires;
        final List<MarketDataKind> accepts;

        InputTypeEntry(String inputType, List<MarketDataKind> requires) {
            this(inputType, requires, List.of());
        }

        InputTypeEntry(String inputType, List<MarketDataKind> requires, List<MarketDataKind> accepts) {
            this.inputType = inputType;
            this.requires = requires;
            this.accepts = accepts;
        }

        @Override
        public boolean equals(Object o) {
            return o instanceof InputTypeEntry && inputType.equals(((InputTypeEntry) o).inputType)
                    && requires.equals(((InputTypeEntry) o).requires)
                    && accepts.equals(((InputTypeEntry) o).accepts);
        }

        @Override
        public int hashCode() {
            return Objects.hash(inputType, requires, accepts);
        }
    }

    /** A parsed, checked {@code valuation_input_types} section. */
    static final class ValuationInputTypes {
        /** node → coupon type name (or {@link #ANY_COUPON}) → input type. */
        private final Map<String, Map<String, InputTypeEntry>> entries;
        private final Set<String> unpriced;

        ValuationInputTypes(Map<String, Map<String, InputTypeEntry>> entries, Set<String> unpriced) {
            this.entries = entries;
            this.unpriced = unpriced;
        }

        /** The deepest matching node's input type, or null when unmapped or unpriced. */
        InputTypeEntry resolve(String productType, String couponType) {
            for (String node = productType; node != null; node = ProductHierarchy.parentOf(node)) {
                Map<String, InputTypeEntry> byCoupon = entries.get(node);
                if (byCoupon != null) {
                    InputTypeEntry a = byCoupon.get(couponType);
                    if (a == null) a = byCoupon.get(ANY_COUPON);
                    if (a != null) return a;
                }
                if (unpriced.contains(node)) return null;
            }
            return null;
        }

        InputTypeEntry require(String productType, String couponType) {
            InputTypeEntry a = resolve(productType, couponType);
            if (a == null) throw new UnmappedProductTypeError(productType, couponType);
            return a;
        }

        /** True iff some node on the chain has an entry for any coupon, or is unpriced. */
        boolean covers(String productType) {
            for (String node = productType; node != null; node = ProductHierarchy.parentOf(node)) {
                if (entries.containsKey(node) || unpriced.contains(node)) return true;
            }
            return false;
        }

        /** Leaf product types (active and planned) with neither an entry nor an unpriced listing. */
        Set<String> uncoveredLeaves() {
            Set<String> out = new TreeSet<>();
            for (String node : ProductHierarchy.allProductTypes()) {
                if (ProductHierarchy.descendantsOf(node).isEmpty() && !covers(node)) out.add(node);
            }
            return out;
        }

        /** Same entries (every node, coupon type, input type and requires list) and same unpriced nodes. */
        @Override
        public boolean equals(Object o) {
            return o instanceof ValuationInputTypes && entries.equals(((ValuationInputTypes) o).entries)
                    && unpriced.equals(((ValuationInputTypes) o).unpriced);
        }

        @Override
        public int hashCode() {
            return Objects.hash(entries, unpriced);
        }
    }

    private static final class Shipped {
        static final ValuationInputTypes INPUT_TYPES = load();
    }

    static final class ShippedMeasures {
        static final JsonArray MEASURES = loadMeasures();
    }

    private ProductInputs() { }

    /** Name of the {@code ProductInput.input} oneof field that values {@code security}, e.g. {@code "tips"}. */
    public static String inputTypeFor(SecurityProto security) {
        return Shipped.INPUT_TYPES.require(productTypeOf(security), couponTypeOf(security)).inputType;
    }

    /**
     * @deprecated Use {@link #inputTypeFor(SecurityProto)}. Removed in a later release (LM-418).
     */
    @Deprecated
    public static String armFor(SecurityProto security) {
        return inputTypeFor(security);
    }

    /** Market data the security's input type needs, in file order. Unmodifiable; empty when none. */
    public static List<MarketDataKind> requiredMarketData(SecurityProto security) {
        return Shipped.INPUT_TYPES.require(productTypeOf(security), couponTypeOf(security)).requires;
    }

    /**
     * LM-691: every kind of market data the security's input type can take: its
     * {@code requires} list, then its {@code accepts} list, each in file order.
     * Only {@code requires} is enforced: {@link #checkProductInput} and
     * {@link #forSecurity} never fail for a missing {@code accepts} kind. For
     * an option this is UNDERLIER_PRICE, RATE_CURVE and DIVIDENDS. Unmodifiable.
     *
     * @throws UnmappedProductTypeError when the security's type has no input type
     */
    public static List<MarketDataKind> marketDataFor(SecurityProto security) {
        InputTypeEntry e = Shipped.INPUT_TYPES.require(productTypeOf(security), couponTypeOf(security));
        List<MarketDataKind> out = new ArrayList<>(e.requires);
        out.addAll(e.accepts);
        return Collections.unmodifiableList(out);
    }

    /**
     * The measures valuation-service computes for {@code inputType} (e.g. {@code "frn"}),
     * in catalog order: entries of the bundled catalog/measures.json with
     * {@code computed_by: valuation-service} and {@code implemented: true} whose
     * {@code applies_to} names a leaf product type the input type values, or an
     * ancestor of one, and whose {@code not_implemented_for} names none of them
     * (LM-595). A fresh, modifiable list.
     *
     * @throws UnmappedProductTypeError with {@code productType} = {@code inputType}
     *         when no leaf maps to {@code inputType}
     */
    public static List<MeasureProto> measuresForInputType(String inputType) {
        return measuresForInputType(ShippedMeasures.MEASURES, inputType);
    }

    /**
     * @deprecated Use {@link #measuresForInputType(String)}. Removed in a later release (LM-418).
     */
    @Deprecated
    public static List<MeasureProto> measuresForArm(String arm) {
        return measuresForInputType(arm);
    }

    /** {@link #measuresForInputType(String)} over a given {@code measures} list. */
    static List<MeasureProto> measuresForInputType(JsonArray measures, String inputType) {
        Set<String> enumTypes = new HashSet<>();
        for (ProductTypeProto pt : ProductTypeProto.values()) {
            if (pt != ProductTypeProto.UNRECOGNIZED) enumTypes.add(pt.name());
        }
        Set<String> lineage = new HashSet<>();
        for (String leaf : ProductHierarchy.allProductTypes()) {
            if (!ProductHierarchy.descendantsOf(leaf).isEmpty() || !enumTypes.contains(leaf)) continue;
            // Leaves resolve with no coupon type, as inputTypeFor does with no bond_details:
            // the BOND + FLOAT entry is ignored on purpose (docs/adr/valuation_input_types.md).
            InputTypeEntry a = Shipped.INPUT_TYPES.resolve(leaf, UNKNOWN_COUPON);
            if (a == null || !a.inputType.equals(inputType)) continue;
            for (String node = leaf; node != null; node = ProductHierarchy.parentOf(node)) lineage.add(node);
        }
        if (lineage.isEmpty()) throw new UnmappedProductTypeError(inputType, UNKNOWN_COUPON);
        List<MeasureProto> out = new ArrayList<>();
        for (JsonElement e : measures) {
            JsonObject m = e.getAsJsonObject();
            // Checked for every entry, so a malformed not_implemented_for fails here.
            boolean notImplemented = notImplementedForAny(m, lineage);
            boolean implemented = new JsonPrimitive(true).equals(m.get("implemented"));
            if (!"valuation-service".equals(stringOrNull(m.get("computed_by"))) || !implemented) continue;
            if (!appliesToAny(m, lineage) || notImplemented) continue;
            String name = stringOrNull(m.get("name"));
            MeasureProto measure;
            try {
                measure = MeasureProto.valueOf(name == null ? "" : name);
            } catch (IllegalArgumentException ex) {
                throw new IllegalStateException("catalog/measures.json: '" + name + "' is not a MeasureProto name", ex);
            }
            if (!out.contains(measure)) out.add(measure);
        }
        return out;
    }

    /**
     * True when the catalog entry {@code m}'s {@code applies_to} names any of {@code nodes}.
     *
     * @throws IllegalStateException if {@code applies_to} is not a list
     */
    static boolean appliesToAny(JsonObject m, Set<String> nodes) {
        boolean applies = false;
        for (JsonElement node : catalogArray(m, "applies_to")) {
            if (nodes.contains(stringOrNull(node))) applies = true;
        }
        return applies;
    }

    /**
     * True when the catalog entry {@code m}'s optional {@code not_implemented_for}
     * names any of {@code nodes} (LM-595); false when the key is absent.
     *
     * @throws IllegalStateException if it is not a list of names, or names one
     *         that {@code applies_to} does not cover (the name, or an ancestor of it)
     */
    static boolean notImplementedForAny(JsonObject m, Set<String> nodes) {
        if (!m.has("not_implemented_for")) return false;
        boolean any = false;
        for (JsonElement node : catalogArray(m, "not_implemented_for")) {
            String name = node.isJsonPrimitive() && node.getAsJsonPrimitive().isString() ? node.getAsString() : null;
            if (name == null) {
                throw new IllegalStateException("catalog/measures.json: 'not_implemented_for' must be a list of names in " + m);
            }
            if (!appliesToAny(m, lineage(name))) {
                throw new IllegalStateException("catalog/measures.json: not_implemented_for names " + name
                        + ", which applies_to does not cover, in " + m);
            }
            if (nodes.contains(name)) any = true;
        }
        return any;
    }

    /** {@code node} and its ancestors in hierarchy.json. */
    static Set<String> lineage(String node) {
        Set<String> out = new HashSet<>();
        for (String n = node; n != null; n = ProductHierarchy.parentOf(n)) out.add(n);
        return out;
    }

    /**
     * The {@code ProductInput} for {@code security}, in the input type {@link #inputTypeFor} picks.
     *
     * <p>Sets the input type's security and puts the price's resolved value
     * into clean_price (bond, tips, frn, mbs) or unit_price (equity, cash, option).
     * LM-508: the value is the PriceProto comment's order: price if set; else
     * the bid/ask midpoint when both are set; else the one side that is set,
     * so a bid-only quote is valued at its bid. Price, bid or ask is copied as
     * is; only the midpoint is a new decimal. With none set the price field is
     * left unset. Never sets cost_basis. {@code marketData} supplies the input
     * type's other fields.
     *
     * @throws UnmappedProductTypeError when the security's type has no input type
     * @throws MissingMarketDataError   when {@code marketData} lacks a kind the input type requires
     */
    public static ProductInput forSecurity(SecurityProto security, PriceProto price, MarketData marketData) {
        ProductInput built = build(security, price, marketData).build();
        checkProductInput(built);
        return built;
    }

    /**
     * LM-590: the {@code mbs} {@code ProductInput} for an agency MBS, with its
     * pool history, prepayment assumption and terms.
     *
     * <p>Builds what {@link #forSecurity(SecurityProto, PriceProto, MarketData)}
     * builds, then copies {@code history} to {@code MbsInput.history} (10),
     * {@code prepayment} to {@code prepayment} (11) and {@code terms} to fields
     * 12-15, as they are: nothing is derived or defaulted. To derive a PSA speed
     * from the history, call {@code Prepayment.derivedPsa} first. Then runs
     * {@link #checkProductInput}.
     *
     * @param history    the pool months, any order; {@code null} reads as none
     * @param prepayment the prepayment assumption; {@code null} leaves it unset
     * @throws ModelValidationException on {@code product_input.mbs} when the mbs
     *         input type does not value {@code security}; naming the field for a
     *         month with no month or factor, an UNKNOWN or speedless prepayment,
     *         a missing term, or no price and no model_yield ({@code mbs.model_yield})
     * @throws MissingMarketDataError when {@code history} is empty
     *         ({@code MBS_POOL_HISTORY}) or {@code prepayment} is null
     *         ({@code PREPAYMENT_ASSUMPTION})
     * @throws UnmappedProductTypeError when the security's type has no input type
     */
    public static ProductInput forSecurity(SecurityProto security, PriceProto price, MarketData marketData,
                                           List<PoolMonthProto> history, PrepaymentAssumptionProto prepayment,
                                           MbsTerms terms) {
        Objects.requireNonNull(terms, "terms");
        String inputType = inputTypeFor(security);
        if (!inputType.equals("mbs")) {
            throw new ModelValidationException(List.of(ModelValidationException.violation("product_input.mbs",
                    uuidOf(security), "the MBS forSecurity needs a security the mbs input type values; product_type "
                            + productTypeOf(security) + " has input type " + inputType)));
        }
        ProductInput.Builder out = build(security, price, marketData);
        MbsInput.Builder mbs = out.getMbsBuilder();
        if (history != null) mbs.addAllHistory(history);
        if (prepayment != null) mbs.setPrepayment(prepayment);
        terms.passThroughRate().ifPresent(mbs::setPassThroughRate);
        terms.paymentDelayDays().ifPresent(mbs::setPaymentDelayDays);
        mbs.setProgram(terms.program());
        terms.modelYield().ifPresent(mbs::setModelYield);
        ProductInput built = out.build();
        checkProductInput(built);
        return built;
    }

    /** The unchecked {@code ProductInput} {@link #forSecurity} returns. */
    private static ProductInput.Builder build(SecurityProto security, PriceProto price, MarketData marketData) {
        MarketData md = marketData != null ? marketData : MarketData.NONE;
        String inputType = inputTypeFor(security);
        DecimalValueProto p = resolvedPrice(price);
        ProductInput.Builder out = ProductInput.newBuilder();
        switch (inputType) {
            case "bond": {
                BondInput.Builder b = BondInput.newBuilder().setSecurity(security);
                if (p != null) b.setCleanPrice(p);
                out.setBond(b);
                break;
            }
            case "tips": {
                TipsInput.Builder b = TipsInput.newBuilder().setSecurity(security);
                if (p != null) b.setCleanPrice(p);
                md.cpi().ifPresent(b::setCpi);
                out.setTips(b);
                break;
            }
            case "frn": {
                FrnInput.Builder b = FrnInput.newBuilder().setSecurity(security);
                if (p != null) b.setCleanPrice(p);
                md.curve().ifPresent(b::setCurve);
                b.addAllFixings(md.fixings());
                out.setFrn(b);
                break;
            }
            case "mbs": {
                MbsInput.Builder b = MbsInput.newBuilder().setSecurity(security);
                if (p != null) b.setCleanPrice(p);
                out.setMbs(b);
                break;
            }
            case "equity": {
                EquityInput.Builder b = EquityInput.newBuilder().setSecurity(security);
                if (p != null) b.setUnitPrice(p);
                out.setEquity(b);
                break;
            }
            case "cash": {
                CashInput.Builder b = CashInput.newBuilder().setSecurity(security);
                if (p != null) b.setUnitPrice(p);
                out.setCash(b);
                break;
            }
            case "option": {
                // LM-686: unit_price per share; the multiplier stays on the security.
                OptionInput.Builder b = OptionInput.newBuilder().setSecurity(security);
                if (p != null) b.setUnitPrice(p);
                out.setOption(b);
                break;
            }
            default:
                throw new IllegalStateException("forSecurity has no builder for input type " + inputType);
        }
        return out;
    }

    /** LM-508: the resolved price decimal for {@link #forSecurity}, or null when none is set. */
    private static DecimalValueProto resolvedPrice(PriceProto price) {
        boolean hasPrice = !ProtoSerializationUtil.isUnsetDecimal(price.getPrice());
        boolean bid = !ProtoSerializationUtil.isUnsetDecimal(price.getBid());
        boolean ask = !ProtoSerializationUtil.isUnsetDecimal(price.getAsk());
        if (hasPrice) return price.getPrice();
        if (bid && ask) {
            return ProtoSerializationUtil.serializeBigDecimal(PriceQuote.midpoint(
                    ProtoSerializationUtil.deserializeBigDecimal(price.getBid()),
                    ProtoSerializationUtil.deserializeBigDecimal(price.getAsk())));
        }
        if (bid) return price.getBid();
        if (ask) return price.getAsk();
        return null;
    }

    /**
     * LM-586 (owner ruling, 21 Dec): measures that use no price. An mbs input
     * whose request asks only for these needs neither clean_price nor model_yield.
     */
    private static final Set<MeasureProto> PRICE_INDEPENDENT_MEASURES = EnumSet.of(MeasureProto.WEIGHTED_AVERAGE_LIFE);

    /**
     * Checks {@code productInput} is the input type {@link #inputTypeFor} picks for its
     * security, and holds every market-data kind that input type requires. An
     * {@code mbs} input must then also pass the LM-590 field rules, with one
     * violation per bad field.
     *
     * @throws ModelValidationException  when no input type is set, the wrong input type, or a bond
     *                                   with both clean_price and yield_to_maturity set (LM-571)
     * @throws UnmappedProductTypeError  when the security's type has no input type
     * @throws MissingMarketDataError    when a required kind is missing
     */
    public static void checkProductInput(ProductInput productInput) {
        checkProductInput(productInput, List.of());
    }

    /**
     * {@link #checkProductInput(ProductInput)} for a request that asks for
     * {@code measures} (LM-586): when there is at least one and every one is
     * WEIGHTED_AVERAGE_LIFE, an mbs input needs no clean_price or model_yield.
     * Null or empty keeps the price rule.
     */
    public static void checkProductInput(ProductInput productInput, Collection<MeasureProto> measures) {
        if (productInput == null || productInput.getInputCase() == ProductInput.InputCase.INPUT_NOT_SET) {
            throw new ModelValidationException(List.of(
                    ModelValidationException.violation("product_input", null, "no ProductInput input type is set")));
        }
        FieldDescriptor inputField = ProductInput.getDescriptor().findFieldByNumber(productInput.getInputCase().getNumber());
        String inputType = inputField.getName();
        Message body = (Message) productInput.getField(inputField);
        SecurityProto security = (SecurityProto) body.getField(body.getDescriptorForType().findFieldByName("security"));
        String productType = productTypeOf(security);
        InputTypeEntry resolved = Shipped.INPUT_TYPES.require(productType, couponTypeOf(security));
        if (!resolved.inputType.equals(inputType)) {
            throw new ModelValidationException(List.of(ModelValidationException.violation("product_input." + inputType,
                    uuidOf(security), "input type " + inputType + " does not match input type " + resolved.inputType
                            + " for product_type " + productType)));
        }
        // LM-571: a price or a yield, never both; presence, not value, decides.
        if (productInput.hasBond() && productInput.getBond().hasCleanPrice()
                && productInput.getBond().hasYieldToMaturity()) {
            throw new ModelValidationException(List.of(ModelValidationException.violation(
                    "product_input.bond.yield_to_maturity", uuidOf(security),
                    "clean_price and yield_to_maturity are both set; send one")));
        }
        for (MarketDataKind kind : resolved.requires) {
            if (!has(productInput, kind)) {
                throw new MissingMarketDataError(inputType, kind, inputType + "." + fieldOf(kind), uuidOf(security));
            }
        }
        if (productInput.hasMbs()) {
            boolean priceNeeded = measures == null || measures.isEmpty()
                    || !PRICE_INDEPENDENT_MEASURES.containsAll(measures);
            List<FieldViolationProto> bad = mbsViolations(productInput.getMbs(), uuidOf(security), priceNeeded);
            if (!bad.isEmpty()) throw new ModelValidationException(bad);
        }
    }

    /**
     * LM-590: no hidden defaults on {@code MbsInput}. One violation per bad
     * field, in field order: a history month with no month or factor, an
     * UNKNOWN convention or unset speed (both on {@code mbs.prepayment.speed}:
     * a speed has no unit without its convention), an UNKNOWN source, a
     * missing pass_through_rate, payment_delay_days (or a negative one) or
     * program, and neither clean_price nor model_yield ({@code mbs.model_yield})
     * when {@code priceNeeded}.
     */
    private static List<FieldViolationProto> mbsViolations(MbsInput mbs, UUID id, boolean priceNeeded) {
        List<FieldViolationProto> out = new ArrayList<>();
        for (int i = 0; i < mbs.getHistoryCount(); i++) {
            PoolMonthProto month = mbs.getHistory(i);
            if (!month.hasMonth()) {
                out.add(ModelValidationException.violation("mbs.history[" + i + "].month", id, "month is required"));
            }
            if (!month.hasFactor() || ProtoSerializationUtil.isUnsetDecimal(month.getFactor())) {
                out.add(ModelValidationException.violation("mbs.history[" + i + "].factor", id, "factor is required"));
            }
        }
        PrepaymentAssumptionProto prepayment = mbs.getPrepayment();
        if (prepayment.getConvention() == PrepaymentConventionProto.UNKNOWN_PREPAYMENT_CONVENTION) {
            out.add(ModelValidationException.violation("mbs.prepayment.speed", id,
                    "convention is UNKNOWN_PREPAYMENT_CONVENTION: send PSA or CPR"));
        }
        if (!prepayment.hasSpeed() || ProtoSerializationUtil.isUnsetDecimal(prepayment.getSpeed())) {
            out.add(ModelValidationException.violation("mbs.prepayment.speed", id, "speed is required"));
        }
        if (prepayment.getSource() == PrepaymentSourceProto.UNKNOWN_PREPAYMENT_SOURCE) {
            out.add(ModelValidationException.violation("mbs.prepayment.source", id,
                    "source is UNKNOWN_PREPAYMENT_SOURCE: send DERIVED or USER"));
        }
        if (!mbs.hasPassThroughRate() || ProtoSerializationUtil.isUnsetDecimal(mbs.getPassThroughRate())) {
            out.add(ModelValidationException.violation("mbs.pass_through_rate", id, "pass_through_rate is required"));
        }
        if (!mbs.hasPaymentDelayDays()) {
            out.add(ModelValidationException.violation("mbs.payment_delay_days", id, "payment_delay_days is required"));
        } else if (mbs.getPaymentDelayDays() < 0) {
            out.add(ModelValidationException.violation("mbs.payment_delay_days", id,
                    "payment_delay_days must not be negative, got " + mbs.getPaymentDelayDays()));
        }
        if (mbs.getProgram() == MbsProgramProto.UNKNOWN_MBS_PROGRAM) {
            out.add(ModelValidationException.violation("mbs.program", id,
                    "program is required: UNKNOWN_MBS_PROGRAM is invalid"));
        }
        boolean cleanPrice = mbs.hasCleanPrice() && !ProtoSerializationUtil.isUnsetDecimal(mbs.getCleanPrice());
        boolean modelYield = mbs.hasModelYield() && !ProtoSerializationUtil.isUnsetDecimal(mbs.getModelYield());
        if (priceNeeded && !cleanPrice && !modelYield) {
            out.add(ModelValidationException.violation("mbs.model_yield", id, "a clean_price or a model_yield is required"));
        }
        return out;
    }

    /** The ProductInput input type's field (and {@link MarketData} field) that holds {@code kind}. */
    static String fieldOf(MarketDataKind kind) {
        switch (kind) {
            case CPI_U: return "cpi";
            case FRN_FIXINGS: return "fixings";
            case FRN_CURVE: return "curve";
            case MBS_POOL_HISTORY: return "history";
            case PREPAYMENT_ASSUMPTION: return "prepayment";
            case UNDERLIER_PRICE: return "underlier_price";
            case RATE_CURVE: return "rate_curve";
            case DIVIDENDS: return "dividends";
            default: throw new IllegalStateException("no field for market data " + kind);
        }
    }

    /**
     * Whether {@code in} holds {@code kind}. A cpi with neither readings nor
     * reference_cpi does not count. A set prepayment counts, valid or not:
     * {@link #checkProductInput} then checks its fields (LM-590). A dividends
     * wrapper with no entries counts: the caller expects none (LM-691).
     */
    static boolean has(ProductInput in, MarketDataKind kind) {
        switch (kind) {
            case CPI_U:
                return in.hasTips() && in.getTips().getCpi().getCpiCase() != InflationIndexInput.CpiCase.CPI_NOT_SET;
            case FRN_FIXINGS:
                return in.hasFrn() && in.getFrn().getFixingsCount() > 0;
            case FRN_CURVE:
                return in.hasFrn() && in.getFrn().hasCurve();
            case MBS_POOL_HISTORY:
                return in.hasMbs() && in.getMbs().getHistoryCount() > 0;
            case PREPAYMENT_ASSUMPTION:
                return in.hasMbs() && in.getMbs().hasPrepayment();
            case UNDERLIER_PRICE:
                return in.hasOption() && in.getOption().hasUnderlierPrice();
            case RATE_CURVE:
                return in.hasOption() && in.getOption().hasRateCurve();
            case DIVIDENDS:
                return in.hasOption() && in.getOption().hasDividends();
            default:
                throw new IllegalStateException("no presence rule for market data " + kind);
        }
    }

    /** The security's UUID, or null when unset or not 16 bytes. */
    private static UUID uuidOf(SecurityProto security) {
        return security.getUuid().getRawUuid().size() == 16
                ? ProtoSerializationUtil.deserializeUUID(security.getUuid()) : null;
    }

    static ValuationInputTypes shipped() {
        return Shipped.INPUT_TYPES;
    }

    private static String productTypeOf(SecurityProto security) {
        return security.getProductType().name();
    }

    /** Read from the proto field only; unset {@code bond_details} reads as UNKNOWN_COUPON_TYPE. */
    private static String couponTypeOf(SecurityProto security) {
        return security.hasBondDetails() ? security.getBondDetails().getCouponType().name() : UNKNOWN_COUPON;
    }

    private static ValuationInputTypes load() {
        try (InputStream in = ProductInputs.class.getResourceAsStream("/hierarchy.json")) {
            if (in == null) {
                throw new IllegalStateException(
                        "hierarchy.json not found on classpath. Build wiring should bundle it from ledger-models-protos/");
            }
            JsonObject root;
            try (InputStreamReader r = new InputStreamReader(in, StandardCharsets.UTF_8)) {
                root = new Gson().fromJson(r, JsonObject.class);
            }
            return fromHierarchy(root);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to load hierarchy.json", e);
        }
    }

    private static JsonArray loadMeasures() {
        try (InputStream in = ProductInputs.class.getResourceAsStream("/catalog/measures.json")) {
            if (in == null) {
                throw new IllegalStateException(
                        "catalog/measures.json not found on classpath. compile.sh copies it into src/main/resources/catalog/");
            }
            JsonObject root;
            try (InputStreamReader r = new InputStreamReader(in, StandardCharsets.UTF_8)) {
                root = new Gson().fromJson(r, JsonObject.class);
            }
            return catalogArray(root, "measures");
        } catch (IOException e) {
            throw new IllegalStateException("Failed to load catalog/measures.json", e);
        }
    }

    private static String stringOrNull(JsonElement v) {
        return v != null && v.isJsonPrimitive() ? v.getAsString() : null;
    }

    private static JsonArray catalogArray(JsonObject o, String key) {
        JsonElement v = o.get(key);
        if (v == null || !v.isJsonArray()) {
            throw new IllegalStateException("catalog/measures.json: '" + key + "' must be a list in " + o);
        }
        return v.getAsJsonArray();
    }

    /**
     * Parses and checks the {@code valuation_input_types} section of a whole
     * hierarchy.json {@code root}. For one release a root with the legacy
     * {@code valuation_arms} key instead loads the same way (LM-418); a root
     * with both keys, or neither, is rejected.
     *
     * @throws IllegalStateException if any check fails
     */
    static ValuationInputTypes fromHierarchy(JsonObject root) {
        boolean current = root.has(SECTION);
        boolean legacy = root.has(LEGACY_SECTION);
        if (current && legacy) {
            throw new IllegalStateException(bad("both " + SECTION + " and " + LEGACY_SECTION + " present"));
        }
        if (!current && !legacy) {
            throw new IllegalStateException("hierarchy.json has no " + SECTION + " section");
        }
        JsonElement section = root.get(current ? SECTION : LEGACY_SECTION);
        if (!section.isJsonObject()) throw new IllegalStateException(bad("section must be an object"));
        return parse(section.getAsJsonObject());
    }

    /**
     * Parses and checks a {@code valuation_input_types} section against the shipped
     * product_types tree, the {@code ProductInput} oneof and the
     * CouponTypeProto / {@link MarketDataKind} vocabularies.
     *
     * @throws IllegalStateException if any check fails
     */
    static ValuationInputTypes parse(JsonObject section) {
        Set<String> productTypes = ProductHierarchy.allProductTypes();
        Set<String> inputTypes = oneofInputTypes();

        Map<String, Map<String, InputTypeEntry>> entries = new HashMap<>();
        for (JsonElement el : array(section, "entries")) {
            JsonObject e = el.getAsJsonObject();
            String node = string(e, "node");
            requireNode(productTypes, node);
            String inputType = string(e, inputTypeKey(e));
            if (!inputTypes.contains(inputType)) {
                throw new IllegalStateException(bad("input_type '" + inputType + "' is not a ProductInput.input field"));
            }
            List<MarketDataKind> requires = new ArrayList<>();
            for (JsonElement r : array(e, "requires")) requires.add(marketDataKind(string(r, "requires"), "requires"));
            // LM-691: optional, never enforced; missing reads as empty.
            List<MarketDataKind> accepts = new ArrayList<>();
            if (e.has("accepts")) {
                for (JsonElement a : array(e, "accepts")) {
                    MarketDataKind kind = marketDataKind(string(a, "accepts"), "accepts");
                    if (requires.contains(kind)) {
                        throw new IllegalStateException(bad("node " + node + " lists " + kind
                                + " in both requires and accepts"));
                    }
                    accepts.add(kind);
                }
            }
            InputTypeEntry value = new InputTypeEntry(inputType, Collections.unmodifiableList(requires),
                    Collections.unmodifiableList(accepts));

            List<String> coupons = new ArrayList<>();
            if (e.has("coupon_types")) {
                for (JsonElement c : array(e, "coupon_types")) coupons.add(couponType(string(c, "coupon_types")));
            } else {
                coupons.add(ANY_COUPON);
            }
            Map<String, InputTypeEntry> byCoupon = entries.computeIfAbsent(node, k -> new HashMap<>());
            for (String coupon : coupons) {
                if (byCoupon.put(coupon, value) != null) {
                    throw new IllegalStateException(bad("duplicate entry for node " + node
                            + (coupon.isEmpty() ? "" : ", coupon_type " + coupon)));
                }
            }
        }

        Set<String> unpriced = new HashSet<>();
        for (JsonElement el : array(section, "unpriced")) {
            String node = string(el, "unpriced");
            requireNode(productTypes, node);
            if (entries.containsKey(node)) {
                throw new IllegalStateException(bad("node " + node + " is both mapped and unpriced"));
            }
            unpriced.add(node);
        }
        return new ValuationInputTypes(entries, Collections.unmodifiableSet(unpriced));
    }

    /**
     * The key that names an entry's input type: {@code input_type}, or for one
     * release the legacy {@code arm} (LM-418). An entry with both is rejected.
     */
    private static String inputTypeKey(JsonObject entry) {
        if (entry.has(ENTRY_KEY) && entry.has(LEGACY_ENTRY_KEY)) {
            throw new IllegalStateException(bad("entry has both " + ENTRY_KEY + " and " + LEGACY_ENTRY_KEY + ": " + entry));
        }
        return entry.has(LEGACY_ENTRY_KEY) ? LEGACY_ENTRY_KEY : ENTRY_KEY;
    }

    private static Set<String> oneofInputTypes() {
        Set<String> out = new HashSet<>();
        for (OneofDescriptor o : ProductInput.getDescriptor().getOneofs()) {
            if (!o.getName().equals("input")) continue;
            for (FieldDescriptor f : o.getFields()) out.add(f.getName());
        }
        return out;
    }

    private static void requireNode(Set<String> productTypes, String node) {
        if (!productTypes.contains(node)) {
            throw new IllegalStateException(bad("node '" + node + "' is not in product_types"));
        }
    }

    private static MarketDataKind marketDataKind(String value, String key) {
        try {
            return MarketDataKind.valueOf(value);
        } catch (IllegalArgumentException ex) {
            throw new IllegalStateException(bad(key + " value '" + value
                    + "' is not one of " + Arrays.toString(MarketDataKind.values())), ex);
        }
    }

    private static String couponType(String value) {
        try {
            if (CouponTypeProto.valueOf(value) != CouponTypeProto.UNRECOGNIZED) return value;
        } catch (IllegalArgumentException ex) {
            // Falls through to the registry error below.
        }
        throw new IllegalStateException(bad("coupon_types value '" + value + "' is not a CouponTypeProto name"));
    }

    private static String string(JsonObject o, String key) {
        return string(o.get(key), key);
    }

    private static String string(JsonElement v, String key) {
        if (v == null || !v.isJsonPrimitive() || !v.getAsJsonPrimitive().isString()) {
            throw new IllegalStateException(bad("'" + key + "' values must be strings, got " + v));
        }
        return v.getAsString();
    }

    private static JsonArray array(JsonObject o, String key) {
        JsonElement v = o.get(key);
        if (v == null || !v.isJsonArray()) {
            throw new IllegalStateException(bad("'" + key + "' must be a list in " + o));
        }
        return v.getAsJsonArray();
    }

    private static String bad(String detail) {
        return "hierarchy.json " + SECTION + ": " + detail;
    }
}
