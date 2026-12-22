"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SecurityService = void 0;
const util_1 = require("util");
const security_1 = __importDefault(require("../../models/security/security"));
const dt = __importStar(require("../../models/utils/datetime"));
const identifier_1 = require("../../models/security/identifier");
const security_rules_1 = require("../../models/security/security_rules");
// Requests & Services
const security_service_grpc_pb_1 = require("../../../fintekkers/services/security-service/security_service_grpc_pb");
const query_security_request_pb_1 = require("../../../fintekkers/requests/security/query_security_request_pb");
const create_security_request_pb_1 = require("../../../fintekkers/requests/security/create_security_request_pb");
const price_series_request_pb_1 = require("../../../fintekkers/requests/price/price_series_request_pb");
const requestcontext_1 = __importDefault(require("../../models/utils/requestcontext"));
const serviceaddress_1 = require("../../util/serviceaddress");
const uuid_1 = require("../../models/utils/uuid");
const datetime_1 = require("../../models/utils/datetime");
const LinkCacheModule = __importStar(require("../../util/link-cache"));
const object_type_pb_1 = require("../../../fintekkers/models/util/object_type_pb");
const object_types_1 = require("../../util/object-types");
const errors_1 = require("../../models/errors");
const security_metric_1 = require("../../models/security/security_metric");
class SecurityService {
    constructor(apiKey) {
        if (apiKey) {
            const { credentials, interceptors } = requestcontext_1.default.getAuthenticatedClientOptions(apiKey, serviceaddress_1.Service.SECURITY);
            this.client = new security_service_grpc_pb_1.SecurityClient(requestcontext_1.default.urlFor(serviceaddress_1.Service.SECURITY), credentials, { interceptors });
        }
        else {
            this.client = new security_service_grpc_pb_1.SecurityClient(requestcontext_1.default.urlFor(serviceaddress_1.Service.SECURITY), requestcontext_1.default.credentialsFor(serviceaddress_1.Service.SECURITY));
        }
    }
    validateCreateSecurity(security) {
        return __awaiter(this, void 0, void 0, function* () {
            // Client-side guard (#347): reject UNKNOWN_IDENTIFIER_TYPE and empty
            // identifier values before the gRPC round-trip. Mirrors the server's
            // validateCreateRequest reject so the dry-run RPC can't mask a request
            // that the real createOrUpdate would also fail on.
            (0, identifier_1.validateIdentifiersForCreate)(security);
            // Security input rules (LM-258: a TBILL has no coupon). Throws
            // ModelValidationError before the gRPC round-trip.
            (0, security_rules_1.requireValid)(security);
            const createRequest = new create_security_request_pb_1.CreateSecurityRequestProto();
            (0, object_types_1.stamp)(createRequest, object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_CREATE_SECURITY_REQUEST);
            createRequest.setSecurityInput(security);
            const validateCreateOrUpdateAsync = (0, util_1.promisify)(this.client.validateCreateOrUpdate.bind(this.client));
            const response = yield validateCreateOrUpdateAsync(createRequest);
            return response;
        });
    }
    createSecurity(security) {
        return __awaiter(this, void 0, void 0, function* () {
            // Client-side guard (#347): see validateCreateSecurity above.
            (0, identifier_1.validateIdentifiersForCreate)(security);
            (0, security_rules_1.requireValid)(security);
            const createRequest = new create_security_request_pb_1.CreateSecurityRequestProto();
            (0, object_types_1.stamp)(createRequest, object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_CREATE_SECURITY_REQUEST);
            createRequest.setSecurityInput(security);
            const createSecurityAsync = (0, util_1.promisify)(this.client.createOrUpdate.bind(this.client));
            const response = yield createSecurityAsync(createRequest);
            // Write-through to the process-wide LinkCache. Lazy-hydrate wrappers
            // read from this cache, so a fresh persist becomes visible to subsequent
            // accessor reads with no second RPC. See docs/adr/lazy-link-hydration.md.
            const persisted = response.getSecurityResponse();
            if (persisted) {
                const uuidProto = persisted.getUuid();
                const asOfProto = persisted.getAsOf();
                if (uuidProto && asOfProto) {
                    const uuidKey = uuid_1.UUID.fromU8Array(uuidProto.getRawUuid_asU8()).toString();
                    LinkCacheModule.SECURITY.put(uuidKey, persisted, new datetime_1.ZonedDateTime(asOfProto));
                }
            }
            return response;
        });
    }
    /**
     * One security's price series from `startDate` to `endDate` (both
     * inclusive), one series per basis, through Security.GetPriceSeries
     * (LM-592, LM-636). `asOf` is the knowledge time; omitted means latest.
     * Throws ModelValidationError on `bases` before any call when `bases` is
     * empty. The response is returned as the service sent it.
     */
    getPriceSeries(securityId, bases, startDate, endDate, asOf) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!bases || bases.length === 0) {
                throw new errors_1.ModelValidationError([(0, errors_1.violation)('bases', undefined, 'bases needs at least one basis')]);
            }
            const request = (0, object_types_1.stampOwn)(new price_series_request_pb_1.PriceSeriesRequestProto())
                .setSecurityId((0, security_metric_1.toSecurityId)(securityId).toUUIDProto())
                .setStartDate((0, security_metric_1.toLocalDate)(startDate).toProto())
                .setEndDate((0, security_metric_1.toLocalDate)(endDate).toProto())
                .setBasesList([...bases]);
            if (asOf)
                request.setAsOf(asOf.toProto());
            const getPriceSeriesAsync = (0, util_1.promisify)(this.client.getPriceSeries.bind(this.client));
            return yield getPriceSeriesAsync(request);
        });
    }
    searchSecurityAsOfNow(positionFilter) {
        return __awaiter(this, void 0, void 0, function* () {
            const now = dt.ZonedDateTime.now().toProto();
            return this.searchSecurity(now, positionFilter);
        });
    }
    searchSecurity(asOf, positionFilter) {
        return __awaiter(this, void 0, void 0, function* () {
            const searchRequest = new query_security_request_pb_1.QuerySecurityRequestProto();
            (0, object_types_1.stamp)(searchRequest, object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_QUERY_SECURITY_REQUEST);
            searchRequest.setAsOf(asOf);
            searchRequest.setSearchSecurityInput(positionFilter.toProto());
            const tmpClient = this.client;
            const listSecurities = [];
            function processStreamSynchronously() {
                return __awaiter(this, void 0, void 0, function* () {
                    const stream2 = tmpClient.search(searchRequest);
                    return new Promise((resolve, reject) => {
                        stream2.on('data', (response) => {
                            response.getSecurityResponseList().forEach((security) => {
                                listSecurities.push(security_1.default.create(security));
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
                });
            }
            return yield processStreamSynchronously();
        });
    }
}
exports.SecurityService = SecurityService;
//# sourceMappingURL=SecurityService.js.map