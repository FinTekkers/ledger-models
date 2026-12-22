"use strict";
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
exports.ValuationService = void 0;
const util_1 = require("util");
// Services
const valuation_service_grpc_pb_1 = require("../../../fintekkers/services/valuation-service/valuation_service_grpc_pb");
//Utils
const requestcontext_1 = __importDefault(require("../../models/utils/requestcontext"));
const serviceaddress_1 = require("../../util/serviceaddress");
/**
 * The Valuation service (LM-636): RunValuation, RunPriceSeries and RunCurve.
 * Build requests with ValuationRequests (e.g. `ValuationRequests.typed`);
 * they are sent as given. With an `apiKey`, every call carries `x-api-key`.
 * A failed call rejects with the gRPC ServiceError.
 */
class ValuationService {
    constructor(apiKey) {
        if (apiKey) {
            const { credentials, interceptors } = requestcontext_1.default.getAuthenticatedClientOptions(apiKey, serviceaddress_1.Service.VALUATION);
            this.client = new valuation_service_grpc_pb_1.ValuationClient(requestcontext_1.default.urlFor(serviceaddress_1.Service.VALUATION), credentials, { interceptors });
        }
        else {
            this.client = new valuation_service_grpc_pb_1.ValuationClient(requestcontext_1.default.urlFor(serviceaddress_1.Service.VALUATION), requestcontext_1.default.credentialsFor(serviceaddress_1.Service.VALUATION));
        }
    }
    runValuation(request) {
        return __awaiter(this, void 0, void 0, function* () {
            const runValuationAsync = (0, util_1.promisify)(this.client.runValuation.bind(this.client));
            return yield runValuationAsync(request);
        });
    }
    runPriceSeries(input) {
        return __awaiter(this, void 0, void 0, function* () {
            const runPriceSeriesAsync = (0, util_1.promisify)(this.client.runPriceSeries.bind(this.client));
            return yield runPriceSeriesAsync(input);
        });
    }
    runCurve(request) {
        return __awaiter(this, void 0, void 0, function* () {
            const runCurveAsync = (0, util_1.promisify)(this.client.runCurve.bind(this.client));
            return yield runCurveAsync(request);
        });
    }
}
exports.ValuationService = ValuationService;
//# sourceMappingURL=ValuationService.js.map