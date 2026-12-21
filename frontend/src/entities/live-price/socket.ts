import type { ClientToServerEvents, ServerToClientEvents } from 'shared';
import { io, type Socket } from 'socket.io-client';

import { createLivePrices } from './client';

// The app's one connection, for as long as the page is loaded. Importing this
// module opens nothing, so tests that render the layout open no connection:
// the app's entry, main.tsx, connects it. Why there:
// docs/stages/06-live-prices.md, "In development, an edit of the instance
// reloads the page".
//
// No URL: the page's own origin, where /api leads to the backend. The socket
// is typed by the contract's event maps, so passing it to the client makes
// tsc check that the events the client listens to are the contract's or
// Socket.IO's own, and that the events it emits are the contract's.
const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
  path: '/api/socket',
  transports: ['websocket'],
  autoConnect: false,
});

export const { subscribeToTicks, ...livePrices } = createLivePrices(socket);
