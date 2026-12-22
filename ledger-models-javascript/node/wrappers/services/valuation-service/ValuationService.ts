import { promisify } from 'util';

// Requests
import type { ValuationRequestProto } from '../../../fintekkers/requests/valuation/valuation_request_pb';
import type { ValuationResponseProto } from '../../../fintekkers/requests/valuation/valuation_response_pb';
import type { CurveRequestProto } from '../../../fintekkers/requests/valuation/curve_request_pb';
import type { CurveResponseProto } from '../../../fintekkers/requests/valuation/curve_response_pb';

// Services
import { ValuationClient } from '../../../fintekkers/services/valuation-service/valuation_service_grpc_pb';

//Utils
import EnvConfig from '../../models/utils/requestcontext';
import { Service } from '../../util/serviceaddress';

/**
 * The Valuation service (LM-636): RunValuation and RunCurve. Price series
 * come only from SecurityService.getPriceSeries (LM-592 guard).
 * Build requests with ValuationRequests (e.g. `ValuationRequests.typed`);
 * they are sent as given. With an `apiKey`, every call carries `x-api-key`.
 * A failed call rejects with the gRPC ServiceError.
 */
class ValuationService {
  private client: ValuationClient;

  constructor(apiKey?: string) {
    if (apiKey) {
      const { credentials, interceptors } = EnvConfig.getAuthenticatedClientOptions(apiKey, Service.VALUATION);
      this.client = new ValuationClient(EnvConfig.urlFor(Service.VALUATION), credentials, { interceptors });
    } else {
      this.client = new ValuationClient(EnvConfig.urlFor(Service.VALUATION), EnvConfig.credentialsFor(Service.VALUATION));
    }
  }

  async runValuation(request: ValuationRequestProto): Promise<ValuationResponseProto> {
    const runValuationAsync = promisify(this.client.runValuation.bind(this.client));
    return await runValuationAsync(request) as ValuationResponseProto;
  }

  async runCurve(request: CurveRequestProto): Promise<CurveResponseProto> {
    const runCurveAsync = promisify(this.client.runCurve.bind(this.client));
    return await runCurveAsync(request) as CurveResponseProto;
  }
}

export { ValuationService };
