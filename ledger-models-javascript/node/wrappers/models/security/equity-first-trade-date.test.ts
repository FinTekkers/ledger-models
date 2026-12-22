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
import * as fs from 'fs';
import * as path from 'path';
import Security from './security';
import { BondDetailsProto, EquityDetailsProto, SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import { FieldProto } from '../../../fintekkers/models/position/field_pb';

const ROOT = path.resolve(__dirname, '../../../../..');
const FIXTURE = path.join(ROOT, 'ledger-models-protos/fixtures/equity_first_trade_date_golden_cases.json');

type GoldenCase = {
  name: string;
  ticker: string;
  first_trade_date: string | null;
  bond_issue_date: string | null;
  expected_issue_date: string | null;
};

const CASES: GoldenCase[] = JSON.parse(fs.readFileSync(FIXTURE, 'utf-8')).cases;

function localDate(iso: string): LocalDateProto {
  const [y, m, d] = iso.split('-').map(Number);
  return new LocalDateProto().setYear(y).setMonth(m).setDay(d);
}

function ymd(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function security(c: GoldenCase): Security {
  const p = new SecurityProto();
  p.setProductType(ProductTypeProto.COMMON_STOCK);
  p.setIssuerName(c.ticker);
  const equity = new EquityDetailsProto();
  if (c.first_trade_date !== null) equity.setFirstTradeDate(localDate(c.first_trade_date));
  p.setEquityDetails(equity);
  if (c.bond_issue_date !== null) p.setBondDetails(new BondDetailsProto().setIssueDate(localDate(c.bond_issue_date)));
  return new Security(p);
}

describe('Equity first_trade_date (LM-633)', () => {
  test('the fixture has 3 cases, including aapl_ipo', () => {
    expect(CASES).toHaveLength(3);
    const aapl = CASES.filter(c => c.name === 'aapl_ipo');
    expect(aapl).toHaveLength(1);
    expect(aapl[0].first_trade_date).toBe('1980-12-12');
    expect(aapl[0].expected_issue_date).toBe('1980-12-12');
  });

  test.each(CASES.map(c => [c.name, c] as [string, GoldenCase]))('%s', (_name, c) => {
    const s = security(c);
    for (const actual of [s.getIssueDate(), s.getField(FieldProto.ISSUE_DATE)]) {
      if (c.expected_issue_date === null) {
        expect(actual).toBeNull();
      } else {
        expect(actual).toBeInstanceOf(Date);
        expect(ymd(actual as Date)).toBe(c.expected_issue_date);
      }
      if (actual instanceof Date) expect(ymd(actual)).not.toBe('1970-01-01');
    }
  });
});
