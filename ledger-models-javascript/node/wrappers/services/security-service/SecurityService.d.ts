import type { SecurityProto } from '../../../fintekkers/models/security/security_pb';
import type { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import type { SummaryProto } from '../../../fintekkers/requests/util/errors/summary_pb';
import Security from '../../models/security/security';
import type { PositionFilter } from '../../models/position/positionfilter';
import type { CreateSecurityResponseProto } from '../../../fintekkers/requests/security/create_security_response_pb';
import type { PriceSeriesResponseProto } from '../../../fintekkers/requests/price/price_series_response_pb';
import type { PriceSeriesBasisProto } from '../../../fintekkers/models/price/price_series_pb';
import { ZonedDateTime } from '../../models/utils/datetime';
import { type DateInput, type SecurityIdInput } from '../../models/security/security_metric';
declare class SecurityService {
    private client;
    constructor(apiKey?: string);
    validateCreateSecurity(security: SecurityProto): Promise<SummaryProto>;
    createSecurity(security: SecurityProto): Promise<CreateSecurityResponseProto>;
    /**
     * One security's price series from `startDate` to `endDate` (both
     * inclusive), one series per basis, through Security.GetPriceSeries
     * (LM-592, LM-636). `asOf` is the knowledge time; omitted means latest.
     * Throws ModelValidationError on `bases` before any call when `bases` is
     * empty. The response is returned as the service sent it.
     */
    getPriceSeries(securityId: SecurityIdInput, bases: PriceSeriesBasisProto[], startDate: DateInput, endDate: DateInput, asOf?: ZonedDateTime): Promise<PriceSeriesResponseProto>;
    searchSecurityAsOfNow(positionFilter: PositionFilter): Promise<Security[]>;
    searchSecurity(asOf: LocalTimestampProto, positionFilter: PositionFilter): Promise<Security[]>;
}
export { SecurityService };
