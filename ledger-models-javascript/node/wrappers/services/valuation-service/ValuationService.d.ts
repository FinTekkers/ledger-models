import type { ValuationRequestProto } from '../../../fintekkers/requests/valuation/valuation_request_pb';
import type { ValuationResponseProto } from '../../../fintekkers/requests/valuation/valuation_response_pb';
import type { CurveRequestProto } from '../../../fintekkers/requests/valuation/curve_request_pb';
import type { CurveResponseProto } from '../../../fintekkers/requests/valuation/curve_response_pb';
import type { PriceSeriesInputProto } from '../../../fintekkers/requests/valuation/price_series_input_pb';
import type { PriceSeriesResponseProto } from '../../../fintekkers/requests/price/price_series_response_pb';
/**
 * The Valuation service (LM-636): RunValuation, RunPriceSeries and RunCurve.
 * Build requests with ValuationRequests (e.g. `ValuationRequests.typed`);
 * they are sent as given. With an `apiKey`, every call carries `x-api-key`.
 * A failed call rejects with the gRPC ServiceError.
 */
declare class ValuationService {
    private client;
    constructor(apiKey?: string);
    runValuation(request: ValuationRequestProto): Promise<ValuationResponseProto>;
    runPriceSeries(input: PriceSeriesInputProto): Promise<PriceSeriesResponseProto>;
    runCurve(request: CurveRequestProto): Promise<CurveResponseProto>;
}
export { ValuationService };
