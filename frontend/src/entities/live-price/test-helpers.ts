// Helpers of the live prices' tests, imported by tests only.
import { FakeSocket } from '@/test/fake-socket';

import { createLivePrices } from './live-prices';

// A client of its own on a fake socket that has connected.
export function connectedClient() {
  const socket = new FakeSocket();
  const client = createLivePrices(socket);
  socket.open();
  return { socket, client };
}
