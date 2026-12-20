import type { Asset, Candle, Period, PriceHistoryResponse, Tick } from 'shared';

// Gets every live tick. It must not throw: the exception leaves `advance`,
// and the remaining listeners and assets are skipped for that call.
export type TickListener = (tick: Tick) => void;

// The one interface HTTP and the socket read the market through, in the
// shapes of the shared schemas: docs/ARCHITECTURE.md, "Backend: the domain
// apart from the transport". It answers at once, from memory. A ticker
// matches exactly.
export interface MarketDataSource {
  // Every asset, with its current price: the price and the time of its latest
  // tick.
  getAssets(): Asset[];
  // The asset with this ticker, or undefined when the market has none.
  getAsset(symbol: string): Asset | undefined;
  // The history of an asset for a period, or undefined when the market has no
  // such asset. Its `asOf` is the asset's `asOf`, and the close of its last
  // candle the asset's price. The candles are a copy: changing them does not
  // change the market's own.
  getHistory(symbol: string, period: Period): PriceHistoryResponse | undefined;
  // Calls the listener with every live tick of every asset, one tick at a
  // time, each asset's in time order. Returns the function that removes it.
  addTickListener(listener: TickListener): () => void;
}

// The simulated market: a market data source that moves only when it is
// advanced, by hand or by its timer.
export interface SimulatedMarket extends MarketDataSource {
  // Produces every tick due up to `to`, a time in whole Unix milliseconds,
  // and sends each to the listeners. A time not later than an asset's latest
  // tick produces nothing for it.
  advance(to: number): void;
  // Starts the timer that keeps advancing the market to the current time.
  // Returns the function that stops it.
  start(): () => void;
}

// An asset the market trades, as it stands before the market starts.
export interface AssetListing {
  symbol: string;
  name: string;
  // An ISO 4217 code.
  currency: string;
  // The price the asset starts at, in its currency.
  referencePrice: number;
  // The annual volatility of the asset's log price: 0.25 for 25% a year.
  volatility: number;
}

// The candles of an asset in every period, oldest first.
export type AssetHistory = Record<Period, Candle[]>;
