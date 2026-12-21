# Mini Trading App — Architecture

How the app is built, in what the code alone doesn't show: the rules that hold
across folders and packages, and why they were chosen. Fields and types of the
contract live in the schemas in `shared`.

## Packages

- `frontend` is the web app, `backend` the simulated market service, and
  `shared` the contract between them: the schemas both sides import.
- `frontend` and `backend` import `shared` and never each other; `shared`
  imports neither. Neither lists the other as a dependency, so pnpm leaves
  such an import unresolvable and no lint rule is needed.

### `shared` is a source package

- `shared` exports its TypeScript sources and has no build. Each consumer
  compiles it with its own tool: Vite in the frontend, tsx and tsdown in the
  backend. Why: no build order and no stale `dist`. Rejected: a pre-built
  library, which needs a watch build next to every dev server.
- Inside `shared` only relative imports: a consumer compiles its files with
  its own settings, so `@/` there would point into the consumer's `src`.
  ESLint forbids `@/` and imports of `shared` itself inside it.
- From outside, `shared` is imported by its package name.

## Development and production

- Development runs TypeScript: Vite serves the frontend; the backend runs
  under `tsx watch`, started from its own package so that tsx uses the
  backend's tsconfig.
- Production runs JavaScript, never TypeScript: Vite builds the frontend;
  tsdown bundles the backend into `backend/dist/server.js`.
- The bundle inlines `shared` and keeps every other package external. So
  every runtime dependency of `shared` is a dependency of `backend` too, in
  one version through the pnpm catalog. tsdown's `deps.onlyBundle: []` fails
  the build when a package from `node_modules` would be bundled.
- tsdown is pinned to an exact version while it is 0.x.
- Rejected: Node's type stripping, which still runs TypeScript; `tsc` builds
  into `dist`, a build order across packages and a build for `shared`;
  Turborepo or Nx, a task runner for three packages that pnpm already runs.

## HTTP and the socket between the frontend and the backend

- Everything the frontend sends to the backend is under `/api`: the HTTP
  routes and Socket.IO at `/api/socket/`, its `path` set to `/api/socket` on
  both ends. The frontend calls them by relative addresses. Why: one proxy
  rule covers both. In development Vite proxies `/api`, with `ws` set for
  WebSocket upgrades. So there is no CORS; in production the frontend and
  the API share one origin.
- WebSocket only, on both ends. With `BACKEND_HOST=localhost` Fastify can
  listen on several addresses and only one hosts Socket.IO: the others
  forward upgrades but would route long polls to Fastify.
- The server pings every 5 s and allows 5 s for a pong. The client learns
  both in the handshake and detects a silent loss after 10 s without a
  ping. Ticks cannot serve for this: none come with nothing subscribed. A
  tab frozen that long may reconnect when it wakes.
- A route's parameters, query and answer are shared Zod schemas, converted
  with `z.toJSONSchema` to draft-07, which Fastify's Ajv and serializer
  take; Zod's default draft differs. Fastify validates the parameters and
  the query before the handler, removes an unknown query parameter, fails a
  repeated `period`, and drops unknown fields of an answer. An answer's
  types are checked at compile time and not validated at run time.
- Each route is paired with the types inferred from its schemas, and tests
  parse answers with those schemas. Rejected: a Zod type provider, with
  OpenAPI peer dependencies for three routes.
- The socket's events are typed by the event maps in `shared`, which
  Socket.IO's server and client take as type parameters. `shared` does not
  depend on Socket.IO.
- The receiving side checks every message with its shared schema, whatever
  its TypeScript type says:
  - the frontend parses every response: a 2xx by the route's schema, any
    other by the error schema. A body that does not match is shown as a
    general error. Every request goes through the one request function in
    `frontend/src/shared/api`, which takes the schema by its `parse`: `zod`
    is a dependency of `shared`, not of `frontend`;
  - the frontend parses every socket message; one that does not match is
    dropped and logged, and the connection stays;
  - the backend checks the parameters and the query of every request and
    every socket message. A message that does not match is ignored as a
    whole and logged with the number of its issues and the first one: one
    message may hold hundreds of thousands.
- The schemas express only what JSON Schema can: no refinements,
  transforms, preprocessing or overwrites. `z.toJSONSchema` throws on a
  transform and drops the others without a warning, so Fastify would not
  apply them. ESLint forbids them in `shared/src`. A rule that needs more
  than a shape is written in this document.
- Objects drop unknown fields, which is Zod's default: no strict objects.
- A collection answers with an object that holds the list, such as
  `{ assets }`; one resource answers with the resource itself.
- Ports come from the environment, one variable per port: `BACKEND_PORT` and
  `BACKEND_HOST`, and `FRONTEND_PORT`, whose `/api` proxy follows
  `BACKEND_PORT`. Why: a second copy of the app, such as a ticket's
  worktree, runs next to the first.

## The contract

The [shared schemas](../shared/src) define the HTTP and the socket payloads:
one contract for both transports. The frontend and the simulated backend
ship together, so a change of the contract changes both.

### Addresses

| Address | Answer | Errors |
|---|---|---|
| `GET /api/assets` | Every asset of the market, with its current price | |
| `GET /api/assets/:symbol` | One asset, with its current price | 404 `ASSET_NOT_FOUND`, 400 `INVALID_REQUEST` |
| `GET /api/assets/:symbol/history?period=` | The candles of the period | 404 `ASSET_NOT_FOUND`, 400 `INVALID_REQUEST` |
| Socket `/api/socket/` | `subscribe` and `unsubscribe` from the client, `tick` from the server | |

Any address under `/api` may also answer 404 `NOT_FOUND` for a route that
does not exist, 400 `INVALID_REQUEST` for a request Fastify rejects, and 500
`INTERNAL_ERROR` for a failure of the server. An empty ticker,
`/api/assets/`, fails the parameters' schema and answers 400.

### Errors

- Every answer under `/api` that is not 2xx has the error body, Fastify's
  own errors included. Each code has one status: `ASSET_NOT_FOUND` and
  `NOT_FOUND` 404, `INVALID_REQUEST` 400, `INTERNAL_ERROR` 500.
- The backend serves nothing but `/api`, so one error handler and one "not
  found" handler cover the whole server. The error handler also takes the
  errors Fastify meets while it routes, such as a malformed address. Every
  4xx of Fastify's other than "not found" becomes 400 `INVALID_REQUEST`. A
  500 carries a general message; the error itself goes to the log.
- Fastify's own 503 for a request that arrives while the server closes is
  turned off, since it bypasses the error handler. The route answers
  instead, from the market, which stays in memory until the process ends.
- Two kinds of answer are not the error body: answers under `/api/socket/`,
  which only Socket.IO's client reads, and a request Node's HTTP parser
  rejects before Fastify routes it. The frontend shows a body that fails the
  error schema as a general error.
- The code says what happened; the message is for developers and logs. The
  frontend picks the text it shows by the code.
- The socket reports no errors: a client's message that does not match its
  schema, and an unknown ticker, are ignored.

### Values

- `asset` names the tradable item, whatever its class. Its ticker (`symbol`)
  is its one identifier in addresses and messages: matched exactly and
  opaque. Tickers stay unique across the market if another class comes, and
  a client never parses a class prefix.
- A price is a number in the asset's currency, an ISO 4217 code the asset
  carries. The server rounds every price to the currency's minor unit; the
  frontend formats by the currency, in `en-US`, and does not round. Why a
  number: the app handles no payments or balances, and charts and formatting
  need one. A known limit: an asset priced below the minor unit, such as a
  coin under a cent, needs a precision of its own in the contract.
- Time is the server's clock, in Unix milliseconds, UTC. It alone orders
  prices and sets the candles' boundaries.

### Candles

- History is OHLC candles, so the same data draws candlesticks and a line of
  closes. Candles run oldest first, each `interval` milliseconds long,
  without gaps: the market trades all the time.
- A candle's `time` is the start of its interval. It holds that interval's
  ticks: open is the first tick's price, close the last one's, high and low
  the highest and the lowest.
- The last candle is the current, unfinished interval. It holds every tick
  up to `asOf`, the time of the latest tick the history includes, so
  `last.time <= asOf < last.time + interval`, and its close is the current
  price.
- The first candle opens the period: the change over the period counts from
  its open.
- The backend fixes one interval per period, and the client reads `interval`
  from the answer. Candles are aligned to the Unix epoch and each interval
  divides the next, so a longer candle holds whole shorter ones.
- A history keeps `window / interval` candles, the open one included, and
  drops the oldest when a new one opens. A client that extends a history
  with ticks does the same, or the change over the period drifts from the
  period.

| Period | Window | Candle interval |
|---|---|---|
| 1D | 1 day | 5 minutes |
| 1W | 7 days | 1 hour |
| 1M | 30 days | 4 hours |
| 3M | 90 days | 12 hours |
| 1Y | 365 days | 1 day |

### The current price

- An asset's current price is the price of its latest tick.
- A price is newer only by its time: the asset's price and the last
  candle's close by their `asOf`, a tick by its `time`. Per ticker only a
  strictly newer price is accepted. Neither the transport nor the order of
  arrival decides: HTTP may be fresher after a disconnect, or arrive late
  after a newer tick.
- The previous price is the latest price the client knows from before the
  current one that differs from it: the HTTP price, the latest tick, or the
  different price before that tick, which the store keeps with its time. A
  tick or an answer with the same price keeps the previous price. The
  direction of the last change compares the two; with no previous price
  there is none.
- The latest tick is the one the store last published, so the direction is
  the change the screen shows. Rejected: the previous among every tick
  received, which with several ticks per update often contradicts the
  screen, a rise shown in red.

### Ticks

- A tick is one update of an asset's price: the price and its time. Its
  price may equal the previous tick's, so a client tells a change by
  comparing prices, not by a tick arriving.
- The ticks of one asset have strictly increasing times and arrive in that
  order. Every asset ticks at least 5 times in any second: any
  subscription is a dense stream to check the frontend under, and no candle
  is empty.
- After a stall the server emits one tick per skipped shortest candle and
  one at the current time: connected clients stay in step with the history
  without a burst at the full live rate.
- A chart takes every tick newer than the history's `asOf`, not the
  store's latest price, which can skip an interval's last tick, its close.
  A tick before `last.time + interval` updates the last candle: close
  becomes its price, high and low widen to it. A later tick opens the
  candle at `last.time + n × interval` that contains it, with open, high,
  low and close at its price.
- `applyTick` in `shared` is that rule, one pure function for the server's
  history and the chart. It returns one candle to replace or append: the
  backend changes its series in place, the frontend copies the array and
  keeps the candles it does not change. The caller skips a tick at or
  before `asOf`, so a repeated tick cannot roll back the close.
- One subscription to a ticker serves its price and every period of its
  chart.
- A known limit: the contract orders a ticker's ticks by time and has no
  gaps while connected. The simulator guarantees both; a real feed does not
  and needs a sequence number per ticker in ticks and snapshots.

### Subscriptions

- A client receives the ticks of the assets it is subscribed to and no
  others. Subscriptions belong to the connection: the server forgets them
  when it drops, and the client subscribes again after every connect.
- On subscribe the server sends at once the latest tick of every asset the
  subscription adds, then each new tick. A repeated tick is harmless: the
  current price and the live candle ignore it.
- Subscribing to an asset twice, or unsubscribing from one that is not
  subscribed, changes nothing.
- The server never replays missed ticks, so a history built before a
  subscription takes effect misses the ticks in between. A chart requests
  its history once a tick of the ticker has come since the subscribe, which
  the tick sent on subscribe ensures, and lays over it the ticks that came
  meanwhile. After a reconnect it does the same again, for the closes of
  the intervals that ended meanwhile.
- A known limit: a ticker released and held again within one round trip can
  take a tick still in flight from the old subscription for that proof.
  Telling them apart needs the server to acknowledge a subscribe.

## The `@/` alias

`@/` points to `src/` in `frontend` and in `backend`, never in `shared`.

- In `backend` it is defined once, in tsconfig `paths`, which tsc, tsx,
  tsdown and Vitest read.
- In `frontend` it is defined twice, and the two must agree: tsconfig
  `paths` for tsc, and `resolve.alias` in `vite.config.ts` for Vite and
  Vitest, where shadcn expects it.

## Toolchain

- TypeScript 6.0, not 7: typescript-eslint, which the type-aware lint rules
  need, supports TypeScript below 6.1. Upgrade the two together.
- `strict` and `isolatedModules` in every package: Vite, tsx and tsdown
  compile one file at a time, without types. `tsc --noEmit` checks the
  types in each package.
- Node 24 is pinned by `.nvmrc` and `engines`. `.npmrc` sets
  `engine-strict`, without which pnpm 9 only warns.
- Prettier sorts Tailwind classes, the `cn` and `cva` calls included, by the
  theme in `frontend/src/index.css`; `pnpm check` fails on an unsorted list.
- shadcn's files in `frontend/src/shared/ui` keep the structure its CLI
  gives them. A lint rule they break is turned off for that folder alone,
  with the reason in `eslint.config.js`. Our own components live there too
  and are not named after a shadcn component: its CLI would write over them.

## Frontend: simplified Feature-Sliced Design

The rules are in [AGENTS.md](../AGENTS.md#frontend-architecture): which
layer code goes to, what a layer holds and imports, and the files of a
slice. [ESLint](../eslint.config.js) checks the import paths. This section
holds the decisions made by those rules.

- The asset list is a feature, not a page: it joins `asset`, `live-price`
  and `favorite`, and owns the list's loading, error and empty states.
  `pages/asset-list` is the heading and that feature.
- The favourites take two slices. `entities/favorite` owns the starred
  tickers and the star. `features/watchlist` is the strip of starred assets
  with their live prices, which the layout places under the header.
  Rejected: a `toggle-favorite` feature, which the list's feature could not
  import, so the list would stay a page or take the star through a prop; a
  star without state in `shared/ui`, which leaves each place to repeat the
  wiring to the entity and the star's name.
- `price-chart` joins `price-history` and `live-price`: selecting a period,
  loading the series, keeping it live, retries, the chart and the change
  alter together and stay in one feature.
- The price history is an entity of its own next to the live price: it has
  its own address, contract, cache and rules.
- `useAssets` lives in the `asset` entity, as both screens and the
  watchlist read it. The price history's query lives in `price-chart`: it
  waits for ticks and takes them in, so its cache policy and loading exist
  for that feature alone, and the entity exports only the request and its
  rules.
- The address of an asset's detail is a rule of the `asset` entity: the
  list's rows and the watchlist's chips link through it. The route in `app`
  must match it.
- A failed load and a bar that stands for loading content look the same on
  every screen: each is one component in `shared/ui`, and a screen gives
  only its message or the bar's size. Rejected there: the page's heading and
  the loading status, one element each, where a component would hide
  nothing.

## Frontend: addresses

| Address | Page |
|---|---|
| `/` | The asset list |
| `/assets/:symbol` | The asset detail; the ticker as the address has it, matched exactly. A ticker the market does not have shows "Page not found" at the same address |
| any other | "Page not found" |

- React Router runs in data mode, for scroll restoration and route error
  boundaries. The routes are declared once, as route objects: the app runs
  them in a browser router, the tests in a memory router. Rejected:
  framework mode, a Vite plugin and file routes for three addresses with no
  server rendering; declarative mode, which has no scroll restoration.
- The detail's address mirrors the API's, `/api/assets/:symbol`.
- No address of the frontend starts with `/api`: those go to the backend. A
  server that serves the built frontend answers every other address with
  `index.html`, dotted paths such as `/assets/BRK.B` included; Vite's dev
  server and preview already do.
- A page that throws while rendering is replaced by the error page inside
  the layout, so the header stays.
- The list is virtualised on the window, so React Router restores its
  scroll. `ScrollRestoration` renders after the page, because the
  virtualiser also writes the scroll position when it attaches.
- The list measures where it starts in the document before its first paint
  and again whenever the content above it changes height, such as the
  header when the watchlist's strip comes or goes. It knows nothing of what
  moved it.
- The sticky header stays in the page flow. The window's scroll padding in
  `index.css` equals the header's height in `layout.tsx`, its border
  included, so keyboard focus stays visible. The header has two heights,
  with the watchlist's strip and without it; the padding follows through
  `:has()` on the strip, with no script.
- Below 640 px the header shows the app's mark without its name, so the
  connection's indicator fits next to it on one line. The link keeps its
  name for assistive technology. Rejected: an indicator without its text,
  which hides the one thing it tells.
- Both pages and the watchlist share one `GET /api/assets` query, cached for
  the browser page's lifetime. Why: Back restores scroll only once, so the
  list must render at full height at once, however long the user was away.
- The detail page reads its asset from that answer and treats a ticker it
  does not hold as unknown: no second query, no 404 handling. If the server
  ever paginates or filters the list, resolve a missing ticker through
  `GET /api/assets/:symbol` before showing "Page not found".

## Frontend: the theme

- Every colour is a CSS variable in `frontend/src/index.css`, defined for
  the light and the dark theme under the same names: shadcn's, `up` and
  `down` for a price's direction, and the chart's own. Components use them
  through Tailwind (`bg-background`, `text-up`), never Tailwind's palette
  colours, so the palette and the dark theme change in one place.
- Text meets WCAG AA on every surface it is shown on, in both themes. Every
  colour lies inside sRGB, so the contrast does not depend on how a browser
  maps a wider colour.
- Prices in the list and the watchlist tell the direction by colour alone,
  through the live-price entity's one price component: an arrow would
  flicker several times a second. The cost: users who cannot tell the
  colours apart lose the cue. The larger price of the detail stays in the
  text colour, to avoid flashes.
- Numbers that change live use `tabular-nums`, so their width does not
  jump. The font is Inter, served by the app itself.
- One corner radius, `--radius`: Tailwind's own sizes are cleared and every
  `rounded-*` derives from it.
- The dark theme is the class `dark` on `<html>`, with the CSS
  `color-scheme`, which the browser's scrollbars and controls follow.
- The theme follows the device's setting until the user picks one with the
  toggle. The pick is saved in localStorage under `theme`, as `light` or
  `dark`; any other value counts as nothing saved.
- Two places read that key and set `<html>`, and they must agree: an inline
  script in `frontend/index.html`, before the first paint, and the shared
  theme module, once the app runs. Without the script a dark page would
  first paint light: the app's script is deferred.
- The theme store reads the saved pick once, as the page loads, and keeps
  it in memory. So the toggle works when storage is blocked, and another
  tab sees a new pick on its next load.
- Code that needs a colour as a value, such as the chart, reads the
  variable from the document, and again when the theme changes.
- The chart library parses no `oklch`, so the chart has variables of its
  own, in hex and `rgba()`, for both themes. They repeat colours of the
  theme: a change of the palette changes them too. Rejected: converting
  `oklch` through a canvas, code for values we write ourselves.

## Frontend: live prices

- A browser tab has one Socket.IO connection. `frontend/src/shared/api`
  creates the app's one socket, which knows the contract's events and
  nothing of prices, and does not connect by itself. The `live-price`
  entity builds the app's one instance of the live prices on it, at module
  level.
- Everything about prices stays in the entity, the socket's one user: the
  subscriptions by ticker, the checks of a tick, the publication interval
  and the connection's status. Rejected: the status in `shared`, a store of
  its own there while the live prices still need the connect and the drop
  to subscribe again.
- Importing never connects: the entry, `main.tsx`, connects once, outside
  React. So a test that renders the app opens no connection. A test builds
  a client of its own on a fake socket, with its own store; a test of code
  that uses the app's instance mocks socket.io-client's `io`.
- The connect stays in the entry. The entry imports the instance, so an
  edit of the instance in development reloads the page, which closes the
  old connection. From a component, Vite would replace the instance without
  a reload and the old connection would stay open. Moving the connect
  needs, in the same change, a hot-replacement handler that closes it.
- Screens never touch the socket. Only a mounted price component, and a
  chart's history while it is shown or loads, hold a ticker. So the list
  subscribes to, and re-renders on a tick, only the price cells in the
  window and the overscan. Its rows have one fixed height, so none is
  measured. A fast fling can outrun the overscan. The watchlist is
  virtualised the same way, sideways, with chips of one width.
- Each holder is tracked on its own, so a repeated cleanup cannot release
  another consumer's ticker. A microtask after React's effects, in a hidden
  tab too, sends the difference between the held and the subscribed
  tickers: at most one `subscribe` and one `unsubscribe` per task.
- Nothing is sent while disconnected, and the socket's send buffer is
  cleared on a disconnect: Socket.IO queues messages before it reports a
  drop and would replay stale subscriptions. On connect, every held ticker
  goes in one `subscribe`.
- The client sees its socket through an interface with one signature per
  method. Against overloads TypeScript checks Socket.IO's generic `on` with
  the event's name erased, so an event the contract no longer has would
  compile.
- The store updates at most once every 300 ms, on an animation frame: a
  tick after a quiet interval shows on the next frame, later ones wait for
  the interval's end. Prices stay readable, and screens re-render a few
  times a second. A hidden tab gets no frames and does no work; only the
  latest pending tick per ticker is kept, which bounds memory meanwhile.
- An update keeps the objects of the tickers it does not change, so a
  selector re-renders only the affected price. The store keeps the previous
  distinct price, so a virtualised cell knows the direction when it mounts
  again.
- `subscribeToTicks` serves a consumer that needs every accepted tick. It
  reports readiness and a disconnect on the same subscription. Its
  callbacks run synchronously and must not throw.
- A screen reads an asset's price only through `useCurrentPrice`, which
  picks the latest of the asset's HTTP answer and the store, and the
  previous price, by "The current price". A component keeps no copy of a
  price in its state. HTTP answers stay in TanStack Query and are never
  copied into the store.

## Frontend: price history

- The detail page passes the resolved asset to `PriceChart` and keys it by
  ticker. The feature owns the selected period, 1D at first. It reads the
  displayed price through `useCurrentPrice`, for the change and the line's
  colour. The chart takes every tick, so it keeps the close at each
  interval's end; the displayed price can lag the line by one publication
  interval.
- One query per ticker and period holds the rolling history. While the
  chart is shown, one listener updates every valid cached period of its
  ticker, and a switch of the period keeps it. Closing the chart
  invalidates the histories: they miss the ticks that follow, even if a
  price cell keeps the ticker subscribed.
- A history stays fresh until a gap. On a disconnect the feature cancels
  pending loads, then invalidates the histories: TanStack Query otherwise
  reuses an unfinished first load. An invalid history stays visible and
  takes no ticks. The shown period loads again once ticks resume, the
  others when opened.
- A refresh that fails shows on the chart alone, with "Try again": its line
  has stopped, and nothing else tells the user. The list and the asset's
  page keep their answer and say nothing, because live ticks replace its
  prices.
- A pending history request buffers the ticks to lay over its answer, up to
  a limit of over a minute at the simulator's peak rate. Past the limit the
  feature aborts the request and the query's retries fetch a new snapshot.
  Rejected: dropping single ticks, which could lose a candle's close.
- Unchanged candles keep their references, through tick updates and through
  TanStack Query's structural sharing on a refresh. The chart updates only
  its last point when that point's time and every earlier candle are
  unchanged; a shifted window or a change earlier needs a full redraw.

## Frontend: favourites

- The favourites are the tickers the user starred, in the order starred. In
  the `favorite` entity a Zustand store with `persist` keeps them in
  localStorage under `favorites`, in persist's own format. localStorage
  answers synchronously, so the stars are right on the first render.
- The store stays inside the entity. Other slices show and change a star
  through `FavoriteToggle` and read the starred tickers through
  `useFavoriteSymbols`.
- A saved value counts only when its `symbols` is a list of strings;
  duplicates are dropped. Anything else gives no favourites.
- When reading localStorage throws, persist keeps the favourites in memory
  until the page closes. A write that fails throws from the click, and the
  star still works in memory. No wrapper of our own around localStorage:
  both cases are out of reach in practice.
- Each tab writes its whole list, so the store loads again on the `storage`
  event for its key, or for a clear of the whole storage, which has no key.
  Without it two tabs would overwrite each other's stars.
- A starred ticker the market does not have stays saved and is not shown.
- The watchlist's strip shows no loading or error of its own: while the
  list's answer loads or after it fails, it has no chips. The page shows
  both, and its "Try again" is the same query. The strip is one size at
  every width: its chips have a width in px for the virtualiser, which a
  size per screen would have to follow.

## Backend: the domain apart from the transport

- The domain, the price simulation, imports neither Fastify nor Socket.IO.
  HTTP and the socket depend on the domain, never the other way round. Why:
  the simulation stays testable on its own.
- The market data source is the one interface between them. The simulator
  implements it; a real provider could replace it, and tests substitute the
  data through it. It answers synchronously: the backend builds its current
  candle by the shared rule, so the candles are in its memory whatever
  feeds them.
- No use-case classes, repositories, DTO mappers or DI container. Rejected:
  full Clean Architecture, layers without a payoff with no database and no
  external service.
- The market generates a year of history per asset at startup: one price
  path folded into every period and extended by the live ticks, so every
  period shows the same highs and lows over the same time. It keeps the
  rolling candles and the latest tick in memory, and discards each
  generated path before building the next. A restart generates the market
  again, and two processes simulate two markets.
- Assets are scheduled independently, so rows move at different times. A
  small jitter keeps changes visible after rounding without inflating the
  long-term volatility. Every tick is sent, even when its price repeats, to
  put the frontend under the full stream.
- The market's clock and its random numbers are passed in, so tests move it
  by hand. A tick listener must not throw: the exception leaves the
  market's `advance`.
- The app is built on the market data source. The server entry owns the
  simulated market: it creates it on the real clock and random numbers,
  starts its timer and stops it when the app closes. Tests build the app on
  a market they advance by hand, or on a source of their own.
- Socket.IO shares Fastify's HTTP server and lifecycle. One listener on the
  market broadcasts each tick to its asset's room, so the server encodes it
  once for all subscribers. Only known tickers get rooms. The market's
  updates and the room joins are synchronous, so no tick can come between
  joining a room and the latest tick sent on subscribe.
- On close, Socket.IO's connections are closed before Fastify closes its
  HTTP server, which otherwise waits for every open WebSocket. The engine
  under Socket.IO is closed, not Socket.IO's server, whose close would also
  close the HTTP server, which is Fastify's to close.
