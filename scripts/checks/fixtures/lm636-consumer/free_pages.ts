// Consumer fixture for js-pack-consume.sh (LM-636): every call the /free
// pages make with an API key, imported from the installed package as
// ui-service does. Compiled, never run. Lives outside the npm package.
import {
  GrpcSecurityMetricFetcher,
  SecurityMetricService,
  SecurityService,
  ValuationService,
  type GrpcFetcherOptions,
} from '@fintekkers/ledger-models';
import { PriceSeriesBasisProto } from '@fintekkers/ledger-models/node/fintekkers/models/price/price_series_pb';
import type { PriceSeriesResponseProto } from '@fintekkers/ledger-models/node/fintekkers/requests/price/price_series_response_pb';
import type { CurveRequestProto } from '@fintekkers/ledger-models/node/fintekkers/requests/valuation/curve_request_pb';
import type { CurveResponseProto } from '@fintekkers/ledger-models/node/fintekkers/requests/valuation/curve_response_pb';
import type { PriceSeriesInputProto } from '@fintekkers/ledger-models/node/fintekkers/requests/valuation/price_series_input_pb';
import type { ValuationRequestProto } from '@fintekkers/ledger-models/node/fintekkers/requests/valuation/valuation_request_pb';
import type { ValuationResponseProto } from '@fintekkers/ledger-models/node/fintekkers/requests/valuation/valuation_response_pb';

const apiKey: string | undefined = process.env.FINTEKKERS_API_KEY;

export async function priceSeries(securityId: string): Promise<PriceSeriesResponseProto> {
  return new SecurityService(apiKey).getPriceSeries(
    securityId, [PriceSeriesBasisProto.RAW, PriceSeriesBasisProto.TOTAL_RETURN], '2026-01-02', new Date());
}

export async function valuation(request: ValuationRequestProto, input: PriceSeriesInputProto,
  curve: CurveRequestProto): Promise<[ValuationResponseProto, PriceSeriesResponseProto, CurveResponseProto]> {
  const service = new ValuationService(apiKey);
  return Promise.all([service.runValuation(request), service.runPriceSeries(input), service.runCurve(curve)]);
}

export function metrics(): [GrpcSecurityMetricFetcher, SecurityMetricService] {
  const options: GrpcFetcherOptions = { deadlineMs: 5000, apiKey };
  const fetcher = new GrpcSecurityMetricFetcher({ host: '127.0.0.1', port: 8083, plaintext: true }, options);
  return [fetcher, new SecurityMetricService({ apiKey })];
}
