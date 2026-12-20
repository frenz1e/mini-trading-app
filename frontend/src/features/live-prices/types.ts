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

export interface LivePricesState {
  status: ConnectionStatus;
  // The latest price of every ticker a tick has come for, held now or not.
  // An update keeps the objects of the tickers it does not change.
  prices: ReadonlyMap<string, PricePoint>;
}

export interface LivePrices {
  store: StoreApi<LivePricesState>;
  // Opens the connection once; from then on Socket.IO reconnects by itself.
  connect(): void;
  // Holds the ticker, so that its ticks come, until the returned release is
  // called. Releasing twice changes nothing.
  hold(symbol: string): () => void;
}

// The part of Socket.IO's client socket the live prices use. The app's
// socket fits it without a cast, and a test's fake implements it.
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
