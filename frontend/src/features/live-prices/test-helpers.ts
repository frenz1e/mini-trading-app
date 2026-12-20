// Helpers of the live prices' tests, imported by tests only.
import type { Subscription } from 'shared';

import { createLivePrices } from './create-live-prices';
import type { LivePricesSocket } from './types';

type SocketEvent = Parameters<LivePricesSocket['on']>[0];
type Listener = Parameters<LivePricesSocket['on']>[1];

interface Message {
  event: 'subscribe' | 'unsubscribe';
  symbols: string[];
}

// A socket the test drives by hand: it connects, drops, misses a ping and
// receives a message only when the test says so. Like Socket.IO's, it
// buffers what is emitted while it is not connected or its ping is overdue,
// and replays it on the next connect before it reports the connect.
export class FakeSocket implements LivePricesSocket {
  connected = false;
  pingExpired = false;
  connectCalls = 0;
  sendBuffer: Message[] = [];
  // Every message that went out, in order.
  readonly sent: Message[] = [];
  private readonly listeners = new Map<SocketEvent, Listener[]>();

  connect() {
    this.connectCalls += 1;
  }

  on(event: SocketEvent, listener: Listener) {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
  }

  emit(event: 'subscribe' | 'unsubscribe', { symbols }: Subscription) {
    if (this.connected && !this.pingExpired) {
      this.sent.push({ event, symbols });
    } else {
      this.sendBuffer.push({ event, symbols });
    }
  }

  open() {
    this.connected = true;
    this.pingExpired = false;
    this.sent.push(...this.sendBuffer);
    this.sendBuffer = [];
    this.fire('connect');
  }

  // Still connected, as Socket.IO reports until it notices the drop.
  expirePing() {
    this.pingExpired = true;
  }

  drop() {
    this.connected = false;
    this.fire('disconnect');
  }

  failToConnect() {
    this.fire('connect_error');
  }

  receive(message: unknown) {
    this.fire('tick', message);
  }

  private fire(event: SocketEvent, message?: unknown) {
    for (const listener of this.listeners.get(event) ?? []) {
      listener(message);
    }
  }
}

// A client of its own on a fake socket that has connected.
export function connectedClient() {
  const socket = new FakeSocket();
  const client = createLivePrices(socket);
  socket.open();
  return { socket, client };
}
