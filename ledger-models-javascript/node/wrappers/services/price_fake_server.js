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
exports.FakePriceServer = void 0;
/**
 * Test helper, not part of the library API (LM-532): an in-memory Price gRPC
 * server on 127.0.0.1 for the PriceService.getPrice / getClosePrice tests.
 * Each test starts its own instance; nothing is shared.
 *
 * - Search: ignores every request filter (price_sources, price_kinds,
 *   date_range, horizon, as_of, frequency, search_price_input), like today's
 *   server, and pages the seeded rows `pageSize` at a time. page_token "" is
 *   offset 0, else the opaque "page-<offset>" this server handed out. Each
 *   request streams one message with that page's rows and next_page_token
 *   set when more rows remain.
 * - Every other RPC answers UNIMPLEMENTED.
 */
const grpc = __importStar(require("@grpc/grpc-js"));
const price_service_grpc_pb_1 = require("../../fintekkers/services/price-service/price_service_grpc_pb");
const query_price_response_pb_1 = require("../../fintekkers/requests/price/query_price_response_pb");
const object_types_1 = require("../util/object-types");
const PAGE_TOKEN = /^page-(\d+)$/;
class FakePriceServer {
    constructor(server, port, rows, pageSize) {
        /** Every Search request received, in order. */
        this.requests = [];
        this.server = server;
        this.port = port;
        this.rows = rows;
        this.pageSize = pageSize;
    }
    /** Starts a server on 127.0.0.1 with a free port. `pageSize` defaults to every row in one page. */
    static start(rows, pageSize) {
        return __awaiter(this, void 0, void 0, function* () {
            const server = new grpc.Server();
            const port = yield new Promise((resolve, reject) => {
                server.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(), (err, p) => (err ? reject(err) : resolve(p)));
            });
            const fake = new FakePriceServer(server, port, [...rows], Math.max(1, pageSize !== null && pageSize !== void 0 ? pageSize : rows.length));
            // grpc-js answers UNIMPLEMENTED for every RPC left out here.
            server.addService(price_service_grpc_pb_1.PriceService, { search: fake.search.bind(fake) });
            // grpc-js 1.8 (this package's lockfile) serves only after start().
            server.start();
            return fake;
        });
    }
    /** `host:port` of the server. */
    get address() {
        return `127.0.0.1:${this.port}`;
    }
    /** Stops the server and drops open calls. */
    stop() {
        return new Promise(resolve => {
            this.server.tryShutdown(() => resolve());
            this.server.forceShutdown();
        });
    }
    search(call) {
        const request = call.request;
        this.requests.push(request);
        const token = request.getPageToken();
        const match = PAGE_TOKEN.exec(token);
        if (token !== '' && !match) {
            call.emit('error', { code: grpc.status.INVALID_ARGUMENT, details: `unknown page_token '${token}'` });
            return;
        }
        const offset = match ? Number(match[1]) : 0;
        const end = offset + this.pageSize;
        call.write((0, object_types_1.stampOwn)(new query_price_response_pb_1.QueryPriceResponseProto())
            .setPriceResponseList(this.rows.slice(offset, end))
            .setNextPageToken(end < this.rows.length ? `page-${end}` : ''));
        call.end();
    }
}
exports.FakePriceServer = FakePriceServer;
//# sourceMappingURL=price_fake_server.js.map