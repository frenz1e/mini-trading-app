# Stage 5 · Market API

The backend serves the simulated market of Stage 4 by the contract of
Stage 2: the assets and their histories over HTTP, the live ticks over the
socket. The contract's rules are in
[ARCHITECTURE.md](../ARCHITECTURE.md#the-contract); this document holds the
stage's scope and decisions. The frontend starts using it in Stage 6.

## Scope

### HTTP

- `GET /api/assets`: every asset with its current price, `{ assets }`, in
  the market's order.
- `GET /api/assets/:symbol`: one asset. `BRK.B` is an asset; `brk.b` and an
  unknown ticker answer 404 `ASSET_NOT_FOUND`; an empty ticker answers 400
  `INVALID_REQUEST`.
- `GET /api/assets/:symbol/history?period=`: the period's history as
  Stage 4 builds it. An unknown ticker answers 404 `ASSET_NOT_FOUND`; a
  missing period, `5Y`, `1d` or a period given twice answers 400
  `INVALID_REQUEST`.
- The request is checked before the lookup, so an unknown ticker with a
  wrong period answers 400. An unknown query parameter is dropped:
  `?period=1D&x=1` is the history of 1D.
- Every answer is the market at the request: an asset's price and `asOf`
  are its latest tick, and a history's last candle closes at that price.
- `GET /api/health` stays as it is.

### Errors

As ARCHITECTURE.md, "Errors", describes:

- 400 `INVALID_REQUEST`: a request that fails its schema, with Fastify's
  validation report as the message, and every other 4xx of Fastify's own —
  a malformed address such as `%E0`, a ticker over Fastify's limit of 100
  characters, a JSON body it cannot parse.
- 404 `NOT_FOUND`: an address or a method with no route.
- 500 `INTERNAL_ERROR`: any other failure, with a general message; the error
  goes to the server's log.
- A request that arrives while the server closes is answered by its route.

### The socket

- Socket.IO at `/api/socket/`, on the HTTP server's port, WebSocket only.
  `/api/socket` without the slash answers 404 `NOT_FOUND`.
- `subscribe` adds the known tickers the connection lacks and sends each
  one's latest tick at once, then its new ticks in time order. A ticker
  already subscribed, or given twice, changes nothing; `unsubscribe` stops
  the ticks it names; an unknown ticker is ignored.
- A message that fails its schema — no payload, `{ symbols: 'AAPL' }`, an
  empty ticker — is ignored as a whole and logged; the connection stays.
- Subscriptions belong to the connection and end with it; missed ticks are
  not sent again; two connections are independent.

### Starting and stopping

- On start the backend generates the market, which takes up to about a
  second, starts its timer, then listens.
- On `SIGINT`, `SIGTERM` or a `tsx watch` restart the timer stops, the
  socket's connections close, and the server closes with clients connected.

## Not in this stage

- The frontend, apart from the rename to `asset`: Stage 6 · Live prices. It
  adds the socket client, WebSocket only; WebSockets through the dev proxy;
  one connection shared by the screens, which counts who still needs an
  asset before it unsubscribes; Socket.IO's heartbeat, if the indicator of a
  lost connection needs it tuned; a shared catalog version of
  `socket.io-client`.
- More than one backend process: one process is one market.
- Authentication, rate limits, CORS, API documentation, pagination and
  search: not in the product.

## Decisions

### The tradable thing is named `asset`

Crypto may come later, so the app calls the tradable thing `asset`
everywhere: the contract, the simulator, the frontend and the docs. Nothing
is pushed yet, so the rename costs nothing now. The routes stay nested, the
ticker in the path; the socket names the ticker and stays as it is.
Rejected: `instruments`, rare in market data APIs; `market-data` and
`market`, which name a kind of data or the whole market, not one thing;
`symbols` and `tickers`, which name the id, already `symbol`; `securities`,
which excludes crypto.

### Fastify checks requests and serializes answers by the shared schemas

Each route hands Fastify its shared schemas as draft-07 JSON Schema: Ajv
validates the parameters and the query, and the serializer drops unknown
fields of the answer. Ajv's defaults give the contract's behaviour: an
unknown query parameter is removed, a parameter given twice fails. A route's
types are the inferred types of the same schemas, and the tests parse every
answer with its schema, which catches a wrong pair. Rejected:
`fastify-type-provider-zod`, which needs `@fastify/swagger` and
`openapi-types` as peers for an API with no documentation.

### The parameters have a schema in `shared`

`{ symbol }` has a shared schema built from the ticker's. Fastify matches
`/api/assets/` with an empty ticker, which fails it and answers 400, like a
wrong period. Rejected: 404 `ASSET_NOT_FOUND`, since an empty string is not a
ticker.

### One error handler and one "not found" handler for the whole server

The backend serves only `/api`, so both handlers are the whole server's and
every error body is built in one place. The error handler is Fastify's
`frameworkErrors` too, for the errors it meets while routing. A request
Node's HTTP parser rejects keeps Fastify's own answer: the frontend never
sends one, and the error body there means writing HTTP by hand. Fastify's
503 while closing is off: it bypasses the error handler, and its load
shedding is for a server behind a balancer.

### Socket.IO runs on Fastify's own HTTP server

Socket.IO is attached to the server Fastify creates and is built and closed
with the app, in the order ARCHITECTURE.md describes. It does not serve the
client script. Rejected: `fastify-socket.io`, whose peer is Fastify 4;
`@fastify/websocket` with a protocol of our own, since the tech stack chose
Socket.IO.

### WebSocket only

With `BACKEND_HOST=localhost` Fastify listens on every address `localhost`
resolves to, one server per address, and only the first has Socket.IO; the
others pass on WebSocket upgrades alone. So long-polling would fail on the
second address, while WebSocket works on all. Every browser the app targets
has WebSockets, and the frontend shares the API's origin, so long-polling is
refused. Rejected: a server factory that routes Socket.IO's path on every
server, rebuilding Socket.IO's own routing for a transport the app does not
need; listening on one address, which is the environment's choice.

### Subscriptions are Socket.IO rooms

One room per known ticker, and one tick listener on the market that sends
each tick to its room, so a tick is encoded once. Unknown tickers never
become rooms, and Socket.IO's 1 MB limit bounds a message. A message that
fails its schema is logged with the number of its issues and the first one:
a 1 MB message may hold hundreds of thousands. The market advances
synchronously, so no tick comes between joining a room and the latest tick
sent on subscribe. Rejected: a listener per connection, which keeps by hand
what rooms keep and runs every listener on each of about 700 ticks a second.

### Every tick is delivered, none is replayed

No `volatile` sends, which drop ticks while the transport is busy; no
connection state recovery, since the client fetches the history again after
a reconnect; no compression, since a tick is about 60 bytes.

### New packages

`socket.io` 4.8.4, a dependency of the backend, kept external in its bundle;
`socket.io-client` 4.8.4, a development dependency for the backend's tests.

## How to verify

Tests:

1. `shared`: the parameters' schema converts to draft-07 JSON Schema.
2. The list: 200, passes the schema, every asset with its price and `asOf`.
3. One asset: `BRK.B` answers 200; `brk.b` and an unknown ticker 404
   `ASSET_NOT_FOUND`; an empty ticker 400.
4. History: every period answers 200 with Stage 4's interval and number of
   candles, its `asOf` and last close the asset's, also after the market
   advances. An unknown ticker answers 404; a missing period, `5Y`, `1d`, a
   period given twice and an unknown ticker with `5Y` answer 400;
   `?period=1D&x=1` answers 200.
5. Errors: an unknown address and a method with no route answer 404
   `NOT_FOUND`; a malformed address, a ticker over 100 characters and a body
   Fastify cannot parse 400; a source that throws 500 without its message.
   Every error passes the error schema.
6. Subscribe: a client subscribed to two assets gets their latest ticks at
   once, then their ticks and no others, each passing the tick schema, in
   strictly increasing time per asset.
7. Repeats: subscribing again, or a ticker twice in one message, sends no
   extra tick; unsubscribing stops the ticks; unsubscribing from an asset
   not subscribed changes nothing.
8. A message that fails its schema and an unknown ticker get no tick and no
   error, and the connection then subscribes as usual.
9. Two clients get the ticks of their own subscriptions only; a client that
   connects again gets no ticks until it subscribes.
10. The app closes with two clients connected; a request during the close
    is answered by its route.
11. Long-polling cannot connect; on `localhost` a WebSocket client works on
    `::1` and `127.0.0.1`.
12. `frontend`: `/` is headed "Assets", `/assets/AAPL` and `/assets/BRK.B`
    by the ticker; "Page not found" and the error page link to the list with
    "Go to the asset list".

Live, by the main session: the built backend's routes and errors with
`curl`; a socket script on each address of `localhost`, which gets at least
5 ticks a second of every asset in time order while long-polling is
refused; `SIGINT` with a client connected stops the server at once. In the
browser, the frontend's pages at their addresses.

`pnpm check` passes.
