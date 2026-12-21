import type { Subscription } from 'shared';
import type { StoreApi } from 'zustand/vanilla';

// `connecting` until the first connect; `disconnected` after a drop or a
// failed attempt, until the next connect.
export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

// A price and its time, in Unix milliseconds by the server's clock.
export interface PricePoint {
  price: number;
  time: number;
}

// A ticker's latest tick, and the latest earlier point of the ticker whose
// price differs from it: none until a tick brings a price other than the
// stored one. docs/ARCHITECTURE.md, "The current price".
export interface LatestTick extends PricePoint {
  previous?: PricePoint;
}

export interface LivePricesState {
  status: ConnectionStatus;
  // The latest tick of every ticker a tick has come for, held now or not.
  // An update keeps the objects of the tickers it does not change.
  prices: ReadonlyMap<string, LatestTick>;
}

// An asset's current price and its time, and its previous price: the latest
// earlier price the client knows that differs from the current one, if it
// knows one.
export interface CurrentPrice {
  price: number;
  time: number;
  previousPrice?: number;
}

// Gets the ticks of a held ticker. It must not throw: the socket's handler
// calls it, and would stop at the exception.
export type TickListener = (tick: PricePoint) => void;

export interface LivePrices {
  store: StoreApi<LivePricesState>;
  // Opens the connection once; from then on Socket.IO reconnects by itself.
  connect(): void;
  // Holds the ticker until the returned release is called.
  hold(symbol: string): () => void;
  // Each subscriber gets every accepted tick, independently of the store's
  // publication interval. A disconnect means that ticks may be missing.
  subscribeToTicks: (
    symbol: string,
    onTick: TickListener,
    onDisconnect?: () => void,
  ) => {
    // Resolves with the ticker's first tick since the subscribe, a repeated
    // one included, as it proves the subscription; at once while its ticks
    // flow. After a drop it waits for the new connection's tick. Only the
    // signal ends it otherwise, with its reason: an unsubscribe does not.
    waitUntilReady(signal: AbortSignal): Promise<void>;
    unsubscribe(): void;
  };
}

// The part of Socket.IO's client socket the live prices use. The app's
// socket fits it without a cast, and so does the tests' fake, by its shape:
// tsc checks it where a test builds a client on it.
export interface LivePricesSocket {
  readonly connected: boolean;
  // Socket.IO's own buffer of what was emitted while it was not connected or
  // its ping was overdue, replayed on the next connect. The client only
  // empties it.
  sendBuffer: unknown[];
  connect(): void;
  // One signature, not overloads: against overloads TypeScript checks
  // Socket.IO's generic `on` with its event name erased, so only one
  // signature makes tsc reject an event the contract does not have. A
  // listener takes the message as `unknown`: the client parses a tick with
  // its schema, whatever the socket's types say.
  on(
    event: 'connect' | 'disconnect' | 'connect_error' | 'tick',
    listener: (message?: unknown) => void,
  ): void;
  emit(event: 'subscribe' | 'unsubscribe', subscription: Subscription): void;
}
