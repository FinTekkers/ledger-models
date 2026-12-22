import { promisify } from 'util';

// Models
import type { SecurityProto } from '../../../fintekkers/models/security/security_pb';
import type { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import type { SummaryProto } from '../../../fintekkers/requests/util/errors/summary_pb';
import Security from '../../models/security/security';

// Model Utils
import type { PositionFilter } from '../../models/position/positionfilter';
import * as dt from '../../models/utils/datetime';
import { validateIdentifiersForCreate } from '../../models/security/identifier';
import { requireValid } from '../../models/security/security_rules';

// Requests & Services
import { SecurityClient } from '../../../fintekkers/services/security-service/security_service_grpc_pb';
import { QuerySecurityRequestProto } from '../../../fintekkers/requests/security/query_security_request_pb';
import type { QuerySecurityResponseProto } from '../../../fintekkers/requests/security/query_security_response_pb';
import { CreateSecurityRequestProto } from '../../../fintekkers/requests/security/create_security_request_pb';
import type { CreateSecurityResponseProto } from '../../../fintekkers/requests/security/create_security_response_pb';
import { PriceSeriesRequestProto } from '../../../fintekkers/requests/price/price_series_request_pb';
import type { PriceSeriesResponseProto } from '../../../fintekkers/requests/price/price_series_response_pb';
import type { PriceSeriesBasisProto } from '../../../fintekkers/models/price/price_series_pb';

import EnvConfig from '../../models/utils/requestcontext';
import { Service } from '../../util/serviceaddress';
import { UUID } from '../../models/utils/uuid';
import { ZonedDateTime } from '../../models/utils/datetime';
import * as LinkCacheModule from '../../util/link-cache';
import { ObjectTypeProto } from '../../../fintekkers/models/util/object_type_pb';
import { stamp, stampOwn } from '../../util/object-types';
import { ModelValidationError, violation } from '../../models/errors';
import { toLocalDate, toSecurityId, type DateInput, type SecurityIdInput } from '../../models/security/security_metric';

class SecurityService {
  private client: SecurityClient;

  constructor(apiKey?: string) {
    if (apiKey) {
      const { credentials, interceptors } = EnvConfig.getAuthenticatedClientOptions(apiKey, Service.SECURITY);
      this.client = new SecurityClient(EnvConfig.urlFor(Service.SECURITY), credentials, { interceptors });
    } else {
      this.client = new SecurityClient(EnvConfig.urlFor(Service.SECURITY), EnvConfig.credentialsFor(Service.SECURITY));
    }
  }

  async validateCreateSecurity(security: SecurityProto): Promise<SummaryProto> {
    // Client-side guard (#347): reject UNKNOWN_IDENTIFIER_TYPE and empty
    // identifier values before the gRPC round-trip. Mirrors the server's
    // validateCreateRequest reject so the dry-run RPC can't mask a request
    // that the real createOrUpdate would also fail on.
    validateIdentifiersForCreate(security);
    // Security input rules (LM-258: a TBILL has no coupon). Throws
    // ModelValidationError before the gRPC round-trip.
    requireValid(security);

    const createRequest = new CreateSecurityRequestProto();
    stamp(createRequest, ObjectTypeProto.OBJECT_TYPE_CREATE_SECURITY_REQUEST);
    createRequest.setSecurityInput(security);

    const validateCreateOrUpdateAsync = promisify(this.client.validateCreateOrUpdate.bind(this.client));
    const response = await validateCreateOrUpdateAsync(createRequest);
    return response as SummaryProto;
  }

  async createSecurity(security: SecurityProto): Promise<CreateSecurityResponseProto> {
    // Client-side guard (#347): see validateCreateSecurity above.
    validateIdentifiersForCreate(security);
    requireValid(security);

    const createRequest = new CreateSecurityRequestProto();
    stamp(createRequest, ObjectTypeProto.OBJECT_TYPE_CREATE_SECURITY_REQUEST);
    createRequest.setSecurityInput(security);

    const createSecurityAsync = promisify(this.client.createOrUpdate.bind(this.client));
    const response = await createSecurityAsync(createRequest) as CreateSecurityResponseProto;
    // Write-through to the process-wide LinkCache. Lazy-hydrate wrappers
    // read from this cache, so a fresh persist becomes visible to subsequent
    // accessor reads with no second RPC. See docs/adr/lazy-link-hydration.md.
    const persisted = response.getSecurityResponse();
    if (persisted) {
      const uuidProto = persisted.getUuid();
      const asOfProto = persisted.getAsOf();
      if (uuidProto && asOfProto) {
        const uuidKey = UUID.fromU8Array(uuidProto.getRawUuid_asU8()).toString();
        LinkCacheModule.SECURITY.put(uuidKey, persisted, new ZonedDateTime(asOfProto));
      }
    }
    return response;
  }

  /**
   * One security's price series from `startDate` to `endDate` (both
   * inclusive), one series per basis, through Security.GetPriceSeries
   * (LM-592, LM-636). `asOf` is the knowledge time; omitted means latest.
   * Throws ModelValidationError on `bases` before any call when `bases` is
   * empty. The response is returned as the service sent it.
   */
  async getPriceSeries(
    securityId: SecurityIdInput,
    bases: PriceSeriesBasisProto[],
    startDate: DateInput,
    endDate: DateInput,
    asOf?: ZonedDateTime,
  ): Promise<PriceSeriesResponseProto> {
    if (!bases || bases.length === 0) {
      throw new ModelValidationError([violation('bases', undefined, 'bases needs at least one basis')]);
    }
    const request = stampOwn(new PriceSeriesRequestProto())
      .setSecurityId(toSecurityId(securityId).toUUIDProto())
      .setStartDate(toLocalDate(startDate).toProto())
      .setEndDate(toLocalDate(endDate).toProto())
      .setBasesList([...bases]);
    if (asOf) request.setAsOf(asOf.toProto());

    const getPriceSeriesAsync = promisify(this.client.getPriceSeries.bind(this.client));
    return await getPriceSeriesAsync(request) as PriceSeriesResponseProto;
  }

  async searchSecurityAsOfNow(positionFilter: PositionFilter): Promise<Security[]> {
    const now = dt.ZonedDateTime.now().toProto();
    return this.searchSecurity(now, positionFilter);
  }

  async searchSecurity(asOf: LocalTimestampProto, positionFilter: PositionFilter): Promise<Security[]> {
    const searchRequest = new QuerySecurityRequestProto();
    stamp(searchRequest, ObjectTypeProto.OBJECT_TYPE_QUERY_SECURITY_REQUEST);
    searchRequest.setAsOf(asOf);

    searchRequest.setSearchSecurityInput(positionFilter.toProto());

    const tmpClient = this.client;

    const listSecurities: Security[] = [];

    async function processStreamSynchronously(): Promise<Security[]> {
      const stream2 = tmpClient.search(searchRequest);

      return new Promise<Security[]>((resolve, reject) => {
        stream2.on('data', (response: QuerySecurityResponseProto) => {
          response.getSecurityResponseList().forEach((security) => {
            listSecurities.push(Security.create(security));
          });
        });

        stream2.on('end', () => {
          resolve(listSecurities);
        });

        stream2.on('error', (err) => {
          console.error('Error in the stream:', err);
          reject(err);
        });
      });
    }

    return await processStreamSynchronously();
  }
}

export { SecurityService };