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
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;

/**
 * Allows for filtering of positions based on exact matches.
 *
 * <p>A filter is an ordered list of conditions. A field may carry several
 * conditions, e.g. a date range {@code TRADE_DATE >= d1} and
 * {@code TRADE_DATE <= d2}; a row must satisfy every condition (LM-659).
 */
public class PositionFilter {
    private final List<Condition> conditions;
    private final ZonedDateTime asOf;

    public PositionFilter(ZonedDateTime asOf) {
        this.conditions = new ArrayList<>();
        this.asOf = asOf;
    }
    public PositionFilter() {
        this(ZonedDateTime.now());
    }

    public void addFilter(Field field, Object value) {
        addFilter(field, Operator.EQUALS, value);
    }

    /**
     * Adds a condition on {@code field}, after any existing conditions. Several
     * conditions on one field are ANDed, so two bounds make a range (LM-659).
     * Conditions are kept in insertion order and never merged or deduped. A null
     * value removes every condition on {@code field}.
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
            this.conditions.removeIf(condition -> condition.getField().equals(field));
            return;
        }

        boolean strategyRef = Field.STRATEGY.equals(field) && (value instanceof String || value instanceof UUID);
        if(!strategyRef && !field.validateFieldValue(value))
            throw new RuntimeException(String.format("Wrong value for this type! %s for type %s",
                    value, field.getType().getName()));

        this.conditions.add(new Condition(field, new PositionComparator(operator, value)));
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

    /**
     * The first condition on each field, as a new map. For a filter with at most
     * one condition per field this is the whole filter.
     *
     * @deprecated A field may carry several conditions (LM-659); this map shows
     *             only the first. Use {@link #getConditions()} or
     *             {@link #getComparators(Field)}.
     */
    @Deprecated
    public HashMap<Field, PositionComparator> getFilters() {
        HashMap<Field, PositionComparator> first = new LinkedHashMap<>();
        for(Condition condition : this.conditions) {
            first.putIfAbsent(condition.getField(), condition.getComparator());
        }
        return first;
    }

    /**
     * @return every condition, in insertion order, as an unmodifiable view
     */
    public List<Condition> getConditions() {
        return Collections.unmodifiableList(this.conditions);
    }

    /**
     * @return the conditions on {@code field}, in insertion order; empty if none
     */
    public List<PositionComparator> getComparators(Field field) {
        List<PositionComparator> comparators = new ArrayList<>();
        for(Condition condition : this.conditions) {
            if(condition.getField().equals(field))
                comparators.add(condition.getComparator());
        }
        return comparators;
    }

    /**
     * True when {@code row} satisfies every condition in {@code filter}.
     * Shared by {@link #filter} and the {@code isMatch} methods on Transaction and
     * TaxLotDelta. Stops at the first failed condition.
     *
     * @param filter the filter to apply
     * @param row the row whose field values are tested
     * @return true iff every condition matches
     */
    public static boolean matchesAll(PositionFilter filter, IFinancialModelObject row) {
        for(Condition condition : filter.conditions) {
            if(!matches(condition.getField(), condition.getComparator(), row.getField(condition.getField())))
                return false;
        }
        return true;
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
        final List<Type> output = new ArrayList<>();

        for(Type dataObject : dataObjects) {
            boolean include = matchesAll(filter, dataObject);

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

    /**
     * One condition of a filter: a field with its operator and value (LM-659).
     */
    public static final class Condition {
        private final Field field;
        private final PositionComparator comparator;

        Condition(Field field, PositionComparator comparator) {
            this.field = field;
            this.comparator = comparator;
        }

        public Field getField() {
            return field;
        }

        public PositionComparator getComparator() {
            return comparator;
        }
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
