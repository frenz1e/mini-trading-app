import type { Candle, Period, PriceHistoryResponse, Stock, Tick } from 'shared';

// Gets every live tick. It must not throw: the exception leaves `advance`,
// and the remaining listeners and stocks are skipped for that call.
export type TickListener = (tick: Tick) => void;

// The one interface HTTP and the socket read the market through, in the
// shapes of the shared schemas: docs/ARCHITECTURE.md, "Backend: the domain
// apart from the transport". It answers at once, from memory. A ticker
// matches exactly.
export interface MarketDataSource {
  // Every stock, with its current price: the price and the time of its latest
  // tick.
  getStocks(): Stock[];
  // The stock with this ticker, or undefined when the market has none.
  getStock(symbol: string): Stock | undefined;
  // The history of a stock for a period, or undefined when the market has no
  // such stock. Its `asOf` is the stock's `asOf`, and the close of its last
  // candle the stock's price. The candles are a copy: changing them does not
  // change the market's own.
  getHistory(symbol: string, period: Period): PriceHistoryResponse | undefined;
  // Calls the listener with every live tick of every stock, one tick at a
  // time, each stock's in time order. Returns the function that removes it.
  addTickListener(listener: TickListener): () => void;
}

// The simulated market: a market data source that moves only when it is
// advanced, by hand or by its timer.
export interface SimulatedMarket extends MarketDataSource {
  // Produces every tick due up to `to`, a time in whole Unix milliseconds,
  // and sends each to the listeners. A time not later than a stock's latest
  // tick produces nothing for it.
  advance(to: number): void;
  // Starts the timer that keeps advancing the market to the current time.
  // Returns the function that stops it.
  start(): () => void;
}

// A stock the market trades, as it stands before the market starts.
export interface StockListing {
  symbol: string;
  name: string;
  // An ISO 4217 code.
  currency: string;
  // The price the stock starts at, in its currency.
  referencePrice: number;
  // The annual volatility of the stock's log price: 0.25 for 25% a year.
  volatility: number;
}

// The candles of a stock in every period, oldest first.
export type StockHistory = Record<Period, Candle[]>;
