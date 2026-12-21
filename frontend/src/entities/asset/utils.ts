import { generatePath } from 'react-router';

// The address of an asset's detail, for the ticker as the answer has it.
// generatePath encodes it for the path and React Router decodes it back, so
// tickers such as BRK.B reach the detail as they are. The route that matches
// it is in app/routes.ts: keep in step.
export function assetPath(symbol: string): string {
  return generatePath('/assets/:symbol', { symbol });
}
