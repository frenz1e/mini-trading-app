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
  `/api/socket.io`. The frontend calls them by relative addresses. In
  development the Vite dev server proxies `/api` to the backend, so there is
  no CORS; in production the frontend and the API must share one origin, for
  example behind a reverse proxy. Why the socket is under `/api` too: one
  proxy rule covers everything the frontend sends to the backend.
- A route's response schema is its shared Zod schema converted with
  `z.toJSONSchema` to draft-07, the draft Fastify's serializer takes; Zod's
  default, draft 2020-12, names definitions and tuples differently. Fastify
  serializes the reply by the schema and drops unknown fields, but does not
  validate it: handlers are held to the shared types at compile time.
- The socket's events and their payloads are typed by the event maps in
  `shared`, which Socket.IO's server and client take as type parameters;
  `shared` does not depend on Socket.IO.
- The receiving side checks every message with its shared schema, whatever
  its TypeScript type says:
  - the frontend parses every response: a 2xx by the route's schema, any
    other by the error schema. A body that does not match is an error, shown
    as a general one;
  - the frontend parses every socket message; one that does not match is
    dropped and logged, and the connection stays;
  - the backend checks the parameters and the query of every request and
    every message a client sends over the socket.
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
  `{ stocks }`; one resource answers with the resource itself.
- Ports come from the environment, one variable per port: `BACKEND_PORT` and
  `BACKEND_HOST` for the backend, `FRONTEND_PORT` for the frontend, whose `/api`
  proxy follows `BACKEND_PORT`. Why: a second copy of the app, such as a
  ticket's worktree, runs next to the first.

## The contract

Its fields and types are the schemas in [`shared/src`](../shared/src); this
section holds what they don't show. Why it is built this way:
[stages/02-contract.md](stages/02-contract.md).

### Addresses

| Address | Answer | Errors |
|---|---|---|
| `GET /api/stocks` | Every stock of the market, with its current price | |
| `GET /api/stocks/:symbol` | One stock, with its current price | 404 `STOCK_NOT_FOUND` |
| `GET /api/stocks/:symbol/history?period=` | The candles of the period | 404 `STOCK_NOT_FOUND`, 400 `INVALID_REQUEST` |
| Socket `/api/socket.io` | `subscribe` and `unsubscribe` from the client, `tick` from the server | |

Any address under `/api` may also answer 404 `NOT_FOUND` for a route that
does not exist and 500 `INTERNAL_ERROR` for a failure of the server.

### Errors

- Every answer under `/api` that is not 2xx has the error body, Fastify's own
  errors included. Each code has one status: `STOCK_NOT_FOUND` and
  `NOT_FOUND` 404, `INVALID_REQUEST` 400, `INTERNAL_ERROR` 500.
- The code says what happened; the message is for developers and logs. The
  frontend picks the text it shows by the code.
- The socket reports no errors: a message from a client that does not match
  its schema, and an unknown ticker, are ignored.

### Values

- A stock is identified by its ticker: unique in the market and matched
  exactly, so `aapl` is not `AAPL`. It is the stock's id in addresses and
  messages.
- A price is a number in the stock's currency, an ISO 4217 code carried by the
  stock. The server rounds every price to the currency's minor unit, cents for
  USD; the frontend formats prices by the currency and does not round them.
- Times are Unix milliseconds, UTC, by the server's clock. The client never
  compares them with its own clock, which may differ: where a tick goes on the
  chart depends on the server's times alone.

### Candles

- The history of a period is a list of candles, oldest first, each
  `interval` milliseconds long. They are contiguous: each starts where the
  previous one ends, and there are no gaps, because the simulated market
  trades around the clock.
- A candle's `time` is the start of its interval. It holds the ticks of that
  interval: open is the first tick's price, close the last one's, high and low
  the highest and the lowest.
- The last candle is the current, unfinished interval. It holds every tick up
  to `asOf`, the time of the latest tick the history includes, so
  `last.time <= asOf < last.time + interval`, and its close is the current
  price.
- The first candle opens the period: the change over the period is counted
  from its open.
- How long each period is, its interval and where its candles start are the
  backend's choice. Each period has one interval, the same in every answer,
  while periods differ in it. The history states its interval, and the
  frontend keeps no table of intervals of its own. The backend's current
  choice is in
  [stages/04-price-simulation.md](stages/04-price-simulation.md#periods).

### The current price

- A stock's current price is the price of its latest tick.
- Every source of a price carries its time: a stock its `price` and `asOf`, a
  history the close of its last candle and `asOf`, a tick its `price` and
  `time`. For each stock the client keeps the price with the latest time and
  ignores one that is not later, so a tick or an answer that arrives twice or
  late changes nothing.

### Ticks

- A tick is one update of a stock's price: the price and its time. Its price
  may equal the previous tick's, so a client tells a change by comparing
  prices, not by a tick arriving.
- The ticks of one stock have strictly increasing times and arrive in that
  order. Every stock ticks at least 5 times in any second, so that any
  subscription, even to a single stock, is a dense stream to check the
  frontend's performance under, and no candle is empty.
- After the server stalls, it fills the missed time with one tick per candle
  of the shortest interval and sends them like any other, so no candle is
  empty after a stall either.
- The live candle follows the ticks later than the history's `asOf`. A tick
  before `last.time + interval` updates the last candle: close becomes its
  price, and high and low widen to it. A later tick opens the candle at
  `last.time + n × interval` that contains it, with open, high, low and close
  at its price.
- The backend builds its current candle by the same rule, so the chart agrees
  with a history fetched later. Both sides run one function from `shared`,
  `applyTick`: given the last candle, the interval and a tick, it returns the
  candle the tick belongs to, which replaces the last one when it starts at
  the same time and is appended otherwise. Ignoring a tick that is not later
  than `asOf` is the caller's part.

### Subscriptions

- A client receives the ticks of the stocks it is subscribed to and no
  others. Subscriptions belong to the connection: the server forgets them
  when it drops, and the client subscribes again after every connect.
- On subscribe, the server sends at once the latest tick of every stock the
  subscription adds, then each new tick. A repeated tick is harmless: the
  current price and the live candle both ignore it, as described above.
- Subscribing to a stock twice, or unsubscribing from one that is not
  subscribed, changes nothing.
- Ticks missed while the connection was down are not sent again. After a
  reconnect the client fetches again the history it was following.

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
- shadcn's files in `frontend/src/components/ui` keep the structure its CLI
  gives them. A lint rule they break is turned off for that folder alone, with
  the reason in `eslint.config.js`; today that is only
  `react-refresh/only-export-components`, because a component file exports its
  variants next to it. Prettier formats them like any other file.

## Frontend: feature folders

Code in `frontend/src/` is grouped by feature:

- `features/<name>/` — everything one feature needs, laid out as "File
  Structure" in `AGENTS.md` describes. Its `index.ts` is its public API.
- `components/`, `hooks/`, `lib/` — code used by more than one feature: UI
  components (shadcn adds its own to `components/ui`), hooks, utilities and
  clients.
- `app/` — the routes, the providers and the frame every page is placed in:
  the layout, the "not found" page and the error page.

Code starts inside its feature and moves to `components/`, `hooks/` or `lib/`
once a second feature needs it.

Import rules, checked by ESLint's `no-restricted-imports`:

- `components/`, `hooks/` and `lib/` never import from `features/`;
- a feature is imported only through its `index.ts`, from every folder, `app/`
  included;
- `app/` may import any folder.

Imports between top-level folders go through `@/`; relative imports stay inside
one folder, and inside one feature in `features/`. `no-restricted-imports` sees
import strings, not files, so this is what makes the rules checkable: a
relative path that climbs out of its folder is an error.

Why feature folders:

- Strict Feature-Sliced Design was rejected: for two screens its layers are
  ceremony, and deciding whether something is a feature, an entity or a widget
  is ambiguous. It would also move shadcn away from its default folders.
- Folders per route were rejected: the watchlist and the live prices are used on
  both screens.
- Folders per file type (`components/`, `hooks/`, `services/` for everything)
  were rejected: they spread one feature's code over the whole project.

## Frontend: addresses

| Address | Page |
|---|---|
| `/` | The stock list |
| `/stocks/:symbol` | The stock detail; the ticker as the address has it, matched exactly |
| any other | "Page not found" |

- React Router runs in data mode. The routes are declared once, as a list of
  route objects: the app runs it in a browser router, the tests in a memory
  router. Why data mode: scroll restoration and route error boundaries.
  Framework mode was rejected — a Vite plugin and file routes for three
  addresses, with no server rendering to need them; declarative mode has no
  scroll restoration.
- The detail's address mirrors the API's, `/api/stocks/:symbol`.
- No address of the frontend starts with `/api`: the dev proxy, and in
  production the shared origin, send those to the backend.
- The addresses are the client's: a server that serves the built frontend
  answers every address outside `/api` with `index.html`. Vite's dev server and
  preview already do, dotted paths such as `/stocks/BRK.B` included.
- A page that throws while rendering is replaced by the error page inside the
  layout, so the header stays.

## Frontend: the theme

- Every colour is a CSS variable in `frontend/src/index.css`, defined for the
  light and the dark theme under the same names: shadcn's, plus `up` and `down`
  for a price that went up or down. Components use them through Tailwind
  (`bg-background`, `text-up`) and never Tailwind's palette colours, so the
  palette and the dark theme change in one place.
- Text meets WCAG AA on every surface it is shown on, in both themes, and every
  colour lies inside sRGB, so the contrast does not depend on how a browser maps
  a wider colour to the screen.
- Up and down are never told by colour alone: a screen shows a sign or an arrow
  too.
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
  paint, and the `theme` feature, which takes over once the app runs. The
  app's module script is deferred and, in development, the CSS arrives with it,
  so without the inline script a dark page would first paint light.
- The feature reads the saved pick once, as the page loads, and keeps it in
  memory: the toggle works for the page's lifetime when storage is blocked, and
  another tab sees a new pick on its next load.
- Code that needs a colour as a value, such as the chart, reads the variable
  from the document and reads it again when the theme changes.

## Backend: the domain apart from the transport

- The domain — the price simulation — doesn't import Fastify or Socket.IO. HTTP
  and the socket depend on the domain, never the other way round.
- The market data source is the one interface. The simulator implements it; a
  real market data provider could replace it, and tests use it to substitute
  the data.
- It answers synchronously: the contract has the backend build its current
  candle by the shared rule, so the candles are in the backend's memory
  whatever feeds them.
- The market lives in memory. At every start each stock gets a year of
  history from one price path, and its live ticks extend that path; every
  period's candles are folded from it, so the periods agree with each other.
  Nothing survives a restart, and one backend process is one market. Why:
  [stages/04-price-simulation.md](stages/04-price-simulation.md).
- The market's clock and its random numbers are passed in, so tests move it
  by hand; its timer is started and stopped by whoever builds the server. A
  tick listener must not throw: the exception leaves the market's `advance`.
- No use-case classes, repositories, DTO mappers or DI container: there is no
  database and no external service, so they would add layers without a payoff.

Why: full Clean Architecture was rejected for the same reason as the last point.
The part of it kept here — a domain that knows nothing about the transport — is
what keeps the price simulation testable on its own.
