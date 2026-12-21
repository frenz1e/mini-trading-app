# Stage 6 · Live prices

The frontend receives the live ticks of Stage 5 and keeps the current price
of every asset a screen shows. The asset list and the asset detail build on
it. The contract's rules are in
[ARCHITECTURE.md](../ARCHITECTURE.md#the-contract); this document holds the
stage's scope and decisions.

## Scope

### The connection

- One Socket.IO connection per browser tab, WebSocket only, at
  `/api/socket/`. In development it goes through the Vite proxy, whose
  `/api` rule sets `ws`: without it Vite passes no WebSocket upgrade.
- The app's entry opens it once; importing a module never does. It lives as
  long as the app is loaded in the tab:
  - moving between screens keeps it and changes only the subscriptions;
  - a reload or another tab opens a new one.
- Its status is one of three:
  - `connecting` until the first connect;
  - `connected`;
  - `disconnected` after a drop or a failed attempt, until the next connect.
- Socket.IO reconnects by itself, with its defaults: unlimited attempts, a
  delay that starts at 1 s and doubles, each one varied by up to 50 % at
  random and capped at 5 s. The first attempt comes 0.5 to 1.5 s after a
  drop.
- A closed connection is seen at once: the backend stops or restarts, or the
  browser reports it is offline. `engine.io-client` does the latter, except
  on `localhost`.
- A silent loss is seen within 10 s: a sleeping laptop, a network that stops
  passing packets, a frozen server. The server pings every 5 s and the client
  waits 5 s more.

### Subscriptions

- A consumer holds a ticker while it is on screen and releases it when it
  leaves. Consumers never touch the socket.
- Each ticker has a set of holders, one per hold. Releasing twice changes
  nothing.
- The client keeps two sets of tickers: wanted, those with a holder, and
  sent, those this connection is subscribed to. After changes it sends only
  the difference: one `subscribe` with the added tickers and one
  `unsubscribe` with the removed ones.
- All the changes made in one task are sent together. Switching from the
  list to `AAPL` sends one `unsubscribe` without `AAPL`, and React's
  StrictMode remount sends nothing extra.
- While disconnected nothing is sent. Sent empties on a drop, and on connect
  everything wanted goes out in one `subscribe`. The server answers it with
  the latest tick of each ticker.
- A message sent just before a drop that Socket.IO has not yet noticed, such
  as right after a laptop wakes with its ping overdue, is not replayed after
  the reconnect: the client empties Socket.IO's send buffer on a drop.

### Ticks

- Every tick is parsed with its schema. One that fails is dropped and logged;
  the connection stays.
- A tick no later than the latest known price of its ticker, buffered or
  stored, changes nothing.
- Ticks wait in a buffer that holds the latest one per ticker. Once per
  animation frame the buffer goes into the store as one update.
- In a hidden tab there are no frames: the buffer holds at most one tick per
  ticker, and the first frame after the tab returns shows the latest prices.
- A ticker nobody holds keeps its last price in the store.

### The current price

- `useCurrentPrice(asset)` is what screens use. It holds the asset's ticker
  while mounted.
- It returns the later of two prices, by time: the asset's `price` at `asOf`
  from HTTP, or the latest tick.
- A component re-renders only when the price of its own ticker changes.

### The indicator

- In the header, next to the theme toggle. It shows only in `disconnected`:
  an icon and "Reconnecting…".
- It sits in a `role="status"` region that is always present, so screen
  readers announce it.
- Nothing is shown in `connecting` or `connected`.

### Development

- Editing a component keeps the connection: Fast Refresh replaces that
  component's module alone.
- Editing the module that holds the app's instance reloads the page: the old
  connection closes with the page and the new page opens one, so no second
  connection stays open. Why it reloads:
  [In development, an edit of the instance reloads the page](#in-development-an-edit-of-the-instance-reloads-the-page).

## Not in this stage

- Stage 7 · Asset list: the rows and their prices.
- Stage 8 · Asset detail:
  - the detail's price and the chart;
  - holders that get every tick, for the live candle;
  - fetching the history again after a reconnect.
- Stages 7 and 8, aligned in Stage 10:
  - how a price change is shown: its colours, its highlight and how they hold
    up under the jitter. The client gives only a price and its time;
  - how prices look while the connection is down.
- Stage 10 · Polish: the header on a phone while the indicator shows. Next
  to "Reconnecting…", "Mini Trading App" wraps onto two lines at 375 px, so
  the header shifts on every drop, and onto three at 320 px, where it spills
  out of the header.
- A disconnect started by the server (`io server disconnect`), after which
  Socket.IO does not reconnect: the server never sends one, and on close it
  ends the transport, after which the client reconnects.
- Updating prices less often than the frame rate. It is not needed; when it
  is, the moment the buffer goes into the store is decided in one place.
- Long polling, and serving the built frontend: as in Stage 5.

## Decisions

### One connection per tab, a module-level instance

The logic is a factory that takes the socket. The entity creates the
app's one instance at module level, on the app's socket, which
`shared/api` creates with `autoConnect: false`, and the app's entry
connects it. The backend works the
same way: `createSimulatedMarket` is tested on its own, and `server.ts`
creates and starts the market.

Tests build their own instance on a fake socket. The tests of hooks and
components use the app's instance, which never connects, and set its store
directly.

Rejected:

- A React context with a provider: it allows several instances that the
  app never needs, code outside React (loaders, query callbacks) cannot
  reach it, and it adds a provider and a hook.
- A socket that connects on import: any test that renders the layout would
  open a connection.

### The client sees the socket through a narrow interface

The client depends on the events it listens to and sends, not on Socket.IO's
whole `Socket` type. The real socket fits that interface without a cast,
which `tsc` confirms, and the tests' fake implements it. Rejected: the whole
`Socket` type, which a fake cannot implement without casts.

Each method of the interface has one signature. TypeScript checks a generic
method, as Socket.IO's `on` is, against overloads with its type parameters
erased to `any`, so an `on` with overloads would accept any event name: a
renamed `tick` in the contract would compile and the app would get no
prices.

### A set of holders per ticker, reconciled with the server

The client compares wanted with sent and sends only the difference. Every
case follows from one rule: the server knows exactly what the screens need
now. Stage 8 gives a holder a callback for every tick without adding a
second structure.

Socket.IO also buffers a message whenever its ping is overdue, before it
reports the drop, and replays the buffer on the next connect before the
client syncs. A replayed `subscribe` of a ticker released in between would
stay on the server, since sent no longer holds it. So on a drop the client
empties that buffer, the socket's public `sendBuffer`, and the rule holds.

Rejected:

- A count per ticker: releasing twice would unsubscribe a ticker that
  another consumer still holds, and Stage 8 would need a second structure
  for its callbacks.
- A message on every change:
  - switching from the list to the detail sends over 100 messages and leaves
    and rejoins a ticker that stays;
  - Socket.IO queues messages while disconnected and replays them after the
    reconnect.
- Every asset subscribed for the connection's lifetime: 700 ticks a second on a
  detail page that needs 7, and it does not scale past the 100.

### Changes are sent in a microtask

React runs the effects of one commit in one synchronous pass, so a microtask
sees their net result. A microtask runs right after that pass, with no delay,
in a hidden tab too.

Correctness comes from the reconcile; merging only cuts the number of
messages. If React ever splits an update over tasks, two messages go
instead of one, and the subscriptions stay right.

Rejected:

- A timer: it adds a delay, and a background tab stretches it to a second
  or more.
- An animation frame: there are none in a hidden tab.

### The latest tick per ticker, into the store once per frame

About 700 ticks a second arrive; a screen paints 60 or 120 times a second.
An asset's ticks come at least 100 ms apart, so a frame rarely holds two of
one asset: no visible change is lost, and about 12 updates become one.

Rejected:

- A store update per tick: about 700 renders a second, most never painted.
- A fixed timer: out of step with the screen.
- A timer next to the frame for hidden tabs, as Stage 4 sketched: nothing is
  painted there, and the buffer stays bounded.

### Prices in a Zustand store, read by selectors

- The client owns a vanilla Zustand store with the connection's status and
  the latest price of each ticker. From Stage 7 it also keeps, with each
  latest price, the earlier price that differs from it, and its time:
  [stages/07-asset-list.md](stages/07-asset-list.md#the-store-keeps-the-previous-price).
- Components read it with `useStore` and a selector. Zustand reads through
  `useSyncExternalStore`, so every component reads the same value in one
  render.
- An update keeps the objects of unchanged tickers, so only the components
  whose ticker changed re-render.
- HTTP answers stay in TanStack Query. They meet the store only in
  `useCurrentPrice`, by time, and are never copied into it.

Rejected:

- Callbacks into each component's state:
  - a consumer that mounts later sees no price until the next tick, since
    the server sends the latest tick only for a ticker the connection adds;
  - about 700 renders a second;
  - a copy of the price in every component.
- A store of our own on `useSyncExternalStore`: the tech stack chose
  Zustand, and Stage 9 needs its `persist`.
- Ticks through TanStack Query: it caches requests, not streams.

### A heartbeat of 5 s and 5 s

The server sends a ping every 5 s and waits 5 s for the pong; the client
closes a connection that has not received a ping for 10 s. A ping and a pong
are a few bytes every 5 s per connection, nothing next to the ticks.

A side effect: the server drops a tab frozen for about 10 s or more, such as
a phone's background tab or a paused debugger. The tab reconnects when it
wakes, and the indicator flashes.

Rejected:

- Socket.IO's defaults, 25 s and 20 s: up to 45 s of frozen prices that look
  live.
- A client watchdog on the ticks: silent when nothing is subscribed, and a
  timer of our own where Socket.IO has one.

### The indicator shows only a problem

Rejected: a "Live" mark while connected. It is noise in the header, and the
indicator's job is to show a loss.

### In development, an edit of the instance reloads the page

Vite passes an edit from a module on to the modules that import it, until
it reaches one that accepts it. A component accepts its own edits. The
entry, `main.tsx`, accepts none and nothing imports it, so an edit that
reaches it reloads the page. The entry imports the app's instance to connect
it, so an edit of the instance reaches the entry, whichever components
import the instance as well, and the page reloads. No code of ours handles
hot replacement.

This holds only while the entry connects the instance. Were the connect
moved into a component, the edit would stop at that component: Vite would
replace the instance's module without a reload, the new instance would
connect, and the old one would stay open — a second connection. Such a move
needs, in the same change, a hot-replacement handler that closes the old
connection.

Rejected: an `import.meta.hot.dispose` handler now. The page reloads
instead of replacing the module, so the handler would never run.

### New packages

- `zustand` 5.1.0, a dependency of `frontend`.
- `socket.io-client` 4.8.4, a dependency of `frontend`. It moves to the pnpm
  catalog, shared with the backend's development dependency, so both use one
  version.

## How to verify

Tests:

1. A tick that passes its schema reaches the store. One that fails is dropped
   and logged, and the next valid one passes.
2. Ticks within one frame make one store update with the latest price of each
   ticker. A component re-renders only when its own ticker's price changes.
3. A tick no later than the latest known price changes nothing, whether
   buffered or stored.
4. `useCurrentPrice` returns the later of the HTTP price and the tick, and
   holds its ticker while mounted.
5. Two holders of one ticker send one `subscribe`. The first release sends
   nothing, the last sends `unsubscribe`, and releasing twice sends nothing
   more.
6. The changes of one task go out as one `subscribe` and one `unsubscribe`.
   A StrictMode remount sends nothing extra, and switching from the list to
   `AAPL` leaves `AAPL` subscribed.
7. While disconnected nothing is sent, and a drop empties Socket.IO's send
   buffer. On connect everything wanted goes out in one `subscribe`.
8. The status goes from `connecting` to `connected`, to `disconnected` on a
   drop and on a failed first connect, and back to `connected`. The
   indicator shows only in `disconnected`, inside a status region.
9. `backend`: the socket's handshake announces a ping interval and a ping
   timeout of 5 s each.
10. `frontend`: the layout renders the indicator, and the tests open no
    connection.

Live, by the main session and the browser check:

- The socket works through the dev proxy.
- Through the app's own module in development, subscribe to all 100 assets:
  - every asset gets at least 5 ticks a second;
  - the store updates at most once per frame;
  - there are no long tasks.
- Stop the backend: the indicator shows at once. Start it again: the
  indicator goes and the subscriptions are restored.
- Freeze the backend with `kill -STOP`: the indicator shows within 10 s.
  After `kill -CONT` the connection recovers.
- Edit the module of the app's instance while the app runs: the page
  reloads, and the backend has one connection from the tab.

`pnpm check` passes.
