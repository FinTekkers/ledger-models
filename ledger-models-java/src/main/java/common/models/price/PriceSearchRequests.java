package common.models.price;

import common.models.postion.PositionFilter;
import common.util.ObjectTypes;
import fintekkers.models.price.PriceSourceProto;
import fintekkers.models.util.ObjectTypeProto;
import fintekkers.requests.price.QueryPriceRequestProto;
import protos.serializers.position.PositionFilterSerializer;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.time.ZonedDateTime;
import java.util.Collection;

/**
 * LM-661: the price Search request to pass to
 * {@link fintekkers.services.PriceService#search}, the same request the JS,
 * Python and Rust wrappers build.
 */
public final class PriceSearchRequests {

    private PriceSearchRequests() {
    }

    /**
     * as_of, the filter, {@code sources} as price_sources, and each option in
     * {@code options} that is set ({@code null} is {@link PriceSearchOptions#NONE}).
     * With no option set this is today's request: no limit, date_range or
     * horizon is written. The date_range sent is a stamped copy of the
     * caller's.
     */
    public static QueryPriceRequestProto build(ZonedDateTime asOf, PositionFilter filter,
                                               Collection<PriceSourceProto> sources, PriceSearchOptions options) {
        PriceSearchOptions set = options == null ? PriceSearchOptions.NONE : options;
        QueryPriceRequestProto.Builder request = ObjectTypes.stamp(QueryPriceRequestProto.newBuilder(),
                        ObjectTypeProto.OBJECT_TYPE_QUERY_PRICE_REQUEST)
                .setAsOf(ProtoSerializationUtil.serializeTimestamp(asOf))
                .setSearchPriceInput(PositionFilterSerializer.getInstance().serialize(filter))
                .addAllPriceSources(sources);
        set.getLimit().ifPresent(request::setLimit);
        set.getDateRange().ifPresent(range -> request.setDateRange(
                ObjectTypes.stamp(range.toBuilder(), ObjectTypeProto.OBJECT_TYPE_DATE_RANGE)));
        set.getHorizon().ifPresent(request::setHorizon);
        return request.build();
    }
}
