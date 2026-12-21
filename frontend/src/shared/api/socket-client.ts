import type { ClientToServerEvents, ServerToClientEvents } from 'shared';
import { io, type Socket } from 'socket.io-client';

// The app's one socket to the backend, for as long as the page is loaded.
// Importing this module opens nothing: `autoConnect` is off, and whoever
// owns the connection connects it.
//
// No URL: the page's own origin, where /api leads to the backend. The socket
// is typed by the contract's event maps, so tsc checks that the events its
// users listen to are the contract's or Socket.IO's own, and that the events
// they emit are the contract's.
export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
  path: '/api/socket',
  transports: ['websocket'],
  autoConnect: false,
});
