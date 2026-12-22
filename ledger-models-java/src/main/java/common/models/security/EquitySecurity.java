package common.models.security;

import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;

import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.UUID;

public class EquitySecurity extends Security {
    public final static String ASSET_CLASS = "Equity";

    /** Primary constructor — wraps a SecurityProto. */
    public EquitySecurity(SecurityProto proto) {
        super(proto);
    }

    /** @deprecated Field-by-field test helper. */
    @Deprecated
    public EquitySecurity(UUID id, String issuer, ZonedDateTime asOf, CashSecurity settlementSecurity) {
        super(id, issuer, asOf, settlementSecurity);
    }

    @Override
    public String getAssetClass() {
        String stored = super.getAssetClass(); // hydrates link-mode wrappers
        return getProto().getAssetClass().isEmpty() ? ASSET_CLASS : stored;
    }

    /**
     * The IPO or first trade date: {@code equity_details.first_trade_date}.
     * Null when equity_details or the date is unset, never a placeholder such
     * as 1970-01-01. Never reads {@code bond_details.issue_date} (LM-633).
     */
    public LocalDate getIssueDate() {
        return optionalIssueDate();
    }

    @Override
    public QuantityType getQuantityType() {
        return QuantityType.UNITS;
    }

    @Override
    public ProductTypeProto getProductType() {
        return ProductTypeProto.COMMON_STOCK;
    }

    @Override
    protected ProductTypeProto getSubclassProductType() {
        return ProductTypeProto.COMMON_STOCK;
    }
}
