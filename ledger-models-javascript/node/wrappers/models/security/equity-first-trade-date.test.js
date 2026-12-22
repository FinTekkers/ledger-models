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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * LM-633: EquityDetailsProto.first_trade_date (the IPO or first trade date).
 * An equity (equity_details set) reads its issue date from it, never from
 * bond_details.issue_date, and an unset date stays null, never 1970-01-01.
 * Parity with Java EquityFirstTradeDateTest, Python
 * test_equity_first_trade_date.py and Rust equity_first_trade_date_test.rs.
 *
 * The shared cases live in
 * ledger-models-protos/fixtures/equity_first_trade_date_golden_cases.json.
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const security_1 = __importDefault(require("./security"));
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const field_pb_1 = require("../../../fintekkers/models/position/field_pb");
const ROOT = path.resolve(__dirname, '../../../../..');
const FIXTURE = path.join(ROOT, 'ledger-models-protos/fixtures/equity_first_trade_date_golden_cases.json');
const CASES = JSON.parse(fs.readFileSync(FIXTURE, 'utf-8')).cases;
function localDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new local_date_pb_1.LocalDateProto().setYear(y).setMonth(m).setDay(d);
}
function ymd(d) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function security(c) {
    const p = new security_pb_1.SecurityProto();
    p.setProductType(product_type_pb_1.ProductTypeProto.COMMON_STOCK);
    p.setIssuerName(c.ticker);
    const equity = new security_pb_1.EquityDetailsProto();
    if (c.first_trade_date !== null)
        equity.setFirstTradeDate(localDate(c.first_trade_date));
    p.setEquityDetails(equity);
    if (c.bond_issue_date !== null)
        p.setBondDetails(new security_pb_1.BondDetailsProto().setIssueDate(localDate(c.bond_issue_date)));
    return new security_1.default(p);
}
describe('Equity first_trade_date (LM-633)', () => {
    test('the fixture has 3 cases, including aapl_ipo', () => {
        expect(CASES).toHaveLength(3);
        const aapl = CASES.filter(c => c.name === 'aapl_ipo');
        expect(aapl).toHaveLength(1);
        expect(aapl[0].first_trade_date).toBe('1980-12-12');
        expect(aapl[0].expected_issue_date).toBe('1980-12-12');
    });
    test.each(CASES.map(c => [c.name, c]))('%s', (_name, c) => {
        const s = security(c);
        for (const actual of [s.getIssueDate(), s.getField(field_pb_1.FieldProto.ISSUE_DATE)]) {
            if (c.expected_issue_date === null) {
                expect(actual).toBeNull();
            }
            else {
                expect(actual).toBeInstanceOf(Date);
                expect(ymd(actual)).toBe(c.expected_issue_date);
            }
            if (actual instanceof Date)
                expect(ymd(actual)).not.toBe('1970-01-01');
        }
    });
});
//# sourceMappingURL=equity-first-trade-date.test.js.map