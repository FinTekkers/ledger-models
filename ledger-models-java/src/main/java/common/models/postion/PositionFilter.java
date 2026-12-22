package common.models.postion;

import common.models.IFinancialModelObject;
import common.models.portfolio.Portfolio;
import common.models.security.ProductHierarchy;
import common.models.security.Security;
import common.models.strategy.StrategyAllocation;
import fintekkers.models.strategy.MapFieldEntry;
import fintekkers.models.strategy.StrategyProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.UUID;

/**
 * Allows for filtering of positions based on exact matches.
 *
 */
public class PositionFilter {
    private final HashMap<Field, PositionComparator> filters;
    private final ZonedDateTime asOf;

    public PositionFilter(ZonedDateTime asOf) {
        this.filters = new HashMap<>();
        this.asOf = asOf;
    }
    public PositionFilter() {
        this(ZonedDateTime.now());
    }

    public void addFilter(Field field, Object value) {
        addFilter(field, Operator.EQUALS, value);
    }

    /**
     * Adds (or replaces) the filter on {@code field}. A null value removes it.
     *
     * <p>{@code STRATEGY} and {@code TRADE_NAME} accept only {@code EQUALS} and
     * {@code NOT_EQUALS}; any other operator throws {@link IllegalArgumentException}
     * so services can map it to INVALID_ARGUMENT (LM-654). A {@code STRATEGY} value
     * may be a {@link StrategyAllocation}, or a strategy {@link UUID} or name
     * ({@link String}); see {@link #strategyMatches}.
     *
     * @throws IllegalArgumentException if the operator is not allowed for the field
     */
    public void addFilter(Field field, Operator operator, Object value) {
        checkOperatorAllowed(field, operator);

        if(value == null) {
            this.filters.remove(field);
            return;
        }

        boolean strategyRef = Field.STRATEGY.equals(field) && (value instanceof String || value instanceof UUID);
        if(!strategyRef && !field.validateFieldValue(value))
            throw new RuntimeException(String.format("Wrong value for this type! %s for type %s",
                    value, field.getType().getName()));

        this.filters.put(field, new PositionComparator(operator, value));
    }

    public void addPositionDateFilter(Position.PositionType positionType, LocalDate date) {
        switch (positionType) {
            case TRANSACTION:
                addFilter(Field.TRADE_DATE, PositionFilter.Operator.LESS_THAN, date);
                break;
            case TAX_LOT:
                addFilter(Field.TAX_LOT_OPEN_DATE, PositionFilter.Operator.LESS_THAN, date);
                break;
        }
    }

    /**
     * {@code STRATEGY} and {@code TRADE_NAME} allow only {@code EQUALS} and
     * {@code NOT_EQUALS} (LM-654). Other fields allow every operator.
     */
    private static void checkOperatorAllowed(Field field, Operator operator) {
        if((Field.STRATEGY.equals(field) || Field.TRADE_NAME.equals(field)) &&
                !Operator.EQUALS.equals(operator) && !Operator.NOT_EQUALS.equals(operator)) {
            throw new IllegalArgumentException(String.format(
                    "Operator %s is not supported for %s; use EQUALS or NOT_EQUALS", operator, field));
        }
    }

    /**
     * The {@code STRATEGY} filter rule (LM-654), as stated on {@code FieldProto.STRATEGY}.
     * True when ANY strategy in {@code allocation} has the filter value as its id, or
     * exactly (case-sensitive) as its {@code strategy_name}. Names are not unique, so
     * a name matches every strategy with that name. A string that parses as a UUID
     * matches by id or by name.
     *
     * @param filterValue a strategy {@link UUID} or a strategy name ({@link String})
     * @param allocation the row's allocation, may be null (no match)
     * @return true iff some strategy in the allocation matches
     */
    public static boolean strategyMatches(Object filterValue, StrategyAllocation allocation) {
        if(allocation == null || filterValue == null)
            return false;

        UUID id = filterValue instanceof UUID ? (UUID) filterValue : null;
        String name = filterValue instanceof String ? (String) filterValue : null;
        if(name != null) {
            try {
                id = UUID.fromString(name);
            } catch (IllegalArgumentException notAUuid) {
                id = null;
            }
        }

        for(MapFieldEntry entry : allocation.getProto().getAllocationsList()) {
            StrategyProto strategy = entry.getKey();
            if(name != null && name.equals(strategy.getStrategyName()))
                return true;
            if(id != null && strategy.hasUuid() && id.equals(ProtoSerializationUtil.deserializeUUID(strategy.getUuid())))
                return true;
        }
        return false;
    }

    public HashMap<Field, PositionComparator> getFilters() {
        return this.filters;
    }

    /**
     * Single-field evaluator shared by {@link #filter} and the {@code isMatch}
     * methods on Transaction and TaxLotDelta (LM-281).
     *
     * <p>{@code ASSET_CLASS} with {@code EQUALS} / {@code NOT_EQUALS} uses the
     * shared rule {@link ProductHierarchy#assetClassMatches}, so a group code
     * such as {@code FIXED_INCOME} matches its members and labels. All other
     * fields and operators compare with {@code compareTo} exactly as before,
     * plus the previously missing {@code NOT_EQUALS} branch.
     *
     * <p>{@code STRATEGY} with a {@link UUID} or {@link String} filter value uses
     * {@link #strategyMatches} (LM-654): {@code EQUALS} keeps a row when any strategy
     * in its allocation matches, {@code NOT_EQUALS} when none does. Other operators
     * throw {@link IllegalArgumentException}. A {@code StrategyAllocation} filter
     * value compares as before.
     *
     * <p>A null stored value never throws and drops the row for every operator,
     * except {@code ASSET_CLASS} with {@code NOT_EQUALS}, which keeps it
     * (LM-281). The null check below runs before the {@code ASSET_CLASS}
     * branch, so that asset-class exception is handled in the null check
     * itself (LM-284). For {@code isMatch} this replaces the old
     * {@code NullPointerException} on null fields.
     *
     * @param field the filtered field
     * @param comparator the operator and filter value
     * @param storedValue the row's value for the field, may be null
     * @return true iff the row's value satisfies the comparator
     */
    public static boolean matches(Field field, PositionComparator comparator, Object storedValue) {
        Operator operator = comparator.getOperator();
        Object filterValue = comparator.getValue();

        if(storedValue == null) {
            return Field.ASSET_CLASS.equals(field) && Operator.NOT_EQUALS.equals(operator);
        }

        if(Field.STRATEGY.equals(field) && (filterValue instanceof String || filterValue instanceof UUID)) {
            checkOperatorAllowed(field, operator);
            boolean any = storedValue instanceof StrategyAllocation &&
                    strategyMatches(filterValue, (StrategyAllocation) storedValue);
            return Operator.EQUALS.equals(operator) ? any : !any;
        }

        if(Field.ASSET_CLASS.equals(field) &&
                (Operator.EQUALS.equals(operator) || Operator.NOT_EQUALS.equals(operator))) {
            boolean equals = ProductHierarchy.assetClassMatches((String) filterValue, (String) storedValue);
            return Operator.EQUALS.equals(operator) ? equals : !equals;
        }

        int compareResult = ((Comparable) storedValue).compareTo(filterValue);

        if((Operator.EQUALS.equals(operator) ||
                Operator.MORE_THAN_OR_EQUALS.equals(operator) ||
                Operator.LESS_THAN_OR_EQUALS.equals(operator)) &&
            compareResult == 0) {
            return true;
        } else if((Operator.MORE_THAN.equals(operator) ||
                Operator.MORE_THAN_OR_EQUALS.equals(operator)) &&
                compareResult > 0) {
            return true;
        } else if((Operator.LESS_THAN.equals(operator) ||
                Operator.LESS_THAN_OR_EQUALS.equals(operator)) &&
                compareResult < 0) {
            return true;
        } else if(Operator.NOT_EQUALS.equals(operator) &&
                compareResult != 0) {
            return true;
        }

        return false;
    }

    public static <Type extends IFinancialModelObject> List<Type> filter(List<Type> dataObjects, PositionFilter filter) {
        final HashMap<Field, PositionComparator> filters = filter.getFilters();
        final List<Type> output = new ArrayList<>();

        for(Type dataObject : dataObjects) {
            boolean include = true;
            for(Field field : filters.keySet()) {
                Object value = dataObject.getField(field);

                PositionComparator comparator = filters.get(field);

                if(!matches(field, comparator, value)) {
                    include = false;
                    break;
                }
            }

            //Check the asOf
            include = include &&
                    (dataObject.getAsOf().isBefore(filter.getAsOf()) || dataObject.getAsOf().isEqual(filter.getAsOf()));

            if(include)
                output.add(dataObject);
        }

        return output;
    }

    public ZonedDateTime getAsOf() {
        return asOf;
    }

    /**
     * Convenience method to create a filter for a specific portfolio and security.
     *
     * May want to consider using a factory approach and keeping commonly used filters in memory to
     * reduce GC
     *
     * @param portfolio a portfolio for the filter
     * @param security a security for the filter
     * @return a position filter representing the tuple of inputs
     */
    public static PositionFilter from(Portfolio portfolio, Security security) {
        return from(portfolio, security, ZonedDateTime.now());
    }

    public static PositionFilter from(Portfolio portfolio, Security security, ZonedDateTime asOf) {
        return new PositionFilter(asOf) {{
            addFilter(Field.PORTFOLIO, portfolio);
            addFilter(Field.SECURITY, security);
        }};
    }

    /**
     * Creates a position filter with a single field/value combination which will default to equals
     *
     * @param field The Field to filter on
     * @param value The exact value to check the field equals
     * @return A PositionFilter
     */
    public static PositionFilter fromString(Field field, String value) {
        return new PositionFilter() {{
            addFilter(field, value);
        }};
    }

    /**
     * Creates a position filter with a single field/value combination which will default to equals
     *
     * @param field The Field to filter on
     * @param operator The operator to use as a comparator
     * @param value The exact value to check the field equals
     * @return A PositionFilter
     */
    public static PositionFilter from(Field field, Operator operator, Object value) {
        return new PositionFilter() {{
            addFilter(field, operator, value);
        }};
    }

    public static class PositionComparator {
        private Operator operator;
        private Object value;

        PositionComparator(Operator operator, Object value) {
            this.operator = operator;
            this.value = value;
        }

        public Operator getOperator() {
            return operator;
        }

        public Object getValue() {
            return value;
        }
    }

    public enum Operator {
        EQUALS, NOT_EQUALS, LESS_THAN, LESS_THAN_OR_EQUALS, MORE_THAN, MORE_THAN_OR_EQUALS
    }
}
