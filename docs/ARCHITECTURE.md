# Mini Trading App — Architecture

How the app is built, in what the code alone doesn't show: the rules that hold
across folders and packages, and why they were chosen. Fields and types of the
contract live in the schemas in `shared`.

## Packages

- `frontend` — the web app.
- `backend` — the simulated market service.
- `shared` — the contract between them: the schemas both sides import.

`frontend` and `backend` import `shared`; `shared` imports neither of them, and
`frontend` and `backend` never import each other. Neither lists the other as a
dependency, so pnpm's isolated `node_modules` leaves such an import
unresolvable; no lint rule is needed for it.

### `shared` is a source package

- `shared` exports its TypeScript sources and has no build of its own. Each
  consumer compiles it with its own tool: Vite in the frontend, tsx and tsdown
  in the backend.
- Inside `shared` only relative imports are used. A consumer compiles the files
  of `shared` with its own settings, so an `@/` there would point into the
  consumer's `src`. ESLint forbids `@/` and imports of `shared` itself inside
  it.
- From outside, `shared` is imported by its package name.

Why: no build order and no stale `dist` in development. A pre-built `shared`
library was rejected because it needs a watch build next to every dev server.

## Development and production

- Development runs TypeScript: Vite serves the frontend; the backend runs under
  `tsx watch`, started from its own package so that tsx uses the backend's
  tsconfig.
- Production runs JavaScript: Vite builds the frontend; tsdown bundles the
  backend into `backend/dist/server.js`, which runs with `node dist/server.js`.
- The bundle inlines `shared` and keeps every other package external, resolved
  from `backend/node_modules` at run time. So every runtime dependency of
  `shared` is a dependency of `backend` too, with one version for both through
  the pnpm catalog. tsdown's `deps.onlyBundle: []` fails the build when a
  package from `node_modules` would end up in the bundle instead.
- tsdown is pinned to an exact version while it is 0.x.

Why: production must not execute TypeScript. Rejected:

- Node's type stripping in production: it still runs TypeScript.
- `tsc` builds into `dist`: a build order across packages, and `shared` would
  need a build of its own.
- Turborepo or Nx: a task runner for three packages that pnpm already runs.

## HTTP and the socket between the frontend and the backend

- HTTP routes live under `/api`, and so does the socket: Socket.IO at
  `/api/socket/`, its `path` set to `/api/socket` on the server and the
  client alike. The frontend calls them by relative addresses. In
  development the Vite dev server proxies `/api` to the backend, WebSocket
  upgrades included: the rule sets `ws`, without which Vite passes none. So
  there is no CORS; in production the frontend and the API must share one
  origin, for example behind a reverse proxy. Why the socket is under `/api`
  too: one proxy rule covers everything the frontend sends to the backend.
- Use WebSocket only on both ends. With `BACKEND_HOST=localhost`, Fastify
  can listen on several addresses. Only one server hosts Socket.IO. The
  others forward WebSocket upgrades but would route long polls to Fastify.
  All target browsers support WebSocket, so no fallback routing is needed.
- The server pings every 5 s and allows 5 s for a pong. The client learns
  both values in the handshake and detects a silent loss after 10 s without
  a ping. Watching ticks would fail when no assets are subscribed. A tab
  frozen that long may disconnect and reconnect when it wakes.
- A route's schemas — its parameters, its query and its answer — are shared
  Zod schemas converted with `z.toJSONSchema` to draft-07, the draft
  Fastify's Ajv and serializer take; Zod's default, draft 2020-12, names
  definitions and tuples differently. Fastify validates the parameters and
  the query before the handler runs, and with Ajv's defaults it removes an
  unknown query parameter. A repeated `period` fails validation. Fastify
  drops unknown fields during response serialization. Response types are
  checked at compile time, with no runtime validation by the serializer.
- Pair each route with the types inferred from its shared schemas. Tests
  parse responses with those schemas to catch mismatches. This avoids the
  OpenAPI peer dependencies of a Zod type provider for three routes.
- The socket's events and their payloads are typed by the event maps in
  `shared`, which Socket.IO's server and client take as type parameters;
  `shared` does not depend on Socket.IO.
- The receiving side checks every message with its shared schema, whatever
  its TypeScript type says:
  - the frontend parses every response: a 2xx by the route's schema, any
    other by the error schema. A body that does not match is an error, shown
    as a general one. Every request goes through the one request function
    in `frontend/src/shared/api`, which does this and takes the schema by its
    `parse`: `zod` is a dependency of `shared`, not of `frontend`;
  - the frontend parses every socket message; one that does not match is
    dropped and logged, and the connection stays;
  - the backend checks the parameters and the query of every request and
    every message a client sends over the socket. A socket message that
    does not match is ignored as a whole and logged with the number of its
    issues and the first one, never all of them: one message may hold
    hundreds of thousands.
- The schemas express only what JSON Schema can: no refinements,
  transforms, preprocessing or overwrites. `z.toJSONSchema` throws on a
  transform but drops the others without a warning, so Fastify would not
  apply them. ESLint's `no-restricted-syntax` forbids in `shared/src`
  `.refine`, `.superRefine`, `.check`, `.transform`, `z.preprocess`,
  `.overwrite` and the string overwrites `.trim`, `.toLowerCase`,
  `.toUpperCase` and `.normalize`. A rule that needs more than a shape is
  written in this document instead.
- Objects drop unknown fields instead of rejecting them, which is Zod's
  default: no strict objects.
- A collection answers with an object that holds the list, such as
  `{ assets }`; one resource answers with the resource itself.
- Ports come from the environment, one variable per port: `BACKEND_PORT` and
  `BACKEND_HOST` for the backend, `FRONTEND_PORT` for the frontend, whose `/api`
  proxy follows `BACKEND_PORT`. Why: a second copy of the app, such as a
  ticket's worktree, runs next to the first.

## The contract

The [shared schemas](../shared/src) define both HTTP and socket payloads.
One contract covers both transports. The frontend and simulated backend
ship together, so contract changes are coordinated across both packages.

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

- Every answer under `/api` that is not 2xx has the error body, Fastify's own
  errors included. Each code has one status: `ASSET_NOT_FOUND` and
  `NOT_FOUND` 404, `INVALID_REQUEST` 400, `INTERNAL_ERROR` 500.
- The backend serves nothing but `/api`, so one error handler and one "not
  found" handler cover the whole server. The error handler also takes the
  errors Fastify meets while it routes, such as a malformed address or a
  parameter over its length limit, which Fastify would otherwise answer
  with a body of its own. Every 4xx of Fastify's other than "not found"
  becomes 400 `INVALID_REQUEST`, since a code has one status. A 500 carries
  a general message; the error itself goes to the server's log.
- Fastify's own 503 for a request that arrives while the server closes is
  turned off: it bypasses the error handler. The route answers instead,
  from the market, which stays in memory until the process ends.
- Two kinds of answer are not the error body: answers under `/api/socket/`,
  which are Socket.IO's protocol and read only by its client, and a request
  that Node's HTTP parser rejects before Fastify routes it — malformed HTTP,
  headers too large, a request that takes too long — which Fastify answers
  from its client error handler. The frontend shows a body that fails the
  error schema as a general error.
- The code says what happened; the message is for developers and logs. The
  frontend picks the text it shows by the code.
- The socket reports no errors: a message from a client that does not match
  its schema, and an unknown ticker, are ignored.

### Values

- `asset` names the tradable item across asset classes. Its ticker
  (`symbol`) is the sole identifier in URLs and messages. Match it exactly
  and treat it as opaque. If another class is added, its tickers must
  remain unique across the market. Clients never parse a class prefix.
- A price is a number in the asset's currency, an ISO 4217 code carried by the
  asset. The server rounds every price to the currency's minor unit, cents for
  USD; the frontend formats prices by the currency, in `en-US`, and does not
  round them.
  A known limit: an asset priced below its currency's minor unit, such as a
  coin under a cent, needs a precision of its own, a change to the contract
  when such an asset comes.
- Numeric prices suit charting and formatting because the app handles
  no payments or balances. Only the server clock (Unix milliseconds, UTC)
  determines price order and candle boundaries.

### Candles

- History uses OHLC candles so the same data supports candlesticks and a
  line drawn from closes. Candles run oldest first, each `interval`
  milliseconds long, without gaps because the market trades continuously.
- A candle's `time` is the start of its interval. It holds the ticks of that
  interval: open is the first tick's price, close the last one's, high and low
  the highest and the lowest.
- The last candle is the current, unfinished interval. It holds every tick up
  to `asOf`, the time of the latest tick the history includes, so
  `last.time <= asOf < last.time + interval`, and its close is the current
  price.
- The first candle opens the period: the change over the period is counted
  from its open.
- The backend fixes one interval per period. The client always reads
  `interval` from the response. The simulator aligns candles to the Unix
  epoch and each interval divides the next, so longer candles contain
  whole shorter ones. The simulator keeps `window / interval` candles,
  including the open one, and drops the oldest when a new candle opens. A
  client that extends a history with ticks keeps its length the same way, or
  the change over the period drifts from the period.

| Period | Window | Candle interval |
|---|---|---|
| 1D | 1 day | 5 minutes |
| 1W | 7 days | 1 hour |
| 1M | 30 days | 4 hours |
| 3M | 90 days | 12 hours |
| 1Y | 365 days | 1 day |

### The current price

- An asset's current price is the price of its latest tick.
- Compare the asset price and last candle close by their respective
  `asOf` values and ticks by `time`. Accept only a strictly newer price
  per ticker. HTTP may be fresher after a disconnect or arrive late
  after a newer tick. Neither transport nor arrival order decides.
- An asset's previous price is the latest price the client knows from before
  the current one that differs from it: the HTTP price, the latest tick, or
  the different price before that tick, which the store keeps with it, with
  its time, so that it can be compared with the HTTP price by time. A tick
  with the same price keeps the previous price, and so does an answer that
  brings the price the latest tick already gave. The direction of the last
  change compares the current price with the previous one; with no previous
  price there is none.
- The latest tick is the one the store last published, so the direction is
  the change the screen shows, not one between ticks coalesced within an
  update. Rejected: the previous among every tick received. With several
  ticks per update, the colour would often contradict the change on screen,
  a rise shown in red.

### Ticks

- A tick is one update of an asset's price: the price and its time. Its price
  may equal the previous tick's, so a client tells a change by comparing
  prices, not by a tick arriving.
- The ticks of one asset have strictly increasing times and arrive in that
  order. Every asset ticks at least 5 times in any second, so that any
  subscription, even to a single asset, is a dense stream to check the
  frontend's performance under, and no candle is empty.
- After a stall the server emits one tick per skipped shortest candle
  and one at the current time. This keeps connected clients in sync with
  history without replaying a burst at the full live rate.
- The chart, a line of closes, processes every tick newer than the
  history's `asOf`. An interval's close is its last tick, which the
  store's latest price can skip at the interval's end. A tick before
  `last.time + interval` updates the last candle: close becomes its price,
  and high and low widen to it. A later tick opens the candle at
  `last.time + n × interval` that contains it, with open, high, low and close
  at its price.
- One ticker subscription serves prices and all chart periods. Use the
  same pure `applyTick` function from `shared` for server history and
  live chart updates. It returns one candle to replace or append, so the
  backend changes its series in place; the frontend's cache is immutable,
  so its fold copies the array but keeps the candles it does not change.
  The caller skips ticks at or before `asOf` so a repeated tick cannot
  roll back the close.
- A known limit of the contract: it orders a ticker's ticks by time, and
  while connected the stream has no gaps. The simulator guarantees both; a
  real feed does not, as trades share a millisecond or arrive late. Such a
  feed needs a sequence number per ticker in ticks and snapshots, by which
  the client matches a snapshot to the stream and sees a gap.

### Subscriptions

- A client receives the ticks of the assets it is subscribed to and no
  others. Subscriptions belong to the connection: the server forgets them
  when it drops, and the client subscribes again after every connect.
- On subscribe, the server sends at once the latest tick of every asset the
  subscription adds, then each new tick. A repeated tick is harmless: the
  current price and the live candle both ignore it, as described above.
- Subscribing to an asset twice, or unsubscribing from one that is not
  subscribed, changes nothing.
- The server never replays missed ticks, so a history built before a
  subscription takes effect misses the ticks in between. A chart requests
  its history once a tick of the ticker has come since the subscribe, which
  the latest tick sent on subscribe ensures, and lays over it the ticks that
  came meanwhile. After a reconnect it requests the history again the same
  way, for the closes of the intervals that ended meanwhile. A known limit:
  a ticker released and held again within one round trip can take a tick
  still in flight from the old subscription for the proof; telling them
  apart needs the server to acknowledge a subscribe.

## The `@/` alias

`@/` points to `src/` in `frontend` and in `backend`, never in `shared`.

- In `backend` it is defined once, in tsconfig `paths`: tsc, tsx and tsdown
  read it, and so does Vitest through Vite's own `resolve.tsconfigPaths`.
- In `frontend` it is defined twice, and the two must agree: tsconfig `paths`
  for tsc, and `resolve.alias` in `vite.config.ts` for Vite and Vitest, where
  shadcn expects it.

## Toolchain

- TypeScript 6.0, not 7: typescript-eslint, which the type-aware lint rules
  need, supports TypeScript below 6.1. Upgrade the two together.
- `strict` and `isolatedModules` in every package: Vite, tsx and tsdown compile
  one file at a time, without types. Types are checked by `tsc --noEmit` in
  each package.
- Node 24 is pinned by `.nvmrc` and `engines`; `.npmrc` sets `engine-strict`,
  because pnpm 9 otherwise only warns when the project's own `engines` does not
  match.
- Prettier sorts Tailwind classes through `prettier-plugin-tailwindcss`, which
  reads the theme from `frontend/src/index.css`, the `cn` and `cva` calls
  included; `pnpm check` fails on an unsorted class list.
- shadcn's files in `frontend/src/shared/ui` keep the structure its CLI
  gives them. A lint rule they break is turned off for that folder alone, with
  the reason in `eslint.config.js`; today that is only
  `react-refresh/only-export-components`, because a component file exports its
  variants next to it. Prettier formats them like any other file.

## Frontend: simplified Feature-Sliced Design

A slice is one page, feature or entity. Its layer depends on its purpose,
regardless of code size or number of callers.

- `app/` — startup, providers, routes and layout.
- `pages/` — one slice per screen, named after the screen (`asset-list`).
  Pages read route parameters and entity data, combine features and handle
  screen-specific UI such as the loading states and retries of the screen's
  own data.
- `features/` — one slice per user capability, named after it. Switching
  the theme (`toggle-theme`) takes a single button. Viewing price history
  (`price-chart`) includes selecting a period, loading the series, keeping
  it live, handling retries, drawing the chart and showing the change.
  These parts change together and stay in one feature. A feature is where
  entities meet: a capability that needs two entities joins them in its
  feature, as `price-chart` takes the history from `price-history` and the
  ticks from `live-price`.
- `entities/` — one slice per domain concept, named in the singular
  (`asset`, `live-price`, `price-history`, `favorite`). It contains the data,
  operations, domain rules and UI independent of a particular screen.
  Entities know nothing of each other. A concept is an entity of its own
  when it has its own address, contract, cache and rules, as the price
  history has next to the live price; otherwise it stays in the entity it
  belongs to.
- `shared/` — UI components, browser settings, formatting and HTTP utilities
  independent of the domain. The import `shared` refers to the workspace
  package with the API contract. `@/shared` refers to frontend code.

The favourites take three slices. `entities/favorite` owns the starred
tickers: their order, starring, the saved value and its sync between tabs.
`features/toggle-favorite` is the star, which each page places.
`features/watchlist` is the strip of starred assets with their live prices,
where `favorite`, `asset` and `live-price` meet; the layout places it under
the header. Starring an asset and following the starred ones are two
capabilities over one state, and features do not import each other, so the
state is an entity. `app/` holds no product UI of its own; it only places
the features.

### Files and state

- Follow [AGENTS.md](../AGENTS.md#file-structure). Use kebab-case for files
  and directories and PascalCase for React components.
- Put `*-page.tsx` at the root of the page slice. A standalone page can be
  a single file. Use `components/` for child components of a page and for
  all components of features and entities.
- An entity's HTTP reads use `fetch<Resource>` in `api/fetch-<resource>.ts`.
  Pass the endpoint, schema and abort signal to the shared HTTP client.
  Reserve `get*` for synchronous reads.
- Query hooks in `hooks/use-*.ts` define query keys and cache policy.
  TanStack Query caches HTTP responses. A query hook lives in the entity
  that owns the data, as `useAssets` serves both screens. When its cache
  policy and loading exist for one feature, the feature keeps the hook and
  the entity exports only the request and its rules: the price history's
  query waits for ticks and takes them in, so it lives in `price-chart`.
- Domain stores and their factories go in the entity's `store.ts`. Queries,
  stores and selectors return data and statuses. Components handle local
  UI state, text, formatting and styles.
- Tests stay next to the code they cover. Only tests import from `@/test`,
  which contains setup and helpers used by multiple suites.

### Imports

- Dependencies follow `app → pages → features → entities → shared`.
  Imports may skip layers. Slices on the same layer do not import each other.
  A page or layout combines features. A component can pass one entity's
  data to another entity's hook, as in `useCurrentPrice(asset)`.
- The only page another page may import is `NotFoundPage`. Unknown routes
  and tickers retain the original URL. Navigation tests may import several
  pages.
- Within a slice, use direct relative imports. Other slices import through
  `@/<layer>/<slice>`. The slice's `index.ts` re-exports only its public API.
  The same rule applies to `@/shared/theme`. Import shared utilities and
  shadcn components directly.
- [ESLint](../eslint.config.js) checks static import paths. The same rules
  apply to type imports, re-exports and dynamic imports.

## Frontend: addresses

| Address | Page |
|---|---|
| `/` | The asset list |
| `/assets/:symbol` | The asset detail; the ticker as the address has it, matched exactly. A ticker the market does not have shows "Page not found" at the same address |
| any other | "Page not found" |

- React Router runs in data mode. The routes are declared once, as a list of
  route objects: the app runs it in a browser router, the tests in a memory
  router. Why data mode: scroll restoration and route error boundaries.
  Framework mode was rejected — a Vite plugin and file routes for three
  addresses, with no server rendering to need them; declarative mode has no
  scroll restoration.
- The detail's address mirrors the API's, `/api/assets/:symbol`.
- No address of the frontend starts with `/api`: the dev proxy, and in
  production the shared origin, send those to the backend.
- The addresses are the client's: a server that serves the built frontend
  answers every address outside `/api` with `index.html`. Vite's dev server and
  preview already do, dotted paths such as `/assets/BRK.B` included.
- A page that throws while rendering is replaced by the error page inside the
  layout, so the header stays.
- Virtualise the list on the window so React Router can restore its
  scroll position. Render `ScrollRestoration` after the page because the
  virtualiser also writes the scroll position when it attaches. The list
  measures where it starts in the document before its first paint and again
  whenever the content above it changes height, such as the header when the
  watchlist's strip appears or goes; it knows nothing about what moved it.
- Keep the sticky header in the page flow. Match the window scroll padding
  in `index.css` to the header height in `layout.tsx` (including its border)
  so keyboard focus stays visible. The header has two heights, with the
  watchlist's strip and without it; the scroll padding follows through
  `:has()` on the strip, with no script.
- Both pages and the layout's watchlist share one `GET /api/assets` query,
  so every screen requests it. Keep it cached for the browser page's
  lifetime. Back restores scroll only once, so even after
  a long absence the list must render at full height immediately.
- The full list lets the detail page render from cache and treat a missing
  ticker as unknown. This avoids a second query and 404 handling for the
  same data. If the server paginates or filters the list, resolve missing
  tickers through `GET /api/assets/:symbol` before showing "Page not found".

## Frontend: the theme

- Every colour is a CSS variable in `frontend/src/index.css`, defined for the
  light and the dark theme under the same names: shadcn's, plus `up` and `down`
  for a price that went up or down, and the chart's own. Components use them
  through Tailwind (`bg-background`, `text-up`) and never Tailwind's palette
  colours, so the palette and the dark theme change in one place.
- Text meets WCAG AA on every surface it is shown on, in both themes, and every
  colour lies inside sRGB, so the contrast does not depend on how a browser maps
  a wider colour to the screen.
- Prices in the list and the watchlist use colour alone for direction
  (`up` or `down`), through the live-price entity's one price component. An arrow
  would flicker several times a second. Users who cannot distinguish the
  colours lose this cue. The larger detail price stays in the text colour
  to avoid distracting flashes.
- Numbers that change live use tabular figures (`tabular-nums`), so their width
  does not jump as they change. The font is Inter, served by the app itself.
- One corner radius, `--radius`: Tailwind's own radius sizes are cleared and
  every `rounded-*` derives from it.
- The dark theme is the class `dark` on `<html>`, together with the CSS
  `color-scheme`, which the browser's own scrollbars and controls follow.
- The theme follows the device's setting until the user picks one with the
  toggle in the header; the pick is saved in localStorage under the key
  `theme`, as `light` or `dark`, and any other value counts as nothing saved.
- Two places read that key and set `<html>`, and they must agree: an inline
  script in `frontend/index.html`, which applies the theme before the first
  paint, and the shared theme module, which takes over once the app runs. The
  app's module script is deferred and, in development, the CSS arrives with it,
  so without the inline script a dark page would first paint light.
- The theme store reads the saved pick once, as the page loads, and keeps it in
  memory: the toggle works for the page's lifetime when storage is blocked, and
  another tab sees a new pick on its next load.
- Code that needs a colour as a value, such as the chart, reads the variable
  from the document and reads it again when the theme changes.
- The chart library parses no `oklch`, so the chart has variables of its
  own, in hex and `rgba()`, for both themes. They repeat colours of the
  theme in another notation: a change of the palette changes them too.
  Rejected: converting `oklch` through a canvas, code to turn values we
  write ourselves into another notation.

## Frontend: live prices

- A browser tab has one Socket.IO connection. The `live-price` entity
  creates the app's one instance at module level, on a socket that does not
  connect by itself, and the entry, `main.tsx`, connects it once, outside
  React. Importing never connects, so tests that render the app open no
  connection. Each client creates its own vanilla Zustand store. Only the
  socket module creates the application instance, so tests can build
  independent clients without sharing prices or subscriptions. A test of
  code that uses the app's instance gives it a fake socket by mocking
  socket.io-client's `io`.
- The connect stays in the entry. Because the entry imports the instance,
  an edit of the instance in development reaches the entry, and Vite reloads
  the page, which closes the old connection. With the connect in a
  component, the edit would stop at that component, Vite would replace the
  instance without a reload, and the old connection would stay open next to
  the new one. Moving the connect needs, in the same change, a
  hot-replacement handler that closes the old connection.
- Screens never touch the socket. Only mounted price components, and a
  chart's history while it is shown or loads, hold
  tickers. In the list this limits subscriptions and tick-driven renders
  to price cells in the window and overscan. Fixed 56 px rows avoid
  measuring each row. Eight extra rows on either side usually receive a
  fresh tick before scrolling into view. A fast fling can outrun them.
  The watchlist in the header is virtualised the same way, sideways on its
  own scroll, with chips of one fixed width: its chips in view and three
  each way hold their tickers, on every screen.
- Track each holder separately so repeated cleanup cannot release another
  consumer's ticker. A microtask reconciles held and subscribed tickers
  after React effects, even in hidden tabs. Send only the difference,
  at most one `subscribe` and one `unsubscribe` per task.
- Send nothing while disconnected. Socket.IO can queue messages before it
  reports a drop. Clear its send buffer on disconnect to prevent stale
  subscriptions from replaying. On connect, send all currently held
  tickers in one subscription.
- The client checks its socket through an interface whose methods each have
  one signature. Against overloads TypeScript checks Socket.IO's generic
  `on` with its event name erased, so overloads would let an event that the
  contract no longer has compile.
- The store updates at most once every 300 ms, on an animation frame: a
  tick after a quiet interval shows on the next frame, later ones wait for
  the interval's end. Prices stay readable, and screens re-render a few
  times a second instead of every frame. A hidden tab gets no frames and
  does no work. Keeping only the latest pending tick per ticker bounds
  memory while painting is suspended. Preserve unchanged ticker objects so
  Zustand selectors re-render only affected prices. Keep the previous
  distinct price in the store so a virtualised cell still knows the
  direction when it remounts.
- The live-price entity also offers `subscribeToTicks` for consumers that
  need every accepted tick. It reports readiness and disconnects on the
  same subscription. Callbacks run synchronously and must not throw.
- A screen reads an asset's price only through `useCurrentPrice`, which
  picks the price with the latest time from the asset's HTTP answer and the
  store, and the previous price, as "The current price" says. A component
  keeps no copy of a price in its state. HTTP answers stay in TanStack Query
  and are never copied into the store.

## Frontend: price history

- The detail page passes the resolved asset to `PriceChart` and keys it
  by ticker. The feature owns the selected period, initially 1D. It reads
  the displayed price through `useCurrentPrice` for the change and the
  line colour. The chart receives every tick so it preserves the close at
  each interval boundary. The displayed price can lag the line by one
  publication interval. Price ticks leave the period buttons untouched.
- One query per ticker and period holds the rolling history. While the
  chart is shown, one listener updates every valid cached period of its
  ticker. Switching periods keeps that listener. Closing the chart
  invalidates the histories because they will miss subsequent ticks, even
  if a price cell keeps the ticker subscribed.
- A query stays fresh until a gap. On disconnect the feature cancels
  pending loads before invalidating the histories, since TanStack Query
  otherwise reuses an unfinished first load. Invalid histories remain
  visible and receive no ticks. Active periods reload once ticks resume.
  Inactive periods reload when opened.
- Each pending history request buffers up to 1,000 ticks to replay over the
  response. At the simulator's peak rate this covers over a minute. If the
  buffer fills and another tick arrives, the feature aborts the stale
  request and lets the normal query retry policy fetch a new snapshot.
  Dropping individual ticks could lose a candle's final close.
- Unchanged candles keep their references through tick updates and TanStack
  Query's structural sharing on refresh. The chart updates just the last
  point when its time and all prior candles are unchanged. A shifted window
  or a change to earlier candles requires a full redraw.

## Frontend: favourites

- The favourites are the tickers the user starred, in the order starred.
  In the `favorite` entity a Zustand store with `persist` keeps them in
  localStorage under `favorites`, in persist's own format. localStorage
  answers synchronously, so the stars are right on the first render.
- The store stays inside the entity. Other slices read it through
  `useIsFavorite` and `useFavoriteSymbols` and change it through
  `toggleFavorite`.
- A saved value counts only when its `symbols` is a list of strings;
  duplicates are dropped. Anything else, nothing saved included, gives no
  favourites, as the theme ignores a value it does not know.
- When reading localStorage throws, persist keeps the favourites in memory
  until the page closes and logs a warning on every change. A write that
  fails, a full storage or a `localStorage` that is `null` as in Firefox with
  storage switched off, throws from the click; the star still works in
  memory. No wrapper of our own around localStorage: both cases are out of
  reach in practice.
- Each tab writes its whole list, so the store loads again on the `storage`
  event for its key, or for a clear of the whole storage, which has no key.
  Without it two tabs would overwrite each other's stars.
- A starred ticker the market does not have stays saved and is not shown.

## Backend: the domain apart from the transport

- The domain — the price simulation — doesn't import Fastify or Socket.IO. HTTP
  and the socket depend on the domain, never the other way round.
- The market data source is the one interface. The simulator implements it; a
  real market data provider could replace it, and tests use it to substitute
  the data.
- It answers synchronously: the contract has the backend build its current
  candle by the shared rule, so the candles are in the backend's memory
  whatever feeds them.
- Generate a year of history per asset at startup. Fold a single price
  path into every period and extend it with live ticks so switching
  periods preserves the same highs and lows over matching intervals.
  Keep rolling candles and the latest tick in memory. Discard each
  generated path before building the next to bound memory use. Restarting
  regenerates the market. Separate processes simulate different markets.
- Schedule assets independently so rows move at different times. Small
  price jitter makes changes visible after rounding without inflating
  long-term volatility. Send every tick separately, even when the price
  repeats, to exercise the frontend under the full stream.
- The market's clock and its random numbers are passed in, so tests move it
  by hand. A tick listener must not throw: the exception leaves the market's
  `advance`.
- The app is built on the market data source, and the server entry owns the
  simulated market: it creates it on the real clock and random numbers,
  starts its timer and stops it when the app closes. Tests build the app on
  a market they advance by hand, or on a source of their own.
- Socket.IO shares Fastify's HTTP server and lifecycle. One market
  listener broadcasts each tick to its asset's room, so the server
  encodes it once for all subscribers. Only known tickers get rooms.
  Synchronous market updates and room joins prevent a tick from arriving
  between joining a room and receiving the latest tick on subscribe.
- On close, Socket.IO's connections are closed before Fastify closes its
  HTTP server, which otherwise waits for every open WebSocket. The engine
  under Socket.IO is closed, not Socket.IO's server, whose own close also
  closes the HTTP server, which is Fastify's to close.
- No use-case classes, repositories, DTO mappers or DI container: there is no
  database and no external service, so they would add layers without a payoff.

Why: full Clean Architecture was rejected for the same reason as the last point.
The part of it kept here — a domain that knows nothing about the transport — is
what keeps the price simulation testable on its own.
