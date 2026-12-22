package common.models.postion;

import common.models.IFinancialModelObject;
import common.models.portfolio.Portfolio;
import common.models.price.Price;
import common.models.security.BondSecurity;
import common.models.security.Security;
import common.models.strategy.Strategy;
import common.models.strategy.StrategyAllocation;
import common.models.transaction.Transaction;
import common.models.transaction.TransactionType;
import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.protobuf.Any;
import com.google.protobuf.StringValue;
import fintekkers.models.position.FieldMapEntry;
import fintekkers.models.position.FieldProto;
import fintekkers.models.position.PositionFilterOperator;
import fintekkers.models.position.PositionFilterProto;
import fintekkers.models.position.PositionStatusProto;
import fintekkers.models.transaction.SettlementStatusProto;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import protos.serializers.position.PositionFilterSerializer;
import testutil.DummyBondObjects;
import testutil.DummyEquityObjects;

import java.io.IOException;
import java.io.Reader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class PositionFilterTest {
    @Test
    public void testEquals() {
        Portfolio portfolio = DummyEquityObjects.getDummyPortfolio();
        List<IFinancialModelObject> portfolios = new ArrayList<>() {{
            add(portfolio);
        }};

        PositionFilter filter = PositionFilter.fromString(Field.PORTFOLIO_NAME, portfolio.getPortfolioName());
        portfolios = PositionFilter.filter(portfolios, filter);
        assertEquals(1, portfolios.size());

        filter = PositionFilter.fromString(Field.PORTFOLIO_NAME, "Doesn't match");
        portfolios = PositionFilter.filter(portfolios, filter);
        assertEquals(0, portfolios.size());
    }

    @Test
    public void testMoreThan() {
        BondSecurity security = DummyBondObjects.getDummySecurity();
        List<Security> securities = new ArrayList<>() {{ add(security);}};

        //Check the security maturity date is beyond today
        PositionFilter filter = PositionFilter.from(Field.MATURITY_DATE,
                PositionFilter.Operator.MORE_THAN,
                LocalDate.now());
        securities = PositionFilter.filter(securities, filter);
        assertEquals(1, securities.size());

        //Check the security maturity date is over 100 years from now (shouldn't match)
        filter = PositionFilter.from(Field.MATURITY_DATE,
                PositionFilter.Operator.MORE_THAN,
                LocalDate.now().plusYears(100));
        securities = PositionFilter.filter(securities, filter);
        assertEquals(0, securities.size());


        //Check the security maturity date is under 100 years from now (should be)
        securities = new ArrayList<>() {{ add(security);}}; //Need to reinitialize the list as it was filtered out above
        filter = PositionFilter.from(Field.MATURITY_DATE,
                PositionFilter.Operator.LESS_THAN,
                LocalDate.now().plusYears(200));
        securities = PositionFilter.filter(securities, filter);
        assertEquals(1, securities.size());
    }

    @Test
    public void testNulls() {
        final BondSecurity security = DummyBondObjects.getDummySecurity();
        security.setMaturityDate(null);
        List<Security> securities = new ArrayList<>() {{ add(security);}};

        //Check the security maturity date is beyond today
        PositionFilter filter = PositionFilter.from(Field.MATURITY_DATE,
                PositionFilter.Operator.MORE_THAN,
                LocalDate.now());
        securities = PositionFilter.filter(securities, filter);
        assertEquals(0, securities.size());


        final BondSecurity security2 = DummyBondObjects.getDummySecurity();
        securities = new ArrayList<>() {{ add(security2);}};
        filter = PositionFilter.from(Field.MATURITY_DATE,
                PositionFilter.Operator.LESS_THAN,
                null);
        securities = PositionFilter.filter(securities, filter);
        assertEquals(1, securities.size());
    }

    private static Position positionWith(Field field, Object value, ZonedDateTime asOf) {
        Position position = new Position(Position.PositionType.TRANSACTION);
        position.setAsOfDate(asOf);
        position.setFieldValue(field, value);
        return position;
    }

    private static PositionFilter assetClassFilter(PositionFilter.Operator operator, ZonedDateTime asOf) {
        PositionFilter filter = new PositionFilter(asOf);
        filter.addFilter(Field.ASSET_CLASS, operator, "FIXED_INCOME");
        return filter;
    }

    @Test
    public void testAssetClassEqualsMatchesGroupMembers() {
        ZonedDateTime filterAsOf = ZonedDateTime.now();
        ZonedDateTime rowAsOf = filterAsOf.minusDays(1);
        Position rates = positionWith(Field.ASSET_CLASS, "RATES", rowAsOf);
        Position credit = positionWith(Field.ASSET_CLASS, "CREDIT", rowAsOf);
        Position fixedIncome = positionWith(Field.ASSET_CLASS, "Fixed Income", rowAsOf);
        Position equity = positionWith(Field.ASSET_CLASS, "EQUITY", rowAsOf);
        List<Position> rows = new ArrayList<>(Arrays.asList(rates, credit, fixedIncome, equity));

        List<Position> result = PositionFilter.filter(rows, assetClassFilter(PositionFilter.Operator.EQUALS, filterAsOf));

        assertEquals(Arrays.asList(rates, credit, fixedIncome), result);
    }

    @Test
    public void testAssetClassNotEqualsKeepsOnlyNonMembers() {
        ZonedDateTime filterAsOf = ZonedDateTime.now();
        ZonedDateTime rowAsOf = filterAsOf.minusDays(1);
        Position rates = positionWith(Field.ASSET_CLASS, "RATES", rowAsOf);
        Position credit = positionWith(Field.ASSET_CLASS, "CREDIT", rowAsOf);
        Position fixedIncome = positionWith(Field.ASSET_CLASS, "Fixed Income", rowAsOf);
        Position equity = positionWith(Field.ASSET_CLASS, "EQUITY", rowAsOf);
        List<Position> rows = new ArrayList<>(Arrays.asList(rates, credit, fixedIncome, equity));

        List<Position> result = PositionFilter.filter(rows, assetClassFilter(PositionFilter.Operator.NOT_EQUALS, filterAsOf));

        assertEquals(Arrays.asList(equity), result);
    }

    @Test
    public void testAssetClassNullEmptyUnknownNeverThrow() {
        ZonedDateTime filterAsOf = ZonedDateTime.now();
        ZonedDateTime rowAsOf = filterAsOf.minusDays(1);
        Position nullRow = positionWith(Field.ASSET_CLASS, null, rowAsOf);
        Position emptyRow = positionWith(Field.ASSET_CLASS, "", rowAsOf);
        Position unknownRow = positionWith(Field.ASSET_CLASS, "NOT_A_CLASS", rowAsOf);
        List<Position> rows = new ArrayList<>(Arrays.asList(nullRow, emptyRow, unknownRow));

        List<Position> equalsResult = assertDoesNotThrow(
                () -> PositionFilter.filter(rows, assetClassFilter(PositionFilter.Operator.EQUALS, filterAsOf)));
        assertTrue(equalsResult.isEmpty());

        List<Position> notEqualsResult = assertDoesNotThrow(
                () -> PositionFilter.filter(rows, assetClassFilter(PositionFilter.Operator.NOT_EQUALS, filterAsOf)));
        assertEquals(Arrays.asList(nullRow, emptyRow, unknownRow), notEqualsResult);
    }

    @Test
    public void testNonAssetClassEqualsAndNotEquals() {
        ZonedDateTime filterAsOf = ZonedDateTime.now();
        ZonedDateTime rowAsOf = filterAsOf.minusDays(1);
        LocalDate d1 = LocalDate.of(2030, 1, 1);
        LocalDate d2 = LocalDate.of(2032, 5, 16);
        Position a = positionWith(Field.MATURITY_DATE, d1, rowAsOf);
        Position b = positionWith(Field.MATURITY_DATE, d2, rowAsOf);
        Position c = positionWith(Field.MATURITY_DATE, d2, rowAsOf);
        List<Position> rows = new ArrayList<>(Arrays.asList(a, b, c));

        PositionFilter equals = new PositionFilter(filterAsOf);
        equals.addFilter(Field.MATURITY_DATE, PositionFilter.Operator.EQUALS, d2);
        assertEquals(Arrays.asList(b, c), PositionFilter.filter(rows, equals));

        PositionFilter notEquals = new PositionFilter(filterAsOf);
        notEquals.addFilter(Field.MATURITY_DATE, PositionFilter.Operator.NOT_EQUALS, d2);
        assertEquals(Arrays.asList(a), PositionFilter.filter(rows, notEquals));
    }

    @Test
    public void testOrderingOperators() {
        ZonedDateTime filterAsOf = ZonedDateTime.now();
        ZonedDateTime rowAsOf = filterAsOf.minusDays(1);
        LocalDate d1 = LocalDate.of(2030, 1, 1);
        LocalDate d2 = LocalDate.of(2031, 6, 15);
        LocalDate d3 = LocalDate.of(2032, 12, 31);
        Position below = positionWith(Field.MATURITY_DATE, d1, rowAsOf);
        Position equal = positionWith(Field.MATURITY_DATE, d2, rowAsOf);
        Position above = positionWith(Field.MATURITY_DATE, d3, rowAsOf);
        List<Position> rows = new ArrayList<>(Arrays.asList(below, equal, above));

        PositionFilter moreThan = new PositionFilter(filterAsOf);
        moreThan.addFilter(Field.MATURITY_DATE, PositionFilter.Operator.MORE_THAN, d2);
        assertEquals(Arrays.asList(above), PositionFilter.filter(rows, moreThan));

        PositionFilter moreThanOrEquals = new PositionFilter(filterAsOf);
        moreThanOrEquals.addFilter(Field.MATURITY_DATE, PositionFilter.Operator.MORE_THAN_OR_EQUALS, d2);
        assertEquals(Arrays.asList(equal, above), PositionFilter.filter(rows, moreThanOrEquals));

        PositionFilter lessThan = new PositionFilter(filterAsOf);
        lessThan.addFilter(Field.MATURITY_DATE, PositionFilter.Operator.LESS_THAN, d2);
        assertEquals(Arrays.asList(below), PositionFilter.filter(rows, lessThan));

        PositionFilter lessThanOrEquals = new PositionFilter(filterAsOf);
        lessThanOrEquals.addFilter(Field.MATURITY_DATE, PositionFilter.Operator.LESS_THAN_OR_EQUALS, d2);
        assertEquals(Arrays.asList(below, equal), PositionFilter.filter(rows, lessThanOrEquals));
    }

    @Test
    public void testNotEqualsDropsNullOnOtherFields() {
        // LM-284 owner ruling: null stored values never throw, and on fields
        // other than ASSET_CLASS NOT_EQUALS drops the row, as filter did
        // before LM-281. Only ASSET_CLASS keeps a null under NOT_EQUALS.
        ZonedDateTime filterAsOf = ZonedDateTime.now();
        ZonedDateTime rowAsOf = filterAsOf.minusDays(1);
        LocalDate d1 = LocalDate.of(2030, 1, 1);
        Position row = positionWith(Field.MATURITY_DATE, null, rowAsOf);
        List<Position> rows = new ArrayList<>(Arrays.asList(row));

        PositionFilter notEquals = new PositionFilter(filterAsOf);
        notEquals.addFilter(Field.MATURITY_DATE, PositionFilter.Operator.NOT_EQUALS, d1);
        assertTrue(PositionFilter.filter(rows, notEquals).isEmpty());

        PositionFilter equals = new PositionFilter(filterAsOf);
        equals.addFilter(Field.MATURITY_DATE, PositionFilter.Operator.EQUALS, d1);
        assertTrue(PositionFilter.filter(rows, equals).isEmpty());
    }

    // Cases come from ledger-models-protos/fixtures/position_filter_null_cases.json,
    // shared with the JS, Python and Rust tests (LM-284).
    @Test
    public void testNullCasesSharedFixture() throws IOException {
        Path path = Paths.get("..", "ledger-models-protos", "fixtures", "position_filter_null_cases.json");
        JsonObject root;
        try (Reader r = Files.newBufferedReader(path, StandardCharsets.UTF_8)) {
            root = new Gson().fromJson(r, JsonObject.class);
        }
        JsonArray cases = root.getAsJsonArray("cases");
        assertTrue(cases.size() >= 7, "fixture has too few cases");
        for (JsonElement e : cases) {
            JsonObject c = e.getAsJsonObject();
            Field field = Field.valueOf(c.get("field").getAsString());
            PositionFilter.Operator operator = PositionFilter.Operator.valueOf(c.get("operator").getAsString());
            String filterValue = c.get("filter").getAsString();
            boolean expected = c.get("expected").getAsBoolean();
            assertEquals(expected,
                    PositionFilter.matches(field, new PositionFilter.PositionComparator(operator, filterValue), null),
                    field + " " + operator + " " + filterValue + " on null");
        }
    }

    // ---------- LM-654: TRADE_NAME and the STRATEGY filter by UUID or name ----------

    private static final ZonedDateTime LM654_AS_OF = ZonedDateTime.parse("2026-01-15T10:00:00-05:00[America/New_York]");
    private static final Strategy STRATEGY_A = new Strategy(
            UUID.fromString("65400000-0000-4000-8000-00000000000a"), "Alpha", null, LM654_AS_OF);
    private static final Strategy STRATEGY_B = new Strategy(
            UUID.fromString("65400000-0000-4000-8000-00000000000b"), "Beta", null, LM654_AS_OF);
    private static final Strategy STRATEGY_C = new Strategy(
            UUID.fromString("65400000-0000-4000-8000-00000000000c"), "Gamma", null, LM654_AS_OF);

    private static StrategyAllocation allocationOf(Strategy... strategies) {
        StrategyAllocation allocation = new StrategyAllocation(UUID.randomUUID(), LM654_AS_OF);
        BigDecimal weight = BigDecimal.ONE.divide(BigDecimal.valueOf(strategies.length), 10, java.math.RoundingMode.HALF_UP);
        for (Strategy strategy : strategies) {
            allocation.addAllocation(strategy, weight);
        }
        return allocation;
    }

    @SuppressWarnings("deprecation")
    private static Transaction transaction(String tradeName, StrategyAllocation allocation) {
        Security security = DummyEquityObjects.getDummySecurity();
        Price price = new Price(UUID.randomUUID(), BigDecimal.TEN, security, LM654_AS_OF);
        return new Transaction(UUID.randomUUID(), DummyEquityObjects.getDummyPortfolio(), price,
                LocalDate.of(2026, 1, 15), LocalDate.of(2026, 1, 16), BigDecimal.ONE, security,
                TransactionType.BUY, allocation, LM654_AS_OF, null, tradeName, PositionStatusProto.EXECUTED);
    }

    /** T1 = {A}, T2 = {A, B}, T3 = {C}. */
    private static List<Transaction> strategyRows() {
        return Arrays.asList(
                transaction("T1", allocationOf(STRATEGY_A)),
                transaction("T2", allocationOf(STRATEGY_A, STRATEGY_B)),
                transaction("T3", allocationOf(STRATEGY_C)));
    }

    private static List<String> tradeNames(List<Transaction> rows) {
        List<String> names = new ArrayList<>();
        for (Transaction row : rows) {
            names.add(row.getTradeName());
        }
        return names;
    }

    private static List<String> filterNames(List<Transaction> rows, Field field, PositionFilter.Operator operator, Object value) {
        return tradeNames(PositionFilter.filter(rows, PositionFilter.from(field, operator, value)));
    }

    @Test
    public void tradeNameFieldProtoExists() {
        assertEquals(34, FieldProto.TRADE_NAME.getNumber());
        assertEquals(11, FieldProto.STRATEGY.getNumber());
        assertEquals(Field.TRADE_NAME, Field.valueOf(FieldProto.TRADE_NAME.name()));
        assertEquals(String.class, Field.TRADE_NAME.getType());
    }

    @Test
    public void strategyFilterByUuidMatchesAllocation() {
        List<Transaction> rows = strategyRows();
        assertEquals(Arrays.asList("T1", "T2"),
                filterNames(rows, Field.STRATEGY, PositionFilter.Operator.EQUALS, STRATEGY_A.getID()));
        assertEquals(Arrays.asList("T2"),
                filterNames(rows, Field.STRATEGY, PositionFilter.Operator.EQUALS, STRATEGY_B.getID()));
    }

    @Test
    public void strategyFilterByNameMatchesSameRows() {
        List<Transaction> rows = strategyRows();
        List<String> byUuid = filterNames(rows, Field.STRATEGY, PositionFilter.Operator.EQUALS, STRATEGY_A.getID());
        List<String> byName = filterNames(rows, Field.STRATEGY, PositionFilter.Operator.EQUALS, "Alpha");
        assertEquals(Arrays.asList("T1", "T2"), byName);
        assertEquals(byUuid, byName);
    }

    @Test
    public void strategyNameFilterMatchesAllStrategiesWithSharedName() {
        Strategy otherAlpha = new Strategy(UUID.fromString("65400000-0000-4000-8000-0000000000aa"), "Alpha", null, LM654_AS_OF);
        List<Transaction> rows = Arrays.asList(
                transaction("first alpha", allocationOf(STRATEGY_A)),
                transaction("second alpha", allocationOf(otherAlpha)),
                transaction("gamma", allocationOf(STRATEGY_C)));

        assertEquals(Arrays.asList("first alpha", "second alpha"),
                filterNames(rows, Field.STRATEGY, PositionFilter.Operator.EQUALS, "Alpha"));
        // Each UUID still picks out exactly its own strategy.
        assertEquals(Arrays.asList("second alpha"),
                filterNames(rows, Field.STRATEGY, PositionFilter.Operator.EQUALS, otherAlpha.getID()));
    }

    @Test
    public void strategyNotEqualsAndNullAllocation() {
        List<Transaction> rows = strategyRows();
        // T2 holds A and B: one matching strategy is enough to drop it.
        assertEquals(Arrays.asList("T3"),
                filterNames(rows, Field.STRATEGY, PositionFilter.Operator.NOT_EQUALS, STRATEGY_A.getID()));
        assertEquals(Arrays.asList("T3"),
                filterNames(rows, Field.STRATEGY, PositionFilter.Operator.NOT_EQUALS, "Alpha"));

        Transaction source = transaction("no allocation", allocationOf(STRATEGY_C));
        Transaction noAllocation = new Transaction(source.getRawProto().toBuilder()
                .clearChildTransactions().clearStrategyAllocation().build());
        assertNull(noAllocation.getStrategyAllocation());
        List<Transaction> nullRows = Arrays.asList(noAllocation);
        assertTrue(filterNames(nullRows, Field.STRATEGY, PositionFilter.Operator.EQUALS, "Alpha").isEmpty());
        assertTrue(filterNames(nullRows, Field.STRATEGY, PositionFilter.Operator.NOT_EQUALS, "Alpha").isEmpty());
    }

    @Test
    public void tradeNameEqualsAndNotEquals() {
        List<Transaction> rows = Arrays.asList(
                transaction("Alpha trade", allocationOf(STRATEGY_A)),
                transaction("Alpha trade 2", allocationOf(STRATEGY_A)),
                transaction("alpha trade", allocationOf(STRATEGY_A)),
                transaction("", allocationOf(STRATEGY_A)));

        assertEquals(Arrays.asList("Alpha trade"),
                filterNames(rows, Field.TRADE_NAME, PositionFilter.Operator.EQUALS, "Alpha trade"));
        assertEquals(Arrays.asList("Alpha trade 2", "alpha trade", ""),
                filterNames(rows, Field.TRADE_NAME, PositionFilter.Operator.NOT_EQUALS, "Alpha trade"));
    }

    @ParameterizedTest
    @EnumSource(value = PositionFilter.Operator.class,
            names = {"LESS_THAN", "LESS_THAN_OR_EQUALS", "MORE_THAN", "MORE_THAN_OR_EQUALS"})
    public void strategyAndTradeNameRejectOtherOperators(PositionFilter.Operator operator) {
        assertThrows(IllegalArgumentException.class,
                () -> new PositionFilter().addFilter(Field.STRATEGY, operator, "Alpha"));
        assertThrows(IllegalArgumentException.class,
                () -> new PositionFilter().addFilter(Field.STRATEGY, operator, STRATEGY_A.getID()));
        assertThrows(IllegalArgumentException.class,
                () -> new PositionFilter().addFilter(Field.TRADE_NAME, operator, "Alpha trade"));

        // Control: other fields still take range operators.
        PositionFilter control = new PositionFilter();
        assertDoesNotThrow(() -> control.addFilter(Field.TRADE_DATE, operator, LocalDate.of(2026, 12, 22)));
        assertEquals(operator, control.getFilters().get(Field.TRADE_DATE).getOperator());
    }

    @Test
    public void settlementStatusFieldReturnsTransactionStatus() {
        // Field.SETTLEMENT_STATUS mirrors FieldProto.SETTLEMENT_STATUS = 33 (LM-644).
        assertEquals(33, FieldProto.SETTLEMENT_STATUS.getNumber());
        assertEquals(Field.SETTLEMENT_STATUS, Field.valueOf(FieldProto.SETTLEMENT_STATUS.name()));
        assertEquals(SettlementStatusProto.class, Field.SETTLEMENT_STATUS.getType());

        Transaction unset = transaction("T1", allocationOf(STRATEGY_A));
        assertEquals(SettlementStatusProto.UNSPECIFIED, unset.getField(Field.SETTLEMENT_STATUS));

        Transaction settled = transaction("T2", allocationOf(STRATEGY_A));
        settled.setSettlementStatus(SettlementStatusProto.SETTLED);
        assertEquals(SettlementStatusProto.SETTLED, settled.getField(Field.SETTLEMENT_STATUS));

        Transaction pending = transaction("T3", allocationOf(STRATEGY_A));
        pending.setSettlementStatus(SettlementStatusProto.PENDING);
        assertEquals(SettlementStatusProto.PENDING, pending.getField(Field.SETTLEMENT_STATUS));

        assertEquals(Arrays.asList("T2"), filterNames(Arrays.asList(unset, settled, pending),
                Field.SETTLEMENT_STATUS, PositionFilter.Operator.EQUALS, SettlementStatusProto.SETTLED));
        assertEquals(Arrays.asList("T3"), filterNames(Arrays.asList(unset, settled, pending),
                Field.SETTLEMENT_STATUS, PositionFilter.Operator.EQUALS, SettlementStatusProto.PENDING));
    }

    @Test
    public void fieldEnumKeepsExistingOrdinals() {
        // Every value that existed before LM-654 keeps its position; new values are appended.
        List<String> existing = Arrays.asList(
                "ID", "AS_OF", "EFFECTIVE_DATE", "STRATEGY", "IS_CANCELLED", "POSITION_STATUS",
                "SECURITY", "SECURITY_ID", "SECURITY_ISSUER_NAME", "IDENTIFIER", "SECURITY_DESCRIPTION",
                "MATURITY_DATE", "ISSUE_DATE", "CASH_IMPACT_SECURITY",
                "PORTFOLIO", "PORTFOLIO_ID", "PORTFOLIO_NAME", "PORTFOLIO_OWNER",
                "PRICE", "PRICE_ID",
                "TRADE_DATE", "SETTLEMENT_DATE", "TRANSACTION_TYPE",
                "TAX_LOT_OPEN_DATE", "TAX_LOT_CLOSE_DATE",
                "ASSET_CLASS", "PRODUCT_CLASS", "PRODUCT_TYPE",
                "TENOR", "ADJUSTED_TENOR");
        for (int i = 0; i < existing.size(); i++) {
            assertEquals(i, Field.valueOf(existing.get(i)).ordinal(), existing.get(i));
        }
        assertEquals(existing.size(), Field.TRADE_NAME.ordinal());
        assertEquals(existing.size() + 1, Field.SETTLEMENT_STATUS.ordinal());
    }

    @Test
    public void strategyAllocationFilterValueUnchanged() {
        StrategyAllocation allocation = allocationOf(STRATEGY_A);
        Transaction row = transaction("T1", allocation);

        // getField keeps STRATEGY's role (grouping, STRATEGY_VIEW) and exposes TRADE_NAME.
        assertTrue(row.getField(Field.STRATEGY) instanceof StrategyAllocation);
        assertEquals("T1", row.getField(Field.TRADE_NAME));

        // A StrategyAllocation filter value is still accepted and stored as given;
        // only String and UUID values take the LM-654 rule.
        PositionFilter filter = new PositionFilter();
        filter.addFilter(Field.STRATEGY, PositionFilter.Operator.EQUALS, allocation);
        assertSame(allocation, filter.getFilters().get(Field.STRATEGY).getValue());
        assertThrows(RuntimeException.class, () -> new PositionFilter().addFilter(Field.STRATEGY, 42));
    }

    private static PositionFilter roundTrip(PositionFilter filter) {
        PositionFilterSerializer serializer = PositionFilterSerializer.getInstance();
        return serializer.deserialize(serializer.serialize(filter));
    }

    @Test
    public void strategyFilterSerializerRoundTrip() {
        List<Transaction> rows = strategyRows();
        Object[] values = {"Alpha", STRATEGY_A.getID(), STRATEGY_A.getID().toString()};
        for (Object value : values) {
            PositionFilter wire = roundTrip(PositionFilter.from(Field.STRATEGY, PositionFilter.Operator.EQUALS, value));
            assertEquals(value, wire.getFilters().get(Field.STRATEGY).getValue());
            assertEquals(Arrays.asList("T1", "T2"), tradeNames(PositionFilter.filter(rows, wire)), String.valueOf(value));

            PositionFilter notEquals = roundTrip(PositionFilter.from(Field.STRATEGY, PositionFilter.Operator.NOT_EQUALS, value));
            assertEquals(Arrays.asList("T3"), tradeNames(PositionFilter.filter(rows, notEquals)), String.valueOf(value));
        }

        PositionFilter tradeName = roundTrip(PositionFilter.from(Field.TRADE_NAME, PositionFilter.Operator.EQUALS, "T2"));
        assertEquals(Arrays.asList("T2"), tradeNames(PositionFilter.filter(rows, tradeName)));
    }

    @ParameterizedTest
    @EnumSource(value = FieldProto.class, names = {"STRATEGY", "TRADE_NAME"})
    public void wireFilterWithRangeOperatorThrows(FieldProto field) {
        PositionFilterProto proto = PositionFilterProto.newBuilder()
                .addFilters(FieldMapEntry.newBuilder()
                        .setField(field)
                        .setOperator(PositionFilterOperator.LESS_THAN)
                        .setFieldValuePacked(Any.pack(StringValue.of("Alpha"))))
                .build();
        assertThrows(IllegalArgumentException.class,
                () -> PositionFilterSerializer.getInstance().deserialize(proto));
    }

    // ---------- LM-659: several conditions on one field (a date range) ----------

    private static final LocalDate DEC_01 = LocalDate.of(2026, 12, 1);
    private static final LocalDate DEC_31 = LocalDate.of(2026, 12, 31);
    private static final Path LM659_RANGE_HEX = Paths.get("..", "test-fixtures", "wire", "lm-659-position-filter-range.hex");

    @SuppressWarnings("deprecation")
    private static Transaction tradedOn(LocalDate tradeDate) {
        Security security = DummyEquityObjects.getDummySecurity();
        Price price = new Price(UUID.randomUUID(), BigDecimal.TEN, security, LM654_AS_OF);
        return new Transaction(UUID.randomUUID(), DummyEquityObjects.getDummyPortfolio(), price,
                tradeDate, tradeDate.plusDays(1), BigDecimal.ONE, security,
                TransactionType.BUY, allocationOf(STRATEGY_A), LM654_AS_OF, null, tradeDate.toString(),
                PositionStatusProto.EXECUTED);
    }

    private static PositionFilter decemberRange() {
        PositionFilter filter = new PositionFilter(LM654_AS_OF);
        filter.addFilter(Field.TRADE_DATE, PositionFilter.Operator.MORE_THAN_OR_EQUALS, DEC_01);
        filter.addFilter(Field.TRADE_DATE, PositionFilter.Operator.LESS_THAN_OR_EQUALS, DEC_31);
        return filter;
    }

    private static void assertDecemberRangeMatches(PositionFilter filter) {
        assertTrue(tradedOn(LocalDate.of(2026, 12, 15)).isMatch(filter));
        assertTrue(tradedOn(DEC_01).isMatch(filter));
        assertTrue(tradedOn(DEC_31).isMatch(filter));
        assertFalse(tradedOn(LocalDate.of(2026, 11, 30)).isMatch(filter));
        assertFalse(tradedOn(LocalDate.of(2027, 1, 1)).isMatch(filter));
    }

    private static void assertCondition(PositionFilter.Condition condition, Field field,
                                        PositionFilter.Operator operator, Object value) {
        assertEquals(field, condition.getField());
        assertEquals(operator, condition.getComparator().getOperator());
        assertEquals(value, condition.getComparator().getValue());
    }

    @Test
    public void tradeDateRangeKeepsBothBounds() {
        PositionFilter filter = decemberRange();
        assertEquals(2, filter.getComparators(Field.TRADE_DATE).size());
        assertDecemberRangeMatches(filter);
    }

    @Test
    public void tradeDateRangeRoundTripsInOrder() throws IOException {
        PositionFilterProto proto = PositionFilterSerializer.getInstance().serialize(decemberRange());
        assertEquals(2, proto.getFiltersCount());
        assertEquals(FieldProto.TRADE_DATE, proto.getFilters(0).getField());
        assertEquals(PositionFilterOperator.MORE_THAN_OR_EQUALS, proto.getFilters(0).getOperator());
        assertEquals(FieldProto.TRADE_DATE, proto.getFilters(1).getField());
        assertEquals(PositionFilterOperator.LESS_THAN_OR_EQUALS, proto.getFilters(1).getOperator());

        // These bytes are the shared fixture the Python and Rust tests evaluate.
        assertEquals(Files.readString(LM659_RANGE_HEX).trim(), java.util.HexFormat.of().formatHex(proto.toByteArray()));

        PositionFilter wire = PositionFilterSerializer.getInstance().deserialize(proto);
        List<PositionFilter.Condition> conditions = wire.getConditions();
        assertEquals(2, conditions.size());
        assertCondition(conditions.get(0), Field.TRADE_DATE, PositionFilter.Operator.MORE_THAN_OR_EQUALS, DEC_01);
        assertCondition(conditions.get(1), Field.TRADE_DATE, PositionFilter.Operator.LESS_THAN_OR_EQUALS, DEC_31);
        assertDecemberRangeMatches(wire);
    }

    @Test
    public void filterAndsEveryConditionOnAField() {
        List<Transaction> rows = Arrays.asList(
                tradedOn(LocalDate.of(2026, 11, 30)), tradedOn(LocalDate.of(2026, 12, 15)), tradedOn(LocalDate.of(2027, 1, 1)));
        assertEquals(Arrays.asList("2026-12-15"), tradeNames(PositionFilter.filter(rows, decemberRange())));
    }

    @Test
    public void interleavedFieldsKeepInsertionOrder() {
        PositionFilter filter = new PositionFilter();
        filter.addFilter(Field.TRADE_DATE, PositionFilter.Operator.MORE_THAN_OR_EQUALS, DEC_01);
        filter.addFilter(Field.ASSET_CLASS, PositionFilter.Operator.EQUALS, "EQUITY");
        filter.addFilter(Field.TRADE_DATE, PositionFilter.Operator.LESS_THAN_OR_EQUALS, DEC_31);

        PositionFilterProto proto = PositionFilterSerializer.getInstance().serialize(filter);
        assertEquals(Arrays.asList(FieldProto.TRADE_DATE, FieldProto.ASSET_CLASS, FieldProto.TRADE_DATE),
                Arrays.asList(proto.getFilters(0).getField(), proto.getFilters(1).getField(), proto.getFilters(2).getField()));
        assertEquals(Arrays.asList(PositionFilterOperator.MORE_THAN_OR_EQUALS, PositionFilterOperator.EQUALS,
                        PositionFilterOperator.LESS_THAN_OR_EQUALS),
                Arrays.asList(proto.getFilters(0).getOperator(), proto.getFilters(1).getOperator(), proto.getFilters(2).getOperator()));

        List<PositionFilter.Condition> conditions = PositionFilterSerializer.getInstance().deserialize(proto).getConditions();
        assertEquals(3, conditions.size());
        assertCondition(conditions.get(0), Field.TRADE_DATE, PositionFilter.Operator.MORE_THAN_OR_EQUALS, DEC_01);
        assertCondition(conditions.get(1), Field.ASSET_CLASS, PositionFilter.Operator.EQUALS, "EQUITY");
        assertCondition(conditions.get(2), Field.TRADE_DATE, PositionFilter.Operator.LESS_THAN_OR_EQUALS, DEC_31);
    }

    @Test
    public void sameConditionTwiceIsKeptTwice() {
        PositionFilter filter = new PositionFilter();
        filter.addFilter(Field.TRADE_DATE, PositionFilter.Operator.MORE_THAN_OR_EQUALS, DEC_01);
        filter.addFilter(Field.TRADE_DATE, PositionFilter.Operator.MORE_THAN_OR_EQUALS, DEC_01);

        PositionFilter wire = roundTrip(filter);
        assertEquals(2, wire.getConditions().size());
        assertEquals(2, wire.getComparators(Field.TRADE_DATE).size());
    }

    @Test
    public void nullValueClearsEveryConditionOnTheField() {
        PositionFilter filter = decemberRange();
        filter.addFilter(Field.ASSET_CLASS, PositionFilter.Operator.EQUALS, "EQUITY");
        filter.addFilter(Field.TRADE_DATE, PositionFilter.Operator.EQUALS, null);

        assertTrue(filter.getComparators(Field.TRADE_DATE).isEmpty());
        assertEquals(1, filter.getConditions().size());
        assertEquals(1, PositionFilterSerializer.getInstance().serialize(filter).getFiltersCount());

        PositionFilter empty = decemberRange();
        empty.addFilter(Field.TRADE_DATE, PositionFilter.Operator.EQUALS, null);
        assertEquals(0, PositionFilterSerializer.getInstance().serialize(empty).getFiltersCount());
    }

    @Test
    @SuppressWarnings("deprecation")
    public void deprecatedGetFiltersReturnsFirstCondition() {
        PositionFilter.PositionComparator first = decemberRange().getFilters().get(Field.TRADE_DATE);
        assertEquals(PositionFilter.Operator.MORE_THAN_OR_EQUALS, first.getOperator());
        assertEquals(DEC_01, first.getValue());
    }
}
