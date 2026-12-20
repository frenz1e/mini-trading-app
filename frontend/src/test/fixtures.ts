// Data of the contract's shapes for the tests, imported by tests only.
import type { Asset } from 'shared';

export function fakeAsset(symbol: string, overrides?: Partial<Asset>): Asset {
  return {
    symbol,
    name: `${symbol} Inc.`,
    currency: 'USD',
    price: 100,
    asOf: 1_000,
    ...overrides,
  };
}
