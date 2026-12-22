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
Object.defineProperty(exports, "__esModule", { value: true });
exports.FakeValuationServer = void 0;
/**
 * Test helper, not part of the library API (LM-636): an in-memory Valuation
 * gRPC server on 127.0.0.1 for the ValuationService tests. Each test starts
 * its own instance; nothing is shared.
 *
 * - RunValuation, RunCurve, RunPriceSeries: each records the RPC name, the
 *   request bytes as received and the metadata, then answers with an empty
 *   response, or with `failWith` when it is set.
 */
const grpc = __importStar(require("@grpc/grpc-js"));
const valuation_service_grpc_pb_1 = require("../../fintekkers/services/valuation-service/valuation_service_grpc_pb");
const valuation_response_pb_1 = require("../../fintekkers/requests/valuation/valuation_response_pb");
const curve_response_pb_1 = require("../../fintekkers/requests/valuation/curve_response_pb");
const price_series_response_pb_1 = require("../../fintekkers/requests/price/price_series_response_pb");
const object_types_1 = require("../util/object-types");
class FakeValuationServer {
    constructor(server, port) {
        /** Every call received, in order. */
        this.calls = [];
        this.server = server;
        this.port = port;
    }
    /** Starts a server on 127.0.0.1 with a free port. */
    static start() {
        return __awaiter(this, void 0, void 0, function* () {
            const server = new grpc.Server();
            const port = yield new Promise((resolve, reject) => {
                server.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(), (err, p) => (err ? reject(err) : resolve(p)));
            });
            const fake = new FakeValuationServer(server, port);
            server.addService(valuation_service_grpc_pb_1.ValuationService, {
                runValuation: (call, callback) => fake.answer('RunValuation', call, callback, () => (0, object_types_1.stampOwn)(new valuation_response_pb_1.ValuationResponseProto())),
                runCurve: (call, callback) => fake.answer('RunCurve', call, callback, () => (0, object_types_1.stampOwn)(new curve_response_pb_1.CurveResponseProto())),
                runPriceSeries: (call, callback) => fake.answer('RunPriceSeries', call, callback, () => (0, object_types_1.stampOwn)(new price_series_response_pb_1.PriceSeriesResponseProto())),
            });
            // grpc-js 1.8 (this package's lockfile) serves only after start().
            server.start();
            return fake;
        });
    }
    /** Stops the server and drops open calls. */
    stop() {
        return new Promise(resolve => {
            this.server.tryShutdown(() => resolve());
            this.server.forceShutdown();
        });
    }
    answer(rpc, call, callback, response) {
        this.calls.push({ rpc, bytes: call.request.serializeBinary(), metadata: call.metadata });
        if (this.failWith !== undefined) {
            callback({ code: this.failWith, details: `fake ${rpc} failure` }, null);
            return;
        }
        callback(null, response());
    }
}
exports.FakeValuationServer = FakeValuationServer;
//# sourceMappingURL=valuation_fake_server.js.map