import * as z from 'zod';

import { priceSchema, symbolSchema, timestampSchema } from './values';

// The socket event `tick`: a new price of an asset. Its rules:
// docs/ARCHITECTURE.md, "Ticks".
export const tickSchema = z.object({
  symbol: symbolSchema,
  price: priceSchema,
  time: timestampSchema,
});

export type Tick = z.infer<typeof tickSchema>;

// The socket events `subscribe` and `unsubscribe`: the assets whose ticks a
// client starts or stops receiving. Their rules: docs/ARCHITECTURE.md,
// "Subscriptions".
export const subscriptionSchema = z.object({
  symbols: z.array(symbolSchema),
});

export type Subscription = z.infer<typeof subscriptionSchema>;

// The socket's event maps, the type parameters of Socket.IO's `Server` and of
// the client's `Socket`.

// The events the server sends.
export interface ServerToClientEvents {
  tick: (tick: Tick) => void;
}

// The events a client sends.
export interface ClientToServerEvents {
  subscribe: (subscription: Subscription) => void;
  unsubscribe: (subscription: Subscription) => void;
}
