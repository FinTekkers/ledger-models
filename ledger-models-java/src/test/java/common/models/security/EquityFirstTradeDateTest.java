package common.models.security;

import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import common.models.postion.Field;
import fintekkers.models.security.BondDetailsProto;
import fintekkers.models.security.EquityDetailsProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;

import java.io.IOException;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

/**
 * LM-633: {@code EquityDetailsProto.first_trade_date} (the IPO or first trade
 * date). An equity ({@code equity_details} set) reads its issue date from it,
 * never from {@code bond_details.issue_date}, and an unset date stays null,
 * never 1970-01-01. Parity with Python test_equity_first_trade_date.py, JS
 * equity-first-trade-date.test.ts and Rust equity_first_trade_date_test.rs.
 *
 * <p>The shared cases live in
 * ledger-models-protos/fixtures/equity_first_trade_date_golden_cases.json.
 */
class EquityFirstTradeDateTest {

    private static final Path FIXTURE =
            Path.of("..", "ledger-models-protos", "fixtures", "equity_first_trade_date_golden_cases.json");
    private static final LocalDate EPOCH = LocalDate.of(1970, 1, 1);

    private static List<JsonObject> cases() throws IOException {
        try (Reader r = Files.newBufferedReader(FIXTURE, StandardCharsets.UTF_8)) {
            List<JsonObject> out = new ArrayList<>();
            for (JsonElement e : new Gson().fromJson(r, JsonObject.class).getAsJsonArray("cases")) {
                out.add(e.getAsJsonObject());
            }
            return out;
        }
    }

    private static LocalDate date(JsonObject c, String key) {
        JsonElement e = c.get(key);
        return e == null || e.isJsonNull() ? null : LocalDate.parse(e.getAsString());
    }

    private static LocalDateProto proto(LocalDate d) {
        return LocalDateProto.newBuilder()
                .setYear(d.getYear()).setMonth(d.getMonthValue()).setDay(d.getDayOfMonth()).build();
    }

    private static EquitySecurity security(JsonObject c) {
        EquityDetailsProto.Builder equity = EquityDetailsProto.newBuilder();
        LocalDate firstTrade = date(c, "first_trade_date");
        if (firstTrade != null) equity.setFirstTradeDate(proto(firstTrade));
        SecurityProto.Builder p = SecurityProto.newBuilder()
                .setProductType(ProductTypeProto.COMMON_STOCK)
                .setIssuerName(c.get("ticker").getAsString())
                .setEquityDetails(equity);
        LocalDate bondIssue = date(c, "bond_issue_date");
        if (bondIssue != null) p.setBondDetails(BondDetailsProto.newBuilder().setIssueDate(proto(bondIssue)));
        return new EquitySecurity(p.build());
    }

    @Test
    void fixtureHasThreeCasesIncludingAapl() throws IOException {
        List<JsonObject> cases = cases();
        assertEquals(3, cases.size());
        List<JsonObject> aapl = cases.stream().filter(c -> c.get("name").getAsString().equals("aapl_ipo")).toList();
        assertEquals(1, aapl.size());
        assertEquals(LocalDate.of(1980, 12, 12), date(aapl.get(0), "first_trade_date"));
        assertEquals(LocalDate.of(1980, 12, 12), date(aapl.get(0), "expected_issue_date"));
    }

    @TestFactory
    Stream<DynamicTest> equityIssueDateIsFirstTradeDate() throws IOException {
        return cases().stream().map(c -> DynamicTest.dynamicTest(c.get("name").getAsString(), () -> {
            EquitySecurity security = security(c);
            LocalDate expected = date(c, "expected_issue_date");
            assertEquals(expected, security.getIssueDate());
            assertEquals(expected, security.getField(Field.ISSUE_DATE));
            assertNotEquals(EPOCH, security.getIssueDate());
            assertNotEquals(EPOCH, security.getField(Field.ISSUE_DATE));
        }));
    }
}
