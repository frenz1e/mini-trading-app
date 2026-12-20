# Stage 2 · Contract

The contract between the frontend and the backend: its shapes as schemas in
`shared`, its rules in [ARCHITECTURE.md](../ARCHITECTURE.md#the-contract).
Nothing serves or uses it yet.

## Scope

- Schemas in `shared` for:
  - an asset: its ticker `symbol`, `name`, `currency`, current `price` and the
    time of that price, `asOf`;
  - the asset list, `GET /api/assets`: `{ assets }`;
  - one asset, `GET /api/assets/:symbol`: the asset itself;
  - the period, `1D`, `1W`, `1M`, `3M`, `1Y` in this order, and the history
    query `{ period }`;
  - the price history, `GET /api/assets/:symbol/history?period=`:
    `{ interval, asOf, candles }`, at least one candle, a candle being
    `{ time, open, high, low, close }`;
  - a tick, `{ symbol, price, time }`, which the server sends as the socket
    event `tick`;
  - a subscription, `{ symbols }`, which the client sends as the socket events
    `subscribe` and `unsubscribe`;
  - the socket's event maps, as types that Socket.IO's server and client take;
  - the error body, `{ error: { code, message } }`, and its codes:
    `ASSET_NOT_FOUND`, `NOT_FOUND`, `INVALID_REQUEST`, `INTERNAL_ERROR`.
- Values:
  - ticker and name: non-empty strings;
  - currency: three uppercase letters, the form of an ISO 4217 code that
    `Intl.NumberFormat` accepts;
  - prices: positive numbers;
  - times (`time`, `asOf`): non-negative integers, Unix milliseconds;
  - `interval`: a positive integer, milliseconds;
  - the error message: a string.
- ESLint's `no-restricted-syntax` forbids in `shared/src` what the conversion
  to JSON Schema loses: the refinements `.refine`, `.superRefine` and
  `.check`, the transforms `.transform` and `z.preprocess`, and the overwrites
  `.overwrite`, `.trim`, `.toLowerCase`, `.toUpperCase` and `.normalize`.
- The rules the schemas don't show go into
  [ARCHITECTURE.md](../ARCHITECTURE.md#the-contract): the addresses and their
  errors, values, candles, the current price, ticks, subscriptions, the checks
  at the boundary.
- The health schema stays as it is.
- No code in the frontend or the backend changes: nothing imports the new
  schemas yet.

## Not in this stage

- Serving the contract:
  - the price simulation — how long each period is, its interval, where the
    candles start, how often ticks come: Stage 4 · Price simulation;
  - the function that applies a tick to the last candle: written in `shared`
    by the first stage that needs it, Stage 4 for the backend's current candle
    or Stage 8 for the chart's live one;
  - the routes, the socket server, the error handler that turns Fastify's own
    errors into the error body, and how Fastify checks requests and replies
    against the schemas: Stage 5 · Market API.
- Using the contract:
  - the socket client, reconnecting, WebSockets through the `/api` proxy:
    Stage 6 · Live prices;
  - the list: Stage 7 · Asset list;
  - the candle chart and how it follows the ticks: Stage 8 · Asset detail.
- Pagination, search, a version in the address, ticks in batches: not needed
  now, and the structure may change freely while the backend is simulated.

## Decisions

### One asset has its own address

The detail page asks for its asset by ticker. It does not depend on the list
being complete, and "not found" is a 404 with `ASSET_NOT_FOUND`. Rejected:
taking the asset from the list — the detail page would break once the list is
split into pages or searched.

### History in candles

The history is OHLC candles: a line can be drawn from the closes, but candles
cannot be drawn from points.

### The client builds the live candle from ticks

A live update is a tick: the new price and its time. The client applies the
ticks to the last candle of the history by the rule in ARCHITECTURE.md, and the
backend builds its own current candle by the same rule, so both sides share one
function.

Rejected: streaming live candles for the period on screen. One subscription
per asset serves both the list and the chart; candles per period would add a
second kind of subscription, while a candle is built from ticks in a few lines.

### `asOf`, and old ticks are ignored

The history says up to which tick it was built (`asOf`), and a client ignores
a tick that is not later than that. Without this, a tick the history already
includes, such as the latest tick that the server sends again on subscribe,
would set the close of the last candle back to an older price.

### An asset's price carries its time

The current price comes over HTTP, in the list, in one asset and in the
history, and over the socket, in ticks. Each carries its time, so the client
keeps the latest price by one rule, whatever its source.

For example: a tick of 100 arrives at 12:00:00, the socket drops, and at
12:00:30 the list is fetched again with 107. Without `asOf` the client cannot
tell that 107 is newer than the tick. Rejected:

- "a tick beats any snapshot": it keeps the 100 above;
- "the last to arrive wins": an answer built before a tick but delivered after
  it shows the older price until the next tick.

### An asset has a currency

Each asset carries its currency, and the frontend formats its prices by it:
assets in other currencies are new data, not a rework. So the price schema
does not fix two decimals: the minor unit depends on the currency, and the
server rounds to it.

### Errors carry a code

Every error of `/api` has one body with a code. The frontend tells "no such
asset" from "no such route", both 404, and picks the text it shows by the
code; the message is for developers. The codes are a closed list: a body with
an unknown code fails the schema and is shown as a general error, as an
unknown code would be anyway.

### Schemas the backend can hand to Fastify

The schemas use no refinements, transforms, preprocessing or overwrites, so
they convert to draft-07 JSON Schema exactly. ESLint forbids them in
`shared/src`, because the conversion test cannot: `z.toJSONSchema` throws on
a transform but drops the others without a warning. A ticker written as
`z.string().trim()`, for example, would be trimmed by the frontend and not by
Fastify. Whether Fastify keeps validating and serializing
by the converted schemas, as the health route does, or a Zod type provider
replaces that, is for Stage 5; both work with such schemas. Rules that need
more than a shape are written in ARCHITECTURE.md and checked by the tests of
the stages that serve them.

### Rejected

- A line of points (time, price): no candles.
- Volume in candles and ticks: no screen shows it. It comes with a volume
  chart, if one is added.
- A `5Y` period: a year of history is enough.
- Prices in integer minor units or as decimal strings: the app does no money
  arithmetic, and the chart and `Intl.NumberFormat` take numbers.
- Times as ISO strings: every point would need parsing, and the chart takes
  numbers.
- Candles aligned to the Unix epoch as a rule: the client needs only
  contiguous candles and their interval; where they start is Stage 4's choice.
- Sending every tick to every client: the tech stack chose per-asset
  subscriptions.
- Rules for changing the contract without breaking clients, and a version in
  the address: while the backend is simulated and ships with the frontend, the
  structure may change freely.
- An id apart from the ticker: there is one market, and its tickers are
  unique; if that changes, the structure changes with it.
- A library that types the client and the server from one description of the
  routes (ts-rest, oRPC): a new dependency that covers HTTP only, while half of
  the contract is the socket.

## How to verify

Tests in `shared`:

1. Assets: a valid asset list and a valid asset pass; a missing name, a price
   of 0 or below, the currency `usd`, an empty ticker and a missing or
   fractional `asOf` fail.
2. History: a valid history passes; no candles, a fractional time and an
   interval of 0 fail. The query takes every period and rejects `5Y`, `2D` and
   a missing period.
3. Live: a valid tick and a valid subscription pass, an empty subscription
   included; a price of 0, a fractional time and a missing time fail.
4. Errors: the error body passes with every code and fails with an unknown
   one.
5. An unknown field in an answer is dropped, not rejected.
6. Every schema the backend will hand to Fastify — the answers, the history
   query and the error body — converts to draft-07 JSON Schema.

ESLint reports each method it forbids in a file in `shared/src`: `.refine`,
`.superRefine`, `.check`, `.transform`, `z.preprocess`, `.overwrite`,
`.trim`, `.toLowerCase`, `.toUpperCase` and `.normalize`.

`pnpm check` passes. No browser check: nothing visible changes.
